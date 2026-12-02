# Technical Specification: Pricepally Logistics (order tracking)

Status: Draft | Owner: Tech Lead, Tech Team Lead | Version: 0.1 | Last updated: 2026-12-01
Product: Product Lead | Sponsor: Company Lead
References: FEATURES.md, PRD.md, ROADMAP.md, ../TECHNICAL.md (proposal view), ../pricepally-logistics-proposal.md §4–§8, §13–§16
<!-- review:focus OD-01, OD-02, OD-03, OD-04, OD-05, OD-07 -->

The original template is kept in `templates/TECHNICAL.md`. ADR IDs here match `../TECHNICAL.md`; the template's ADR-001 (repository tooling) and ADR-002 (infrastructure as code) are ADR-012 and ADR-013.

## Architecture overview
One new service, the **tracking-service**; the existing platforms do everything else:
- **Clients poll** for small snapshots: the storefront tracking page, Medusa admin widget, ops web app and partners gateway.
- **The drivers app posts** location batches to the tracking-service and driver actions to the ops backend.
- **The ops backend** stays the authority for operational state and publishes status events.
- **Medusa** signs tracking links, sends notifications, stores settings and hosts the admin UI.
- **Static map tiles** (PMTiles) and PoD photos are served from S3 / nginx.

```mermaid
flowchart LR
  subgraph Existing
    M[Medusa 2 · pp-2.0<br/>notifications · token signing · settings · admin widget]
    O[Ops backend · NestJS<br/>milestones · assignment · PoD · auth]
    SF[Storefront · Next.js<br/>/track/:token]
    OW[Ops web app<br/>fleet map]
    DA[Drivers app · RN]
    PG[Partners gateway · NestJS]
    S3[(S3 / nginx<br/>PMTiles · PoD photos)]
  end
  subgraph New
    T["tracking-service<br/>TS (M1) → Rust (M2+)"]
    V[Valhalla<br/>deferred]
  end
  DA -- "location every 5 s / 3 s on demand" --> T
  DA -- "driver actions" --> O
  O -- "status events: Redis pub/sub (A) or signed webhook (B)" --> T
  T -- "assigned stops (cached)" --> O
  T -- "nearby / late → notify" --> M
  M -- "settings (cached ≤ 60 s)" --> T
  SF -- "poll snapshot 3–60 s" --> T
  OW -- "poll fleet 5 s" --> T
  PG -- "tracking for partner orders" --> T
  SF & OW --> S3
  T -.-> V
```

## Components
One row per repository or deployable that changes. The Tech Lead and Tech Team Lead jointly own every component. Day to day, the **Tech Lead** leads the backend (services, APIs, data, infrastructure) and the **Tech Team Lead** leads the frontend (web pages, admin UI, drivers app). The Lead column shows who leads each component.

| Component | Path | Kind | Stack and version | Deploys to | Lead | Requirements |
|---|---|---|---|---|---|---|
| tracking-service (M1) | `pricepally-operations-backend` → `src/modules/tracking`, entry `main.tracking.ts` | Server/API (separate process) | NestJS 10, TypeScript | Scenario A: ops server container · Scenario B: dedicated instance | Tech Lead | FR-001, FR-002, FR-009, FR-012 |
| tracking-service (M2+) | `pricepally-tracking` → `service/` | Server/API | Rust: axum, tokio, fred (Redis), sqlx, geo | Same as above | Tech Lead | FR-003, FR-004, FR-008, FR-010 |
| tracking contracts | `pricepally-tracking` → `contracts/openapi.yaml` | Shared package | OpenAPI 3.1; generated TypeScript clients | Not deployed | Tech Lead | — |
| `pp-sim` | `pricepally-tracking` → `sim/` | Tool | TypeScript (Rust load modes if needed), k6 | CI, staging | Tech Lead | FR-013 |
| Map data | `pricepally-tracking` → `regions/` + S3 | Static assets | PMTiles, osmium; Valhalla tiles later | S3 / nginx | Tech Team Lead | FR-003 |
| Medusa additions | `pp-2.0`: subscribers, admin routes, `src/admin` widget and settings page, `pp-settings` types | Server/API + admin UI | Medusa 2.13, TypeScript | Existing ASG (server) + worker | Tech Lead (server), Tech Team Lead (admin UI) | FR-001, FR-009, FR-011 |
| Ops backend additions | `pricepally-operations-backend` | Server/API | NestJS 10 | Ops server | Tech Lead | FR-002, FR-008, FR-010 |
| Tracking page | `pricepally-storefront` → `/track/[token]` | Web client | Next.js 15, maplibre-gl | Existing storefront hosting | Tech Team Lead | FR-002–FR-007, FR-014, FR-015 |
| Fleet map | Ops web app (repository to confirm, OD-01) | Web client | To confirm | Existing | Tech Team Lead | FR-010 |
| Drivers app changes | Drivers app (outside this folder) | Mobile client | React Native (assumed, OD-02), `expo-location` + `expo-task-manager`; Android 8+ | Google Play / App Store | Tech Team Lead | FR-006, FR-008 |
| Partners tracking | `pricepally-partners` gateway | Server/API | NestJS | To confirm (OD-04) | Tech Lead | FR-012 |
| Valhalla (M5) | container | Service | Valhalla 3.5, region-scoped tiles (Lagos: 54 MB, ~235 MB RAM, measured) | Tracking host (Scenario A or B) | Tech Lead | FR-017 (route-planning matrix); FR-004 only if the heuristic misses target |
| route planning (M5–M6) | `pricepally-operations-backend` → `src/modules/route-planning` | Server/API (module) | NestJS 10, TypeScript | Ops server | Tech Lead | FR-016–FR-021 |
| route solver (M5) | `pricepally-tracking` → `solver/` (container) | Service | VROOM behind `RouteSolver`; Rust `vrp` evaluated (ADR-014) | Tracking host (Scenario A or B) | Tech Lead | FR-017 |
| planning board (M5–M6) | Ops web app | Web client | Same as the fleet map | Existing | Tech Team Lead | FR-016, FR-018, FR-020 |
| infra | `pricepally-automation` | Infrastructure | Terraform (`ec2` module), Docker Compose, Promtail (ADR-013) | AWS us-east-1 | Tech Lead | — |

## Local development
Defaults that avoid the usual clashes on a developer machine; change them only with a reason.
- **Ports:** tracking-service `18090`, `pp-sim` control `18091`, Postgres `15432`, Redis `16379`, PMTiles static server `18092`. Each is recorded in the repository's `.env.example`. Medusa, the ops backend and the storefront keep their existing ports.
- **Host:** use `127.0.0.1`, not `localhost`, in URLs and bind addresses.
- **Databases and other services** run in `pricepally-tracking/docker-compose.yml` with trust authentication on `127.0.0.1`, for local use and CI only. Personal extras (for example Valhalla) go in a gitignored `docker-compose.override.yml`. Automatic restarts are off for local containers.
- **Map data:** `regions/lagos-island-dev` is a small extract, so the whole stack runs offline on a laptop (proposal §5).
- **No real orders on dev:** `pp-sim` creates orders, advances ops stages and drives a simulated fleet (proposal §7).
- **CORS:** the tracking-service reads allowed origins from `TRACKING_CORS_ORIGINS`, with defaults for the local storefront, Medusa admin and ops web app.

## Repository and workspace
- **Layout (ADR-012):** one new repository, `pricepally-tracking`, holds the contract, the Rust service, `pp-sim` and region data. Everything else is changed in place in the existing repositories (`pp-2.0`, `pricepally-operations-backend`, `pricepally-storefront`, `pricepally-partners`, the drivers app, `pricepally-automation`).
- **Dependency rules:** consumers depend on the generated contract clients, never on the service's internals. No repository imports from another repository's source.
- **Generated code:** clients are generated from `contracts/openapi.yaml` and committed; CI fails when they are out of date.
- **Toolchains:** pinned Rust toolchain (`rust-toolchain.toml`) and Node version (`.nvmrc`), matching the existing repositories.

## Modules
| Component | Module | Responsibility | Dependencies | Requirements |
|---|---|---|---|---|
| tracking-service | ingest | Validate and accept driver pings (batches, out-of-order, mock flag); update the hot position; downsample to history | Redis, Postgres | FR-008 |
| tracking-service | trip-sync | Receive ops status events; refresh a driver's assigned stops; keep stop state (proposal §4.7) | Ops backend, Redis | FR-002, FR-010 |
| tracking-service | eta | Heuristic ETA (distance × detour ÷ speed by zone/hour + service time by floor/weight); learned coefficients; Valhalla adapter later | `stop_result`, settings | FR-004 |
| tracking-service | geofence | Approach and arrival detection; "nearby" and "late" triggers | eta, settings | FR-004, FR-008 |
| tracking-service | visibility | Audience rules (buyer, recipient, partner, staff); position visibility; gift rules | settings | FR-003, FR-007 |
| tracking-service | snapshot | Build and cache per-shipment snapshots; ETag; `next_poll_s` | all above | FR-002–FR-004 |
| tracking-service | notify | Call the Medusa tracking-event route; caps, quiet hours, channel matrix | Medusa, settings | FR-004, FR-007 |
| tracking-service | settings-client | Fetch resolved settings from Medusa; cache ≤ 60 s; invalidate on change | Medusa | FR-011 |
| tracking-service | staff-api | Support widget, fleet, replay (audited), revocation | Redis, Postgres, ops auth | FR-009, FR-010 |
| tracking-service | history | Partitioned `location_sample`, `stop_result`; retention job | Postgres | FR-009 |
| tracking-service | metrics | `/health`, `/metrics` for the existing Grafana | — | FR-013 |
| pp-2.0 | tracking subscribers | Sign tracking tokens on order placement; add `tracking_url` to templates; handle tracking events | pp-settings, notification modules | FR-001, FR-004 |
| pp-2.0 | tracking settings | Config types, schemas with bounds, admin page, audit | pp-settings, pp-rbac, pp-audit-log, pp-feature-flag | FR-011 |
| ops backend | status publisher | Publish stage and assignment changes (pub/sub in Scenario A, signed webhook in B) | BullMQ, Redis | FR-002 |
| ops backend | route-planning | Plans, versions, sign-off, publish through ops, re-route suggestions, audit | solver, matrix, settings | FR-016–FR-021 |
| tracking-service | matrix | Travel-time and distance matrix for the solver | eta, settings | FR-017 |
| tracking-service | reroute-triggers | Detect at-risk, silent or stranded and running-behind trips; notify route planning | eta, geofence, trip-sync | FR-020 |

## Domain and data model
Built from the resources in FEATURES.md. Stored resources map to the owner systems below; derived resources are computed by the tracking-service.

**Hot state** (Redis: the ops Redis in Scenario A, its own Redis in B):
- `trk:drv:{driver_id}:pos`: latest fix (TTL 10 min) (R-05)
- `trk:drv:{driver_id}:trip`: ordered stops (`shipment_ref`, seq, destination, state); `trip_version` (R-18)
- `trk:shp:{shipment_ref}:snap`: snapshot JSON (R-02)
- `trk:shp:{shipment_ref}:watch`: "being viewed" flag (TTL 20 s)
- `trk:revoked:{shipment_ref}`: token revocation marker (R-03)

**Persistent** (Postgres `tracking` schema, owned by the tracking-service):
- `location_sample`: driver, ts, lat, lng, speed, accuracy, `shipment_ref`. Native daily partitions, dropped after the retention setting (R-05, BR-02).
- `stop_result`: `shipment_ref` PK, `stop_type` (dropoff/pickup), `direction` (outbound/inbound), driver, batch, region, area, first and last ETA, arrived, delivered, delivery point (R-11).
- `delivery_rating`: `shipment_ref`, rating, comment, created (R-13).
- `carrier_event`: only when international tracking is enabled.

**Elsewhere (existing):**
- Orders, gift data and notifications stay in Medusa (R-01, R-09).
- Milestones, assignment, stops, PoD and audit stay in ops tables (R-04, R-07, R-18).
- Settings live in Medusa `pp-settings` (R-10).
- Tokens are stateless (HMAC), so there is no token table.

**Route planning** (ops Postgres, owned by ops; proposal §9.6):
- `route_plan`: region, delivery date, batch, version, mode, status (draft · pending sign-off · published · superseded), solver, objective, KPIs, created by, approved by and when, published at.
- `route_plan_trip`: plan, driver, vehicle, planned km and minutes, load.
- `route_plan_stop`: trip, `shipment_ref`, sequence, planned arrival, locked, reason if unplaced.
- `reroute_suggestion`: trigger, proposed changes, ETA and km impact, decision, decided by.
- `combine_orders_list` gains `route_sequence` and `route_plan_id`; `batch_sequence_number` keeps labelling bags.

**Keys** use a generic `shipment_ref` (`order:<id>` now; `po:`, `partner:`, `farm:` later; ADR-010).

**Roles and permissions** come from the users in FEATURES.md: `customer experience` (U-05) and `logistics admin` (U-04) are existing ops roles; `tracking.settings.write` is a new `pp-rbac` permission for U-07.

## API and integrations
| ID | Operation | Input/output | Auth and errors | Requirement |
|---|---|---|---|---|
| API-001 | `GET /v1/track/{token}` | → snapshot (state, milestones, window, ETA range, driver card, position if visible, actions, PoD, `next_poll_s`) | Signed token; `401 TOKEN_INVALID`, `410 TOKEN_EXPIRED`, `404`, `429` + `Retry-After`; ETag / 304 | FR-002–FR-007 |
| API-002 | `GET /v1/orders/{order_id}/tracking` | → staff snapshot, timeline, messages, freshness | Ops token + role (`customer experience`, `logistics admin`, `admin`) | FR-009 |
| API-003 | `GET /v1/fleet?region=&batch=` | → drivers, stops, freshness, risk | Ops token + role | FR-010 |
| API-004 | `POST /v1/driver/locations` | `{ points[] }` → `{ next_interval_s, stale_after_s, trip_version, min_app_version }` | Ops token (driver); device binding; timestamp window | FR-008 |
| API-005 | `GET /v1/orders/{order_id}/replay` | → path, arrival, delivery point | Ops token + role; audited | FR-009 |
| API-006 | `GET /v1/config/public?region=` | → public subset of settings (poll hints, display options) | Public, cached | FR-011 |
| API-007 | `POST /v1/internal/ops-events` | Ops status event (Scenario B) | HMAC-signed service call; retried via ops BullMQ | FR-002 |
| API-008 | `POST /admin/pp-operations/orders/:id/tracking-event` (Medusa) | `{ event: nearby, late, eta_changed, delivered, audience }` → message sent through existing modules | Service credential; idempotency key | FR-004, FR-007 |
| API-009 | `GET/PUT /admin/tracking-settings` (Medusa) | Settings by group, region and overrides; `effective_from` | Admin + `tracking.settings.write`; audited; schema bounds | FR-011 |
| API-010 | Partners gateway `GET /api/v1/orders/:id` (+ `?external_reference=`) | Adds a `tracking` object (milestone, ETA, link) | Existing HMAC partner auth and scopes | FR-012 |
| API-011 | Partner status webhooks (outbound) | Milestone changes | Signed with the partner secret; timestamp + replay window; retries | FR-012 |
| API-012 | `POST /v1/orders/{order_id}/tracking/revoke` | → new token issued on request | Ops token + role; audited | FR-009 |
| API-013 | Ops GraphQL `createRoutePlan(region, date, batch, mode)`, `updateRoutePlan(id, moves, locks)`, `reoptimiseRoutePlan(id)` | → plan with trips, KPIs and unplaced stops | Ops token + `routes.plan`; audited | FR-016, FR-017 |
| API-014 | Ops GraphQL `approveRoutePlan(id)`, `publishRoutePlan(id)` | → published plan version | Ops token + `routes.approve`; one transaction | FR-018, FR-019 |
| API-015 | Ops GraphQL `rerouteSuggestions(region, batch)`, `decideReroute(id, accept/reject)` | → suggestions with ETA and km impact | Ops token + `routes.plan`; audited | FR-020 |
| API-016 | `POST /v1/internal/matrix` (tracking-service) | `{ points[], vehicle, depart_at }` → time and distance matrix | Service credential; internal network | FR-017 |
| API-017 | Drivers app trip payload: `route_sequence`, `route_version`; `POST` route acknowledgement and vehicle issue | Ordered trip; ack | Ops token (driver) | FR-019, FR-020 |

**Integrations:**
- **Timeouts:** 2 s to Medusa and the ops backend; settings and stops are served from cache when they are slow.
- **Retries:** ops events retry with BullMQ backoff; the tracking-service also re-pulls stops every ≤ 60 s, so it self-heals.
- **Idempotency:** driver pings carry a per-trip sequence; notifications use one key per (order, event, audience).

### API contracts
| Provider | Contract | Consumers | Consumer auth | Compatibility rule |
|---|---|---|---|---|
| tracking-service | `pricepally-tracking/contracts/openapi.yaml` | storefront, Medusa admin widget, ops web app, partners gateway | Signed token / ops token / service credential | Rolling-deploy window; additive changes within `/v1` |
| tracking-service | same | **drivers app (installed client)** | Ops token (driver) | Installed-client window (below) |
| Medusa | Medusa admin routes (API-008, API-009) | tracking-service, ops backend | Service credentials, never a user's token | Rolling-deploy window: both versions work during a rollout |
| Ops backend | Status event schema (API-007 / pub-sub) | tracking-service | Shared HMAC secret / internal network | Additive fields only; consumers ignore unknown fields |

### API compatibility
- Clients and servers use the generated clients from the contract; they don't hand-write request shapes.
- **Versioning:** additive changes only within `/v1`; breaking changes need `/v2`.
- **Installed clients:** the drivers app can't be force-updated instantly, so the tracking-service supports every drivers-app version released in the last **3 months**.
- **Server-to-server:** services deploy independently, so during a rollout both the old and new versions of each service are live. Every change must work with the previous version of each consumer and provider.
- **Breaking a field or endpoint:** add the replacement → release consumers that use it → wait out the compatibility window → remove the old one. Record each step in an ADR.
- **Forced upgrade:** the ping response carries `min_app_version`; below it, the drivers app shows an update prompt and keeps reporting location until the driver updates.

## Infrastructure
- **Tool and layout:** Terraform in `pricepally-automation`, reusing the `ec2` module (ADR-013).
- **Scenario A** (the ops server has spare capacity): tracking is added to the `ops-prod` compose (capped at 0.5 CPU / 256 MB), with `nginx-proxy` labels, ops Redis pub/sub and the existing Promtail.
- **Scenario B** (no spare capacity, the likely outcome): one small instance via the `ec2` module, in the ops server's isolated VPC or in the main VPC over the Headscale tailnet. Docker, `nginx-proxy`, `acme-companion`, its own Redis, and Promtail. Ops events arrive by signed webhook.
- **Choosing:** a two-week measurement (CPU p95, free RAM, swap, I/O wait), including Friday 09:00–11:00 and ERPNext jobs (proposal §16.3). Decided by the Tech Lead and Tech Team Lead (../BUSINESS.md DEC-03).
- **What it manages:** instance, security groups, DNS, compose files, Promtail config, per environment (dev, staging, prod).
- **What it does not manage:** app-store releases, WhatsApp/SMS provider settings, Protomaps downloads (scripted in `pricepally-tracking/regions`).
- **State:** the existing `pricepally-automation` remote state and locking. Applying changes is a release step.
- **Never** add tracking hosts to the overnight-shutdown schedule.

## Third-party services and costs
| Service | Used by | Purpose | Plan / tier | Expected monthly cost | Limits and lock-in notes |
|---|---|---|---|---|---|
| AWS EC2 (small instance, Scenario B) | tracking-service | Hosting | On-demand, or unused m5 Savings Plan commitment | ~$0–25 (1×), ~$100–200 (100×) | Portable Docker images |
| AWS S3 | tracking page, drivers app | PMTiles and PoD photos | Existing | Negligible | — |
| OpenStreetMap / Protomaps builds | map data | Base map | Free (ODbL) | $0 | Attribution required (BR-10) |
| MapLibre GL | tracking page, fleet map | Map rendering | Open source (BSD) | $0 | — |
| Valhalla (M5) | route planning, eta | Routing and travel-time matrix | Open source (MIT) | $0 + ~250 MB RAM for Lagos | Region-scoped (§5); no Lagos traffic data, so speeds are learned |
| VROOM (M5) | route planning | Route solver | Open source (BSD-2) | $0 + tens of MB of RAM | Behind `RouteSolver`; Rust `vrp` (Apache-2.0) is the alternative |
| WhatsApp / SMS providers (existing) | Medusa notifications | Messages | Existing contracts | Per message; the largest variable cost at scale | Channel matrix (CFG-08) limits spend |
| Firebase Cloud Messaging (existing) | push | Push notifications | Free | $0 | — |
| `react-native-background-geolocation` | drivers app | Background location, only if `expo-location` proves unreliable | Paid licence for Android release builds | One-off licence | Optional (OD-02) |

## Error handling
- **Classification:** client errors (4xx) carry stable codes: `TOKEN_INVALID`, `TOKEN_EXPIRED`, `RATE_LIMITED`, `NOT_FOUND`, `STALE_LOCATION`, `SETTINGS_INVALID`. Server errors (5xx) return a request ID only.
- **Shown to users:** plain messages ("This link has expired. Ask support for a new one."); never stack traces, internal IDs, other customers' data, or the driver's position outside the visibility rule.
- **Degraded states** (proposal §4.7, §15.3):
  - Stale driver: hide the marker and widen the ETA range.
  - Tracking down: the page shows the last state with "live updates paused".
  - Valhalla down: fall back to the heuristic ETA.
- **Drivers app offline:** buffers points, sends them in batches on reconnect with idempotent sequence numbers; driver actions queue and replay in order.
- **Notifications:** idempotent per (order, event, audience); capped per CFG-11.

## Logging and observability
- **Logs:** structured JSON to the existing **Loki** (Promtail auto-discovers containers). Field allow-list; never log tokens, phones, addresses or precise customer coordinates. Request IDs pass from client to tracking to Medusa.
- **Metrics:** `/metrics` scraped into the existing **Grafana**: ingest rate, snapshot latency, position age, silent drivers, event lag, ETA error, notification failures.
- **Alerts:** proposal §6.6.
- **Crash reporting:** the drivers app records device, OS and permission state in its diagnostics.

## Security and privacy
- **Public clients:** the tracking page and drivers app ship to users and hold no secrets. All authorization is enforced server-side.
- **Internal apps** (Medusa admin, ops web app) are reachable from the internet, so they rely on server-side authorization like any other client.
- **Server-to-server** calls use scoped service credentials, never a forwarded user token.
- **Identity:** customers use signed tracking links (no login); staff and drivers use ops tokens; partners use the gateway's HMAC credentials.
- **Retention:** driver location only while on a trip, 30 days by default (CFG-19); NDPA 2023 aligned.

| ID | Threat | Control |
|---|---|---|
| TM-01 | Leaked or forwarded tracking link | Minimal data; position only near the stop; expiry (CFG-21); support revocation (API-012) |
| TM-02 | Token guessing or enumeration | 128-bit HMAC tokens; no guessable IDs on public routes; rate limits |
| TM-03 | Fleet scraping | Staff-only fleet routes (ops token + role) |
| TM-04 | Driver GPS spoofing | Mock-location flag, speed and teleport checks, delivery point vs address, PoD; flag for review |
| TM-05 | Stolen driver token / replayed pings | Short-lived tokens, device binding, timestamp windows, per-trip sequence |
| TM-06 | Abuse of the public API | nginx micro-cache, rate limits, database-free read path, central `next_poll_s` |
| TM-07 | PII in logs | Allow-listed log fields; redaction tests in CI |
| TM-08 | Insider misuse of location history | On-trip-only collection; 30-day retention; audited, role-gated replay |
| TM-09 | Gift privacy breach | Recipient rules enforced on the server (BR-05) |
| TM-10 | Partner webhook spoofing | HMAC-signed webhooks with a replay window |
| TM-11 | Ops-token verification key exposure | Held in the host secret store or an env file outside git; rotation procedure; tracking verifies but never issues tokens |

## Admin-configurable settings
Operational policies with several valid options are settings in Medusa `pp-settings`, not code. They are validated against schemas with bounds, can be overridden by region, zone, batch, partner or vehicle, are audited and permission-gated, and can be scheduled. The full catalogue (CFG-01 to CFG-32, with options and defaults, including planning and re-routing CFG-24 to CFG-32) is in `../TECHNICAL.md`; the Product Lead reviews the defaults (PRD.md OD-02).

## Technical decisions
| ID | Decision | Rationale | Status |
|---|---|---|---|
| ADR-001 | Build a homegrown tracking platform, not a SaaS | Fit, cost in USD, strategy (../BUSINESS.md) | Proposed |
| ADR-002 | TypeScript first (M1, in the ops repo as a separate process), Rust for the hot path (M2+), same contract | Speed now, efficiency at 100×; reversible per component | Proposed |
| ADR-003 | Adaptive HTTP polling instead of SSE/WebSockets for customers | Meets the 3–6 s target; stateless; works behind `nginx-proxy`; cacheable | Proposed |
| ADR-004 | Reuse ops Redis/Postgres and Medusa notifications; no new message bus | Lean; a bus returns only at EVO-3+ triggers | Proposed |
| ADR-005 | Heuristic ETA first, with detour factors by distance band; use Valhalla route distance for ETAs only if p80 error > 10 min | Measured: one global detour factor fails on short hops (median 1.9, p95 6.3 within a neighbourhood); Valhalla's free-flow times don't capture Lagos traffic, so speeds stay learned ([FINDINGS.md](../experiments/valhalla/FINDINGS.md)) | Proposed |
| ADR-006 | Region-scoped PMTiles as static files; no tile server, no paid maps | ₦0 map spend; offline-capable development | Proposed |
| ADR-007 | Stateless HMAC tracking tokens with audience and expiry, plus a revocation marker | No token table; gift and partner audiences | Proposed |
| ADR-008 | Operational policies as bounded, audited settings in `pp-settings` | Ops can tune without releases (CFG-) | Proposed |
| ADR-009 | Hosting Scenario A or B chosen by the two-week measurement | Evidence over guesswork; B is likely | Proposed |
| ADR-010 | Generic `shipment_ref` keys and stop type / direction from day one | Keeps EVO-2/EVO-3 open at no cost | Proposed |
| ADR-011 | Tracking page as a route in the existing Next.js storefront | One customer web codebase; existing stack | Proposed |
| ADR-012 | Repository layout: one new `pricepally-tracking` repository (contract, Rust service, `pp-sim`, regions); all other changes in the existing repositories | A monorepo migration isn't justified for one service; the contract repository keeps consumers in step | Proposed |
| ADR-013 | Infrastructure as code: Terraform in `pricepally-automation`, reusing the `ec2` module | Already used for the ops and Medusa hosts; one state and one review path | Proposed |
| ADR-014 | Route solver: VROOM (one stateless container) behind a `RouteSolver` interface, fed a **Valhalla** travel-time matrix; the Rust `vrp` solver is evaluated in a Phase 0 spike | Measured: VROOM solved a 120-stop batch in 10–14 s; with a straight-line matrix it planned worse than today's zone assignment, with Valhalla's matrix it had no late stops ([FINDINGS.md](../experiments/valhalla/FINDINGS.md)) | Proposed |
| ADR-015 | Route planning lives in the ops backend; route order is a new `route_sequence` (not `batch_sequence_number`); plans are versioned | Ops stays the authority for assignment (BR-01, BR-11); bag labels don't change | Proposed |
| ADR-016 | Graduated automation: manual → assisted → automated with sign-off, each step a setting gated by simulation and acceptance rate | Builds trust; reversible without a release | Proposed |

## Open decisions and approval
| ID | Question | Decided by |
|---|---|---|
| OD-01 | Ops web app: stack and repository (hosts the fleet map) | Tech Lead, Tech Team Lead |
| OD-02 | Drivers app: confirm React Native, release cadence, and whether `expo-location` is enough | Tech Lead, Tech Team Lead |
| OD-03 | Ops Postgres: RDS or a container on the ops server? This decides where history lives in Scenario B | Tech Lead, Tech Team Lead |
| OD-04 | Partners gateway: where is it deployed? (its deployment doc is a TODO) | Tech Lead, Tech Team Lead |
| OD-05 | Rust capacity for M2: available or upskilled in time? If not, TypeScript carries M2 (ADR-002) | Tech Lead, Tech Team Lead |
| OD-07 | Route solver: VROOM or the Rust `vrp` solver? Decide with a spike on production-shaped batches (ADR-014) | Tech Lead, Tech Team Lead |

| Role | Name | Approves | Revision | Date |
|---|---|---|---|---|
| Tech leadership | Tech Lead, Tech Team Lead | Architecture, ADRs, components | — | — |
| Product | Product Lead | Settings defaults and product-facing trade-offs | — | — |

**Unresolved risks:** background location on low-end Android phones (../BUSINESS.md RISK-01), Rust capacity (OD-05), ops-server headroom (ADR-009).

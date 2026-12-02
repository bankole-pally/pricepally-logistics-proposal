# Pricepally Logistics: Technical Specification

Status: Draft | Owner: Tech Lead, Tech Team Lead | Version: 0.1 | Last updated: 2026-12-01
Product: Product Lead | Sponsor: Company Lead
References: pricepally-logistics-proposal.md (§4–§8, §9.6, §13–§16), PRODUCT.md (FT-, FR-, NFR-, BR-), BUSINESS.md (DEC-, RISK-)
<!-- review:focus OD-01, OD-02, OD-03, OD-04, OD-05, OD-07 -->

## How this file works
This is the technical view of the proposal. It follows the project template `docs/TECHNICAL.md`.

**ID prefixes:**
- `API-`: endpoints
- `CFG-`: admin settings
- `TM-`: threats
- `ADR-`: technical decisions
- `TASK-`: work items
- `OD-`: open decisions

Requirements refer to PRODUCT.md (`FR-`, `NFR-`). Every ADR is **Proposed** until a reviewer approves it, so the review tool lists ADRs among the items to decide first.

## Architecture overview
One new service, reusing the existing platforms everywhere else (proposal §4).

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
The Tech Lead and Tech Team Lead jointly own every component. Day to day, the **Tech Lead** leads the backend (services, APIs, data, infrastructure) and the **Tech Team Lead** leads the frontend (web pages, admin UI, drivers app).

| Component | Repository / path | Kind | Stack | Deploys to | Requirements |
|---|---|---|---|---|---|
| tracking-service (M1) | `pricepally-operations-backend` → `src/modules/tracking`, entry `main.tracking.ts` | Server/API (separate process) | NestJS 10, TypeScript | Scenario A: ops server container · Scenario B: dedicated instance | FR-001, FR-002, FR-009, FR-012 |
| tracking-service (M2+) | new `pricepally-tracking` (`src/`) | Server/API | Rust: axum, tokio, fred (Redis), sqlx, geo | Same as above | FR-003, FR-004, FR-008, FR-010 |
| Medusa additions | `pp-2.0`: subscribers, admin routes, `src/admin` widget and settings page, `pp-settings` types | Server/API + admin UI | Medusa 2.13, TypeScript | Existing ASG (server) + worker | FR-001, FR-009, FR-011 |
| Ops backend additions | `pricepally-operations-backend` | Server/API | NestJS 10 | Ops server | FR-002, FR-008, FR-010 |
| Tracking page | `pricepally-storefront` → `/track/[token]` | Web client | Next.js 15, maplibre-gl | Existing storefront hosting | FR-002–FR-007, FR-014, FR-015 |
| Fleet map | Ops web app (repo to confirm, OD-01) | Web client | To confirm | Existing | FR-010 |
| Drivers app changes | Drivers app (outside this folder) | Mobile client | React Native (assumed, OD-02), `expo-location` + `expo-task-manager` | Google Play / App Store | FR-008, FR-006 |
| Partners tracking | `pricepally-partners` gateway | Server/API | NestJS | To confirm (OD-04) | FR-012 |
| `pp-sim` | `pricepally-tracking/sim` | Tool | TypeScript (Rust load modes if needed), k6 | CI, staging | FR-013 |
| Map data | `pricepally-tracking/regions` + S3 | Static assets | PMTiles, osmium; Valhalla tiles later | S3 / nginx | FR-003 |
| Valhalla (M5) | container | Service | Valhalla 3.5, region-scoped tiles (Lagos: 54 MB, ~235 MB RAM, measured) | Tracking host (Scenario A or B) | FR-017 (route-planning matrix); FR-004 only if the heuristic misses target |
| Route planning (M5–M6) | `pricepally-operations-backend` → `src/modules/route-planning` | Server/API (module) | NestJS 10, TypeScript | Ops server | FR-016–FR-021 |
| Route solver (M5) | container | Service | VROOM behind `RouteSolver` (Rust `vrp` evaluated, ADR-014) | Tracking host (Scenario A or B) | FR-017 |
| Planning board (M5–M6) | Ops web app | Web client | Same as the fleet map | Existing | FR-016, FR-018, FR-020 |
| Infrastructure | `pricepally-automation` | Infrastructure | Terraform modules (`ec2`), compose, Promtail | AWS us-east-1 | — |

## Modules (tracking-service)
| Module | Responsibility | Dependencies | Requirements |
|---|---|---|---|
| ingest | Validate and accept driver pings (batches, out-of-order, mock flag); update hot position; downsample to history | Redis, Postgres | FR-008 |
| trip-sync | Receive ops status events; refresh a driver's assigned stops; maintain stop state (proposal §4.7) | Ops backend, Redis | FR-002, FR-010 |
| eta | Heuristic ETA (distance × detour ÷ speed by zone/hour + service time by floor/weight); learned coefficients; Valhalla adapter later | `stop_result`, settings | FR-004 |
| geofence | Approach and arrive detection; "nearby" and "late" triggers | eta, settings | FR-004, FR-008 |
| visibility | Audience rules (buyer, recipient, partner, staff); position visibility; gift rules | settings | FR-003, FR-007, BR-03–BR-05 |
| snapshot | Build and cache per-shipment snapshots; ETag; `next_poll_s` | all above | FR-002–FR-004 |
| notify | Call the Medusa tracking-event route; caps, quiet hours, channel matrix | Medusa, settings | FR-004, FR-007 |
| settings-client | Fetch resolved settings from Medusa; cache ≤ 60 s; invalidate on change | Medusa | FR-011 |
| staff-api | Support widget, fleet, replay (audited) | Redis, Postgres, ops auth | FR-009, FR-010 |
| history | Partitioned `location_sample`, `stop_result`; retention job | Postgres | FR-009, BR-02 |
| metrics | `/health`, `/metrics` for the existing Grafana | — | FR-013 |
| matrix | Travel-time and distance matrix for the route solver (heuristic; Valhalla later) | eta, settings | FR-017 |
| reroute-triggers | Detect at-risk stops, silent or stranded drivers and running-behind trips; notify ops route planning | eta, geofence, trip-sync | FR-020 |

## Domain and data model
**Hot state** (Redis: ops Redis in Scenario A, own Redis in B):
- `trk:drv:{driver_id}:pos`: latest fix (TTL 10 min)
- `trk:drv:{driver_id}:trip`: ordered stops (`shipment_ref`, seq, destination, state); `trip_version`
- `trk:shp:{shipment_ref}:snap`: snapshot JSON
- `trk:shp:{shipment_ref}:watch`: "being viewed" flag (TTL 20 s)
- `trk:revoked:{shipment_ref}`: token revocation marker

**Persistent** (Postgres `tracking` schema):
- `location_sample`: driver, ts, lat, lng, speed, accuracy, `shipment_ref`. Native daily partitions; dropped after the retention setting.
- `stop_result`: `shipment_ref` PK, `stop_type` (dropoff/pickup), `direction` (outbound/inbound), driver, batch, region, area, first and last ETA, arrived, delivered, delivery point.
- `carrier_event` (only when international tracking is enabled).

**Elsewhere (existing):**
- Milestones, assignment, PoD and audit stay in ops tables.
- Settings live in Medusa `pp-settings`.
- Tokens are stateless (HMAC), so there is no token table.

**Route planning** (ops Postgres, owned by ops; proposal §9.6):
- `route_plan`: region, delivery date, batch, version, mode, status (draft · pending sign-off · published · superseded), solver, objective, KPIs, created by, approved by and when, published at.
- `route_plan_trip`: plan, driver, vehicle, planned km and minutes, load.
- `route_plan_stop`: trip, `shipment_ref`, sequence, planned arrival, locked, reason if unplaced.
- `reroute_suggestion`: trigger, proposed changes, ETA and km impact, decision, decided by.
- `combine_orders_list` gains `route_sequence` and `route_plan_id`; `batch_sequence_number` keeps labelling bags.

**Keys** use a generic `shipment_ref` (`order:<id>` now; `po:`, `partner:`, `farm:` later; proposal §17.3).

## API and integrations
| ID | Operation | Input / output | Auth and errors | Requirement |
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

### API contracts
| Provider | Contract | Consumers | Consumer auth | Compatibility rule |
|---|---|---|---|---|
| tracking-service | `contracts/openapi.yaml` (tracking repo) | storefront, Medusa admin widget, ops web app, partners gateway | Signed token / ops token / service credential | Additive changes within `/v1`; breaking changes need `/v2` |
| tracking-service | same | **drivers app (installed client)** | Ops token (driver) | Support every drivers-app version released in the last **3 months**; `min_app_version` in the ping response triggers an in-app update prompt |
| Medusa | Medusa admin routes (API-008, API-009) | tracking-service, ops backend | Service credentials, never a user's token | Rolling-deploy window: both versions work during a rollout |
| Ops backend | status event schema (API-007 / pub-sub) | tracking-service | Shared HMAC secret / internal network | Additive fields only; consumers ignore unknown fields |

## Admin-configurable settings
Operational policies with several valid options are settings (proposal §4.9).

**How settings work:**
- **Storage:** Medusa `pp-settings` (new tracking config types). JSON values are validated against schemas with hard bounds.
- **Scope:** global defaults, with region, zone, batch, partner or vehicle overrides.
- **Governance:** changes are audited (`pp-audit-log`), permission-gated (`pp-rbac`) and can be scheduled.
- **Rollout switches** use `pp-feature-flag`.

| ID | Setting | Options / bounds | Default |
|---|---|---|---|
| CFG-01 | Tracking mode per region / zone | off · milestones · live | milestones, then live after pilot |
| CFG-02 | Customer poll interval (approaching / out for delivery / pre-dispatch) | 2–10 / 10–60 / 30–300 s | 3 / 15 / 60 s |
| CFG-03 | Driver ping interval (watched / moving / stationary) | 2–10 / 3–15 / 10–60 s | 3 / 5 / 20 s |
| CFG-04 | Stale-location threshold | 30–300 s | 60 s |
| CFG-05 | Show position when stop within | 1–10 stops, or always while out for delivery | 2 stops |
| CFG-06 | Driver contact mode | call · whatsapp · both · hidden | whatsapp |
| CFG-07 | ETA display | exact · range ± N min · window only | range ± 10 min |
| CFG-08 | Notification channel matrix (milestone × audience) | push · WhatsApp · SMS · email · none | push + WhatsApp for key milestones; SMS fallback |
| CFG-09 | "Nearby" trigger | 100–2,000 m or 2–20 min | 500 m or 5 min |
| CFG-10 | "Late" trigger / ETA-change notify threshold | 0–60 min / 10–60 min | 15 min / 20 min |
| CFG-11 | Message cap per order; quiet hours | 2–8; time range | 5; 21:00–07:00 |
| CFG-12 | Gift default policy; sender override; recipient item list | standard · surprise; on/off; shown · hidden until delivered | standard; on; hidden until delivered |
| CFG-13 | Not-available wait; re-attempt policy | 0–20 min; same trip · next batch · next day · support | 7 min; same trip, then support |
| CFG-14 | Customer reschedule | off · request · self-service (order edit) | request |
| CFG-15 | PoD requirement; OTP scope | none · photo · photo + OTP; none · gifts · ≥ ₦X · premium · all | photo; gifts + ≥ ₦X |
| CFG-16 | Auto-arrive geofence radius | 30–300 m | 100 m |
| CFG-17 | Late goodwill compensation | off · wallet credit · loyalty points; amount; threshold | off |
| CFG-18 | ETA engine; default speeds; service-time coefficients | heuristic · valhalla; km/h table; learned · override | heuristic; car 18 / bike 25 km/h; learned |
| CFG-19 | History retention; persistence interval | 7–90 days; 10–120 s | 30 days; 30 s |
| CFG-20 | At-risk threshold; premium priority | 0–60 min; on/off | 10 min; on |
| CFG-21 | Tracking link expiry after delivery | 1–168 h | 24 h |
| CFG-22 | Driver data stipend (reporting only) | off · ₦ per active day | off |
| CFG-23 | Partner tracking / webhooks per partner | on/off; event list | off |
| CFG-24 | Planning mode per region and batch | manual · assisted · automated | manual, then assisted after the simulation comparison |
| CFG-25 | Sign-off for automated plans; deadline; fallback if unsigned | required · review window · none; 10–120 min before departure; publish · keep previous · alert only | required; 45 min; keep previous |
| CFG-26 | Planning run time | at batch cut-off · N min before departure | at cut-off |
| CFG-27 | Objective weights | on time · driving time and distance · balance · stability | on time first |
| CFG-28 | Driver zone mappings; max stops and trip duration per vehicle type; vehicle capacity | hard · soft; numbers per vehicle type | soft; from today's averages |
| CFG-29 | Re-routing mode | off · suggest · auto within guardrails | suggest |
| CFG-30 | Re-routing guardrails | freeze 0–60 min; max re-routes per trip per hour 0–6; minimum benefit 0–30 min; cross-driver approval on · off | 15 min; 2; 10 min; on |
| CFG-31 | Driver may re-order own stops | allowed · with a reason · not allowed | with a reason |
| CFG-32 | Route-update acknowledgement timeout | 1–15 min | 5 min |

## Infrastructure
- **Scenario A** (ops server has spare capacity): tracking added to the `ops-prod` compose (capped at 0.5 CPU / 256 MB); `nginx-proxy` labels; ops Redis pub/sub; logs via the existing Promtail.
- **Scenario B** (no spare capacity, the likely outcome): one small instance via the Terraform `ec2` module, either in the ops server's isolated VPC or in the main VPC over the Headscale tailnet. Docker, `nginx-proxy`, `acme-companion`, own Redis and Promtail. Ops events arrive by signed webhook.
- **Choosing:** two-week measurement (CPU p95, free RAM, swap, I/O wait), including Friday 09:00–11:00 and ERPNext jobs (proposal §16.3).
- **Managed in `pricepally-automation`:** instance, security groups, DNS, compose, Promtail config.
- **Not managed there:** app-store releases, WhatsApp/SMS provider settings, Protomaps downloads (scripted in the tracking repo).
- **Never** add tracking hosts to the overnight-shutdown schedule.

## Third-party services and costs
| Service | Used by | Purpose | Plan | Expected monthly cost | Limits and lock-in |
|---|---|---|---|---|---|
| AWS EC2 (small instance, Scenario B) | tracking | Hosting | On-demand or existing m5 Savings Plan | ~$0–25 (1×), ~$100–200 (100×) | Portable Docker images |
| AWS S3 | tracking page | PMTiles and PoD photos | Existing | Negligible | — |
| OpenStreetMap / Protomaps builds | map data | Base map | Free (ODbL) | $0 | Attribution required (BR-10) |
| Valhalla (M5) | route planning, eta | Routing and travel-time matrix | Open source (MIT) | $0 + ~250 MB RAM for Lagos | Region-scoped (§5); no Lagos traffic data, so speeds are learned |
| VROOM (M5) | route planning | Route solver | Open source (BSD-2) | $0 + tens of MB of RAM | Behind `RouteSolver`; Rust `vrp` (Apache-2.0) is the alternative |
| MapLibre GL | tracking page, fleet map | Map rendering | Open source (BSD) | $0 | — |
| WhatsApp / SMS providers (existing) | Medusa notifications | Messages | Existing contracts | Per message; the largest variable cost at scale | Channel matrix (CFG-08) limits spend |
| Firebase Cloud Messaging (existing) | push | Push notifications | Free | $0 | — |
| `react-native-background-geolocation` | drivers app | Background location (only if `expo-location` proves unreliable) | Paid licence for Android release builds | One-off licence | Optional |

## Error handling
- **Stable error codes:** `TOKEN_INVALID`, `TOKEN_EXPIRED`, `RATE_LIMITED`, `NOT_FOUND`, `STALE_LOCATION`, `SETTINGS_INVALID`. Messages are human-readable; no internals are shown to users.
- **Degraded states** (proposal §4.7, §15.3):
  - Stale driver: hide the marker and widen the ETA range.
  - Tracking down: the page shows the last state with "live updates paused".
  - Valhalla down: fall back to the heuristic ETA.
- **Drivers app:** buffers points offline, sends them in batches on reconnect, and sends idempotent sequence numbers.
- **Ops → tracking events:** retried with BullMQ; tracking re-pulls stops every ≤ 60 s, so it self-heals.
- **Notifications:** idempotency key per (order, event, audience); capped per CFG-11.

## Logging and observability
- **Logs:** structured JSON to the existing **Loki** (Promtail auto-discovers containers). Field allow-list; never log tokens, phones, addresses or precise customer coordinates. Request IDs are passed from client to tracking to Medusa.
- **Metrics:** `/metrics` scraped into the existing **Grafana**:
  - ingest rate
  - snapshot latency
  - position age
  - silent drivers
  - event lag
  - ETA error
  - notification failures
- **Alerts:** proposal §6.6.
- **Crash reporting** for the drivers app: device, OS and permission state are recorded in diagnostics.

## Security and privacy
| ID | Threat | Control |
|---|---|---|
| TM-01 | Leaked or forwarded tracking link | Minimal data; position only near the stop; expiry (CFG-21); support revocation |
| TM-02 | Token guessing or enumeration | 128-bit HMAC tokens; no guessable IDs on public routes; rate limits |
| TM-03 | Fleet scraping | Staff-only fleet routes (ops token + role) |
| TM-04 | Driver GPS spoofing | Mock-location flag, speed and teleport checks, delivery-point vs address check, PoD; flag for review |
| TM-05 | Stolen driver token / replayed pings | Short-lived tokens, device binding, timestamp windows, per-trip sequence |
| TM-06 | Abuse of the public API | nginx micro-cache, rate limits, DB-free read path, central `next_poll_s` |
| TM-07 | PII in logs | Allow-listed log fields; redaction tests in CI |
| TM-08 | Insider misuse of location history | On-trip-only collection; 30-day retention; audited, role-gated replay |
| TM-09 | Gift privacy breach | Recipient rules enforced on the server (BR-05) |
| TM-10 | Partner webhook spoofing | HMAC-signed webhooks with replay window |
| TM-11 | Ops-token verification key exposure | Held in the host secret store or env file outside git; rotation procedure; tracking verifies but never issues tokens |

## Performance and capacity
| Dimension | 1× | 10× | 100× |
|---|---|---|---|
| On-trip drivers (peak) | ~40 | ~400 | ~4,000 |
| Driver pings/s | ~8–10 | ~80–100 | ~800–1,000 |
| Snapshot requests/s (after micro-cache) | ~60 | ~600 | ~6,000 |
| History storage (30 days) | < 0.5 GB | ~2–3 GB | ~20–25 GB |
| Route plan per batch (solve time) | ~124 stops, seconds | ~1,200 stops, < 30 s | ~12,000 stops, partitioned, ≤ 2 min |
| Hosting | 1 capped container or small instance | 0–1 small instance | ~3 small instances (Rust); more Node processes if TypeScript |

## Testing and simulation
- **`pp-sim`** (proposal §7):
  - order generator using production-shaped distributions
  - ops stage bots
  - fleet simulator (GPS noise, dropouts)
  - viewers
  - partners mode
  - deterministic seeds; accelerated clock
- **Levels:**
  - L1: laptop, with the `lagos-island-dev` map extract
  - L2: CI smoke run on every PR
  - L3: always-on staging day
  - L4: 10× and 100× load runs before each scale step
- **Contract tests** against `openapi.yaml` for every consumer.
- **Planning scenarios** in `pp-sim`: solver vs zone auto-assignment vs manual plans on production-shaped days (km, on-time, balance), and chaos runs (breakdowns, not available, late additions) for re-routing guardrails.
- **Android device matrix:** the top 5–6 driver phone models, including Tecno, Infinix and itel, for background survival (proposal §8.1).
- **AI-assisted code** passes the same contract and simulation tests. Authentication, signing, privacy rules, RBAC, infrastructure and migrations are human-written or line-by-line reviewed (proposal §14.5).

## Technical decisions
| ID | Decision | Rationale | Status |
|---|---|---|---|
| ADR-001 | Build a homegrown tracking platform, not a SaaS | Fit, cost in USD, strategy (BUSINESS.md) | Proposed |
| ADR-002 | TypeScript first (M1, in the ops repo as a separate process), Rust for the hot path (M2+), same contract | Speed now, efficiency at 100×; reversible per component | Proposed |
| ADR-003 | Adaptive HTTP polling instead of SSE/WebSockets for customers | Meets the 3–6 s target; stateless; works behind `nginx-proxy`; cacheable | Proposed |
| ADR-004 | Reuse ops Redis/Postgres and Medusa notifications; no new message bus | Lean; a bus returns only at EVO-3+ triggers | Proposed |
| ADR-005 | Heuristic ETA first, with detour factors by distance band; use Valhalla route distance for ETAs only if p80 error > 10 min | Measured: one global detour factor fails on short hops (median 1.9, p95 6.3 within a neighbourhood); Valhalla's free-flow times don't capture Lagos traffic, so speeds stay learned ([FINDINGS.md](experiments/valhalla/FINDINGS.md)) | Proposed |
| ADR-006 | Region-scoped PMTiles as static files; no tile server, no paid maps | ₦0 map spend; offline-capable development | Proposed |
| ADR-007 | Stateless HMAC tracking tokens with audience and expiry, plus a revocation marker | No token table; gift and partner audiences | Proposed |
| ADR-008 | Operational policies as bounded, audited settings in `pp-settings` | Ops can tune without releases (CFG-) | Proposed |
| ADR-009 | Hosting Scenario A or B chosen by the two-week measurement | Evidence over guesswork; B is likely | Proposed |
| ADR-010 | Generic `shipment_ref` keys and stop type / direction from day one | Keeps EVO-2/EVO-3 open at no cost | Proposed |
| ADR-011 | Tracking page as a route in the existing Next.js storefront | One customer web codebase; shared auth; existing stack | Proposed |
| ADR-012 | Repository layout: one new `pricepally-tracking` repository (contract, Rust service, `pp-sim`, regions); all other changes in the existing repositories | A monorepo migration isn't justified for one service | Proposed |
| ADR-013 | Infrastructure as code: Terraform in `pricepally-automation`, reusing the `ec2` module | Already used for the ops and Medusa hosts | Proposed |
| ADR-014 | Route solver: VROOM (one stateless container) behind a `RouteSolver` interface, fed a **Valhalla** travel-time matrix; the Rust `vrp` solver is evaluated in a Phase 0 spike | Measured: VROOM solved a 120-stop batch in 10–14 s; with a straight-line matrix it planned worse than today's zone assignment, with Valhalla's matrix it had no late stops ([FINDINGS.md](experiments/valhalla/FINDINGS.md)) | Proposed |
| ADR-015 | Route planning lives in the ops backend; route order is a new `route_sequence` (not `batch_sequence_number`); plans are versioned | Ops stays the authority for assignment (BR-01, BR-11); bag labels don't change | Proposed |
| ADR-016 | Graduated automation: manual → assisted → automated with sign-off, each step a setting gated by simulation and acceptance rate | Builds trust; reversible without a release | Proposed |

## Work breakdown
Ordered infrastructure → contract → servers → clients within each milestone.

| Task | Outcome | Component | Features | Milestone | Depends on |
|---|---|---|---|---|---|
| TASK-001 | OpenAPI contract and generated clients | tracking contracts | all | M0 | — |
| TASK-002 | Tracking settings schemas, defaults and bounds; admin page scaffold | Medusa | FT-022, FT-023 | M0 | — |
| TASK-003 | Region polygons, PMTiles extracts, dev compose | map data | FT-003 | M0 | — |
| TASK-004 | `pp-sim` orders + ops modes; notification sink | pp-sim | FT-027 | M0 | TASK-001 |
| TASK-005 | Ops status publisher (pub/sub + webhook) | ops backend | FT-002 | M1 | TASK-001 |
| TASK-006 | Token signing subscriber; `tracking_url` in templates | Medusa | FT-001 | M1 | TASK-001 |
| TASK-007 | TS tracking process: snapshot (milestones + window), staff API | tracking (TS) | FT-002, FT-016 | M1 | TASK-005 |
| TASK-008 | Tracking page (timeline) | storefront | FT-002, FT-006, FT-030 | M1 | TASK-007 |
| TASK-009 | Support widget | Medusa admin | FT-016, FT-017 | M1 | TASK-007 |
| TASK-010 | Partner `tracking` object | partners gateway | FT-024 | M1 | TASK-007 |
| TASK-011 | Rust ingest, ETA, geofence, snapshot (contract tests pass) | tracking (Rust) | FT-003, FT-004, FT-005, FT-028 | M2 | TASK-007 |
| TASK-012 | Background location, setup checklist, arrival | drivers app | FT-012, FT-013 | M2 (start in M1: store review) | TASK-001 |
| TASK-013 | Live map + ETA on tracking page; gift recipient view | storefront | FT-003, FT-004, FT-011 | M2 | TASK-011 |
| TASK-014 | Fleet map, silent drivers, at-risk | ops web app | FT-019, FT-020 | M2 | TASK-011 |
| TASK-015 | Grafana dashboards and alerts; fleet + viewers sim; 10× run | infra / pp-sim | FT-026, FT-027 | M2 | TASK-011 |
| TASK-016 | PoD photo, not available, reschedule, rating, replay | drivers app / tracking / storefront / admin | FT-007–FT-009, FT-014, FT-015, FT-018 | M3 | TASK-013 |
| TASK-017 | Plan tables and `route-planning` module; publish through ops | ops backend | FT-032, FT-036 | M5 | TASK-005 |
| TASK-018 | Travel-time matrix endpoint | tracking (Rust) | FT-033 | M5 | TASK-011 |
| TASK-019 | VROOM container behind `RouteSolver`; solver spike (ADR-014) | solver / infra | FT-033, FT-034 | M5 | TASK-018 |
| TASK-020 | Planning board: manual mode, locks, compare, sign-off queue | ops web app | FT-032, FT-034, FT-035 | M5 | TASK-017 |
| TASK-021 | Planning settings CFG-24 to CFG-32; permissions | Medusa | FT-043 | M5 | TASK-002 |
| TASK-022 | Ordered route; re-ordering with a reason | drivers app | FT-037 | M5 | TASK-017 |
| TASK-023 | Planning scenarios; plan-vs-actual report | pp-sim / ops web app | FT-042, FT-044 | M5 | TASK-019 |
| TASK-024 | Re-routing: triggers, suggestions, guardrails, acknowledgement, vehicle issue | ops backend / tracking / ops web app / drivers app | FT-038–FT-041 | M6 | TASK-020 |

## Open decisions
| ID | Question | Decided by |
|---|---|---|
| OD-01 | Ops web app: stack and repository (hosts the fleet map) | Tech Lead, Tech Team Lead |
| OD-02 | Drivers app: confirm React Native, release cadence, and whether `expo-location` is enough | Tech Lead, Tech Team Lead |
| OD-03 | Ops Postgres: RDS or a container on the ops server? This decides where history lives in Scenario B | Tech Lead, Tech Team Lead |
| OD-04 | Partners gateway: where is it deployed? (its deployment doc is a TODO) | Tech Lead, Tech Team Lead |
| OD-05 | Rust capacity for M2: available or upskilled in time? If not, TypeScript carries M2 (ADR-002) | Tech Lead, Tech Team Lead |
| OD-07 | Route solver: VROOM or the Rust `vrp` solver? Decide with a spike on production-shaped batches (ADR-014) | Tech Lead, Tech Team Lead |

## Approval
The Tech Lead and Tech Team Lead approve the architecture and ADRs; the Product Lead reviews settings defaults and product-facing trade-offs. Verdicts are recorded in the review tool (index.html) and submitted as pull requests to `bankole-pally/pricepally-logistics-proposal` (`docs/reviews/`; see README.md). After approval, `docs/TECHNICAL.md` is the working copy.

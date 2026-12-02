# Features: Pricepally Logistics (order tracking)

Status: Draft | Owner: Product Lead | Version: 0.1 | Last updated: 2026-12-01
Technical review: Tech Lead, Tech Team Lead | Sponsor: Company Lead
References: PRD.md (requirements FR-), ROADMAP.md (milestones), TECHNICAL.md, ../PRODUCT.md (proposal view), ../pricepally-logistics-proposal.md
<!-- review:ignore-columns Requirements, Milestone, Status -->

## How this file works
This file lists everything Pricepally Logistics tracking lets someone do. It is the working copy of the feature list in the proposal (`../PRODUCT.md`). Once the proposal is approved, this file is the source of truth, and PRD.md, ROADMAP.md and TECHNICAL.md refer back to its IDs. The original template, with its placeholders, is kept in `templates/FEATURES.md`.

1. **Lists first.** Users, actions, resources and surfaces are short lists with stable IDs. Every feature is built from them, so the same thing always has the same name:
   - users become roles and permissions (ops roles, `pp-rbac`)
   - resources become the data model and glossary
   - actions become API operations and audit events
   - surfaces become the apps and repositories that change
2. **A feature is one sentence:** *user* + *action* + *resource*, with a *scope* where it matters, on one or more *surfaces*. Its *outcome* is what the user sees when it worked; it becomes the acceptance criterion.
3. **Journeys** group features in the order a user meets them. Milestones are cut from journeys (ROADMAP.md).
4. **Status** records the decision only: `proposed`, `approved`, `deferred` or `out-of-scope`. Build progress is tracked in GitHub issues, not here.
5. **Effective priority** is the lower of the feature's priority and its surface's priority.
6. **IDs are stable** and match `../PRODUCT.md`: never renumber or reuse them. Mark removed items `out-of-scope` instead of deleting them.
7. **Only humans approve.** The Product Lead approves feature status; the Tech Lead and Tech Team Lead confirm technical feasibility. Agents add new ideas as `proposed` and never change a status.
8. **Operational policies are settings, not features.** Where a feature says "per setting", the setting is listed in TECHNICAL.md (`CFG-`).
9. **Generated columns:** this project has no `check-features` script yet, so the Requirements column, the journeys' Milestone column and the coverage matrix are kept in step by hand. Check them in every review.

## Users
Kinds: `person`, `app` (another program using the product), `agent` (a script or AI agent acting for someone) or `system` (the product itself).

| ID | Name | Kind | Description | Priority |
|---|---|---|---|---|
| U-01 | Customer (buyer) | person | Places the order; wants to know when it arrives and to be ready for it. Includes buyers abroad ordering for delivery in Nigeria | Must |
| U-02 | Gift recipient | person | Receives an order someone else paid for; needs to be available, not to see prices | Must |
| U-03 | Driver | person | Delivers a batch of stops; wants fewer "where are you?" calls and protection in disputes | Must |
| U-04 | Logistics admin | person | Plans and watches each batch; handles exceptions and reassignment (ops role `logistics admin`) | Must |
| U-05 | Customer support | person | Answers "where is my order?" and disputes (ops role `customer experience`) | Must |
| U-06 | Operations floor staff | person | Aggregator, purchasing officer, supervisor, QCI, floor, QCO. Their existing stage updates drive milestones | Should |
| U-07 | Admin | person | Configures tracking policies and rollout in Medusa admin | Must |
| U-08 | Tech team | person | Keeps tracking healthy; runs simulations | Must |
| U-09 | Partner | app | A business ordering through the partners API that needs order status for its own customers | Should |
| U-10 | System | system | tracking-service, Medusa subscribers and ops jobs: calculations, notifications, scheduled work | Must |

## Actions
| ID | Verb | Meaning | Writes data |
|---|---|---|---|
| A-01 | views | Opens or lists something | no |
| A-02 | receives | Gets a message or notification | no |
| A-03 | reports | Sends location fixes from the device | yes |
| A-04 | records | Stores an event (arrival, delivery, PoD, not available) | yes |
| A-05 | edits | Changes an existing record (instructions, pin, settings) | yes |
| A-06 | requests | Asks for a change someone else confirms (e.g. reschedule) | yes |
| A-07 | configures | Changes a bounded, audited setting | yes |
| A-08 | reassigns | Moves a stop to another driver or position (existing ops flow) | yes |
| A-09 | calculates | Derives a value (ETA, state, at-risk) | no |
| A-10 | sends | Dispatches a message or webhook | yes |
| A-11 | replays | Plays back a historical trip (role-gated, audited) | no |
| A-12 | rates | Leaves a rating and comment | yes |
| A-13 | contacts | Calls or messages a person | no |
| A-14 | runs | Executes a tool or scenario | no |
| A-15 | revokes | Invalidates a link or token before it expires | yes |
| A-16 | plans | Builds or changes trips: which driver delivers which stops, in what order | yes |
| A-17 | approves | Signs off a plan or a proposed change | yes |
| A-18 | acknowledges | Confirms having seen a change | yes |

## Resources
Kinds: `stored` (kept in a database) or `derived` (calculated from stored data).

| ID | Name | Kind | Belongs to | Description |
|---|---|---|---|---|
| R-01 | Order | stored | — | Medusa order with delivery date, batch window (A–D), gift data, metadata |
| R-02 | Tracking snapshot | derived | R-01 | What a viewer sees: state, milestones, window, ETA, driver card, position if visible, actions |
| R-03 | Tracking link | derived | R-01 | Stateless signed token (audience buyer, recipient or partner) with expiry; revocable |
| R-04 | Milestone | derived | R-01 | Customer-facing stage built from ops stages and driver actions |
| R-05 | Driver location | stored | R-18 | Latest position (hot) plus downsampled history (30 days) |
| R-06 | ETA | derived | R-18 | Range with confidence for a stop |
| R-07 | Proof of delivery | stored | R-18 | Photo; OTP per setting; recipient name; delivery point |
| R-08 | Delivery instructions and pin | stored | R-01 | Gate, landmark, notes, corrected location |
| R-09 | Notification | stored | R-01 | Message sent through existing channels, with delivery status |
| R-10 | Tracking settings | stored | — | Bounded, audited policies per region, zone, batch or partner (TECHNICAL.md CFG-), including rollout flags |
| R-11 | Stop result | stored | R-18 | Arrival, delivery, first and last ETA, outcome: the basis for SLAs and ETA learning |
| R-12 | Fleet view | derived | — | Drivers, trips and stops per region and batch, with freshness and risk |
| R-13 | Delivery rating | stored | R-01 | Rating and comment on the delivery |
| R-14 | Driver contact | derived | R-18 | The way a customer may reach the assigned driver (call, WhatsApp), per setting |
| R-15 | Health metrics | derived | — | Ingest rate, position age, silent drivers, event lag, ETA error, notification failures (Grafana / Loki) |
| R-16 | Simulation scenario | stored | — | A `pp-sim` scenario: seed, region, volume, fleet behaviour, assertions |
| R-17 | Batch readiness | derived | — | Bags still to be ready before a batch departs, per hub |
| R-18 | Stop | stored | R-01 | One delivery for one order on a driver's trip (ops assignment); its sequence and state |
| R-19 | Route plan | stored | — | Versioned trips for a region, delivery date and batch: drivers, ordered stops, planned arrivals, KPIs, mode, approval |
| R-20 | Re-route suggestion | stored | R-19 | Trigger, proposed changes, ETA and km impact, decision and who decided |
| R-21 | Planning report | derived | R-19 | Plan vs actual: km, on-time, adherence, plans accepted without edits |

## Surfaces
| ID | Name | App or package | Description | Priority |
|---|---|---|---|---|
| S-01 | Tracking page | `pricepally-storefront` → `/track/[token]` | Public, mobile-first, no login | Must |
| S-02 | Customer messages | `pp-2.0` notification modules | WhatsApp, SMS, email, push | Must |
| S-03 | Medusa admin | `pp-2.0` → `src/admin` | Support widget on the order page; tracking settings page | Must |
| S-04 | Ops web app | Operations frontend (repository to confirm, TECHNICAL.md OD-01) | Fleet map, silent drivers, at-risk lists | Must |
| S-05 | Drivers app | Drivers app (React Native, outside this folder) | Location reporting, arrival, PoD, not available | Must |
| S-06 | Partners API | `pricepally-partners` gateway | `tracking` object in order responses; webhooks | Should |
| S-07 | Tracking API | `pricepally-tracking` (tracking-service) | Snapshot, staff and driver endpoints used by the surfaces above | Must |
| S-08 | Tech tooling | Grafana / Loki (existing); `pp-sim` | Dashboards, alerts and simulation runs for the tech team | Must |

## Journeys
| ID | Name | Main user | Goal | Features, in order | Milestone |
|---|---|---|---|---|---|
| J-01 | Follow order progress | U-01 | Know the order is moving and when it will come | FT-001, FT-002, FT-006, FT-030 | M1 |
| J-02 | Meet the driver | U-01 | Be ready when the driver arrives | FT-028, FT-003, FT-004, FT-005, FT-010 | M2 |
| J-03 | After delivery | U-01 | Confirm it arrived and give feedback | FT-008, FT-009 | M3 |
| J-04 | Receive a gift | U-02 | Be available without spoiling the surprise | FT-011 | M2 |
| J-05 | Complete a tracked trip | U-03 | Deliver every stop with minimal friction | FT-012, FT-013, FT-014 | M2 |
| J-06 | Answer "where is my order?" | U-05 | Resolve the contact in under a minute | FT-016, FT-017, FT-031 | M1 |
| J-07 | Keep a batch on time | U-04 | Spot and fix late stops before customers notice | FT-019, FT-020, FT-021, FT-029 | M2 |
| J-08 | Tune tracking policy | U-07 | Change behaviour without a release | FT-022, FT-023 | M1 |
| J-09 | Track partner orders | U-09 | Show the partner's own customers where orders are | FT-024, FT-025 | M1 |
| J-10 | Keep tracking healthy | U-08 | Detect problems before customers do | FT-026, FT-027 | M2 |
| J-11 | Handle a delivery exception | U-01 | Recover when nobody is home or plans change | FT-015, FT-007 | M3 |
| J-12 | Resolve a delivery dispute | U-05 | Settle "never received" with evidence | FT-018 | M3 |
| J-13 | Plan a batch | U-04 | Every stop on the right trip, in a sensible order, before departure | FT-043, FT-033, FT-032, FT-034, FT-035, FT-036 | M5 |
| J-14 | Re-route during the day | U-04 | Recover late or stranded trips before customers notice | FT-038, FT-039, FT-040, FT-041 | M6 |
| J-15 | Follow a planned route | U-03 | Know which stop is next without working it out | FT-037 | M5 |
| J-16 | Improve planning | U-04 | Trust the plans and learn from yesterday | FT-044, FT-042 | M5 |

## Features
| ID | User | Action | Resource | Scope | Surfaces | Outcome | Priority | Depends on | Journey | Requirements | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| FT-001 | U-10 System | A-10 sends | R-03 Tracking link | Buyer on confirmation; recipient per gift policy | S-02 | Customer receives a message with a working link | Must | — | J-01 | FR-001 | proposed |
| FT-002 | U-01 Customer | A-01 views | R-04 Milestone | Own order, incl. pre-dispatch stages and promised window | S-01 | Sees confirmed → preparing → QC → out for delivery → delivered, with times | Must | FT-001 | J-01 | FR-002 | proposed |
| FT-003 | U-01 Customer | A-01 views | R-05 Driver location | Only while their stop is within N stops (per setting) | S-01 | Sees the driver move on a map, refreshed every ~3 s when near | Must | FT-012 | J-02 | FR-003 | proposed |
| FT-004 | U-01 Customer | A-01 views | R-06 ETA | Own stop | S-01 | Sees an arrival range and "stops before you" | Must | FT-028 | J-02 | FR-004 | proposed |
| FT-005 | U-10 System | A-10 sends | R-09 Notification | "Driver nearby", once per order (trigger per setting) | S-02 | Customer is told ~5 min before arrival | Must | FT-028 | J-02 | FR-004 | proposed |
| FT-006 | U-01 Customer | A-05 edits | R-08 Delivery instructions and pin | Own order, before arrival | S-01 | Driver sees the updated note or pin | Should | FT-002 | J-01 | FR-005 | proposed |
| FT-007 | U-01 Customer | A-06 requests | R-01 Order | Reschedule; mode per setting: off, request or self-service via order edit | S-01 | Request is confirmed, or repriced through the existing order edit | Could | FT-002 | J-11 | FR-005 | proposed |
| FT-008 | U-01 Customer | A-01 views | R-07 Proof of delivery | Own order, after delivery | S-01, S-02 | Sees the photo and delivery time; gift buyers get it pushed | Should | FT-014 | J-03 | FR-006 | proposed |
| FT-009 | U-01 Customer | A-12 rates | R-13 Delivery rating | Own delivery | S-01 | Rating stored and visible to support | Should | FT-008 | J-03 | FR-006 | proposed |
| FT-010 | U-01 Customer | A-13 contacts | R-14 Driver contact | Contact mode per setting (call, WhatsApp, both, hidden) | S-01 | Opens a call or WhatsApp to the driver | Should | FT-003 | J-02 | FR-005 | proposed |
| FT-011 | U-02 Recipient | A-01 views | R-02 Tracking snapshot | Recipient audience: alias, no prices, items per setting | S-01, S-02 | Recipient follows the delivery without the buyer's identity or prices | Must | FT-001 | J-04 | FR-007 | proposed |
| FT-012 | U-03 Driver | A-03 reports | R-05 Driver location | Only while on an active trip; interval per setting (3 s when watched) | S-05 | Location reaches the server; the app survives backgrounding | Must | — | J-05 | FR-008 | proposed |
| FT-013 | U-03 Driver | A-04 records | R-04 Milestone | Arrival: automatic by geofence or manual "Arrived" | S-05 | Stop shows "Arrived" with the real time | Must | FT-012 | J-05 | FR-008 | proposed |
| FT-014 | U-03 Driver | A-04 records | R-07 Proof of delivery | Photo; OTP per setting | S-05 | PoD stored and shown to the customer | Should | FT-013 | J-05 | FR-006 | proposed |
| FT-015 | U-03 Driver | A-04 records | R-04 Milestone | Not available; wait timer and re-attempt policy per setting | S-05, S-02 | Customer (and buyer) notified; next step follows policy | Should | FT-013 | J-11 | FR-008 | proposed |
| FT-016 | U-05 Support | A-01 views | R-02 Tracking snapshot | Staff audience; any order; role-gated | S-03 | Sees timeline, live status, driver freshness and messages sent | Must | FT-002 | J-06 | FR-009 | proposed |
| FT-017 | U-05 Support | A-10 sends | R-03 Tracking link | Resend to buyer or recipient | S-03, S-02 | Customer receives the link again | Should | FT-016 | J-06 | FR-009 | proposed |
| FT-018 | U-05 Support | A-11 replays | R-05 Driver location | History; role-gated, audited, ≤ 30 days | S-03 | Sees the trip path, arrival and delivery point vs the address | Should | FT-012 | J-12 | FR-009 | proposed |
| FT-019 | U-04 Logistics admin | A-01 views | R-12 Fleet view | Own region; batch filter | S-04 | Map of drivers and stops with on-time, at-risk and late colours | Must | FT-012 | J-07 | FR-010 | proposed |
| FT-020 | U-04 Logistics admin | A-01 views | R-11 Stop result | Silent-drivers and at-risk lists; own region | S-04 | Sees which drivers lost tracking and which stops will miss the window | Must | FT-019 | J-07 | FR-010 | proposed |
| FT-021 | U-04 Logistics admin | A-08 reassigns | R-18 Stop | Existing ops assignment flow | S-04 | ETAs for both trips recompute; affected customers get one update | Should | FT-019 | J-07 | FR-010 | proposed |
| FT-022 | U-07 Admin | A-07 configures | R-10 Tracking settings | Bounded values; region, zone, batch or partner overrides; scheduled | S-03 | Behaviour changes without a release; change audited | Must | — | J-08 | FR-011 | proposed |
| FT-023 | U-07 Admin | A-07 configures | R-10 Tracking settings | Rollout flags per region and zone: off, milestones, live | S-03 | Tracking turns on per region with no deploy | Must | FT-022 | J-08 | FR-011 | proposed |
| FT-024 | U-09 Partner | A-01 views | R-02 Tracking snapshot | Own orders via the gateway (by id or external reference) | S-06 | Order responses include a `tracking` object and link | Should | FT-002 | J-09 | FR-012 | proposed |
| FT-025 | U-10 System | A-10 sends | R-04 Milestone | Webhooks to partners that opt in; HMAC-signed | S-06 | Partner system receives status changes | Could | FT-024 | J-09 | FR-012 | proposed |
| FT-026 | U-08 Tech team | A-01 views | R-15 Health metrics | Grafana / Loki (existing) | S-08 | Alerts fire on stale drivers, lag and latency | Must | — | J-10 | FR-013 | proposed |
| FT-027 | U-08 Tech team | A-14 runs | R-16 Simulation scenario | Dev and staging only | S-08 | A production-shaped day runs with assertions | Must | — | J-10 | FR-013 | proposed |
| FT-028 | U-10 System | A-09 calculates | R-06 ETA | Heuristic first; learned speeds and service times | S-07 | ETA ranges within target error | Must | FT-012 | J-02 | FR-004 | proposed |
| FT-029 | U-06 Floor staff | A-01 views | R-17 Batch readiness | Own hub | S-04 | Sees how many bags must be ready before batch departure | Could | — | J-07 | FR-010 | proposed |
| FT-030 | U-01 Customer | A-01 views | R-02 Tracking snapshot | Buyer abroad: times in the viewer's timezone plus Lagos time | S-01 | Window and ETA readable from abroad | Should | FT-002 | J-01 | FR-014 | proposed |
| FT-031 | U-05 Support | A-15 revokes | R-03 Tracking link | Any order; role-gated, audited (BR-07) | S-03 | The old link shows "link no longer valid"; a new one can be sent | Should | FT-016 | J-06 | FR-009 | proposed |
| FT-032 | U-04 Logistics admin | A-16 plans | R-19 Route plan | Manual mode: planning board (map + one column per driver); drag stops between drivers and reorder | S-04 | Each trip shows ETAs, km and load, with window, capacity and zone warnings, as stops move | Must | FT-019 | J-13 | FR-016 | proposed |
| FT-033 | U-10 System | A-09 calculates | R-19 Route plan | Assisted and automated modes: solver draft with windows, capacity, zones, priorities and learned service times | S-04 | A draft plan with KPIs against today's zone assignment, and unplaced stops with reasons | Must | FT-028 | J-13 | FR-017 | proposed |
| FT-034 | U-04 Logistics admin | A-05 edits | R-19 Route plan | Lock stops or drivers, re-optimise the rest, compare versions | S-04 | Locked stops never move; the comparison shows km, on-time and balance | Should | FT-033 | J-13 | FR-017 | proposed |
| FT-035 | U-04 Logistics admin | A-17 approves | R-19 Route plan | Sign-off per setting: required, review window or none; deadline and fallback | S-04 | The plan publishes on approval; an unsigned plan follows the fallback; approval is audited | Must | FT-033 | J-13 | FR-018 | proposed |
| FT-036 | U-10 System | A-10 sends | R-19 Route plan | Publish: assignment and route order written through ops; tracking and drivers app updated | S-04, S-05, S-07 | Drivers get their ordered trip; customers' ETAs follow the plan | Must | FT-032 | J-13 | FR-019 | proposed |
| FT-037 | U-03 Driver | A-01 views | R-18 Stop | Ordered trip from the published plan; re-ordering per setting, with a reason | S-05 | The driver sees which stop is next; deviations are recorded | Must | FT-036 | J-15 | FR-019 | proposed |
| FT-038 | U-10 System | A-09 calculates | R-20 Re-route suggestion | Triggers: at risk, silent or stranded driver, not available, late addition, road closure | S-04 | A suggestion with ETA and km impact within 60 s of the trigger | Should | FT-020 | J-14 | FR-020 | proposed |
| FT-039 | U-04 Logistics admin | A-17 approves | R-20 Re-route suggestion | Accept or reject in one click; auto-apply within guardrails per setting | S-04 | An accepted change reaches the driver and ETAs within 60 s; decisions are audited | Should | FT-038 | J-14 | FR-020 | proposed |
| FT-040 | U-03 Driver | A-18 acknowledges | R-19 Route plan | Route update: what changed; ops alerted if not acknowledged in time | S-05 | The driver confirms the change; unacknowledged updates raise an alert | Should | FT-036 | J-14 | FR-020 | proposed |
| FT-041 | U-03 Driver | A-04 records | R-18 Stop | "Vehicle issue" from the trip screen | S-05 | Ops is alerted and a re-route is suggested for the remaining stops | Could | FT-038 | J-14 | FR-020 | proposed |
| FT-042 | U-04 Logistics admin | A-01 views | R-21 Planning report | Per batch and planner: plan vs actual km, on-time, adherence, plans accepted without edits | S-04 | A daily report that shows whether to move to the next planning mode | Should | FT-036 | J-16 | FR-021 | proposed |
| FT-043 | U-07 Admin | A-07 configures | R-10 Tracking settings | Planning mode, sign-off, objective, constraints, re-routing mode and guardrails per region and batch | S-03 | Planning behaviour changes without a release; changes are audited | Must | FT-022 | J-13 | FR-018 | proposed |
| FT-044 | U-08 Tech team | A-14 runs | R-16 Simulation scenario | Planning comparisons (solver vs zone auto-assignment vs manual) and re-routing chaos runs | S-08 | A comparison report before each planning-mode change | Must | FT-027 | J-16 | FR-021 | proposed |

## Coverage matrix
Kept by hand until a generator exists (approved and proposed features only). Each cell lists the actions a user can take on a resource. Resources no user acts on directly (R-11 is written by the system as a side effect) can show empty columns.

<!-- matrix:start -->
| User \ Resource | R-01 Order | R-02 Tracking snapshot | R-03 Tracking link | R-04 Milestone | R-05 Driver location | R-06 ETA | R-07 Proof of delivery | R-08 Delivery instructions and pin | R-09 Notification | R-10 Tracking settings | R-11 Stop result | R-12 Fleet view | R-13 Delivery rating | R-14 Driver contact | R-15 Health metrics | R-16 Simulation scenario | R-17 Batch readiness | R-18 Stop | R-19 Route plan | R-20 Re-route suggestion | R-21 Planning report |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| U-01 Customer (buyer) | requests | views |  | views | views | views | views | edits |  |  |  |  | rates | contacts |  |  |  |  |  |  |  |
| U-02 Gift recipient |  | views |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| U-03 Driver |  |  |  | records | reports |  | records |  |  |  |  |  |  |  |  |  |  | views, records | acknowledges |  |  |
| U-04 Logistics admin |  |  |  |  |  |  |  |  |  |  | views | views |  |  |  |  |  | reassigns | plans, edits, approves | approves | views |
| U-05 Customer support |  | views | sends, revokes |  | replays |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| U-06 Operations floor staff |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  | views |  |  |  |  |
| U-07 Admin |  |  |  |  |  |  |  |  |  | configures |  |  |  |  |  |  |  |  |  |  |  |
| U-08 Tech team |  |  |  |  |  |  |  |  |  |  |  |  |  |  | views | runs |  |  |  |  |  |
| U-09 Partner |  | views |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |  |
| U-10 System |  |  | sends | sends |  | calculates |  |  | sends |  |  |  |  |  |  |  |  |  | calculates, sends | calculates |  |
<!-- matrix:end -->

## Gaps
Questions found while building the lists that the features don't answer yet. Each needs a decision from the Product Lead: add a feature (as `proposed`), or note here that it is intentionally missing.

- **Revoking a link** (BR-07) had no feature. Added as FT-031 (`proposed`).
- **Opting out of tracking messages:** can a customer turn off "nearby" or ETA messages and keep the link? Proposed: per-order mute on the tracking page, as a later feature.
- **Gift orders with no recipient phone:** the recipient gets nothing and the buyer receives all updates. Intentional for the MVP; checkout could require the phone later.
- **Drivers seeing their own history and performance** (on-time rate, distance): not in the MVP. It belongs with driver pay at EVO-1.
- **Editing delivery instructions after "out for delivery":** allowed until arrival (FT-006). Ops to confirm that drivers see late edits in time.
- **Route planning (FT-032 to FT-044):** what happens to a published plan when a driver calls in sick before departure? Proposed: re-plan the batch in the current mode, keeping locked stops.
- **Floor staff (U-06)** have only one Could feature; their stage updates drive milestones through existing ops flows, so no new feature is needed for the MVP.

## Not features
Requirements that are not user + action + resource stay in the PRD: quality targets (NFR-), constraints such as "works on low-end phones" (FR-015), and the business rules (BR-).

## Approval
| Role | Name | Approves | Revision | Date |
|---|---|---|---|---|
| Product | Product Lead | Feature status (`proposed` → `approved` / `deferred` / `out-of-scope`) | — | — |
| Tech leadership | Tech Lead, Tech Team Lead | Technical feasibility of approved features | — | — |
| Sponsor | Company Lead | Scope (with BUSINESS.md DEC-02) | — | — |

# Pricepally Logistics: Product Specification

Status: Draft | Owner: Product Lead | Version: 0.1 | Last updated: 2026-12-01
Technical review: Tech Lead, Tech Team Lead | Sponsor: Company Lead
References: pricepally-logistics-proposal.md (§4.4 milestones, §4.9 settings, §8–§12, §9.6 route planning), BUSINESS.md (OBJ-, DEC-), TECHNICAL.md (API-, CFG-, ADR-)
<!-- review:focus OD-01, OD-02, OD-03, OD-04, OD-05, OD-06, OD-07, OD-08, OD-09 -->
<!-- review:ignore-columns Status -->

## How this file works
This is the product view of the proposal. It follows the structure of the project templates in `docs/` (FEATURES.md, PRD.md, ROADMAP.md), so it can later be split into those files:

1. **Lists first:**
   - users (`U-`)
   - actions (`A-`)
   - resources (`R-`)
   - surfaces (`S-`)
   - journeys (`J-`)
2. **A feature is one sentence:** *user + action + resource*, with a scope where it matters, on one or more surfaces. Its **outcome** is what the user sees when it worked. Features have `FT-` IDs.
3. **Requirements (`FR-`)** group features and carry acceptance criteria. Quality targets are `NFR-`, business rules `BR-`, open decisions `OD-`.
4. **Milestones** are cut from whole journeys (M0–M4), with rough periods, not dates.
5. **Status** is `proposed` for every feature until the Product Lead approves it in a review. IDs are stable; never renumber them.
6. **Operational policies are settings, not code.** Where a behaviour has several valid options, the feature says "per setting" and the setting is listed in TECHNICAL.md (`CFG-`).

## Vision and problem
**Vision:** every Pricepally order can be followed from checkout to doorstep:
- by the customer, the gift recipient and the partner
- with honest ETAs and proof of delivery
- with the same live picture available to support and operations

**Problem** (BUSINESS.md EV-):
- Only 68% of deliveries are recorded within the promised window (Batch B: 43%).
- 42% of orders never get a recorded delivery time.
- Statuses are entered in bulk.
- Customers have no way to see progress between "order placed" and arrival.

## Platforms
| Surface | Ships in MVP | Why |
|---|---|---|
| Storefront tracking page (web, mobile-first) | Yes | Every customer and recipient can open a link. No app install needed |
| WhatsApp / SMS / email / push messages | Yes | Existing Medusa notification modules |
| Medusa admin (support widget, tracking settings) | Yes | Support and admin already work there |
| Ops web app (fleet map) | Yes | Logistics admins already work there |
| Drivers app (React Native) | Yes | The existing app is extended; no second driver app |
| Partners API | Yes (Should) | The gateway already exists; tracking is mostly plumbing |
| Customer mobile app (native) | Deferred | The web page covers it; deep links can be added later |

## Users
| ID | Name | Kind | Description | Priority |
|---|---|---|---|---|
| U-01 | Customer (buyer) | person | Places the order; wants to know when it arrives and to be ready for it. Includes buyers abroad ordering for delivery in Nigeria | Must |
| U-02 | Gift recipient | person | Receives an order someone else paid for; needs to be available, not to see prices | Must |
| U-03 | Driver | person | Delivers a batch of stops; wants fewer "where are you?" calls and protection in disputes | Must |
| U-04 | Logistics admin | person | Plans and watches each batch; handles exceptions and reassignment | Must |
| U-05 | Customer support (customer experience) | person | Answers "where is my order?" and disputes | Must |
| U-06 | Operations floor staff | person | Aggregator, purchasing officer, supervisor, QCI, floor, QCO. Their existing stage updates drive milestones | Should |
| U-07 | Admin | person | Configures tracking policies and rollout | Must |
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
| ID | Name | Kind | Belongs to | Description |
|---|---|---|---|---|
| R-01 | Order | stored | — | Medusa order with delivery date, batch window (A–D), gift data, metadata |
| R-02 | Tracking snapshot | derived | R-01 | What a viewer sees: state, milestones, window, ETA, driver card, position if visible, actions |
| R-03 | Tracking link | derived | R-01 | Stateless signed token (audience buyer, recipient or partner) with expiry; revocable |
| R-04 | Milestone | derived | R-01 | Customer-facing stage built from ops stages and driver actions |
| R-05 | Driver location | stored | R-01 (current stop) | Latest position (hot) plus downsampled history (30 days) |
| R-06 | ETA | derived | R-02 | Range with confidence for a stop |
| R-07 | Proof of delivery | stored | R-01 | Photo; OTP per setting; recipient name; delivery point |
| R-08 | Delivery instructions and pin | stored | R-01 | Gate, landmark, notes, corrected location |
| R-09 | Notification | stored | R-01 | Message sent through existing channels, with delivery status |
| R-10 | Tracking settings | stored | — | Bounded, audited policies per region, zone, batch or partner (TECHNICAL.md CFG-) |
| R-11 | Stop result | stored | R-01 | Arrival, delivery, first and last ETA, outcome: the basis for SLAs and ETA learning |
| R-12 | Fleet view | derived | — | Drivers, trips and stops per region and batch, with freshness and risk |
| R-13 | Delivery rating | stored | R-01 | Rating and comment on the delivery |
| R-14 | Driver contact | derived | R-18 | The way a customer may reach the assigned driver (call, WhatsApp), per setting |
| R-15 | Health metrics | derived | — | Ingest rate, position age, silent drivers, event lag, ETA error, notification failures |
| R-16 | Simulation scenario | stored | — | A `pp-sim` scenario: seed, region, volume, fleet behaviour, assertions |
| R-17 | Batch readiness | derived | — | Bags still to be ready before a batch departs, per hub |
| R-18 | Stop | stored | R-01 | One delivery for one order on a driver's trip (ops assignment); its sequence and state |
| R-19 | Route plan | stored | — | Versioned trips for a region, delivery date and batch: drivers, ordered stops, planned arrivals, KPIs, mode, approval |
| R-20 | Re-route suggestion | stored | R-19 | Trigger, proposed changes, ETA and km impact, decision and who decided |
| R-21 | Planning report | derived | R-19 | Plan vs actual: km, on-time, adherence, plans accepted without edits |

## Surfaces
| ID | Name | App or package | Description | Priority |
|---|---|---|---|---|
| S-01 | Tracking page | pricepally-storefront `/track/[token]` | Public, mobile-first, no login | Must |
| S-02 | Customer messages | pp-2.0 notification modules | WhatsApp, SMS, email, push | Must |
| S-03 | Medusa admin | pp-2.0 `src/admin` | Support widget on the order page; tracking settings page | Must |
| S-04 | Ops web app | operations frontend (repo to confirm) | Fleet map, silent drivers, at-risk lists | Must |
| S-05 | Drivers app | drivers app (React Native) | Location reporting, arrival, PoD, not available | Must |
| S-06 | Partners API | pricepally-partners gateway | `tracking` object in order responses; webhooks | Should |
| S-07 | Tracking API | tracking-service | Snapshot, staff and driver endpoints used by the surfaces above | Must |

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
| FT-002 | U-01 Customer | A-01 views | R-04 Milestones | Own order, incl. pre-dispatch stages and promised window | S-01 | Sees confirmed → preparing → QC → out for delivery → delivered, with times | Must | FT-001 | J-01 | FR-002 | proposed |
| FT-003 | U-01 Customer | A-01 views | R-05 Driver location | Only while their stop is within N stops (per setting) | S-01 | Sees the driver move on a map, refreshed every ~3 s when near | Must | FT-012 | J-02 | FR-003 | proposed |
| FT-004 | U-01 Customer | A-01 views | R-06 ETA | Own stop | S-01 | Sees an arrival range and "stops before you" | Must | FT-028 | J-02 | FR-004 | proposed |
| FT-005 | U-10 System | A-10 sends | R-09 Notification | "Driver nearby", once per order (trigger per setting) | S-02 | Customer is told ~5 min before arrival | Must | FT-028 | J-02 | FR-004 | proposed |
| FT-006 | U-01 Customer | A-05 edits | R-08 Instructions and pin | Own order, before arrival | S-01 | Driver sees the updated note or pin | Should | FT-002 | J-01 | FR-005 | proposed |
| FT-007 | U-01 Customer | A-06 requests | R-01 Order (reschedule) | Mode per setting: off, request or self-service via order edit | S-01 | Request is confirmed, or repriced through the existing order edit | Could | FT-002 | J-11 | FR-005 | proposed |
| FT-008 | U-01 Customer | A-01 views | R-07 Proof of delivery | Own order, after delivery | S-01, S-02 | Sees the photo and delivery time; gift buyers get it pushed | Should | FT-014 | J-03 | FR-006 | proposed |
| FT-009 | U-01 Customer | A-12 rates | R-13 Delivery rating | Own delivery | S-01 | Rating stored and visible to support | Should | FT-008 | J-03 | FR-006 | proposed |
| FT-010 | U-01 Customer | A-13 contacts | R-14 Driver contact | Contact mode per setting (call, WhatsApp, both, hidden) | S-01 | Opens a call or WhatsApp to the driver | Should | FT-003 | J-02 | FR-005 | proposed |
| FT-011 | U-02 Recipient | A-01 views | R-02 Snapshot | Recipient audience: alias, no prices, items per setting | S-01, S-02 | Recipient follows the delivery without the buyer's identity or prices | Must | FT-001 | J-04 | FR-007 | proposed |
| FT-012 | U-03 Driver | A-03 reports | R-05 Driver location | Only while on an active trip; interval per setting (3 s when watched) | S-05 | Location reaches the server; the app survives backgrounding | Must | — | J-05 | FR-008 | proposed |
| FT-013 | U-03 Driver | A-04 records | R-04 Milestone (arrival) | Auto by geofence or manual "Arrived" | S-05 | Stop shows "Arrived" with the real time | Must | FT-012 | J-05 | FR-008 | proposed |
| FT-014 | U-03 Driver | A-04 records | R-07 Proof of delivery | Photo; OTP per setting | S-05 | PoD stored and shown to the customer | Should | FT-013 | J-05 | FR-006 | proposed |
| FT-015 | U-03 Driver | A-04 records | R-04 Milestone (not available) | Wait timer and re-attempt policy per setting | S-05, S-02 | Customer (and buyer) notified; next step follows policy | Should | FT-013 | J-11 | FR-008 | proposed |
| FT-016 | U-05 Support | A-01 views | R-02 Snapshot (staff) | Any order; role-gated | S-03 | Sees timeline, live status, driver freshness and messages sent | Must | FT-002 | J-06 | FR-009 | proposed |
| FT-017 | U-05 Support | A-10 sends | R-03 Tracking link | Resend to buyer or recipient | S-03, S-02 | Customer receives the link again | Should | FT-016 | J-06 | FR-009 | proposed |
| FT-018 | U-05 Support | A-11 replays | R-05 Location history | Role-gated, audited, ≤ 30 days | S-03 | Sees the trip path, arrival and delivery point vs the address | Should | FT-012 | J-12 | FR-009 | proposed |
| FT-019 | U-04 Logistics admin | A-01 views | R-12 Fleet view | Own region; batch filter | S-04 | Map of drivers and stops with on-time, at-risk and late colours | Must | FT-012 | J-07 | FR-010 | proposed |
| FT-020 | U-04 Logistics admin | A-01 views | R-12 Silent-drivers and at-risk lists | Own region | S-04 | Sees which drivers lost tracking and which stops will miss the window | Must | FT-019 | J-07 | FR-010 | proposed |
| FT-021 | U-04 Logistics admin | A-08 reassigns | R-18 Stop | Existing ops assignment flow | S-04 | ETAs for both trips recompute; affected customers get one update | Should | FT-019 | J-07 | FR-010 | proposed |
| FT-022 | U-07 Admin | A-07 configures | R-10 Tracking settings | Bounded values; region, zone, batch or partner overrides; scheduled | S-03 | Behaviour changes without a release; change audited | Must | — | J-08 | FR-011 | proposed |
| FT-023 | U-07 Admin | A-07 configures | R-10 Rollout flags | Per region and zone: off, milestones, live | S-03 | Tracking turns on per region with no deploy | Must | FT-022 | J-08 | FR-011 | proposed |
| FT-024 | U-09 Partner | A-01 views | R-02 Snapshot | Own orders via the gateway (by id or external reference) | S-06 | Order responses include a `tracking` object and link | Should | FT-002 | J-09 | FR-012 | proposed |
| FT-025 | U-10 System | A-10 sends | R-04 Milestone webhooks | Partners that opt in; HMAC-signed | S-06 | Partner system receives status changes | Could | FT-024 | J-09 | FR-012 | proposed |
| FT-026 | U-08 Tech team | A-01 views | R-15 Health metrics | Grafana / Loki (existing) | — | Alerts fire on stale drivers, lag and latency | Must | — | J-10 | FR-013 | proposed |
| FT-027 | U-08 Tech team | A-14 runs | R-16 Simulation scenario | Dev and staging only | — | A production-shaped day runs with assertions | Must | — | J-10 | FR-013 | proposed |
| FT-028 | U-10 System | A-09 calculates | R-06 ETA | Heuristic first; learned speeds and service times | S-07 | ETA ranges within target error | Must | FT-012 | J-02 | FR-004 | proposed |
| FT-029 | U-06 Floor staff | A-01 views | R-17 Batch readiness | Own hub | S-04 | Sees how many bags must be ready before batch departure | Could | — | J-07 | FR-010 | proposed |
| FT-030 | U-01 Customer (buyer abroad) | A-01 views | R-02 Snapshot | Times in the viewer's timezone plus Lagos time | S-01 | Window and ETA readable from abroad | Should | FT-002 | J-01 | FR-014 | proposed |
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

## Requirements
Priority uses MoSCoW. Acceptance criteria are what a tester checks, normally with `pp-sim` scenarios first and then in the pilot.

| ID | Features | Requirement | Acceptance criterion | Priority |
|---|---|---|---|---|
| FR-001 | FT-001, FT-017 | Every eligible order gets a signed tracking link in existing messages | In a simulated day, 100% of placed orders have a link in the confirmation message; links open the right order and audience | Must |
| FR-002 | FT-002 | Milestone timeline including pre-dispatch stages, promised window and exception states | Each ops stage change appears on the page within ≤ 15 s (≤ 3 s when near); the window matches the order's batch | Must |
| FR-003 | FT-003 | Live driver position with the visibility rule | Position shows only within N stops (setting); p95 position age ≤ 6 s when near; never shows other customers' stops | Must |
| FR-004 | FT-004, FT-005, FT-028 | ETA range and "driver nearby" alert | Next-stop ETA p80 error ≤ 10 min in sim and pilot; "nearby" sent once, before arrival, in ≥ 95% of deliveries with location | Must |
| FR-005 | FT-006, FT-007, FT-010 | Customer actions follow configured policies | Each policy option (contact mode, reschedule mode) behaves as configured; a reschedule through order edit reprices correctly | Should |
| FR-006 | FT-008, FT-009, FT-014 | Proof of delivery and rating | PoD captured on ≥ 95% of pilot deliveries (if required by setting); shown to the customer within 1 min | Should |
| FR-007 | FT-011 | Gift recipient experience | Recipient view never shows prices or the buyer's real identity when an alias is set; notifications follow the gift policy | Must |
| FR-008 | FT-012, FT-013, FT-015 | Reliable driver reporting | ≥ 95% of on-trip minutes have fresh location on the supported device list; a silent driver triggers a wake push and an ops alert | Must |
| FR-009 | FT-016, FT-017, FT-018, FT-031 | Support widget | Support sees timeline, live status and messages for any order in one view; can resend and revoke links; replay access is audited | Must |
| FR-010 | FT-019, FT-020, FT-021, FT-029 | Logistics live map and lists | Fleet map refreshes ≤ 10 s; at-risk list flags stops whose ETA passes the window end by more than the threshold | Must |
| FR-011 | FT-022, FT-023 | Configurable settings and rollout | Every setting validates bounds, is audited, takes effect within ≤ 60 s, and can be scheduled | Must |
| FR-012 | FT-024, FT-025 | Partner tracking | Partner order responses include tracking; webhooks are signed and retried | Should |
| FR-013 | FT-026, FT-027 | Health and simulation | Alerts from proposal §6.6 configured; `smoke-dev-region` runs on every PR; 10× scenario passes before rollout | Must |
| FR-014 | FT-030 | Usable from abroad | Times show in the viewer's timezone plus Lagos time | Should |
| FR-015 | — | Works on low-end phones and slow networks | Tracking page usable on 3G; first load < 150 KB before the map; map optional | Must |
| FR-016 | FT-032 | Manual route planning board | Moving a stop updates the affected trips' ETAs, km and load within 2 s; windows, capacity and zones are validated with clear warnings | Must |
| FR-017 | FT-033, FT-034 | Solver-drafted plans | A batch of 300 stops and 40 drivers is drafted in ≤ 30 s; hard constraints always hold; locked stops never move; unplaced stops carry a reason | Must |
| FR-018 | FT-035, FT-043 | Planning modes and sign-off | Each mode and sign-off option behaves as configured; an unsigned plan follows the fallback at the deadline; every approval is audited | Must |
| FR-019 | FT-036, FT-037 | Publish plans through ops | Publishing updates assignment and route order in one transaction; drivers see the ordered trip and customers' ETAs update within 60 s; `batch_sequence_number` labels don't change | Must |
| FR-020 | FT-038, FT-039, FT-040, FT-041 | Live re-routing | Suggestions arrive within 60 s of a trigger with their impact; guardrails (freeze window, cap, minimum benefit, approval) hold in `pp-sim` chaos runs; drivers acknowledge changes | Should |
| FR-021 | FT-042, FT-044 | Planning reports and simulation | Daily plan-vs-actual report per batch; solver, zone and manual plans compared in `pp-sim` before each mode change | Should |

## Business rules and glossary
- BR-01: The **ops backend** is the authority for operational state, **Medusa** for commerce, and **tracking** only for location, ETA, geofence and PoD. No dual writes.
- BR-02: Driver location is collected **only while on an active trip**; raw history is kept for ≤ 30 days (setting, bounded 7–90).
- BR-03: A customer sees the driver's position only when their stop is within N stops (setting); never another customer's stop.
- BR-04: Prices never appear on the tracking page, for any audience.
- BR-05: A gift recipient never sees the buyer's full name, phone or email. The alias is used if set, otherwise the first name.
- BR-06: Rescheduling to another batch can change the batch discount and delivery fee, so it goes through the existing order-edit flow (repricing) or support.
- BR-07: Tracking links expire N hours after delivery (setting) and can be revoked by support.
- BR-08: Messages to recipients are transactional only (no marketing).
- BR-09: Simulated orders, drivers and tokens never exist in production.
- BR-10: Maps show "© OpenStreetMap contributors" (ODbL).
- BR-11: Plans change assignment only through the ops backend (BR-01). Publishing is one transaction. `batch_sequence_number` labels never change once bags are labelled; route order lives in `route_sequence`.
- BR-12: A stop the driver has arrived at, or the driver's next stop inside the freeze window, is never moved automatically.
- BR-13: Every plan version, approval and re-route decision is audited: who, mode, before and after.
- BR-14: Automated planning never publishes a plan that breaks a hard constraint. Stops it can't place go to a person, with the reason.
- **Batch:** a delivery window (A–D) with capacity, cut-off and discount, stored on each order.
- **Milestone:** a customer-facing stage built from ops stages and driver actions (proposal §4.4).
- **Stop / trip:** one delivery for one order / a driver's ordered stops for one batch.
- **Snapshot:** the small JSON a viewer polls (TECHNICAL.md API-001).
- **PoD:** proof of delivery (photo, optional OTP, recipient name, delivery point).
- **Route plan (R-19):** a versioned set of trips for a region, delivery date and batch; draft → pending sign-off → published → superseded.
- **Planning mode:** manual, assisted (solver draft, person edits and publishes) or automated (system publishes, sign-off per setting).
- **Re-route:** a change to a published plan during the day: re-ordering a trip or moving stops between drivers.

## Non-functional requirements
- NFR-001: Customer position age p95 ≤ 6 s when the driver is approaching; ≤ 20 s otherwise.
- NFR-002: Snapshot API p99 < 50 ms server-side; no database on the read path.
- NFR-003: Tracking page < 150 KB before the map; WCAG AA contrast; status as text, not just colour.
- NFR-004: Graceful degradation: if tracking is down, ops, Medusa and the drivers app are unaffected, and the page shows the last state with "live updates paused".
- NFR-005: Capacity: 10× on 1–2 small hosts; 100× on ~3 small instances (TECHNICAL.md).
- NFR-006: Privacy: NDPA-aligned retention; no PII in logs; audited access to history.
- NFR-007: Driver app data use ~5–10 MB per 8-hour shift; battery-conscious sampling.
- NFR-008: Localisable strings (English at launch).
- NFR-009: Plan generation ≤ 30 s for a batch of 300 stops and 40 drivers; ≤ 2 min per batch at 100× (partitioned by sub-region and zone).
- NFR-010: Re-route suggestions ≤ 60 s after a trigger; route updates reach the driver ≤ 30 s after approval.

## Out of scope / stretch
- Zone polygons, international carrier tracking, delivery-as-a-service: these return on the triggers in proposal §17.4. (Route planning and re-routing are in scope: M5–M6, proposal §9.6.)
- Masked phone numbers (paid). Contact mode is configurable instead.
- A native customer app.

## Milestones
Cut from whole journeys. Periods are rough and AI-accelerated (proposal §14.5), not target dates.

| Milestone | Outcome | Journeys | Exit criteria | Rough period |
|---|---|---|---|---|
| M0 - Foundation | Contracts, settings schema, map tiles, simulator skeleton, hosting measurement | — | M0 checklist done; the ops-server measurement has started | ~1 wk |
| M1 - Customers follow progress | Links in messages; timeline page; support widget; settings; partner tracking in API | J-01, J-06, J-08, J-09 | Synthetic day correct end to end; internal staff pilot in production | ~2 wks (cum. ~3) |
| M2 - Live tracking pilot | Live map, ETA, nearby; drivers report; fleet map; gifts; health | J-02, J-04, J-05, J-07, J-10 | NFR-001 and FR-004 met in sim; 10× scenario passes; 5-driver pilot in one Lagos zone | ~3 wks (cum. ~6) |
| M3 - Hardening and Lagos rollout | PoD, ratings, exceptions, disputes | J-03, J-11, J-12 | All Lagos drivers live; OBJ- tracking dashboards in place | ~2 wks (cum. ~8) |
| M4 - Regions and later | FCT, Port Harcourt, Ibadan; deferred items | — | Per-region flags; region map data built | after Lagos is stable |
| M5 - Route planning | Logistics admins plan batches manually, with a solver draft, or automatically with sign-off; drivers follow an ordered route | J-13, J-15, J-16 | Solver plans beat zone auto-assignment in `pp-sim`; a shadow week with planners; assisted mode live in Lagos | ~3 wks (cum. ~11; the manual board can start alongside M3) |
| M6 - Live re-routing | The system suggests or applies re-routes within guardrails during the day | J-14 | Suggestions within 60 s in chaos runs; guardrails hold; pilot in one Lagos zone | ~2–3 wks (cum. ~14) |

### M0 checklist
- [ ] OpenAPI contract for the snapshot, staff, driver and config endpoints committed; typed clients generated for storefront, admin, ops app, drivers app and gateway.
- [ ] Tracking settings schemas (CFG-) with defaults and bounds; Medusa admin settings page scaffold.
- [ ] Region polygons and PMTiles extracts uploaded; dev region (`lagos-island-dev`) runs locally.
- [ ] `pp-sim` places and advances orders on dev; notification sink configured.
- [ ] Ops-server measurement running (BUSINESS.md DEC-03); baseline tagging for support contacts agreed (DEC-04).
- [ ] Drivers-app release plan, including store review time, and driver consent text drafted.

## Open decisions
| ID | Question | Options / default | Decided by |
|---|---|---|---|
| OD-01 | Pin-drop at checkout in the storefront: in scope for M3? | Recommended. It strongly improves ETA and "nearby" accuracy | Product Lead |
| OD-02 | Review the defaults of the configurable policies (TECHNICAL.md CFG-) | Defaults proposed. Change later in admin | Product Lead, with Operations |
| OD-03 | Offer a driver data stipend? | Off by default (setting); amount configurable | Company Lead, on the Product Lead's recommendation |
| OD-04 | Why are statuses recorded in bulk today: app limitation (connectivity, UX) or habit? | Shapes the M2 driver UX | Product Lead, with Operations |
| OD-05 | Will masked phone numbers ever be required? | Contact mode setting covers M1–M3 | Product Lead |
| OD-06 | Languages beyond English: which first, and when? | Strings are externalised from M1 | Product Lead |
| OD-07 | Who plans each batch today, how long it takes, and do drivers choose their own stop order? | Baseline for OBJ-08 and OBJ-10 (BUSINESS.md) | Product Lead, with Operations |
| OD-08 | Are vehicle types, capacities and driver shifts recorded anywhere? | Otherwise they start as settings per vehicle type | Product Lead, with Operations |
| OD-09 | How should far-Island stops make Batch A from Ketu? | Earlier Island departures, Island-first planning rules, Island windows (settings), or an Island cross-dock | Product Lead, with Operations |

## Approval
The Product Lead approves feature status and requirements; the Tech Lead and Tech Team Lead confirm feasibility; the Company Lead endorses the scope (BUSINESS.md DEC-02). Verdicts are recorded in the review tool (index.html) and submitted as pull requests to `bankole-pally/pricepally-logistics-proposal` (`docs/reviews/`; see README.md). After approval, the working copies in `docs/` (FEATURES.md, PRD.md, ROADMAP.md) become the source of truth.

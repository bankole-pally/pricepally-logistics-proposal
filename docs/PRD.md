# Product Requirements Document: Pricepally Logistics (order tracking)

Status: Draft | Owner: Product Lead | Version: 0.1 | Last updated: 2026-12-01
Technical review: Tech Lead, Tech Team Lead | Sponsor: Company Lead
References: FEATURES.md (users U-, resources R-, surfaces S-, journeys J-, features FT-), ../BUSINESS.md (OBJ-, DEC-), ../PRODUCT.md (proposal view)

FEATURES.md feeds this document. When features are approved or changed there, the requirements below are updated to match, and each requirement lists the features it covers. The original template is kept in `templates/PRD.md`.

## Vision and problem
**Vision:** every Pricepally order can be followed from checkout to doorstep:
- by the customer, the gift recipient and the partner
- with honest ETAs and proof of delivery
- with the same live picture available to support and operations

**Problem.** Production data from the last 90 days (aggregates only; ../BUSINESS.md EV-):
- Only **68%** of deliveries are recorded within the promised window. Batch B manages **43%**.
- **42%** of orders never get a recorded delivery time.
- "Shipped" and "delivered" are usually logged about 3 minutes apart: statuses are entered in bulk, after the fact.
- Customers can't see anything between "order placed" and the doorbell, on a mostly next-day order (median 21 hours).

**Intended outcome.** Customers serve themselves through a tracking link. Operations keep batch promises because they see late stops before customers do. Delivery data becomes accurate enough to run on, and later to sell as Pricepally Logistics.

**Why it matters.** Lagos customers already get live tracking from ride-hailing and food apps; a grocery basket with a half-day window is where "where is my order?" anxiety is highest. Owning the platform also starts the path to Pricepally Logistics (../BUSINESS.md EVO-).

## Users
The user list (U-) lives in FEATURES.md. What each needs most:

- **Customers (U-01)** need to know their order is moving and when the driver will arrive, without calling anyone. Buyers abroad (diaspora) need times they can read in their own timezone.
- **Gift recipients (U-02)** need to be available at the door, without seeing prices or the buyer's details.
- **Drivers (U-03)** need location reporting that doesn't drain their phone or data, one-tap arrival and delivery, and evidence in disputes.
- **Logistics admins (U-04)** need a live fleet map, early warning of stops that will miss the window, and help planning and re-routing each batch: manual, assisted or automated with sign-off.
- **Customer support (U-05)** need the whole story of an order on one screen, to answer "where is my order?" in under a minute.
- **Operations floor staff (U-06)** keep updating stages as today; those updates become customer milestones.
- **Admins (U-07)** need to change tracking policies and roll out by region without a release.
- **Tech team (U-08)** need health alerts and a simulator, because dev has no real orders or deliveries.
- **Partners (U-09)** need tracking data in the API responses they already call.

## Platforms
The surfaces (S-) are listed in FEATURES.md.

| Platform | Ships in MVP | Why |
|---|---|---|
| Web tracking page (mobile-first, in the existing storefront) | Yes | Every customer and recipient can open a link; no app install |
| WhatsApp / SMS / email / push | Yes | Existing Medusa notification modules |
| Internal admin (Medusa admin) | Yes | Support and admins already work there |
| Internal operations tool (ops web app) | Yes | Logistics admins already work there |
| Android / iOS drivers app | Yes | The existing app is extended; no second driver app |
| API for third parties (partners gateway) | Yes (Should) | The gateway already exists |
| Native customer app | Deferred | The web page covers it; deep links later |
| Desktop apps | Not planned | No user needs them |

## Objectives and success criteria
Baselines come from production (../BUSINESS.md EV-) or are measured in M0 (DEC-04). Targets apply after the Lagos-wide rollout (M3).

- OBJ-001: **Keep delivery promises.** On time by window end from 68% (B 43%) to **≥ 85%** overall, no batch below 75%. Measured from `stop_result`.
- OBJ-002: **Capture delivery events in real time.** From 58% with a recorded delivery time to **≥ 98%** of stops with real arrival and delivery times.
- OBJ-003: **Customers serve themselves.** Tracking link opened on **≥ 60%** of orders.
- OBJ-004: **Fewer "where is my order?" contacts:** **−50%** against the M0 baseline from tagged support channels.
- OBJ-005: **Fewer failed first attempts:** **−30%** against the M0 baseline from the ops driver audit.
- OBJ-006: **Trustworthy ETAs.** Next-stop ETA error p80 **≤ 10 min**.
- OBJ-007: **Hear from customers about delivery.** Rating response from 25% to **≥ 30%**, average from 4.4 to **≥ 4.5**.
- OBJ-008: **Plan routes in minutes.** Planner time per batch **−70%** against the M0 baseline.
- OBJ-009: **Drive less per delivery.** Distance per drop **−15%** against zone auto-assignment.
- OBJ-010: **Drivers follow the plan.** **≥ 85%** of stops delivered in the planned order.

## MVP scope and functional requirements
Priority uses MoSCoW. IDs are stable; mark removed requirements as deprecated. Acceptance criteria are checked with `pp-sim` scenarios first, then in the pilot.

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

## Out of scope / stretch
- Zone polygons: return when service areas need real geometry (EVO-1–2). Route planning and re-routing are in scope (FR-016 to FR-021, M5–M6).
- International carrier tracking: only if cross-border shipping is confirmed (../BUSINESS.md OD-02).
- Delivery-as-a-service for partners and farmers (EVO-3+), after legal review (OD-03).
- Masked phone numbers (paid). Contact mode is a setting instead.
- A native customer app.
- Driver performance and pay views (EVO-1).

## Business rules and glossary
- BR-01: The **ops backend** is the authority for operational state, **Medusa** for commerce, and **tracking** only for location, ETA, geofence and PoD. No dual writes.
- BR-02: Driver location is collected **only while on an active trip**; raw history is kept for ≤ 30 days (setting, bounded 7–90).
- BR-03: A customer sees the driver's position only when their stop is within N stops (setting); never another customer's stop.
- BR-04: Prices never appear on the tracking page, for any audience.
- BR-05: A gift recipient never sees the buyer's full name, phone or email. The alias is used if set, otherwise the first name.
- BR-06: Rescheduling to another batch can change the batch discount and delivery fee, so it goes through the existing order-edit flow (repricing) or support.
- BR-07: Tracking links expire N hours after delivery (setting) and can be revoked by support (FT-031).
- BR-08: Messages to recipients are transactional only (no marketing).
- BR-09: Simulated orders, drivers and tokens never exist in production.
- BR-10: Maps show "© OpenStreetMap contributors" (ODbL).
- BR-11: Plans change assignment only through the ops backend (BR-01). Publishing is one transaction. `batch_sequence_number` labels never change once bags are labelled; route order lives in `route_sequence`.
- BR-12: A stop the driver has arrived at, or the driver's next stop inside the freeze window, is never moved automatically.
- BR-13: Every plan version, approval and re-route decision is audited: who, mode, before and after.
- BR-14: Automated planning never publishes a plan that breaks a hard constraint. Stops it can't place go to a person, with the reason.
- **Order (R-01):** a Medusa order with a delivery date and batch.
- **Batch:** a delivery window (A–D) with capacity, cut-off and discount, stored on each order.
- **Stop (R-18) / trip:** one delivery for one order / a driver's ordered stops for one batch.
- **Milestone (R-04):** a customer-facing stage built from ops stages and driver actions.
- **Tracking link (R-03):** a signed, expiring, revocable token with an audience (buyer, recipient, partner).
- **Snapshot (R-02):** the small JSON a viewer polls.
- **ETA (R-06):** an arrival range with confidence, not a single time.
- **PoD (R-07):** proof of delivery (photo, optional OTP, recipient name, delivery point).
- **Stop result (R-11):** the record of what actually happened at a stop; the basis for SLAs and ETA learning.
- **Route plan (R-19):** a versioned set of trips for a region, delivery date and batch; draft → pending sign-off → published → superseded.
- **Planning mode:** manual, assisted (solver draft, person edits and publishes) or automated (system publishes, sign-off per setting).
- **Re-route:** a change to a published plan during the day: re-ordering a trip or moving stops between drivers.

## Non-functional requirements
- NFR-001: Customer position age p95 ≤ 6 s when the driver is approaching; ≤ 20 s otherwise. Measured by tracking-service metrics.
- NFR-002: Snapshot API p99 < 50 ms server-side; no database on the read path.
- NFR-003: Tracking page < 150 KB before the map; WCAG AA contrast; status as text, not just colour.
- NFR-004: Graceful degradation: if tracking is down, ops, Medusa and the drivers app are unaffected, and the page shows the last state with "live updates paused".
- NFR-005: Capacity: 10× today's volume on 1–2 small hosts; 100× on ~3 small instances (TECHNICAL.md).
- NFR-006: Privacy: NDPA-aligned retention; no PII in logs; audited access to history.
- NFR-007: Driver app data use ~5–10 MB per 8-hour shift; battery-conscious sampling.
- NFR-008: Localisable strings (English at launch).
- NFR-009: Plan generation ≤ 30 s for a batch of 300 stops and 40 drivers; ≤ 2 min per batch at 100× (partitioned by sub-region and zone).
- NFR-010: Re-route suggestions ≤ 60 s after a trigger; route updates reach the driver ≤ 30 s after approval.

## Constraints and risks
- **Budget:** self-hosted; no paid map APIs; new infrastructure ~$0–25/month at today's volume (../BUSINESS.md).
- **Time:** rough, AI-accelerated period of ~3 weeks to milestone tracking, ~8 weeks to the Lagos rollout, ~11 weeks to route planning and ~14 weeks to live re-routing. These are not target dates.
- **Dependencies:** drivers-app store release and driver training (start in M1); ops web app repository (TECHNICAL.md OD-01); partners API merge (M1 doesn't need it).
- **Legal:** NDPA 2023 for driver location and recipient data; NIPOST courier licensing only matters for third-party delivery (EVO-3+).
- **Top risks** (full register in ../BUSINESS.md RISK-): background location killed on low-end Android phones; driver adoption; statuses still recorded in bulk; poor address accuracy.

## Open decisions
| ID | Question | Decided by | Needed before |
|---|---|---|---|
| OD-01 | Pin-drop at checkout in the storefront: in scope for M3? Recommended | Product Lead | M2 planning |
| OD-02 | Review the proposed defaults of the configurable policies (TECHNICAL.md CFG-) | Product Lead, with Operations | M1 rollout (changeable later) |
| OD-03 | Offer a driver data stipend? Off by default; amount configurable | Company Lead, on the Product Lead's recommendation | M2 pilot |
| OD-04 | Why are statuses recorded in bulk today: app limitation or habit? | Product Lead, with Operations | M2 driver UX |
| OD-05 | Will masked phone numbers ever be required? | Product Lead | Not blocking (setting covers M1–M3) |
| OD-06 | Languages beyond English: which first, and when? | Product Lead | Not blocking (strings externalised from M1) |
| OD-07 | Who plans each batch today, how long it takes, and do drivers choose their own stop order? | Product Lead, with Operations | M5 planning |
| OD-08 | Are vehicle types, capacities and driver shifts recorded anywhere? Otherwise they start as settings | Product Lead, with Operations | M5 planning |
| OD-09 | How should far-Island stops (over 2 hours by road from Ketu) make Batch A: earlier departures, Island-first rules, Island windows or a cross-dock? | Product Lead, with Operations | M5 planning |

## Approval
| Role | Name | Approves | Revision | Date |
|---|---|---|---|---|
| Product | Product Lead | Requirements and acceptance criteria | — | — |
| Tech leadership | Tech Lead, Tech Team Lead | Feasibility and NFR targets | — | — |
| Sponsor | Company Lead | Objectives and scope | — | — |

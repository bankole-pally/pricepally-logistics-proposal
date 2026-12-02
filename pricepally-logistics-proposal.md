# PricePally Logistics — Order Tracking Ecosystem

**Status:** Proposal / RFC (draft, v3, lean)
**Date:** 2026-12-01
**Sponsor:** Company Lead · **Product:** Product Lead · **Technical:** Tech Lead, Tech Team Lead
**Companion documents:** BUSINESS.md (decisions for the sponsor), PRODUCT.md (for Product), TECHNICAL.md (for the tech leads); working specs in `docs/`
**How to review:** read and review in the review tool (`index.html`, published with GitHub Pages) and submit each review as a pull request to `bankole-pally/pricepally-logistics-proposal` (README.md).

**Scope.** An evolving ecosystem for tracking orders. It covers:
- customer tracking
- driver location
- ETA
- the support and operations views around them

It is built **on top of the existing Medusa 2 (`pp-2.0`) and NestJS operations backend (`pricepally-operations-backend`) infrastructure**, with the fewest possible new components.

**Design principles:**
1. **Reuse before adding.** If Medusa, the ops backend, the storefront, the ops web app or the drivers app can do a delivery-related job, they do it.
2. **Only what tracking strictly needs is new.** Everything else is listed as *optional / later*, with the trigger that would justify it.
3. **"Real-time" means seconds, not milliseconds.** The targets are a **~3 s refresh for a customer whose driver is approaching** and **5–6 s driver location updates**. Polling, caching and demand-driven sampling meet these targets at a fraction of the cost of a push/streaming stack.
4. **Self-hosted, low cost.** No paid map APIs.
5. **TypeScript first, then Rust. Rust is recommended for the tracking hot path.** Everything inside existing repos stays in their current stack (NestJS, Next.js, React Native). The single new service starts as TypeScript where that is fastest to ship, and the live-location hot path is built in **Rust** for growth and performance (§4.6).

---

## Executive summary

**Problem.** Pricepally customers cannot see where their order is between "order placed" and the doorbell. Production data shows why that matters:
- **Only 68% of deliveries are recorded as arriving by the end of the promised window. Batch B (midday) manages 43%** (§3.5).
- **Delivery events are not captured in real time.** Only 58% of orders have a recorded delivery time, and "shipped" and "delivered" are usually logged minutes apart, in bulk.

So customers, support and management are all working without visibility.

**Proposal.** Build **Pricepally Logistics tracking**, a lean, self-hosted tracking ecosystem on top of the existing Medusa and operations backends:
- a customer tracking link and page: milestones, promised window, live driver map, ETA, "driver nearby" alerts and proof of delivery
- a support view and an operations live map
- driver location reporting in the existing drivers app
- **route planning** for logistics admins, manual, assisted or automated with optional sign-off, and **live re-routing** during the day (§9.6)

There is **one new service**, ₦0 map-API spend, and **no new infrastructure up to ~10× today's volume**.

**Why build rather than buy (§1).**
- **Time:** a SaaS saves at most a few weeks on a generic map. Pricepally's own release (milestones) can be live in **~3 weeks with AI-accelerated development**.
- **Cost:** SaaS costs **~$340–3,400/month today** and grows in USD with every task or driver. This build runs on **~$0–50/month**.
- **Fit:** Pricepally's pipeline, batches, gifting, partners and drivers app don't fit generic tools.
- **Strategy:** owning the platform is the foundation for **Pricepally Logistics** (§17): first-mile pickups from farmers, and tracking and delivery for partners.

**Rough development period (§14.5, AI-accelerated):**

| Release | Live after |
|---|---|
| Milestone tracking | **~3 weeks** |
| Live tracking pilot | **~6 weeks** |
| Lagos-wide hardened release | **~8 weeks** |
| Route planning (manual, assisted, automated with sign-off) | **~11 weeks** |
| Live re-routing | **~14 weeks** |
| Other regions | rolled out by feature flag |

**Success measures (§1.6):**
- on-time within the window ≥ 85% (from 68%)
- real-time delivery events ≥ 98% (from 58%)
- tracking link opened on ≥ 60% of orders
- "where is my order?" contacts −50%
- ETA p80 error ≤ 10 minutes
- once route planning is live: distance per drop −15% and planner time per batch −70%

**Decisions requested (§1.8):**
- approve the build route and the Phase 0–2 scope
- pick the hosting scenario after a two-week measurement
- confirm the driver data/consent policy
- provide access to support-channel data for the baseline
- approve route planning and re-routing (§9.6) and its graduated rollout: manual → assisted → automated with sign-off

**Operational policy choices are not hard-coded.** Gift notifications, rescheduling rules, driver contact, proof-of-delivery requirements, refresh rates and the like are **admin-configurable settings** (§4.9), so operations can tune them without code changes.

---

## 0. TL;DR

- **Build, don't buy (§1).**
  - **Time to MVP:** homegrown live tracking takes ~8–10 weeks conventionally, or **~6 weeks AI-accelerated** (§14.5), against ~6–9 weeks for a SaaS integration (most of which is non-code work that AI can't speed up much). The homegrown **milestone-only release is live in ~3 weeks** (AI-accelerated).
  - **Cost:** SaaS costs ~$340–3,400/month today and grows in USD per task or driver (~$3k–34k/month at 10×). The homegrown version runs on ~$0–50/month of infrastructure.
  - **Fit:** Pricepally's pre-dispatch pipeline, batches, existing dispatch and drivers app, gifting, partners and WhatsApp-first messaging don't fit a generic SaaS.
  - **Strategy:** a rented platform can't become Pricepally Logistics.
- **The delivery status data already exists.** The ops backend runs the full pipeline (`procurement → QCI → floor → QCO → logistics → driver`). It also handles driver assignment by zone, batch and sequence, and the driver accept/enroute/deliver audit. **Missing pieces:**
  - live driver location
  - an ETA
  - a customer-facing tracking view
- **Current volume is small** (§3.5). It averages ~103 orders/day, with ≤243 deliveries per delivery date and 38 drivers. **100×** is about 24k deliveries/day.
- **Lean target stack**:

  | | Component | Status |
  |---|---|---|
  | **New (essential)** | **tracking-service**: driver location ingest, latest-position cache, ETA, "driver nearby" detection, public tracking snapshot endpoint | **1 deployable.** Phase 1 in **TypeScript** (inside the ops backend repo, run as its own process). From Phase 2 the hot path is in **Rust (recommended)** (§4.6) |
  | **New (essential, files only)** | **Region-scoped map tiles** (PMTiles), served as static files from existing nginx / S3 | No server |
  | **New (Phase 4)** | **Routing engine** (Valhalla, one container, region-scoped) | Provides the travel-time matrix for route planning (§9.6): measured locally, a solver needs it. Also used for ETAs only if the heuristic misses its target |
  | **New (Phase 4)** | **Route solver** (VROOM, one stateless container) called by a new `route-planning` module in the ops backend | Manual planning needs no solver; assisted and automated planning and re-routing use it (§9.6) |
  | **Reused** | Ops backend (milestones, assignment, proof of delivery, auth), ops Postgres + Redis, Medusa (notifications, tracking-link signing, Nominatim reverse-geocode), storefront (tracking page), ops web app (live map), Medusa admin (support widget), drivers app | Existing |
- **No new message bus, database server, cache server, standalone console or observability stack.**
- **Route planning and re-routing (§9.6).** Logistics admins plan each batch manually on a planning board, with a solver's draft (assisted), or automatically with optional sign-off; during the day the system suggests or applies re-routes within guardrails. The mode is an admin setting per region and batch. It lives in the ops backend, which stays the authority for assignment.
- **Customer updates use adaptive HTTP polling** of a ~300-byte JSON snapshot: 3 s when the driver is near, 15 s while out for delivery, 60 s before dispatch, paused when the tab is hidden. It's stateless, cacheable and fits the existing `nginx-proxy`. **The driver sends location every 5 s**, or **every 3 s only while their next customer is actually watching** (demand-driven).
- **Estimated footprint:**
  - **1×–10×:** one extra container (~50–150 MB RAM) on existing infrastructure, plus Valhalla (<1 GB) when added.
  - **100×:** 2 small instances for tracking and 1 for routing.
- **Product features are covered without new components** (§10–§12):
  - **International:** regions exist but have had **zero orders**, and the RedStar/RTG carriers are stubs. Carrier-milestone tracking is designed (an adapter plus one table) but deferred until cross-border shipping launches. Diaspora buyers ordering for local delivery are supported now.
  - **Gifts:** separate buyer and recipient links, a surprise option, sender alias, and proof of delivery pushed to the buyer.
  - **Bundles, promotions, premium, carry-to-floor, extra services, order edits:** these adjust what the page shows or the ETA inputs, and reuse existing flows.
- **Evolution path (§17):** order tracking → owning the full last mile → first-mile pickups from **farmers** and vendors → **tracking and delivery-as-a-service for partners** (building on the in-progress Partners API) → Pricepally Logistics as a product. A few cheap design choices now (generic shipment references, stop types, public-ready API, carrier abstraction) keep that path open without adding components today.
- **Reuse confirmed across the org's repos:** the existing Grafana + Loki + Promtail (observability), the Headscale tailnet (private links), Terraform and compose in `pricepally-automation` (infrastructure), and the **partners gateway** (`pricepally-partners`). Partner order tracking is mostly gateway plumbing, so it can ship alongside customer tracking (§15.1, §17).
- **Hosting depends on headroom on the shared ops/ERPNext server** (an m5.large shared with ERPNext; §16):
  - **Scenario A (spare capacity):** tracking runs as a resource-capped container on that box, at ~$0 extra.
  - **Scenario B (no spare capacity):** tracking runs on one small dedicated ARM instance (~$12–25/month on-demand) in the same VPC, with its own small Redis. Ops pushes status changes to it via a signed webhook.

---

## 1. The case for building: homegrown vs third-party SaaS

**Recommendation: build the homegrown platform** described in this proposal, rather than integrating a delivery-management SaaS such as Onfleet, Tookan, Track-POD or Shipday.

A SaaS gets a generic driver-on-a-map view live slightly faster. But Pricepally's delivery operation is not generic, and the costs and the long-term direction both favour owning it.

### 1.1 Development time to MVP

**MVP definition** (used for both options): customers get a tracking link with milestones and a promised window, plus a live driver map with ETA and a "driver nearby" alert once out for delivery. It is piloted with real drivers in one Lagos zone.

| Work item | Homegrown (this proposal) | SaaS integration |
|---|---|---|
| Vendor evaluation, contract, payment setup (USD) | — | 1–2 wks |
| Contracts / OpenAPI, region map tiles, sim skeleton | 1–2 wks (Phase 0) | — |
| Sync orders to the tracking system | Not needed: reads existing ops / Medusa data | **2–3 wks:** create, update and cancel a SaaS "task" per order (address, window, batch, recipient), plus re-sync on order edits and carry-overs |
| Status sync back into Pricepally systems | Not needed: ops stays the source | **1–2 wks:** SaaS webhooks → ops lifecycle / Medusa. Conflicts must be resolved, because ops is the authority for driver status |
| Driver app | **Add location reporting** to the existing app (1–2 wks, within Phase 2) | **2–4 wks:** either migrate drivers to the vendor's app (losing the existing ops flows: combine lists, QCO handover, audit) or run **two driver apps** |
| Customer tracking page | Storefront page (2–3 wks, Phases 1–2) | Vendor page (config only), **vendor-branded** unless on a white-label tier |
| Pre-dispatch milestones (sourcing → packing → QC) | Included (ops stages, Phase 1) | Not supported: SaaS tracking starts at task dispatch. Custom extra work (1–2 wks) or dropped |
| Notifications | Existing Medusa WhatsApp/SMS/push modules | Vendor SMS (billed separately, priced for international routes) or custom bridging (1 wk) |
| Support view | Medusa admin widget (1 wk) | Vendor dashboard (separate login) or embed (1 wk) |
| Pilot | 1–2 wks | 1–2 wks |
| **Calendar time to MVP** | **~8–10 weeks** (Phases 0–2; a milestone-only MVP is live in **~3–5 weeks**) | **~6–9 weeks**, *excluding* pre-dispatch milestones, gifts and partners |
| **Effort** | ~25–35 person-weeks (team in §14.1) | ~15–22 person-weeks, **plus** ongoing subscription |
| **Parity with this proposal's MVP** (pre-dispatch stages, gift links, own notifications, partner tracking) | Included | +4–8 weeks of custom work around the vendor, often fighting its data model |
| **With AI-accelerated development** (§14.5) | **~6 weeks** to live-tracking MVP, **~3 weeks** to milestone MVP | ~5–8 weeks: vendor procurement, contracts, driver migration and retraining are not code, so they don't compress much |

**Takeaway:**
- SaaS saves about **2–4 calendar weeks** on a *generic* live map, and nothing once Pricepally-specific needs are included.
- The homegrown route's **milestone-only release (~3–5 weeks) ships customer value sooner** than any SaaS live map, because it needs no driver-app or vendor changes.

**Route planning and re-routing (§9.6).** Most delivery SaaS tools include route optimisation, which narrows the gap on that feature. Homegrown, it adds **~5–6 weeks** (AI-accelerated) after the Lagos rollout: a planning board, a self-hosted VROOM solver and live re-routing. That is still less than the SaaS integration and parity work above, and it plans what a generic tool can't: Pricepally's batches A–D, the existing zone assignments, carry-to-floor service times, gift and premium priority, and sign-off rules owned by operations. SaaS route optimisation is also billed per task or route (e.g. Tookan ~$0.12 per task extra, §1.2).

### 1.2 Running cost: subscriptions vs self-hosted

Delivery volume is from §3.5: about 3,200 deliveries/month and 38 drivers today.

| Option (published / reported pricing, Nov 2026) | 1× (~3.2k deliveries/mo, 38 drivers) | 10× (~32k/mo, ~380 drivers) | 100× (~320k/mo, ~3.8k drivers) |
|---|---|---|---|
| **Onfleet** (task tiers: Launch $619/2.5k, Scale $1,349/5k, Enterprise from $3,099/10k+) | **~$1,349/mo** | Enterprise, custom: likely **$6k–10k+/mo** | Custom: **tens of thousands $/mo** |
| **Tookan** (task tiers up to ~$499/5k tasks; route optimisation ~$0.12/task extra) | ~$500–900/mo | Custom tier | Custom tier |
| **Track-POD** (per driver: ~$49–89/driver/mo) | ~$1.9k–3.4k/mo | ~$19k–34k/mo | ~$190k+/mo |
| **Shipday** (Professional $49 + $0.10/order; Business AI $399/location flat) | ~$340/mo | ~$3.2k/mo (or $399/location flat, a restaurant-oriented product) | ~$32k/mo (or flat per location) |
| SMS / voice through the vendor | extra | extra | extra |
| **Homegrown (this proposal)** | **~$0–25/mo** infra (§16) | **~$25–50/mo** | **~$100–200/mo** (§6.3) |

**Notes:**
- Prices are indicative, gathered from vendor pages and third-party listings, which disagree in places. Confirm with vendors before using them in budgets.
- Notification costs (WhatsApp/SMS) apply in both options and are not included.
- **Every SaaS cost here is in USD and scales per task or per driver.** That exposes Pricepally to **naira exchange-rate movements** and foreign-card payment limits. The homegrown cost is a small, fixed infrastructure line.

**Break-even.** Say the homegrown MVP needs ~10–15 more person-weeks than a SaaS integration. At an *illustrative* fully loaded cost of $1,000 per person-week (substitute the real figure), that is ~$10k–15k up front. At today's volume, that is repaid in **~4–30 months** depending on the vendor. **At 10× it's repaid in weeks.** After that, every month is a saving.

### 1.3 Why Pricepally's system is a poor fit for a generic SaaS

| Pricepally reality | Typical delivery SaaS | Homegrown fit |
|---|---|---|
| A **multi-stage ops pipeline** before dispatch (procurement → QCI → floor → QCO) that customers care about ("being packed") | Tracking starts when a task is dispatched | Native: milestones come straight from ops stages (§4.4) |
| **Delivery batches A–D with capacity, batch discounts and premium schedules** in Medusa | Generic time windows. Capacity and pricing would be duplicated or ignored | Reads `pp_delivery_date` / batch directly. Reschedules go through the existing order-edit pricing (§12) |
| **Existing dispatch:** combine lists, zone-priority auto-assignment, QCO handover, driver audit, and an **existing drivers app** | Wants to own dispatch and the driver app | Extends what exists. One driver app. Ops stays the authority (§4.2) |
| **Gifting** with buyer and recipient views, sender alias, surprise mode (§11) | One recipient notification per task | Two audiences by design |
| **Partners API** (HMAC gateway, `external_reference`) and partner tracking (§17) | White-label and API at higher tiers, plus a second integration | Same snapshot exposed through the existing gateway |
| **WhatsApp-first notifications** through existing modules | SMS-centric, billed per message, often US-priced | Reuses Medusa notification modules and preferences |
| **Nigerian addresses** (landmarks, estates, pin-drops) | The same geocoding problem, and learned delivery points stay in the vendor's database | Learned delivery points are **Pricepally's data** (§4.3) |
| **Region-scoped, self-hosted maps** at ₦0 per request | Vendor's map provider, cost bundled into the price | PMTiles + optional Valhalla (§5) |
| **Simulation** of production-shaped days for development and testing (§7) | Limited sandboxes | Full simulation of every layer |
| **Customer and driver location data** | Processed and stored by a foreign vendor. Adds a processor to NDPA records and data-transfer terms | Stays in Pricepally's own infrastructure and processing chain |

### 1.4 Strategic reasons: the ecosystem, not just an app

- **Pricepally Logistics (§17) can't be built on a rented platform.** Reselling delivery to partners and farmers on a per-task SaaS licence stacks vendor fees under every job sold, and the vendor owns the operational data and the driver experience. Owning the platform makes the logistics business possible.
- **The data compounds.** Learned delivery points, zone and hour speed profiles, service times per floor and weight, and on-time history all improve ETAs and dispatch every month. With SaaS, that learning stays with the vendor.
- **No lock-in.** Switching SaaS later means re-integrating and retraining drivers. The homegrown contracts (§14.2) are open and versioned, and components can be swapped (TS → Rust, heuristic → Valhalla) without touching consumers.
- **Low build risk.** The design is deliberately lean (one new service, no new infrastructure up to ~10×, §4.1), uses the team's existing stack first (§4.6), and is delivered in phases, with a customer-visible release in ~3–5 weeks.

### 1.5 When SaaS would be the better choice (for balance)

- **No engineering capacity** for ~2–3 months, and live tracking is needed urgently.
- A **simple, standard fleet** with no pre-dispatch pipeline, no gifting or partner requirements, and no ambition to offer logistics as a service.
- **Short-term or seasonal operations** where a monthly subscription is cheaper than building.

None of these describes Pricepally today.

**Interim hybrid?** Using a SaaS as a stop-gap and building later is **not recommended**. It means two driver apps or a forced migration, duplicate dispatch data, and throw-away integration work. The milestone-only homegrown release (~3–5 weeks) is the better stop-gap.

### 1.6 Success measures and benefits

**Success measures.** Baselines are measured from production where possible (§3.5). Targets are proposals, and are configurable as SLA definitions (§4.9).

| Measure | Baseline (today) | Target (after Lagos-wide rollout) | Source after launch |
|---|---|---|---|
| Delivered by end of promised window | **68%** overall (A 80% · B **43%** · C 62% · D 78%), as recorded | **≥ 85%** overall, no batch < 75% | `stop_result` |
| Delivery events captured in real time | delivered time recorded on **58%** of orders; shipped → delivered median **3 min** (bulk updates) | **≥ 98%** of stops with a real arrival and delivery time | `stop_result`, ops audit |
| Tracking link opened | — | **≥ 60%** of orders | tracking-service metrics |
| "Where is my order?" contacts | **Not in the databases** (contact forms: 33 in 90 days, only 5 delivery-related; most contacts likely via WhatsApp or phone) | **−50%** against the Phase 0 baseline | support channel tags |
| Failed first attempts ("customer not available") | Not measured (ops data not analysed) | **−30%** | ops driver audit |
| ETA accuracy (next stop) | No ETA today | **p80 error ≤ 10 min** | `stop_result` |
| Delivery rating response / score | Post-order feedback: 81 submitted vs 243 skipped (**25%** response), average **4.4** | ≥ 30% response, ≥ 4.5 average | tracking page rating |
| Driver location coverage while on trip | — | ≥ 95% of on-trip minutes with fresh location | tracking-service metrics |
| Planner time per batch | Not measured (Phase 0 baseline) | **−70%** | route-planning audit |
| Distance per drop | Not measured (no routes today) | **−15%** against zone auto-assignment | `pp-sim`, then planned vs actual km |
| Plans accepted without edits | — | **≥ 80%** before Automated mode is switched on | route-planning audit |
| Stops delivered in the planned order | — | **≥ 85%** | `stop_result` vs `route_plan_stop` |

**Benefits model.** Fill these with the Phase 0 baselines:
- **Support time saved** = "where is my order?" contacts avoided × minutes per contact × support cost per minute.
- **Failed deliveries avoided** = reduction in failed first attempts × (re-delivery driver time + fuel + spoilage of perishables + refunds or credits).
- **Retention** = the repeat-order rate of customers with on-time, tracked deliveries compared with late ones. This is measurable once `stop_result` exists.
- **Batch B recovery:** lifting B from 43% to ≥ 75% on-time removes the most frequent broken promise. B carries ~21% of orders.
- **Operational insight:** cost per drop, drops per driver-hour and fleet utilisation. These don't exist today, and they are the basis of the logistics business (§17.6).
- **Avoided SaaS spend:** §1.2.
- **Route planning:** km saved × cost per km (fuel, maintenance), plus driver hours and planner hours saved per batch. Fewer late stops feed the on-time and retention benefits above.

**Customer expectation.** Lagos customers already get live tracking from ride-hailing and food-delivery apps. For a grocery service with 46-item baskets and half-day windows, "where is my order?" is the most common anxiety. Tracking turns it into a self-service answer.

### 1.7 Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Background location killed on low-end Android phones (Tecno / Infinix / itel battery managers) | High | High | Foreground service, per-make setup guide, server-side heartbeat and alerts, milestone-only fallback (§8.1) |
| Drivers don't adopt it (switch off location, privacy worries, data cost) | Medium | High | On-trip-only collection, consent, configurable data stipend, training, visible benefit (fewer calls) (§8.2) |
| Ops statuses keep being recorded in bulk, so milestones are late or wrong | **High** (seen in the data) | High | Driver-app actions drive the statuses; at-risk alerts; adherence report per driver and batch (§9.4) |
| Poor address accuracy hurts ETA and "nearby" alerts | High | Medium | Pin-drop at checkout, learned delivery points, ranges instead of exact minutes (configurable) |
| ETA inaccuracy erodes trust | Medium | Medium | Show window or ETA ranges, confidence banding, heuristic then Valhalla (§4.5) |
| Not enough room on the ops box | Medium | Medium | Two hosting scenarios with a measurement gate (§16) |
| Rust skills not available in time | Medium | Low | TypeScript first; Rust only for the hot path; same contract (§4.6) |
| Privacy incident (token leak, location exposure) | Low | High | Threat model and controls (§13.1); minimal data on the page; audit |
| Notification fatigue or WhatsApp cost growth | Medium | Medium | Per-milestone channel matrix, message caps, push first (§4.9) |
| Scope creep into a full logistics suite | Medium | Medium | Lean scope with triggers (§4.1, §17.4), MVP table (§9.1) |
| Dependency delays (drivers-app releases, partners API merge) | Medium | Medium | Phase 1 needs neither; feature flags per region and per partner |
| OSM map gaps in estates | Medium | Low | Learned delivery points; contribute fixes back to OSM |
| Bad delivery locations produce bad routes | High | Medium | Pin-drop, learned delivery points; the solver lists stops it can't place with the reason instead of guessing (§9.6). In a local test, 4% of synthetic points landed on unconnected or gated roads ([experiments/valhalla/FINDINGS.md](experiments/valhalla/FINDINGS.md)) |
| Planners or drivers don't trust automated plans | Medium | High | Graduated rollout (manual → assisted → automated with sign-off), KPIs shown against today's assignment, locks, adherence reports (§9.6) |
| Re-routing churn confuses drivers | Medium | Medium | Freeze window, cap on re-routes per hour, minimum benefit, driver acknowledgement, cross-driver moves need approval (§9.6) |

### 1.8 Decisions requested

1. **Approve the build route** (homegrown, §1) and **Phase 0–2 scope** (§9.1). *Build route: Company Lead, on the tech leads' recommendation. Scope: Product Lead.*
2. **Hosting:** run the two-week ops-box measurement and choose Scenario A or B (§16.3). *Tech Lead, Tech Team Lead.*
3. **Driver policy:** approve on-trip-only location collection, the driver consent text, and whether to offer a **data stipend**. The amount is configurable (§8.2, §4.9). *Policy: Product Lead. Stipend budget: Company Lead.*
4. **Baseline access:** give read-only access to the support channels (WhatsApp Business / phone / CRM tags) and the ops database, to establish the "where is my order?" and failed-attempt baselines in Phase 0. *Access: Company Lead. Baseline: Product Lead.*
5. **Defaults for the configurable policies** (§4.9). Every option ships with a sensible default and can be changed in admin later, so this only needs a quick review, not a blocking decision. *Product Lead.*
6. **Route planning and re-routing** (§9.6): approve the scope (Phases 4–5) and the graduated rollout, manual → assisted → automated with sign-off. *Scope: Product Lead, endorsed by the Company Lead. Solver choice: Tech Lead, Tech Team Lead.*

---

## 2. Housekeeping done before analysis

| Repo | Production branch | Action |
|---|---|---|
| `pp-2.0` (Medusa 2.13) | `main` (deployed by `.github/workflows/production-deploy.yml`) | Fetched. Already current with `origin/main`. **Note:** the working tree has uncommitted local changes (order-edit stock-location work + `.tmp.md` docs). I left them untouched. |
| `pricepally-operations-backend` (NestJS 10) | `prod-2` | Fetched and fast-forwarded by 15 commits to `1fff555`. Clean tree. |

**Production data (§3.5):**
- Measured with aggregate-only, read-only queries against the Medusa production database (TLS verified).
- No customer-level data was read or exported.
- The ops backend's database was not queried.

---

## 3. What exists today

### 3.1 `pp-2.0` — Medusa 2 commerce backend (reusable for tracking)

| Capability | Where | Reuse for tracking |
|---|---|---|
| Delivery date, batch (A–D), delivery label, geo zone per order | `pp-order` module (`pp_order`), `pp-delivery-date` | Promised delivery window shown before dispatch |
| Driver profile + vehicle (type, colour, plate), zone links | `pp-driver` (`driver_detail`, `driver_geo_zone`) | Driver card on the tracking page |
| Notifications: WhatsApp, SMS, email (SES), push (FCM/APNs/web-push), in-app | `pp-*-notification` modules, `pp-device-token` | **All customer messages**: tracking link, "driver nearby", delays |
| Order milestone subscribers | `order-dispatch-whatsapp`, `order-processing-whatsapp`, `order-notification`, `engage-order-delivered` | Add the tracking link to existing messages |
| Reverse geocoding | `geography` module → **Nominatim** | Already OSM-based. No new geocoder needed |
| Admin UI extensions | `src/admin` (Medusa admin widgets) | Support widget: tracking timeline + live position on the order page |
| RBAC, feature flags, audit log | `pp-rbac`, `pp-feature-flag`, `pp-audit-log` | Permissions and staged rollout |
| Infra | Postgres (RDS), Redis (ElastiCache) event bus/cache/locks. Server **auto-scaling group (m5.xlarge, scheduled scaling) + one worker instance** (subscribers and jobs) behind a **WAF-fronted ALB**, us-east-1. AMI/Packer pipeline, Terraform in `pricepally-automation` | Unchanged. New subscribers run on the worker |

### 3.2 `pricepally-operations-backend` — NestJS (the natural home for delivery logic)

| Capability | Where | Reuse for tracking |
|---|---|---|
| Ops stages + order status | `OperationStage`, `OrderStatus` (`to sort → floor sorted → to check → qco checked → driver accepted → driver enroute → driver delivered`, `driver rejected`, `customer not available`) | **Customer milestones** (§4.4) |
| Driver assignment and sequencing | `combine_orders_list` (`driver_user_id`, `batch`, `batch_sequence_number`, `priority`, `area_id`, `sub_region`, `is_gift`, `qco_photo`) + `autoAssignOrdersToDrivers` | **The trip and stop list**: which orders a driver carries, and in what order |
| Driver actions + audit | accept / enroute / deliver / not available (`EDriverAuditStatus`) | Milestone triggers and timeline |
| Lifecycle engine → Medusa | `OrderLifecycleService` (BullMQ, idempotent) | Keeps Medusa fulfilment state in sync. Unchanged |
| Auth for staff + drivers | Medusa login → ops token (`OpsTokenService`) | **Driver auth for location pings.** No new login |
| Realtime to staff | Socket.IO gateway (per-user rooms) | Live-map updates for the ops web app (optional; polling also works) |
| Infra | Postgres, **own Redis**, BullMQ. Docker on the **`erpnext-dev` EC2 box (m5.large, 2 vCPU / 8 GB, isolated VPC)**, shared with the ERPNext stack, behind `nginx-proxy` + `acme-companion`. Compose files in `pricepally-automation` | **Scenario A host** for tracking-service (§16) |

### 3.3 Existing clients
- **Storefront (Next.js 15)**: host for the customer tracking page.
- **Ops web app** (used by floor, QCO and logistics admin; e.g. the Operations Insight page): host for the live map and dispatch views.
- **Drivers app** (outside this folder; presumed React Native): needs location reporting and, optionally, proof-of-delivery photo capture.
- **Partners gateway** (`pricepally-partners`, NestJS): the public partner API. It handles HMAC-signed requests, idempotency keys and per-partner rate limits, and forwards to Medusa `/partner/*`. Partners already have `GET /orders/:id` and `GET /orders?external_reference=` (status, payment and fulfilment status), and partner orders carry `partner_id` + `external_reference`. **Who gets notified about partner orders is still undecided** (its checkout doc, decision 9). The tracking link answers that (§15.1, §17.1).

### 3.3a Existing platform infrastructure to reuse (`pricepally-automation`)
- **Observability:** shared **Grafana + Loki**, with **Promtail** on the ops box auto-discovering *every* Docker container (`docker_sd_configs`). A tracking container there ships logs with **zero extra config**. Medusa instances ship logs the same way. node-exporter metrics feed Grafana.
- **Alerting pattern:** the Medusa queue watchdog (Lambda + state table + notifier). Reuse Grafana alerting or this pattern for tracking-freshness alerts.
- **Private networking:** a **Headscale (WireGuard) tailnet** with a subnet router. It is the existing way to link hosts across the isolated ops VPC and the main VPC privately.
- **Infrastructure as code:** Terraform modules (`ec2`, identity-center SSM access) plus the per-app compose files. Tracking infrastructure goes here too.
- **Cost controls:** an overnight-shutdown schedule exists for data-warehouse/reporting resources and an Odoo daytime schedule. **The ops/ERPNext box is not on it, and tracking hosts must never be added**, since deliveries and tracking run from early morning (Batch A) into the evening.

### 3.4 Gaps (the only things this project must add)
1. Driver location (ingest + latest position + short history).
2. ETA per stop.
3. Customer tracking page + tracking link.
4. "Driver nearby" detection.
5. Unified per-order view for support (composed from existing data).
6. Dev/staging activity to build against (simulation, §7).
7. Route planning and re-routing: today stops are assigned by zone and drivers choose their own order (§9.6).

### 3.5 Current production volumes (measured 2026-12-01)

The source is Medusa production. Orders run from **2026-07-04** (the Medusa 2 cutover) to today: **13,978 orders**. Unless stated otherwise, figures are for the last 90 days and exclude cancelled orders.

| Metric | Value |
|---|---|
| Orders per month (Aug–Nov 2026) | 3,057 · 3,220 · 3,357 · 3,099 (cancellation rate ~2%) |
| Orders per day | **avg 103**, median 102, p95 169, **max 205** |
| Orders in the busiest single hour | **20** |
| Busiest weekday | **Friday** (~1.5× Sunday) |
| Intraday order curve (Africa/Lagos) | Peaks 09:00–11:00 and 15:00–16:00; lowest 02:00–05:00 |
| Region mix | **Lagos 89%** · FCT 8.4% · Port Harcourt 1.6% · Ibadan 1.4% |
| Line items per order | avg 45.9, p95 114 |
| Deliveries per delivery date | avg 118, p95 203, **max 243** |
| Deliveries in one date + batch slot | **max 124** |
| Batch mix | A 48% · B 21% · D 18% · C 13% |
| Drivers | **38** (capacity field defaults to 100 for all, so it's not a real value) |
| Zones with assigned drivers | 61 |

**Caveat:** there are only ~5 months of data, so seasonal peaks (December, festive periods) are not captured. Capacity planning applies a **3× spike factor** on top of the measured peaks.

**Feature usage relevant to tracking** (last 90 days, non-cancelled orders; detail in §10–§12):

| Feature | Usage |
|---|---|
| International regions (CA, Europe, UK, US): orders | **0** ever (all-time: LG 12,313 · FC 1,248 · PH 218 · IB 204) |
| Fulfilment provider used | **100% own fleet** (`pp-fulfillment`). RedStar and RTG are registered but unused |
| Gift orders (`pp_gift_data.is_gift`) | 17 (0.2%): all digital notes, 16 with a sender alias |
| Digital gift cards issued | 313 |
| Orders with promotions / adjustments | ~1,450 (15%). Batch-discount metadata on every order |
| Orders with extra services (e.g. cleaning, cutting) | ~5,980 (~64%) |
| Premium delivery | 151 (1.6%) |
| Carry-to-floor (floor > 0) | ~180 (1.9%), up to floor 11 |
| Orders containing bundles | 11 (158 bundle line items) |
| Donations | 0 |

**Delivery performance and support baseline** (last 90 days, from Medusa fulfilment timestamps and feedback tables; aggregates only):

| Metric | Value | Note |
|---|---|---|
| Orders with fulfilments | 8,519 | — |
| …with a recorded **delivered** time | 4,979 (**58%**) | The rest are never marked delivered in Medusa |
| …with a recorded **shipped** time | 2,051 (**24%**) | — |
| Shipped → delivered, recorded | median **3 min**, p90 119 min | Statuses are recorded in bulk, **not as events happen** |
| Order placed → delivered, recorded | median **21.3 h** | Mostly next-day delivery |
| Delivered by end of promised window (recorded) | **68.3%** overall; within 1 h after: 79.1% | Recorded times may lag reality, so treat as indicative |
| …by batch | A **79.5%** · B **42.9%** · C **62.0%** · D **77.7%** | Batch B (12:00–15/16:00) is the weakest |
| Recorded on a later day than the delivery date | 5.3% | Late recording or late delivery. The data can't tell which |
| Delivered-time distribution (Lagos) | Peaks 09:00–11:00 and 14:00–16:00; ~8% recorded after 18:00 | Matches batch windows A and C/D |
| Contact-form submissions | 33 (5 delivery-related) | Main support channels are not in these databases |
| Post-order feedback | 81 submitted (average **4.4**), 243 skipped; 6 comments mention delivery or timing | — |
| Batch window configuration (on each order) | e.g. A "Early Delivery" 06:30/08:00–12:00, B 12:00–15/16:00, C 13:00–16:00, D "Same Day" 14:00–18:00, with capacity, edit cut-off and discount per window | Used directly for the promised window |
| Same customer, several orders on the same delivery date | Rare (3 cases) | Stop de-duplication is low priority |

---

## 4. Lean architecture

```mermaid
flowchart LR
  subgraph Existing["Existing (reused)"]
    M[Medusa 2<br/>notifications · token signing · admin widget]
    O[Ops backend<br/>milestones · assignment · PoD · auth]
    OR[(Ops Redis)]
    OP[(Ops Postgres<br/>+ tracking schema)]
    SF[Storefront Next.js<br/>/track/:token page]
    OW[Ops web app<br/>live map]
    DA[Drivers app]
    S3[(Existing S3 / nginx<br/>PMTiles files · PoD photos)]
  end

  subgraph New["New (minimal)"]
    T["tracking-service<br/>TS (Phase 1) → Rust (Phase 2+)"]
    V[Valhalla<br/>deferred, 1 container]
  end

  DA -- "location every 5 s (3 s on demand)" --> T
  DA -- "accept/enroute/deliver, PoD (existing flow)" --> O
  O -- "status change → Redis pub/sub" --> OR --> T
  T -- "active trips (cached)" --> O
  T <--> OR
  T -- "downsampled history" --> OP
  T -. "route/ETA (when added)" .-> V
  T -- "nearby / delayed → notify" --> M
  SF -- "poll snapshot 3–60 s" --> T
  OW -- "poll fleet snapshot 5 s" --> T
  SF & OW -- tiles --> S3
```

### 4.1 Component inventory

| Component | Essential? | Choice | Existing-stack alternative / note |
|---|---|---|---|
| **tracking-service** | **Yes** | **TypeScript first:** NestJS module in the ops backend repo, run as a **separate process/container** (`main.tracking.ts`) so it never competes with ops GraphQL for the event loop. Reuses ops auth, entities and config | **Then Rust (recommended):** axum, tokio, `fred`/redis, sqlx, `geo`. Single static binary (~15 MB image, ~50–150 MB RAM). Takes over location ingest, ETA and snapshot serving from Phase 2 (§4.6) |
| **Tracking page** | **Yes** | **Route in the existing Next.js storefront** (`/track/[token]`) with `maplibre-gl` | A standalone Vue page only if a release cycle separate from the storefront is wanted (TBD) |
| **Map tiles** | **Yes** (for the live map) | **Protomaps PMTiles**, region-scoped (§5), served as **static files** from existing S3 or nginx (HTTP range requests) | No tile server. Never use `tile.openstreetmap.org` in production (usage policy) |
| **Storage** | **Yes** | **Ops Redis** (hot state) + **ops Postgres** (`tracking` schema, downsampled history) | — |
| **Notifications** | **Yes** | **Existing Medusa modules** | — |
| **Driver auth** | **Yes** | **Existing ops token** | — |
| **Routing engine** | Phase 4 (route planning) | **Valhalla**, 1 container, region-scoped (measured for Lagos: 54 MB of tiles, ~235 MB RAM), auto + motorcycle | Needed for the route-planning matrix: a solver fed straight-line estimates planned worse than today's zone assignment ([experiments/valhalla/FINDINGS.md](experiments/valhalla/FINDINGS.md)). ETAs stay heuristic (§4.5) |
| **Route solver** | Phase 4 | **VROOM**, 1 stateless container, behind a `RouteSolver` interface; called by the ops backend's `route-planning` module | Rust `vrp` solver evaluated in the Phase 0 spike. Manual planning works without it (§9.6) |
| **Geocoding** | No (exists) | Existing `geography` → Nominatim | Self-host Nominatim only if public-instance limits are hit (reverse geocode volume is low) |

**Removed from v2 (not essential to tracking):**

| Component | Why it's out | When to reconsider |
|---|---|---|
| NATS message bus | Replaced by ops Redis pub/sub + HTTP calls | Many consumers need replayable streams |
| Separate logistics-api | Its work belongs to the ops backend and Medusa | — |
| Separate Postgres / TimescaleDB / PostGIS | Use ops Postgres with native daily partitions; distance checks are done in app code | Zone polygons needed → enable the PostGIS extension on ops Postgres |
| Separate Valkey | Use ops Redis | — |
| ~~VROOM route optimisation~~ | **Moved into scope:** route planning and re-routing are part of this proposal (Phases 4–5, §9.6) | — |
| Self-hosted Nominatim / Photon | Existing geocoding is sufficient | Public limits hit |
| Separate object storage | Reuse the existing S3 (as for `qco_photo`) | — |
| Standalone Vue console | Use the ops web app + Medusa admin widget | — |
| New observability stack | **Reuse the existing Grafana + Loki + Promtail** (§3.3a). tracking-service exposes `/health` + `/metrics` for the existing Grafana | — |
| k3s | Docker Compose is enough up to 100× (§6) | Multi-node HA requirement |

### 4.2 How the pieces talk (no new infrastructure)

| Flow | Mechanism |
|---|---|
| Driver → location | `POST /v1/driver/locations` to tracking-service, authenticated with the **ops token** |
| Driver actions (accept, enroute, deliver, not available, PoD photo) | **Unchanged**, via the ops backend. The PoD photo uses the same upload path as `qco_photo` |
| Ops status change → tracking | Ops backend publishes a small message from the code paths that already write driver audit and stage changes: **ops Redis pub/sub** in Scenario A, or a **signed webhook** in Scenario B (§16). tracking-service updates its cached snapshot |
| Which orders a driver is carrying, and in what order | tracking-service fetches the driver's assigned `combine_orders_list` (existing query `getDriverCombineOrdersListAssigned`) on the first ping of a trip and on each status message. It caches this in Redis |
| Destination coordinates | From the order's shipping address metadata (pin-drop if captured, else geocoded once via the existing `geography` module and cached) |
| Tracking link | **Stateless signed token**: `HMAC(secret, order_id ‖ audience ‖ expiry)`, where `audience` is `buyer` or `recipient` (gifts, §11). It is generated by a Medusa subscriber on `order.placed` and verified by tracking-service. **No token table** |
| "Driver nearby" / "Running late" notifications | tracking-service → Medusa admin route (e.g. `POST /admin/pp-operations/orders/:id/tracking-event`) → existing notification modules (respects preferences/consent). At most one message per event per order |
| Customer page | Storefront `/track/[token]` polls `GET /v1/track/{token}` |
| Live map for staff | Ops web app polls `GET /v1/fleet?region=…&batch=…` every 5 s (or receives it via the existing Socket.IO gateway) |
| Support | Medusa admin widget on the order page calls `GET /v1/orders/{id}/tracking` (staff auth) |

### 4.3 Data (minimal)

**Hot state in ops Redis:**
- `trk:drv:{driver_id}:pos` → `{lat,lng,spd,hdg,acc,ts}` (TTL 10 min)
- `trk:drv:{driver_id}:trip` → ordered stops `[{order_id, seq, dest, status}]` (refreshed from ops)
- `trk:shp:{shipment_ref}:snap` → the public snapshot JSON (milestone, ETA, driver card, position if visible)
- `trk:shp:{shipment_ref}:watch` → "customer is viewing" flag (TTL 20 s, set by polls; drives demand-based sampling)

**Persistent in ops Postgres, `tracking` schema:**

```sql
-- downsampled breadcrumb: 1 point / 30 s per on-trip driver; native daily partitions; drop after 30 days
create table tracking.location_sample (
  driver_id text not null, ts timestamptz not null,
  lat double precision not null, lng double precision not null,
  spd real, acc real, shipment_ref text,   -- stop currently being approached, e.g. 'order:<id>' (§17.3)
  primary key (driver_id, ts)
) partition by range (ts);

-- per-stop arrival record for ETA calibration + SLA reporting
create table tracking.stop_result (
  shipment_ref text primary key,          -- 'order:<id>' now; 'po:…', 'partner:…' later (§17.3)
  stop_type text default 'dropoff',       -- dropoff | pickup
  direction text default 'outbound',      -- outbound | inbound
  driver_id text, batch text, region text, area_id text,
  eta_first timestamptz, eta_last timestamptz, arrived_at timestamptz, delivered_at timestamptz,
  delivery_lat double precision, delivery_lng double precision   -- learned delivery point
);
```

Milestones, assignment, proof of delivery and audit **stay in the ops backend's existing tables**. No duplication.

### 4.4 Customer-facing milestones (from existing ops data)

| Customer milestone | Source (existing) |
|---|---|
| 1. Order confirmed | Order exists in ops (or Medusa order placed and not yet in ops) |
| 2. Sourcing fresh items | `operations_stage` procurement / QCI |
| 3. Packing your order | floor stages (`to sort`, `floor sorted`) |
| 4. Quality checked | `qco checked` (+ optional `qco_photo`) |
| 5. Driver assigned | `driver_user_id` set / `driver accepted` |
| 6. Out for delivery | `driver enroute` / `driver_ofd`. **Live map from here** |
| 7. Driver is nearby | tracking-service geofence (~500 m or ETA ≤ 5 min) |
| 8. Delivered | `driver delivered` (+ PoD photo) |
| ⚠ Exceptions | `customer not available`, `driver rejected` → reassigned, order edited (unavailable items), carried over to another date/batch, ETA past window end |

Carrier-shipped (international) orders use a different, day-scale milestone set (§10.3).

Before dispatch, the page shows the **promised window** (`pp_delivery_date` + batch).

### 4.5 ETA: heuristic first, routing engine only if needed

- **Phase 1–2 heuristic (no extra infrastructure):**
  `ETA = Σ over remaining stops before this one (haversine × detour factor ÷ speed(zone, hour, weekday) + service time per stop)`.
  - The detour factor and speeds are learned nightly from `tracking.stop_result` + `location_sample`.
  - **Detour factors by distance band, not one global value.** Measured locally on Lagos roads ([experiments/valhalla/FINDINGS.md](experiments/valhalla/FINDINGS.md)), road ÷ straight-line distance is ~1.45 for long trips and lagoon crossings, but 1.9 (median) to 6.3 (p95) within a neighbourhood, because of one-ways, estate gates and missing links. Start with bands (≤ 2 km, 2–5 km, > 5 km, lagoon crossing), then learn them per zone. Short hops matter most: they drive "driver nearby" and the next-stop ETA.
  - The speed table starts with defaults (e.g. 18 km/h Lagos daytime, motorcycle 25 km/h).
  - **Service time per stop uses data already on each order:** `base + per_floor × carriage_config_floor + per_kg_band(weight_total_grams)`, plus extra time for gifts (handover) and premium handling if measured. The coefficients are learned from `stop_result`.
  - **Before dispatch**, the estimated dispatch time uses the batch departure plus a floor-processing allowance that grows with extra-service lines (cleaning, cutting) (§12).
- **Target:** p80 absolute error ≤ 10 min for the next stop, measured in sim and in the pilot.
- **If the target is missed:** add **one Valhalla container** (region-scoped, §5). tracking-service calls it **once per driver per minute** or on route deviation, never per poll, and interpolates in between. Cache by (origin cell, destination cell, 15-min bucket).
- **What Valhalla does and doesn't add** (measured): its default speeds are free-flow (median ~65 km/h on Lagos roads, ~3.6× the 18 km/h daytime assumption), so it improves **geometry**, not speed; speeds stay learned from `stop_result`. Valhalla arrives in Phase 4 anyway for route planning (§9.6), so the ETA can use its route distance for the final approach at no extra infrastructure cost.

### 4.6 Language strategy: TypeScript first, then Rust (recommended)

| Part | Language | Why |
|---|---|---|
| Hooks in Medusa, ops backend, storefront page, ops-app map, Medusa admin widget, drivers app | **TypeScript / React Native** (existing) | These live in existing repos. Nothing to decide |
| **Phase 1 tracking-service** (milestone snapshot, signed-token verification, support endpoint) | **TypeScript** (NestJS, ops backend repo, separate process) | Low load: pre-dispatch polling every 15–60 s. Reuses ops entities, auth and config, so it ships in weeks with the current team |
| **Phase 2+ tracking-service** (location ingest, demand-driven sampling, geofence, ETA, snapshot serving) | **Rust: recommended** | See below |

**Why I recommend Rust for the hot path** (agreeing with your lean towards it):
- **Growth.** At 100× the hot path handles ~1,000 pings/s and ~9,000 snapshot requests/s (§6.2):
  - **Rust:** ~2–3 small replicas, flat memory, no garbage-collection pauses.
  - **Node:** ~4–8 processes plus more RAM, with p99 latency more sensitive to GC and event-loop stalls.
- **Cost.** Fewer and smaller instances matter most in **Scenario B** (§16), where tracking pays for its own box.
- **Small, isolated surface.** The hot path is a few thousand lines behind a fixed OpenAPI contract. It's a good first Rust service for the team: low blast radius, easy to test with `pp-sim`, and no deep coupling to Medusa or ops internals.
- **Low switching risk.** The Phase 1 TypeScript service and the Rust service serve the **same contract**. The cutover is an nginx route change per endpoint (`/v1/driver/*` first, then `/v1/track/*`), and rollback is the reverse.

**When TypeScript-only would be the better call:**
- Rust capacity can't be staffed or upskilled in time for Phase 2.
- **Or** growth beyond 10× is not expected within ~18 months.

In that case the TS service carries Phase 2 too. Revisit Rust when §6.2 load passes ~10×. This decision is confirmed with a benchmark in Phase 0 (§14.3).

### 4.7 Trip and stop states

The ops backend stays the authority for *assignment*. tracking-service keeps a derived state per stop and trip so ETAs and the page react correctly to real-world changes.

```mermaid
stateDiagram-v2
  [*] --> Scheduled: order placed (promised window)
  Scheduled --> Preparing: ops stages (procurement…QCO)
  Preparing --> Ready: qco checked
  Ready --> Assigned: driver_user_id set / accepted
  Assigned --> Ready: driver rejected → unassigned
  Assigned --> OutForDelivery: driver enroute / OFD
  OutForDelivery --> Approaching: ≤ N stops away or ETA ≤ threshold
  Approaching --> Arrived: geofence arrive / manual "Arrived"
  Arrived --> Delivered: driver delivered (+ PoD)
  Arrived --> NotAvailable: customer not available
  NotAvailable --> Approaching: wait timer, retry same trip
  NotAvailable --> Rescheduled: per re-attempt policy (§4.9)
  OutForDelivery --> Reassigned: stop moved to another driver
  Reassigned --> OutForDelivery: new trip context, ETA recomputed
  Scheduled --> Rescheduled: carry-over / order edit
  Rescheduled --> Scheduled
  Delivered --> [*]
```

**Rules:**
- **Reassignment or resequencing** (ops changes `driver_user_id` or `batch_sequence_number`): the stop moves to the new driver's trip. ETAs are recomputed for **every** stop on both trips, and customers whose ETA moves by more than the configurable "ETA change notify threshold" get one update.
- **Driver rejects:** the stop returns to *Ready*. The page shows "Assigning a new driver".
- **Stale location** (no ping for longer than the stale threshold while out for delivery): the map hides the marker, shows "Location temporarily unavailable" and keeps the last ETA with a widened range. Ops gets an alert (§6.6).
- **Out-of-order events** (e.g. *delivered* arrives before *enroute*): the highest-ranked state wins. Timestamps come from the event, not from receipt time.
- **Cancellations and order edits** before dispatch: a status message from ops/Medusa updates or ends the snapshot. A cancelled order's link shows "Cancelled".

### 4.8 API contract (excerpt)

The full OpenAPI lives in the tracking repo (`contracts/openapi.yaml`, §14.2). Key shapes:

```http
GET /v1/track/{token}                  # public (buyer / recipient), polled by the tracking page
GET /v1/orders/{order_id}/tracking     # staff (ops token, role-checked); support widget
GET /v1/fleet?region=LG&batch=A        # staff; live map
POST /v1/driver/locations              # driver (ops token), §8
GET /v1/config/public?region=LG        # public subset of settings (polling hints, display options)
```

**Tracking snapshot** (`GET /v1/track/{token}`, ~300–600 bytes):

```json
{
  "v": 1,
  "shipment_ref": "order:order_01JD…",
  "display_id": 48213,
  "audience": "buyer",
  "state": "approaching",
  "milestones": [
    { "code": "confirmed",  "at": "2026-12-03T18:02:11+01:00" },
    { "code": "preparing",  "at": "2026-12-04T05:40:00+01:00" },
    { "code": "quality_checked", "at": "2026-12-04T07:55:00+01:00" },
    { "code": "out_for_delivery", "at": "2026-12-04T09:10:00+01:00" },
    { "code": "nearby",     "at": null }
  ],
  "window": { "batch": "A", "label": "Early Delivery", "start": "08:00", "end": "12:00", "date": "2026-12-04", "tz": "Africa/Lagos" },
  "eta": { "earliest": "2026-12-04T10:20:00+01:00", "latest": "2026-12-04T10:35:00+01:00", "confidence": "medium", "stops_before": 1 },
  "driver": { "first_name": "Tunde", "vehicle": "Motorbike · Red", "plate": "LND-123XY", "photo_url": null, "contact": { "mode": "whatsapp", "url": "https://wa.me/…" } },
  "position": { "lat": 6.4474, "lng": 3.4723, "heading": 112, "at": "2026-12-04T10:14:58+01:00" },
  "gift": null,
  "actions": { "edit_until": null, "can_update_instructions": true, "reschedule": "request" },
  "pod": null,
  "next_poll_s": 3,
  "updated_at": "2026-12-04T10:15:01+01:00"
}
```

**Contract rules:**
- `position` is present **only** when the visibility rule allows it (§4.9).
- `driver.contact` follows the configured contact mode.
- `gift` carries the alias and note visibility for recipient tokens.
- `actions` reflects the configured reschedule and edit policies.
- `pod` holds a short-lived signed photo URL after delivery.
- Unknown fields must be ignored by clients. Breaking changes need `/v2`.

**Errors:** `401 TOKEN_INVALID`, `410 TOKEN_EXPIRED` (link expired after delivery, per settings), `404 NOT_FOUND`, `429 RATE_LIMITED` (with `Retry-After`).

**Driver ping response:** `{ "next_interval_s": 5, "stale_after_s": 60, "trip_version": 12 }`. When `trip_version` changes, the app refetches its trip from ops.

### 4.9 Admin-configurable operational settings

Wherever an operational choice is unclear or has several valid options, it is a **setting, not code**. Operations can tune behaviour per region, and where relevant per zone, batch, partner or vehicle type, without a release.

**Where settings live (reusing what exists):**
- **Storage:** Medusa's existing **`pp-settings`** module. It already holds region-scoped, typed settings such as delivery-date and batch configuration, and the printed gift card fee. Add new `EConfigType` groups:
  - `tracking rollout`
  - `tracking freshness`
  - `tracking visibility`
  - `tracking notifications`
  - `tracking exceptions`
  - `tracking eta`
  - `tracking data`
  - `tracking planning`

  Each value is JSON validated by a schema with **hard minimum and maximum bounds**, so no setting can, for example, make drivers ping every second. There's a global default plus optional **region overrides** (`region_id`), and optional **zone, batch, partner or vehicle overrides** inside the JSON.
- **On/off rollout:** the existing **`pp-feature-flag`** module (per region, per partner).
- **Admin UI:** a "Tracking settings" page in **Medusa admin** (the `src/admin` extension), with forms generated from the schemas, inline help, and a "what this affects" preview.
- **Governance:**
  - permission-gated via **`pp-rbac`** (e.g. `tracking.settings.write`)
  - every change written to **`pp-audit-log`** (who, what, old → new)
  - changes can be scheduled with an `effective_from` time
- **Distribution:**
  - **tracking-service** reads resolved settings from Medusa, caches them for ≤ 60 s, and gets a change notification for immediate refresh.
  - **ops backend** reads the exception settings through its existing Medusa calls.
  - **drivers app** receives the settings it needs in the ping response and trip payload.
  - **storefront** reads the public subset (`/v1/config/public`).

**Settings catalogue** (defaults are proposals):

| Group | Setting | Options / range | Default | Scope |
|---|---|---|---|---|
| **Rollout** | Tracking mode | `off` · `milestones` · `live` | `milestones`, then `live` after pilot | region, zone |
| | Partner order tracking / webhooks | on · off | off | partner |
| | International carrier tracking | on · off | off | region |
| **Freshness** | Customer poll interval: approaching / out for delivery / pre-dispatch | 2–10 s / 10–60 s / 30–300 s | 3 s / 15 s / 60 s | region |
| | Driver ping interval: watched next stop / moving / stationary | 2–10 s / 3–15 s / 10–60 s | 3 s / 5 s / 20 s | region, vehicle |
| | History persistence interval | 10–120 s | 30 s | global |
| | Stale-location threshold | 30–300 s | 60 s | global |
| **Visibility** | Show live driver position when the customer's stop is within | 1–10 stops, or "always while out for delivery" | 2 stops | region |
| | Show driver photo / plate | on · off | off / on | region |
| | Driver contact mode | `call` · `whatsapp` · `both` · `hidden` (support only) | `whatsapp` | region |
| | Show QCO "your bag" photo | on · off | off | region |
| | Item list for gift recipients | shown · hidden until delivered | hidden until delivered | global |
| | ETA display | exact time · range (± N min) · window only | range ± 10 min | region |
| | Tracking link expiry after delivery | 1–168 h | 24 h | global |
| **Notifications** | Channel per milestone × audience (buyer, recipient, partner) | any of push · WhatsApp · SMS · email · none | push + WhatsApp for confirmed / out for delivery / nearby / delivered; SMS fallback | region |
| | "Nearby" trigger | distance 100–2,000 m **or** ETA 2–20 min | 500 m or 5 min | region |
| | "Running late" trigger | ETA beyond window end by 0–60 min | 15 min | region, batch |
| | ETA change notify threshold | 10–60 min | 20 min | region |
| | Max proactive messages per order | 2–8 | 5 | global |
| | Quiet hours (no non-critical messages) | time range | 21:00–07:00 | region |
| | Gift default policy | `standard` · `surprise`; sender can override (on/off) | `standard`; override on | global |
| **Exceptions** | "Not available" wait time before leaving | 0–20 min | 7 min | region |
| | Re-attempt policy | retry later on same trip · next batch same day · next day · support decides | retry on same trip, then support decides | region, batch |
| | Customer reschedule | `off` · `request` (support confirms) · `self-service` via order edit (repricing) | `request` | region |
| | Proof-of-delivery requirement | none · photo · photo + OTP | photo | region |
| | Delivery OTP applies to | none · gifts · orders ≥ ₦X · premium · all | gifts + orders ≥ ₦X | region |
| | Auto-arrive geofence radius | 30–300 m | 100 m | region |
| | Late goodwill compensation | off · wallet credit · loyalty points; amount; threshold (minutes late) | off | region |
| **ETA** | ETA engine | `heuristic` · `valhalla` | `heuristic` | region |
| | Default speeds per vehicle and hour band | km/h table | car 18 / bike 25 (daytime Lagos) | region, vehicle |
| | Service-time coefficients (base, per floor, per weight band, gift handover) | learned · manual override | learned | region |
| | Pre-dispatch processing allowance (per extra-service line) | minutes | learned | region |
| **Data** | Raw location history retention | 7–90 days (NDPA bound) | 30 days | global |
| | At-risk threshold for support / ops lists | ETA vs window end, 0–60 min | 10 min | region, batch |
| | Premium orders prioritised in at-risk lists | on · off | on | global |
| | Driver data stipend (reporting only; payment handled by finance) | off · ₦ per active day | off | region |
| **Planning** | Planning mode | `manual` · `assisted` · `automated` | `manual`, then `assisted` after the simulation comparison | region, batch |
| | Sign-off for automated plans | required · review window · none; deadline 10–120 min before departure; fallback if unsigned: publish · keep previous assignment · alert only | required; 45 min; keep previous assignment | region, batch |
| | Planning run time | at batch cut-off, or N min before departure | at cut-off | region, batch |
| | Objective weights | on time · driving time and distance · balance across drivers · stability | on time first | region |
| | Driver zone mappings | hard · soft constraint | soft | region |
| | Max stops and max trip duration per vehicle type; vehicle capacity (bags, kg) | numbers per vehicle type | from today's averages | region, vehicle |
| | Re-routing mode | `off` · `suggest` · `auto within guardrails` | `suggest` | region |
| | Re-routing guardrails | freeze window 0–60 min; max re-routes per trip per hour 0–6; minimum benefit 0–30 min; cross-driver moves need approval on · off | 15 min; 2; 10 min; on | region |
| | Driver may re-order own stops | allowed · with a reason · not allowed | with a reason | region |
| | Route-update acknowledgement timeout | 1–15 min | 5 min | region |

Several earlier open questions become settings rather than blocking decisions: driver contact, delivery OTP, gift defaults, rescheduling and late compensation (§18).

---

## 5. Map data: only the regions we serve

The map data is clipped to the live regions (§3.5):
- **Lagos**, including the Ogun fringe: Sango-Ota, Ibafo, Mowe, Arepo
- **FCT**
- **Port Harcourt**
- **Ibadan**

Each region is a simple polygon covering its service zones **plus a 10–15 km buffer**.

```yaml
# regions/regions.yaml
regions:
  - { id: lagos,         medusa_region_code: LG, polygon: regions/lagos.geojson,         maxzoom: 16 }
  - { id: fct,           medusa_region_code: FC, polygon: regions/fct.geojson,           maxzoom: 16 }
  - { id: port-harcourt, medusa_region_code: PH, polygon: regions/port-harcourt.geojson, maxzoom: 15 }
  - { id: ibadan,        medusa_region_code: IB, polygon: regions/ibadan.geojson,        maxzoom: 15 }
dev: { id: lagos-island-dev, polygon: regions/dev/lagos-island.geojson }   # laptops & CI
```

**Tiles (essential):** cut straight from the Protomaps daily build. Only tiles inside the polygon are downloaded.

```bash
pmtiles extract https://build.protomaps.com/<YYYYMMDD>.pmtiles build/lagos.pmtiles \
  --region=regions/lagos.geojson --maxzoom=16
```

- Upload the `.pmtiles` files to the existing S3 bucket (or an nginx static path).
- The tracking page loads only its order's region file, with long cache headers. Refresh monthly or quarterly; roads in served areas change slowly.

**Routing graph (Phase 4, for route planning; §9.6):**

```bash
osmium extract -p regions/lagos.geojson nigeria-latest.osm.pbf -o build/lagos.osm.pbf   # repeat per region
osmium merge build/*.osm.pbf -o build/service-area.osm.pbf
valhalla_build_tiles -c valhalla.json build/service-area.osm.pbf                         # minutes; <1 GB RAM to serve
```

**Measured locally** ([experiments/valhalla/FINDINGS.md](experiments/valhalla/FINDINGS.md)): the Nigeria extract is 719 MB; the Lagos clip 78 MB and all four served regions 137 MB (19%). Routing tiles are 54 MB for Lagos and 113 MB for all four regions; Valhalla serves all four in ~245 MB of RAM, and a build takes 11–14 minutes. On Windows development machines, keep the tiles in a Docker volume: a bind-mounted folder stalled the build.

**Benefits of clipping:**
- Tiny artifacts.
- Minute-scale builds.
- The whole map + routing stack runs on a laptop with the `lagos-island-dev` extract.
- Adding a city means adding a polygon and re-running the build.

---

## 6. Freshness targets, load and cost at 1× / 10× / 100×

### 6.1 Service-level targets ("real-time" = seconds)

| Metric | Target | How it's met cheaply |
|---|---|---|
| Driver position age on the customer map (driver approaching *this* customer) | **p95 ≤ ~6 s** | Driver pings every **3 s** only while the next stop's customer is watching (`watch` flag), otherwise every 5 s. Page polls every 3 s. The marker is **animated/interpolated** between updates so it looks continuous |
| Position age while out for delivery but further away | ≤ ~20 s | Page polls every 15 s. ETA and "stops before you" matter more than the exact dot |
| Milestone change visible (e.g. "Delivered") | ≤ ~15 s (≤ 3 s if approaching) | Ops → Redis pub/sub → snapshot refresh → next poll |
| Pre-dispatch page | ≤ 60 s | 60 s polling. Nothing moves at this stage |
| Staff live map | ≤ ~10 s | 5 s polling of a per-region fleet snapshot |
| Snapshot API latency | p99 < 50 ms server-side | Precomputed JSON in Redis or memory. No DB on the read path |
| "Driver nearby" alert | Sent once, ~5 min / 500 m out | Geofence check on each ping (in-memory distance) |

**Polling rules:**
- The page stops polling when the browser tab is hidden or after delivery.
- Responses carry an `ETag`; unchanged snapshots return `304`.
- Each response tells the client the next poll interval (`next_poll_s`), so intervals can be tuned centrally.
- `nginx` micro-caching (1–2 s) collapses several viewers of the same order into one backend hit.

**Why polling instead of SSE/WebSockets:**
- At a 3–15 s cadence with tiny payloads, polling costs about the same bandwidth.
- It holds **no long-lived connections**, so no sticky sessions, connection limits or reconnect storms.
- It works through the existing `nginx-proxy` unchanged and scales by adding replicas.
- Push can be added later without changing the snapshot format.

### 6.2 Load model (from §3.5, with 3× spike factor on viewers)

| Dimension | 1× | 10× | 100× |
|---|---|---|---|
| Deliveries per delivery date (peak) | 243 | 2,430 | 24,300 |
| Deliveries in one batch (peak) | 124 | 1,240 | 12,400 |
| On-trip drivers (peak) | ~40 | ~400 | ~4,000 |
| Driver pings/s (5 s; 3 s for watched next stops) | ~8–10 | ~80–100 | ~800–1,000 |
| Concurrent tracking-page viewers (1.5 per out-for-delivery order × 3) | ~560 | ~5,600 | ~56,000 |
| Snapshot requests/s (≈35% near @ 3 s, rest @ 15 s; hidden tabs paused) | ~90 | ~900 | **~9,000** |
| …after nginx 1–2 s micro-cache (multiple viewers per order) | ~60 | ~600 | ~6,000 |
| History rows/day (1 per 30 s per on-trip driver, 8 h) | ~40 k | ~400 k | ~4 M |
| History storage (30-day retention) | < 0.5 GB | ~2–3 GB | ~20–25 GB |
| Routing calls/s (only if Valhalla added; 1 per driver per min) | ~0.7 | ~7 | ~70 |
| Notifications/day (link + nearby + delivered ≈ 3 per order) | ~750 | ~7.5 k | ~75 k |

### 6.3 Deployment per scale step

| | 1× | 10× | 100× |
|---|---|---|---|
| **tracking-service** | 1 capped container: on the ops box (Scenario A) or a small dedicated instance (Scenario B), see §16. TS process in Phase 1 (~150 MB); Rust from Phase 2 (~0.1 vCPU, ~50 MB) | 1–2 containers. Scenario A moves to a dedicated instance once §16.1 exit thresholds are hit | **2–3 replicas** (Rust: ~1 vCPU each at ~3–5k req/s per core for cached JSON; the TS service needs ~4–8 Node processes) behind nginx, on 2 small ARM instances |
| **Redis** | ops Redis | ops Redis | Dedicated Redis for tracking (~1 GB), or a managed instance |
| **Postgres** | ops Postgres, `tracking` schema | same | same + daily partition drops; consider a read replica for reporting |
| **Routing** | none (heuristic) | Valhalla ×1 if needed (<1 GB) | Valhalla ×2 (HA) |
| **Tiles** | existing S3/nginx | same | same + CDN in front if bandwidth grows (optional) |
| **Net new infrastructure** | **~0** | **0–1 small instance** | **~3 small instances** |

### 6.4 Cost levers (biggest first)

1. **Paid message fees dominate at scale.** ~75k WhatsApp/SMS messages/day at 100×. Use **push/in-app first** (free, existing FCM/web-push) and paid channels only for the tracking link, out for delivery and exceptions. The tracking page itself replaces most "where is my order" messages.
2. **No paid map APIs.** Region-scoped PMTiles as static files, and heuristic ETA before adding a routing engine.
3. **Demand-driven GPS.** 3 s sampling only when someone is watching the next stop. Saves driver battery and data, and server load.
4. **Read path never hits the database.** Precomputed snapshots plus micro-caching.
5. **Downsampled history** (1 per 30 s) with 30-day retention.
6. **Reuse ops Redis, Postgres, box and nginx** up to 10×.
7. **ARM instances** at 10×+ (Rust and Node both run on `aarch64`; ~20–40% cheaper).

### 6.5 Bottlenecks outside tracking (flagged, not in scope)

- **The ops backend at 100×** (~1.1M line items/day through combine-list processing). It runs as one container sharing a box with ERPNext, so it needs its own scaling plan before 10× sales growth. This matters more if the TS-module option is chosen for tracking.
- **WhatsApp/SMS spend** (above).

### 6.6 Monitoring and alerts

tracking-service publishes `/metrics` to the existing Grafana. Logs go to the existing Loki (§3.3a). Proposed alerts (thresholds are configurable in Grafana):

| Alert | Condition | Severity | Who sees it |
|---|---|---|---|
| Tracking down | `/health` failing for 2 min | Critical | Tech team |
| Snapshot latency | p99 > 200 ms for 5 min | Warning | Tech team |
| Customer position freshness | p95 position age for approaching stops > 15 s for 10 min | Warning | Tech team |
| Driver silent on trip | No ping for > stale threshold (§4.9) while out for delivery | Info, per driver | Logistics admin (ops web app list) |
| Many drivers silent | > 20% of on-trip drivers stale | Critical | Tech team + logistics admin |
| Ops event lag | Last ops status message older than 5 min during delivery hours, or webhook retry queue > 100 | Warning | Tech team |
| At-risk stops | Count above threshold for a batch | Info | Logistics admin |
| ETA error drift | Daily p80 next-stop error > 15 min | Warning (daily) | Tech team |
| Notification failures | Medusa send failures > 5% over 15 min | Warning | Tech team |
| Host resources | CPU / memory / disk thresholds (node-exporter) | Warning | Tech team |

### 6.7 Backup and recovery

| Data | Where | Backup | If lost |
|---|---|---|---|
| Hot state (positions, snapshots, watch flags) | Redis | None needed | Rebuilt within ~60 s from driver pings and ops refresh |
| Location history, `stop_result` | Ops Postgres `tracking` schema | Covered by the ops Postgres backup policy (confirm in Phase 0). If Scenario B uses its own Postgres container: nightly `pg_dump` to S3, 14-day retention | Losing history affects replay and ETA learning only, not live tracking |
| Settings | Medusa `pp-settings` (RDS) | RDS backups | — |
| Map tiles / region polygons | S3 + git | Versioned and reproducible from OSM | Rebuild with `make map-data` |
| Proof-of-delivery photos | Existing S3 bucket | S3 versioning / lifecycle | — |

**Recovery targets:**
- **Live tracking:** restore within ~15 minutes (redeploy the container). Customers fall back to milestone messages meanwhile (§15.3).
- **History:** up to 24 h of data loss is acceptable.

---

## 7. Simulation environment (lean)

Dev and staging have no real orders or deliveries. A **single CLI tool, `pp-sim`** (TypeScript, reusing Medusa/ops API types; the `fleet` and `viewers` load modes can move to Rust if 100× load generation needs it), drives the real dev APIs. It needs no extra infrastructure beyond the dev stack.

| Mode | What it does | Uses |
|---|---|---|
| `orders` | Places synthetic orders via the **Medusa Store API** on dev (test payment provider). Distributions are fitted from §3.5 (hour/weekday curves, region mix, batch mix, basket size, and the feature mix: gifts, premium, carry-to-floor, extra services, bundles, promotions). Gift rates can be raised in scenarios to test festive gifting. Addresses are random points inside the region polygons | Medusa dev |
| `ops` | Bot staff advance orders through ops stages via the **ops GraphQL API**, with configurable dwell times and failure injection (unavailable items, rejections). It triggers existing auto-assignment | Ops backend dev |
| `fleet` | N virtual drivers (test ops tokens) follow their assigned stops. Paths come from **recorded GPS traces** (replayed from pilot trips) or Valhalla routes when available. It adds speed by hour, GPS noise, dropouts and offline bursts, and honours `next_interval_s`. It posts to the real `/v1/driver/locations` | tracking-service |
| `viewers` | Virtual customers poll tracking snapshots following the page's rules. Measures latency and freshness | tracking-service |
| `partners` | Places orders through the **partners gateway** on dev with test partner keys (HMAC-signed, idempotent), then reads tracking via `GET /orders/:id`. Exercises partner tracking and webhooks end to end | Partners gateway → Medusa dev |
| `replay` | Re-runs a recorded day (seeded, deterministic) at 1–60× speed | all |

**Scenario file (YAML):**

```yaml
seed: 42
region: lagos
clock: { speed: 10 }                              # 10× accelerated day
orders: { profile: prod-2026-q4, multiplier: 10 }
ops:    { dwell_minutes: { procurement: 90, qci: 30, floor: 45, qco: 20 }, unavailable_item_rate: 0.04 }
fleet:  { drivers: 380, gps_noise_m: 12, dropout_rate: 0.03 }
viewers: { per_ofd_order: 1.5, spike_factor: 3 }
assert:
  position_age_p95_s_when_near: "<= 6"
  snapshot_p99_ms: "< 50"
  eta_next_stop_p80_error_min: "<= 10"
```

**Environment levels:**
- **L1, laptop:** Medusa + ops + tracking from their dev composes, with the `lagos-island-dev` map extract.
- **L2, CI:** a 5-driver smoke scenario runs on every PR.
- **L3, staging:** an always-on synthetic "normal day" for demos, QA and support training.
- **L4, load (ephemeral):** 10× and 100× scenarios run before each scale step.

**Notifications in dev** go to log/sink providers, so nothing reaches real phones.

**Safety:**
- Synthetic orders and drivers are tagged (`metadata.simulated=true`).
- `pp-sim` refuses to start against production.
- Production tracking rejects tokens of sim accounts.
- Only aggregate distributions feed the generators, never customer records.

---

## 8. Drivers-app contract

```http
POST /v1/driver/locations                (Authorization: Bearer <ops token>)
{ "points": [ { "ts": "2026-12-01T10:15:03Z", "lat": 6.4474, "lng": 3.4723,
                "acc": 8, "spd": 7.2, "hdg": 112, "bat": 64 } ] }
→ 200 { "next_interval_s": 5 }           // 3 when the next customer is watching; 15–30 when stationary; 0 = stop (off trip)
```

- **Unchanged flows:** accept, enroute, deliver, not available and PoD photo go through the existing ops endpoints.
- **Offline:** buffer points and send them as a batch on reconnect. The server keeps only the newest for live state, and downsamples the rest into history.
- **Background location (React Native):** `expo-location` + `expo-task-manager` (free; Android foreground service, iOS "Always" permission). The paid `react-native-background-geolocation` is only needed if reliability issues appear.
- **Privacy:** pings are sent only while on an active trip.

### 8.1 Background location on low-end Android phones

Many Nigerian drivers use **Tecno, Infinix and itel** phones (HiOS / XOS / itelOS). Their aggressive battery managers kill background apps. This is the **highest practical risk** to live tracking.

| Measure | Detail |
|---|---|
| **Foreground service** | Location runs in a foreground service with a persistent notification ("Pricepally: on delivery"), declared with `foregroundServiceType="location"` and the `FOREGROUND_SERVICE_LOCATION` permission (Android 14+). Start it when the trip starts and stop it when the trip ends |
| **Permissions flow** | Fine location → background location ("Allow all the time") → notifications. Each step comes with a short explanation of why |
| **Per-manufacturer setup guide** | First-run checklist detecting the make: turn off battery optimisation for the app, allow auto-start and background activity, lock the app in recent apps. Follow the public "don't kill my app" guidance per make |
| **Server-side heartbeat** | When a driver on a trip goes silent past the stale threshold: (1) send a **high-priority FCM push** to wake the app, (2) show the driver on the ops "silent drivers" list, (3) the customer page degrades gracefully (§4.7) |
| **Action-driven fallback** | Every driver action (accept, enroute, arrived, delivered) also carries a location fix, so milestones and the last known position stay accurate even if background tracking fails |
| **Offline buffer** | Store points locally and send them in batches on reconnect |
| **Mock-location detection** | Read the platform mock-location flag on each fix (`isMock` / `isFromMockProvider`). Check speed and teleport plausibility on the server. Flag, don't block (§13.1) |
| **Compatibility matrix** | Test on the 5–6 most common driver phone models and Android versions before rollout. Record app version, OS and permission state in device diagnostics |
| **Battery** | Demand-driven sampling (§6.1) and stopping on trip end keep usage modest. Recommend car chargers or power banks for full-day shifts |
| **Data usage** | About **5–10 MB per 8-hour shift** at 5 s intervals (batched requests with TLS overhead). Less with batching and stationary back-off |

### 8.2 Driver adoption and change management

- **Consent and transparency.** Explicit in-app consent, plus a plain-language notice:
  - location is collected **only while on a trip**
  - retained for 30 days
  - drivers can see their own trip history
  - it is used for customer ETAs, safety and dispute resolution, **not** for off-shift monitoring
- **Visible benefit for drivers:**
  - fewer "where are you?" calls (customers can see the ETA)
  - proof of delivery protects drivers in disputes
  - "nearby" alerts mean customers are ready at the gate, so less waiting
- **Data cost:** optional **data stipend per active day**, configurable (§4.9), paid by finance. Alternatively, provide data bundles for company phones.
- **Training:** a 30-minute session per hub plus a one-page guide covering the setup checklist (§8.1), PoD photos and the "not available" flow. Supervisors check the setup checklist at the start of each shift for the first two weeks.
- **Adherence reporting** (ops web app, per driver and batch):
  - share of trip time with fresh location
  - share of stops with real arrival and delivery events
  - PoD completeness

  Used for coaching, not penalties, during the pilot.
- **Rollout:** start with 5 volunteer drivers in one zone and collect feedback. Their experience shapes the training before Lagos-wide rollout (§15.2).

---

## 9. Features by role (and where each is built)

| Role | Features | Built in |
|---|---|---|
| **Customer** | Tracking link (WhatsApp/SMS/email/push) with no login needed; milestone timeline; promised window before dispatch; live map + ETA + "stop X of Y" once out for delivery; "driver nearby" alert; driver card (name, vehicle, plate); call/WhatsApp the driver; delivery instructions; PoD photo after delivery; rate the delivery; report an issue; "edit until cut-off" link; reschedule via existing order edit (§12). **Gift buyers and recipients** get separate links and views (§11). **Buyers abroad** see dual timezones and get PoD pushed (§10.4) | **Storefront** `/track/[token]` + order page; **Medusa** notifications |
| **Customer support** | Order tracking widget: timeline (ops stages + driver actions), live position + ETA, breadcrumb replay (30 days), PoD photo, delivery point vs address distance; resend tracking link; list of orders at risk of being late | **Medusa admin widget** (`pp-2.0/src/admin`) + tracking-service staff endpoints |
| **Admin** | Live fleet map per region/batch; on-time %, promised vs actual, failed-delivery reasons (from `stop_result`); tracking config (intervals, geofence radius, notification triggers); planning and re-routing modes and guardrails; feature flags per region | **Ops web app** (map + reports), **Medusa admin** (flags, notification templates) |
| **Logistics admin** | Live map of their region's trips; at-risk stops; reassign (existing assignment flow) with updated ETAs; end-of-day delivered/failed summary; **route planning board** (manual, assisted or automated with sign-off) and **re-route suggestions** (§9.6) | **Ops web app** (existing assignment screens + new map view) |
| **Operations floor** (aggregator, PO, supervisor, QCI, floor, QCO) | No new tooling required. Their existing stage updates automatically drive customer milestones. Optional: batch-departure countdown on existing screens | **Ops web app** (existing) |
| **Drivers** | Background location; demand-driven sampling; PoD photo at delivery; existing accept/enroute/deliver/not-available flow; nav handoff to any map app; ordered route from the published plan, "route updated" with acknowledgement, "vehicle issue" button (§9.6) | **Drivers app** (existing + location reporting) |
| **Tech team** | `/health`, `/metrics` (ping rate, snapshot latency, position age, ETA error); sim runs and assertion reports; map-data refresh script | tracking-service + `pp-sim` + existing **Grafana/Loki** dashboards and alerts |

**Optional / later** (not part of the lean core; add when there's a clear trigger):
- Zone polygons in PostGIS
- Delivery OTP
- Masked phone numbers
- Bag QR scanning
- Self-hosted Nominatim
- Push (SSE) instead of polling
- CDN for tiles

### 9.1 MVP scope (prioritised)

| Priority | Item | Phase |
|---|---|---|
| **Must** | Signed tracking link in existing messages (buyer; recipient for gifts) | 1 |
| **Must** | Tracking page: milestones (incl. pre-dispatch stages), promised window, exception states | 1 |
| **Must** | Support widget in Medusa admin (timeline, status) | 1 |
| **Must** | Admin tracking settings (rollout, notifications, visibility; §4.9) | 1 |
| **Must** | Driver location reporting (foreground service, heartbeat) | 2 |
| **Must** | Live map + ETA range + "driver nearby" alert | 2 |
| **Must** | Ops web app: live fleet map + silent-drivers list | 2 |
| **Should** | Partner order tracking via the gateway | 1–2 |
| **Should** | Proof-of-delivery photo shown to the customer (pushed to gift buyers) | 2–3 |
| **Should** | At-risk list for support and logistics admins | 3 |
| **Should** | Breadcrumb replay for disputes | 3 |
| **Should** | Delivery rating on the tracking page | 3 |
| **Could** | Delivery OTP (configurable scope) | 3 |
| **Could** | Pin-drop / correct my location before dispatch | 3+ (storefront) |
| **Could** | Late goodwill compensation automation | Later |
| **Must** | Route planning board with live validation (manual mode) | 4 |
| **Must** | Solver drafts and automated plans with sign-off (assisted and automated modes) | 4 |
| **Should** | Live re-routing: suggestions, then auto within guardrails | 5 |
| **Won't (now)** | Zone polygons, international carrier tracking, delivery-as-a-service | §17 triggers |

### 9.2 UX sketches (low fidelity)

**Customer tracking page (mobile web, ~360 px):**

```text
┌──────────────────────────────────┐   ┌──────────────────────────────────┐
│ Pricepally        Order #48213   │   │ Pricepally        Order #48213   │
│                                  │   │ ┌──────────────────────────────┐ │
│ Arriving Thu 4 Dec, 8am – 12pm   │   │ │        [ live map ]          │ │
│ (Early Delivery · Batch A)       │   │ │     🛵 ← · · · · · 🏠         │ │
│                                  │   │ └──────────────────────────────┘ │
│ ● Order confirmed      Wed 18:02 │   │ Arriving 10:20 – 10:35           │
│ ● Preparing your items Thu 05:40 │   │ You're next · 1 stop before you  │
│ ● Quality checked      Thu 07:55 │   │                                  │
│ ○ Out for delivery               │   │ Tunde · Motorbike · Red          │
│ ○ Delivered                      │   │ [ WhatsApp driver ]              │
│                                  │   │                                  │
│ [ Add delivery instructions ]    │   │ ● Out for delivery     09:10     │
│ You can edit your order until    │   │ ◐ Nearby                         │
│ Wed 16:00  [ Edit order ]        │   │ [ Delivery instructions ]        │
└──────────────────────────────────┘   └──────────────────────────────────┘
        Before dispatch                         Out for delivery
```

**Driver stop card (drivers app):**

```text
┌──────────────────────────────────┐
│ Stop 3 of 7 · Batch A   🎁 Gift   │
│ Ada O. (recipient) · Lekki Ph 1  │
│ Carry to floor 4 · 38 kg         │
│ Note: "Blue gate, call on arrival"│
│ [ Navigate ]  [ WhatsApp ]       │
│ [ Arrived ]                      │
│ [ Delivered: take photo ]        │
│ [ Customer not available ]       │
└──────────────────────────────────┘
```

**Support widget (Medusa admin, order page):**

```text
┌ Tracking ─────────────────────────────────────────────┐
│ State: Out for delivery · ETA 10:20–10:35 (window ≤12)│
│ Driver: Tunde (ops#D-14) · last ping 6 s ago · 🟢      │
│ Timeline: confirmed → preparing → QC → assigned → OFD │
│ Messages sent: link (WA ✓), out for delivery (WA ✓)   │
│ [ Resend link ] [ Open replay ] [ Contact driver ]    │
└───────────────────────────────────────────────────────┘
```

### 9.3 Accessibility, language and low-end devices

- **Page weight:** the tracking page works **without the map** (timeline-first), and loads the map only when out for delivery. Target < 150 KB before the map on first load, server-rendered and usable on 3G.
- **Map loading:** load map tiles lazily, for the order's region only (§5). The page falls back to a static "X stops before you" view if WebGL is unavailable.
- **Accessibility:** WCAG AA contrast. The status is announced as text, not just colour or icons. Large tap targets, and screen-reader labels for milestones.
- **Language:** English at launch. Strings are externalised so that **Pidgin, Yoruba, Igbo or Hausa** can be added later. Times are shown in Lagos time, plus the viewer's local time for buyers abroad (§10.4).
- **Messages:** short WhatsApp and SMS templates (one link, one sentence) that are readable on feature phones.

### 9.4 Operations and support playbooks

| Situation | Playbook (in-app hints + training) |
|---|---|
| Driver silent on trip | Logistics admin calls the driver, who checks the app is open and the setup checklist is complete. Customer page already degrades. Log the reason |
| Stop at risk of missing the window | Logistics admin reorders or reassigns (existing flow), or support pre-emptively messages the customer (macro with the live ETA) |
| Customer not available | Driver waits for the configured time, then follows the re-attempt policy (§4.9). Customer and buyer are notified automatically |
| "Where is my order?" contact | Support opens the widget and replies with the macro (ETA + link). Tag the contact for the baseline |
| Dispute ("never received") | Check the PoD photo, delivery point vs address point, and breadcrumb replay. Escalate if they don't match |
| Bulk status updates | Daily adherence report. Supervisors coach drivers whose stops lack real-time events |
| Wrong pin or address | Support updates the instructions or pin. The learned delivery point is corrected after delivery |

### 9.5 Customer launch communication

- **Messages:** update the existing order-confirmation and out-for-delivery templates to include the tracking link, using a "Track your order live" call to action.
- **In-app:** a banner on the storefront order page ("New: track your delivery live").
- **Gifts:** a one-line explanation on the gift checkout step of what the recipient will receive (policy from §4.9).
- **Support:** FAQ entry and macros ready before each regional rollout.
- **Staged rollout by region and zone** (feature flags), with a feedback prompt on the tracking page during the pilot.


### 9.6 Route planning and re-routing

**Today.** The ops backend assigns stops to drivers by zone: `autoAssignOrdersToDrivers` uses each driver's zone mappings and zone priority, or a round-robin variant, behind feature flags. `batch_sequence_number` is the bag and order label numbering (per Island / Mainland), not a driving order. Drivers decide their own stop order, and the only re-routing is manual reassignment. Nothing plans routes from geography, windows, capacity or travel time, so distance, planner time and on-time delivery (Batch B: 43%) are left on the table.

**What this adds.** Route planning in three modes, and live re-routing during the day, built on what tracking already provides: live positions, learned service times and ETAs. The **ops backend stays the authority for assignment** (BR-01): a plan only takes effect when it is published through ops.

**Planning modes** (a setting per region and batch, so operations choose; §4.9):

| Mode | What the system does | What people do | Use when |
|---|---|---|---|
| **Manual** | Validates as the planner works: window, capacity, zone and max-stops warnings; live ETAs, km and load per trip. The existing zone auto-assignment can pre-fill the board | The logistics admin builds and orders trips on a **planning board**: a map plus one column per driver; drag stops between drivers and reorder them | Starting out; unusual days; regions without enough history |
| **Assisted** (semi-automated) | Drafts a full plan with the route solver; shows its KPIs against the current zone assignment, and any stops it couldn't place, with the reason | The planner locks what must not move (a stop to a driver, or an order), edits, re-optimises the rest, compares versions and publishes | Default once the solver beats manual plans in simulation |
| **Automated** (optional human review) | Plans at the batch cut-off and publishes, following the sign-off setting | **Sign-off required:** the plan waits in an approval queue until a deadline before departure, then follows the fallback (publish anyway, keep the previous assignment, or alert only). **Review window:** published at once, editable until departure. **None:** published, audited | Steady days, once planners accept most plans without edits |

**Graduated rollout (recommended).** Manual with validation first → Assisted after the solver beats manual and zone-assigned plans in `pp-sim` and in a shadow week → Automated with sign-off once planners accept ≥ 80% of plans without edits → sign-off optional per batch. Every step is a setting change, not a release.

**What the solver takes into account:**
- **Stops:** the delivery point (pin-drop, learned delivery point or geocoded address; low-confidence points are flagged), the batch window (A–D), service time (learned: base + floors + weight; carry-to-floor), priority (premium, gifts, carried-over orders) and ready time (bag passed QC).
- **Drivers and vehicles:** who is on shift, vehicle type (bike, car, van) and capacity (bags and kg), start at the hub, maximum stops and trip duration, zone skills (each driver's zone mappings, as a hard or soft constraint), and LGAs where motorcycles are restricted.
- **Objective** (weights are a setting): on time first, then less driving time and distance, then a fair balance across drivers. When re-planning, it also minimises changes from the published plan.
- **Travel times:** a road-network matrix from **Valhalla** (region-scoped, §5). Measured locally ([experiments/valhalla/FINDINGS.md](experiments/valhalla/FINDINGS.md)): a solver fed straight-line × detour estimates produced a plan **17% longer than today's zone assignment, with more late stops**, while Valhalla's matrix gave **no late stops and drivers back about two hours earlier**. Valhalla has no Lagos traffic data, so times use its road distances at learned Lagos speeds. Manual mode's live validation can use the heuristic.

**Output:** trips (driver, ordered stops, planned arrival per stop, km, duration, load), stops that couldn't be placed (with the reason: no capacity, outside every driver's zones, window impossible, location unknown) and KPIs against the current assignment: km, planned on-time %, stops per driver and spread.

**Plan lifecycle.** Draft → pending sign-off → published → superseded. Plans are versioned and every version, edit, approval and publish is audited (who, mode, solver, before and after). **Publishing is one ops transaction:** it writes `driver_user_id` and a new `route_sequence` (plus the plan id) on `combine_orders_list`. `batch_sequence_number` labels don't change, because bags are already labelled. Ops then publishes the change as it does any assignment change: the tracking-service refreshes the trip (`trip_version` + 1) and recomputes ETAs in the planned order, and the drivers app receives the ordered trip with a "route ready" push.

**Re-routing during the day.**
- **Triggers**, mostly detected by the tracking-service, which already computes ETAs and at-risk and silent-driver lists:
  - a stop at risk of missing its window
  - a driver silent or stranded (a "vehicle issue" button in the drivers app)
  - a customer not available, so a re-attempt slot is needed (re-attempt policy, §4.9)
  - a late or carried-over order added to the batch
  - a road closure or traffic marked by a planner
  - a driver running well behind the plan
- **Modes** (a setting per region):
  - **Off:** manual reassignment only, as today (§9).
  - **Suggest:** the system proposes a change (re-order a driver's stops, or move stops to a nearby driver) with its ETA and km impact; the logistics admin accepts or rejects it in one click.
  - **Auto within guardrails:** re-ordering within the same driver's trip applies automatically; moving stops between drivers still needs approval unless the setting allows it.
- **Guardrails** (settings): a freeze window (never change the driver's next stop or stops due within N minutes), a maximum number of re-routes per trip per hour, a minimum benefit (prevent a late delivery or save ≥ N minutes), approval for moves between drivers, and gift or OTP stops moved only with approval. A stop the driver has arrived at never moves.
- **Drivers:** the app shows "route updated" with what changed and asks for an acknowledgement; unacknowledged updates alert ops after N minutes. Whether drivers may re-order their own stops is a setting (allowed, allowed with a reason, or not allowed). Deviations are recorded as plan adherence, and ETAs always follow the driver's actual next stop.
- **Customers** only hear about it if their ETA moves by more than the ETA-change threshold (§4.9). If a stop moves to another driver, the driver card and the "within N stops" visibility rule follow the new trip.

**Where it is built** (lean: no new database, bus or app):

| Piece | Where | Note |
|---|---|---|
| **Route planning** (plans, versions, sign-off, publish, re-route suggestions, audit) | **Ops backend**, new `route-planning` module (TypeScript) | Assignment authority stays in ops; uses the existing ops token and roles (new permissions `routes.plan` and `routes.approve`) |
| **Route solver** | **VROOM** (BSD-2, one stateless container, tens of MB of RAM; solves a batch of ~300 stops and 40 drivers in seconds) behind a `RouteSolver` interface | The Rust **`vrp`** solver (Apache-2.0) is evaluated against it in the Phase 0 spike (ADR). Not needed for Manual mode. Runs on the tracking host (Scenario A or B) |
| **Travel-time matrix** | **Valhalla** (`sources_to_targets`), served through the tracking-service (`/v1/internal/matrix`) | Road distance × learned Lagos speeds; the straight-line heuristic only for manual-mode validation. A 120-stop matrix takes ~35 s locally; cache it per batch |
| **Planning board and re-route queue** | **Ops web app**, next to the fleet map | Map + driver columns, drag and drop, locks, version compare, sign-off queue, one-click accept or reject |
| **Ordered route, acknowledgement, vehicle issue** | **Drivers app** | Small additions to the existing trip screen |
| **Planning and re-routing settings** | Medusa `pp-settings` (`tracking planning` group), admin page | Bounded, audited, schedulable like every other setting (§4.9) |
| **Planning scenarios** | `pp-sim` | Compares solver vs zone auto-assignment vs manual plans on production-shaped days (km, on-time, balance), and injects breakdowns and not-available customers to test re-routing |

**Data** (ops Postgres, owned by ops): `route_plan` (region, delivery date, batch, version, mode, status, solver, objective, KPIs, created by, approved by and when, published at), `route_plan_trip` (driver, vehicle, planned km and minutes, load), `route_plan_stop` (shipment ref, sequence, planned arrival, locked, reason if unplaced) and `reroute_suggestion` (trigger, proposed changes, impact, decision, decided by). `combine_orders_list` gains `route_sequence` and `route_plan_id`.

**Scale.** At 1× a batch is ~124 stops per region, solved in seconds. At 100× a Lagos batch is ~12,000 stops: it is partitioned by sub-region and zone clusters and solved in parallel on stateless solver containers, within ~2 minutes per batch.

**Rough development period** (AI-accelerated, §14.5): Phase 4 (planning board, assisted and automated planning with sign-off) **~3 weeks**, then Phase 5 (live re-routing) **~2–3 weeks**. The manual planning board needs only the fleet map and ETAs, so it can start in parallel with Phase 3.

**Success measures** (added to §1.6): planner time per batch −70% against a Phase 0 baseline; distance per drop −15% against zone auto-assignment; planned on-time ≥ 95% at publish; ≥ 80% of plans accepted without edits before Automated mode is switched on; ≥ 85% of stops delivered in the planned order.

---

## 10. International orders

### 10.1 What exists today

| Finding | Detail |
|---|---|
| International regions are configured | Medusa regions **CA** (`ca`), **Europe** (`de, dk, es, fr, it, se`), **UK** (`gb`), **US** (`us`) |
| …but have **never** received an order | All-time orders are only in LG, FC, PH, IB (§3.5) |
| Carrier providers are **stubs** | `redstar-fulfillment` (RedStar Express, "international and domestic") and `rtg-fulfillment` calculate prices (RedStar has a zone/weight price table), but `createFulfillment` **does not call any carrier API**. It returns placeholder tracking numbers (`RS<timestamp>`, `RTG-<timestamp>`) and constructed URLs. No production order has used either |
| An **export fulfilment provider** skeleton exists | `pp-export-fulfillment` (`pricepally-export-fulfillment`) is registered in `medusa-config.ts`, with an "export-standard" option. Its pricing logic is commented out and it has no carrier calls. It signals intent for cross-border shipping, and is the natural place for the export carrier adapter (§10.3) |
| Domestic regions use **placeholder country codes** | LG → `lv` (+`ng`), FC → `al`, IB → `id`, PH → `pt`. These are real ISO codes (Latvia, Albania, Indonesia, Portugal), used as city stand-ins. ~45% of orders carry no shipping country at all |

**Implication:** there is no international order flow to track yet. The proposal therefore defines **how international tracking would plug in** and the prerequisites, without building it now. Building it now would add components with zero usage, which goes against the lean principle.

### 10.2 Two different meanings of "international order"

| Case | Example | Tracking shape | Priority |
|---|---|---|---|
| **A. Cross-border shipment** (export) | Customer in London orders Nigerian pantry items shipped to the UK | **Carrier milestones over days.** No live map | Only when the business launches it |
| **B. International buyer, local delivery** (diaspora) | Customer in Houston orders groceries for family in Lagos | **Same live tracking as any Lagos order**, plus buyer-abroad considerations. It's mostly the **gifting** flow (§11) | Likely the more valuable near-term case. Supported by this proposal |

### 10.3 Case A: cross-border tracking design (when launched)

- **No GPS, no map, no routing.** The tracking page shows a normalised **carrier timeline** and an **ETA in days**, plus a link to the carrier's own tracking page.
- **Milestones:**
  1. Order confirmed
  2. Packed & quality checked (existing ops stages)
  3. **Handed to carrier** (logistics admin; new ops status, or a Medusa fulfilment marked shipped with a real waybill)
  4. Export clearance
  5. In transit
  6. Arrived in destination country
  7. Import customs: **duties/taxes due** if shipped DAP
  8. Out for delivery (carrier)
  9. Delivered

  **Exceptions:** customs hold, unpaid duties, address problem, return to sender.
- **Data source: carrier APIs**, via a thin **adapter per carrier**:
  - It maps carrier status codes to the milestones above.
  - It runs as a scheduled job (existing BullMQ in the ops backend, or a timer in tracking-service), **polling every 2–4 hours**, or receives the carrier's webhook if one exists.
  - It stores carrier events in a small `tracking.carrier_event` table.
  - It reuses the `tracking_number` / `tracking_url` fields Medusa fulfilment labels already have.
- **No paid tracking aggregator** (AfterShip / 17TRACK are paid SaaS, not self-hosted). At low volume, one or two direct adapters are cheaper and simpler.
- **Notifications:** email and push first. International WhatsApp template messages are priced per destination country, and international SMS is expensive, so SMS should be avoided.
- **Timezones:** show times in the customer's local timezone (browser `Intl`), with Lagos time as secondary.
- **Returns:** return shipments are tracked through the same adapter (the providers already expose return-fulfilment hooks).
- **Load:** negligible (a few polls per shipment per day). **No new infrastructure**, just an adapter plus one table.
- **Out of tracking scope, but they decide what can be tracked:**
  - **Export restrictions on perishables:** fresh produce is largely not shippable. Dry or packaged goods only.
  - **Customs paperwork:** commercial invoice, HS codes.
  - **DDP vs DAP:** who pays duties.

**Prerequisites before Case A can be tracked:**
1. **Real carrier integrations** that replace the stubs: shipment creation, real waybill numbers, labels. Tracking can't exist without real waybills.
2. **Fix the placeholder country codes.** Domestic regions need real `country_code = ng`, with the city or state in `province`/`city` (or a `pp_region_code`). Otherwise real Portuguese or Albanian addresses would collide with Port Harcourt and FCT. **Tracking keys on the Medusa region (LG/FC/PH/IB), never on the address country, so it is unaffected** either way.
3. Decide which product catalogue is exportable, per destination region.

### 10.4 Case B: international buyer, local delivery (supported now)

Delivery is a normal domestic order. What changes is the **buyer's context**:

| Consideration | Handling |
|---|---|
| Buyer is in another timezone | Tracking page shows times in the viewer's timezone + Lagos time. Delivery windows are labelled ("12:00–15:00 Lagos time / 11:00–14:00 your time") |
| Buyer's phone may be foreign | Buyer messages default to **email + WhatsApp** (no international SMS). The recipient in Nigeria gets local WhatsApp/SMS. The existing gift-recipient phone validation (Nigerian numbers) is correct for this |
| Buyer can't check delivery in person | **Proof of delivery is pushed automatically** to the buyer: photo, recipient name, time. This is the single most valuable feature for this segment |
| Buyer can't coordinate availability | The **recipient gets their own tracking link** (§11) to set instructions and be reachable by the driver |
| Support contact out of Lagos hours | A self-service tracking page reduces "where is my order" contacts. Exceptions show clear next steps |
| Demand can't be measured today | Country codes are placeholders (§10.1), so record a `buyer_country` signal (billing country, phone prefix) in order metadata to size this segment |

---

## 11. Gifting (ordering for someone else)

### 11.1 What exists today

- **Gift metadata** lives under `metadata.pp_gift_data`:
  - `is_gift`
  - recipient name, email and phone (Nigerian number, validated to 13 digits)
  - `gift_alias`: the sender's display name
  - `gift_note`
  - `gift_note_type`: **digital** now; **printed** is planned, and a "printed gift card fee" setting already exists
- **The recipient's address becomes the shipping address.** The buyer's original addresses are saved (`pre_gift_shipping_address` / `pre_gift_billing_address`).
- **The ops backend receives `gift_data`** and currently flags `is_gift` for **printed** notes, so the floor includes the printed note.
- **Usage:** 17 gift orders in 90 days (0.2%), 16 with an alias (§3.5). Low today, but this is the flow diaspora buyers (§10.4) and festive-season gifting will use.
- **Digital gift cards** (313 in 90 days) are a separate product. They are delivered by email/SMS (with scheduled sending) and are not a physical delivery.

### 11.2 Two audiences, two links

Each gift order produces **two signed tokens** (same stateless HMAC scheme, `audience = buyer | recipient`, §4.2):

| Shown on tracking page | Buyer (sender) | Recipient |
|---|---|---|
| Milestones, promised window, ETA | ✅ | ✅ |
| Live map + driver card (once out for delivery) | ✅ | ✅ |
| Who it's from | — | Sender's **alias** if set, otherwise the sender's first name. Never the sender's full name, phone or email |
| Item list | ✅ | Configurable: shown, or **hidden until delivered** ("surprise") |
| Prices / totals | Never on the tracking page (the buyer sees them on the storefront order page) | Never |
| Gift note | ✅ | Digital note revealed on delivery (or on the page, as the sender chooses) |
| Edit delivery instructions / pin | ✅ | ✅ (the recipient knows the gate, landmark, etc.) |
| Reschedule | ✅ (subject to the batch rules in §12) | **Request only.** Sender or support confirms |
| Proof-of-delivery photo | ✅ **pushed automatically** | ✅ |
| Rate | Order and experience | Delivery and driver |

### 11.3 Notification policy

The sender picks a policy at checkout. It is a new gift field.

| Policy | Recipient receives | Sender receives |
|---|---|---|
| **Standard** (default) | Tracking link at dispatch ("A gift from *Ada* is on its way"), "driver nearby", delivered | Confirmed, out for delivery, delivered + PoD, exceptions |
| **Surprise** | Only "driver nearby" (so they're available to receive it) and delivered | Same as above |

**Notes:**
- Everything is sent through the **existing Medusa notification modules**. The recipient's email (`gift_recipient_email`) and phone are already captured.
- **Recipient messages are transactional only.** No marketing, since the recipient hasn't consented. Under NDPA, recipient data is processed only for this delivery and retained with the order.

### 11.4 Operations and driver handling

- **Flag every gift order** to ops, not only printed notes, so QCO/floor **leave invoices and price tags out of the bag** and include the printed note when present. This is a small change to how ops maps `is_gift` from `pp_gift_data`.
- **Drivers app** shows a 🎁 flag, the recipient's name and phone, and the sender alias.
  - The driver contacts **the recipient**, not the buyer.
  - The driver never mentions price or payment.
- **"Not available"** notifies both sides. The sender (or support) decides on rescheduling.
- **PoD photo:** the package at the door or handed over, with the recipient's name. Avoid photographing people's faces (privacy).

### 11.5 Edge cases

- **Recipient in a different region** from the buyer (e.g. a Lagos buyer sending to Abuja): the order's region, delivery batches and delivery fee must be the **recipient's**. Validate at checkout. Tracking follows the order region automatically.
- **Multiple recipients:** not supported today. A few line items carry a `recipients` field (8 orders), which appears to belong to gift-card purchases. If multi-recipient physical gifting launches, each recipient must become a **separate order or shipment with its own token and stop**. The tracking model is per order, so this works as long as ops creates one stop per recipient.
- **Anonymous gifts:** with an alias set, neither the recipient nor the driver ever sees the buyer's real identity.

---

## 12. Other product features and their effect on tracking

Most product features need **no new tracking components**. They change what the page shows, how ETA is estimated, or which existing flow handles a customer action.

| Feature (existing) | Usage (90 days) | Effect on tracking | Change needed |
|---|---|---|---|
| **Bundles** (`pp-bundle`: default items + swaps; line items carry `bundle_id`, `bundle_name`) | 11 orders | Group bundle lines on the order view. A swap or unavailable item inside a bundle shows as one exception ("1 item in *Party Jollof bundle* was swapped") | Snapshot groups lines by `bundle_id` |
| **Extra services** (cleaning, cutting, etc.: lines linked by `parent_variant_id`) | ~64% of orders | Longer floor processing, so a pre-dispatch status "Preparing your items (cleaning/cutting)" and a dispatch estimate that accounts for it | Pre-dispatch ETA allowance (§4.5) |
| **Promotions** (Medusa promotions + segments) and **batch discounts** (`batch_discount_*` on every order) | ~15% with adjustments | No prices on the tracking page. **Rescheduling to another batch can change the batch discount and delivery fee**, so reschedules must go through the **existing order-edit flow** (repricing, payment or wallet refund) or be support-only | Reschedule = deep link into existing order edit; no new pricing logic |
| **Order edits / unavailable items** (`edit-cut-off`, order-edit workflows, wallet refunds) | — | "You can edit this order until *cut-off*" with a link to the existing edit flow. Substitutions and unavailable items appear as exception milestones | Read `edit-cut-off` into the snapshot |
| **Premium delivery** (`is_premium_delivery`, premium batch schedules) | 151 (1.6%) | Narrower promised window. Ranked first in at-risk lists. Premium on-time rate reported separately | Flag in snapshot + reports |
| **Carry-to-floor** (`pp-carriage-configuration`, `carriage_config_floor`) | ~180 (1.9%), up to floor 11 | Longer service time at the stop (ETA). Driver sees "carry to floor N" | ETA coefficient (§4.5). Show the floor in the drivers app if not already shown |
| **Dynamic weight** (`weight_total_grams` on every order) | All orders | Heavy orders take longer to unload, and real vehicle capacities are needed for assignment | ETA coefficient. Replace the default driver capacity of 100 with real values |
| **Shopping lists / food plans** (`pp-shopping-list`, shared lists via `share_token`) | — | None: they are just a source for the cart. The resulting order is tracked normally | — |
| **Scheduled / recurring orders** (an OpenAPI spec exists for `POST /store/scheduled-orders`, but no implementation in `main`) | Not live | If launched: each occurrence is a normal order with its own token. Add an "upcoming deliveries" list, and reuse learned delivery points and instructions | None until launched |
| **Gift cards** (digital, scheduled send; printed-card fee setting) | 313 digital | Not physical: the order page shows message delivery status from the existing email delivery log. Printed cards travel inside a normal order (ops checklist) | — |
| **Wallet / loyalty / referral** | — | None required. Optional later: automatic goodwill credit or points for late deliveries, triggered from `stop_result` through the existing wallet/loyalty modules | Optional |
| **Donations** (`pp-donation`) | 0 | Monetary only, no effect | — |
| **Organisations / B2B quotes** (`organisation_*` metadata, `quote` module) | Low | Office deliveries: tracking link to the organisation contact. Windows should respect office hours | Later |
| **Carry-over orders** (ops `carry_over_orders`) | — | Exception "Moved to *date / batch*" + notification | Include in ops status publish |
| **Several orders to the same address in one batch** | — | Treat as **one stop**: "Arriving together with order #48213". One "nearby" message, not several | Stop de-duplication by delivery point in tracking-service |

---

## 13. Security and compliance

- **Tracking token:** HMAC-signed, includes an audience (`buyer`/`recipient`) and an expiry (e.g. 24 h after delivery), no PII in the token.
- **Gift privacy:** recipients never see the buyer's full identity, prices or payment details. Recipient contact data is used only for transactional delivery messages (§11.3).
- **The snapshot reveals minimal data:**
  - the driver's first name and vehicle
  - their position **only while this customer's stop is next or ≤ 2 stops away**
  - never other customers' locations
- **Staff endpoints** use ops tokens with existing role checks (`customer experience`, `logistics admin`, `admin`).
- **NDPA 2023:**
  - Location is collected only on active trips.
  - Retention is 30 days for history.
  - The learned delivery point is stored against the order. Consent follows the existing `pp-consent` handling.
- **Rate limiting:** per token and per IP on public endpoints, at nginx and in the service.
- **Logs:** tracking logs flow into the shared Loki. **Never log tokens, phone numbers, addresses or precise customer coordinates.** Log order and driver IDs only.
- **Partner access:** partner tracking reuses the gateway's HMAC signing, scopes and rate limits. There is no separate partner auth in tracking-service.

### 13.1 Threat model (summary)

| Threat | Example | Controls |
|---|---|---|
| Tracking link leaked or forwarded | Link shared on social media | Minimal data on the page; position only near the customer's stop; no address, prices or phone numbers; links expire after delivery (configurable); support can **revoke** a token (per-order revocation key in Redis) |
| Token guessing or enumeration | Brute-forcing tokens or order IDs | 128-bit HMAC tokens; no endpoints keyed by guessable IDs on the public API; rate limits per IP and token; `404` and `401` responses indistinguishable in timing |
| Scraping the fleet | Competitor harvesting driver positions | Fleet endpoints are staff-only (ops token + role); public snapshot shows one driver near one stop only |
| Driver GPS spoofing | Mock-location apps faking deliveries | Mock-location flag, speed and teleport checks, delivery-point vs address distance check, PoD photo; flagged for review, never silently accepted |
| Stolen driver token | Pinging as another driver | Short-lived ops tokens; device binding (token tied to device ID at login); anomaly checks (two devices at once) |
| Replayed driver pings | Re-sending old points | Timestamp window checks; monotonic per-trip sequence; idempotent ingest |
| Abuse of the public API (denial of service) | Flooding polls | nginx micro-cache + rate limits; snapshot read path never touches the database; `next_poll_s` can be raised centrally |
| PII in logs | Phone numbers in Loki | Structured logs with an allow-list of fields; redaction tests in CI |
| Insider misuse of history | Tracking a driver off-shift | Collection only on trips; 30-day retention; replay access is role-gated and audited (`pp-audit-log`) |
| Gift privacy | Recipient learns the buyer's identity or price | Recipient view rules (§11.2); alias enforced on the server |
| Partner webhook spoofing | Fake status pushed to partners | Webhooks signed with the partner's HMAC secret; timestamp + replay window, the same scheme as the gateway |
| Ops-token verification key exposure | Key copied from config | Verification key held in the host's secret store (or env file outside git, as ops does today); rotation procedure documented; tracking only **verifies**, never issues, ops tokens |

---

## 14. Development plan

### 14.1 Team (lean)

| Role | Allocation |
|---|---|
| Tech lead | 0.5: contracts, decision gate, reviews |
| Backend engineer | 1: tracking-service (TS in Phase 1, Rust from Phase 2) + ops/Medusa hooks. Rust upskilling or pairing budgeted during Phases 0–1 |
| Frontend engineer | 0.5–1: storefront tracking page, ops-app map, Medusa admin widget |
| Mobile engineer | 0.5: drivers-app location reporting + PoD photo |
| QA / sim | 0.5: `pp-sim` scenarios, pilot measurement |

### 14.2 Code layout (within existing repos where possible)

```text
pricepally-tracking/                 # only new repo (created in Phase 2 for the Rust service)
  src/                               # Rust tracking-service
  sim/                               # pp-sim + scenarios/
  regions/                           # polygons + map-data script
  contracts/openapi.yaml             # driver, public snapshot, staff endpoints (shared by TS and Rust)
pp-2.0/                              # + token signing subscriber, tracking_url in templates,
                                     #   tracking-event admin route, admin widget
pricepally-operations-backend/       # + status publish (Redis in Scenario A / signed webhook in Scenario B),
                                     #   PoD photo, tracking schema migration,
                                     #   src/modules/tracking + main.tracking.ts (Phase 1 TS service)
                                     #   src/modules/route-planning + route_plan tables (Phases 4–5)
storefront/                          # + /track/[token]
ops web app / drivers app            # + map view, planning board / + location reporting, ordered route
```

### 14.3 Phases

| Phase | Duration | Deliverables | Exit criteria |
|---|---|---|---|
| **0. Decision gates + contracts** | 1–2 wks | OpenAPI contract; **ops-box capacity measurement → Scenario A or B** (§16.3); **confirm Rust for Phase 2** with a 2-day spike (Rust vs TS ingest + snapshot at 10× and 100× on the target hardware) → ADR; region polygons + PMTiles extract; `pp-sim` skeleton (orders + ops modes) | Scenario chosen; ADR signed; tiles served from S3; sim places and advances orders on dev |
| **1. Milestone tracking (no map), TypeScript** | 2–3 wks | TS tracking process in the ops backend repo; token signing (buyer + recipient audiences) + tracking link in existing messages; gift notification policy (§11.3); snapshot endpoint (milestones + promised window); storefront tracking page (timeline); support widget (timeline); **`tracking` object in partner order responses via the partners gateway**; Grafana dashboard for tracking | Staging synthetic day correct end to end; internal staff pilot in production |
| **2. Live location + ETA, Rust** | 3–5 wks | **Rust tracking-service** (same contract) takes over `/v1/driver/*`, then `/v1/track/*` via nginx route switch; driver location ingest + demand-driven intervals; drivers-app background location (+ gift flag, carry-to-floor shown); live map (MapLibre + PMTiles); heuristic ETA (incl. floor/weight service time); PoD push to gift buyers; "driver nearby" notification; ops-app fleet map; `pp-sim` fleet + viewers modes; 10× load run | Position age p95 ≤ 6 s when near; ETA p80 error ≤ 10 min in sim; pilot: 5 drivers in one Lagos zone |
| **3. Hardening** | 2–3 wks | PoD photo on tracking page; breadcrumb replay; at-risk list; delivery SLA report; **add Valhalla only if the ETA target is missed in the pilot**; 100× load run | All Lagos drivers live; then FCT, PH, Ibadan |
| **4. Route planning** | 3–4 wks | `route-planning` module and plan tables in the ops backend; planning board in the ops web app (manual mode, live validation); VROOM solver container behind `RouteSolver` and a region-scoped Valhalla container for the travel-time matrix; assisted mode (locks, re-optimise, compare); automated mode with sign-off, deadline and fallback; publish through ops (`route_sequence`); ordered route in the drivers app; `pp-sim` planning comparisons | Solver plans beat zone auto-assignment in `pp-sim` (km, on-time); a shadow week with planners; then assisted mode live in Lagos |
| **5. Live re-routing** | 2–4 wks | Triggers from tracking (at risk, silent, not available, late additions, closures); suggestions with ETA and km impact; one-click accept; auto within guardrails; route-update acknowledgement; vehicle-issue button; planned vs actual report | Re-route suggestions within 60 s in `pp-sim` chaos runs; guardrails hold; pilot in one Lagos zone |
| **Later** | as needed | Items from the "optional / later" list (§9) | Each has its own trigger |

### 14.4 Practices
- **Contract-first:** OpenAPI in the repo, reviewed by Medusa, ops and mobile owners.
- **Each feature ships with a `pp-sim` scenario** and a metric on `/metrics`.
- **Feature flags per region** (existing `pp-feature-flag`). No big-bang launch.

### 14.5 Development period (AI-accelerated, rough)

Development uses AI coding assistants wherever it is safe, to minimise development time. Rough periods (not target dates):

| Phase | Conventional | AI-accelerated | Cumulative (AI-accelerated) |
|---|---|---|---|
| 0. Decision gates + contracts | 1–2 wks | **~1 wk** (measurement runs in parallel) | ~1 wk |
| 1. Milestone tracking (TypeScript) | 2–3 wks | **~2 wks** | **~3 wks: milestone MVP live** |
| 2. Live location + ETA (Rust hot path) | 3–5 wks | **~3 wks** | **~6 wks: live tracking pilot** |
| 3. Hardening + Lagos rollout | 2–3 wks | **~2 wks** | **~8 wks: Lagos-wide** |
| 4. Route planning | 3–4 wks | **~3 wks** (the manual board can start alongside Phase 3) | **~11 wks: route planning live** |
| 5. Live re-routing | 2–4 wks | **~2–3 wks** | **~14 wks: re-routing live** |
| Other regions | flag flips | — | after Lagos is stable |

The drivers-app release cycle (app-store review) and driver training are the main non-code dependencies. Start them in Phase 1 so they don't hold up Phase 2.

**Where AI accelerates (safely):**
- Scaffolding services, modules and admin pages from the OpenAPI contract and settings schemas.
- Generating typed clients for the storefront, ops web app, drivers app and partners gateway from the contract.
- Writing unit and contract tests, **`pp-sim` scenarios**, and load scripts. The simulation suite gives a fast, objective check of AI-written code.
- Carrier and partner adapters, data mappings, migrations drafts, documentation and runbooks.
- Porting the Phase 1 TypeScript logic to the Rust hot path against the same contract tests, then reviewing the result.

**Guardrails:**
- **Human-written or line-by-line human-reviewed:** authentication and token signing (HMAC), privacy and visibility rules, RBAC checks, infrastructure / IAM / security-group changes, database migrations on shared databases.
- **No production data or secrets in AI tools.** Use the simulation's synthetic data and aggregate statistics only.
- **Every change goes through PR review and the existing CI checks** (SonarQube and the force-push detector exist in the org's workflows). Contract tests and the `smoke-dev-region` sim run on every PR.
- **AI-generated Rust** must pass `clippy` and the contract tests, and get a focused review of `unsafe` (avoid it), panics on input, and async-runtime blocking.
- **Load and security tests** (§7, §13.1) run before each rollout step, whoever wrote the code.

---

## 15. Integration plan

### 15.1 Changes per existing system (all additive)

| System | Change | Size |
|---|---|---|
| **Medusa (`pp-2.0`)** | 1) Subscriber on `order.placed` generates the signed tracking token(s) (buyer, plus recipient for gifts) and stores the URLs in order metadata. Add a gift `notify_policy` field (standard/surprise) to the existing checkout gift data. 2) Add `tracking_url` to existing WhatsApp/SMS/email/push templates. 3) Admin route `POST /admin/pp-operations/orders/:id/tracking-event` → existing notification modules ("nearby", "running late"). 4) Admin widget on the order page | Small |
| **Ops backend** | 1) Publish `{order_id, driver_id, status, stage, ts}` where driver audit / stage / assignment changes are already written. **Scenario A:** ops Redis channel `tracking:order-status`. **Scenario B:** HMAC-signed HTTP webhook to tracking-service over the private network, queued and retried with the existing BullMQ. 2) PoD photo on deliver (same mechanism as `qco_photo`). 3) Migration for the `tracking` schema. 4) Allow tracking-service (service account) to call `getDriverCombineOrdersListAssigned`. 5) Map `is_gift` for **all** gift orders (not only printed notes) so the bag excludes invoices. 6) Include carry-over moves in the status publish. 7) **Route planning** (Phases 4–5, §9.6): `route-planning` module, plan tables, `route_sequence` and `route_plan_id` on `combine_orders_list`, solver adapter, re-route suggestions | Small (1–6); medium (7) |
| **Storefront** | `/track/[token]` page (timeline, map, ETA, driver card), plus a link from the order page | Medium |
| **Ops web app** | Fleet map view (polls `/v1/fleet`), at-risk list; route planning board and re-route queue (Phases 4–5) | Medium |
| **Drivers app** | Background location reporting (§8), PoD photo capture; ordered route, "route updated" acknowledgement and "vehicle issue" button (Phases 4–5) | Medium |
| **Infra** (`pricepally-automation`) | Per §16: Scenario A = add the tracking service to the `ops-prod` compose (same `nginx-proxy` labels, logs via existing Promtail); Scenario B = one Terraform `ec2` instance (isolated VPC or via tailnet) + compose + Promtail. Grafana dashboard + alerts for freshness. PMTiles files in S3 either way | Small |
| **Partners gateway** (`pricepally-partners`) | Add a `tracking` object (milestone, ETA, `tracking_url`) to `GET /orders/:id` and `GET /orders?external_reference=`, proxied from tracking-service through the existing Medusa contract. Optional **signed status webhooks** to partners, using the same HMAC scheme. Send the **recipient tracking link to the delivery-address phone**, which resolves the gateway's open notification decision | Small–medium |

### 15.2 Rollout

1. **Shadow mode.** Tokens are generated and snapshots computed, but no links are sent. Compare snapshot milestones with ops state daily.
2. **Internal pilot.** Staff orders get links. Support uses the widget.
3. **Milestone tracking for customers**, region by region (Lagos first, at 89% of volume) behind feature flags.
4. **Live location pilot.** 5 drivers in one zone, then all of Lagos, then the other regions.

### 15.3 Failure behaviour and rollback

| Failure | Behaviour |
|---|---|
| tracking-service down | Ops, Medusa and the drivers app are unaffected. The tracking page shows the last known milestone with "live updates paused". Existing WhatsApp/email milestones continue |
| Driver app not updated / location denied | Milestone-only tracking for that driver's orders |
| Redis pub/sub message missed | Snapshot self-heals on the next trip refresh from ops (≤ 60 s) |
| Valhalla (if added) down | Falls back to the heuristic ETA |
| Full rollback | Turn off the region flag and remove `tracking_url` from templates. All upstream changes are additive |

### 15.4 Ownership
- **Tracking:** backend engineer + tech lead.
- **Medusa and ops hooks:** respective repo owners review.
- **Drivers-app changes:** mobile team.
- **Contract changes:** need sign-off from consumers.

---

## 16. Hosting scenarios: the shared ops/ERPNext server

The ops backend runs in Docker on the **`erpnext-dev` EC2 box: m5.large (2 vCPU / 8 GB), covered by the existing m5 Savings Plan**. It shares the box with the ERPNext stack (backend, MariaDB, workers, `nginx-proxy`, `acme-companion`), its own Redis container and Promtail. The box sits in an **isolated VPC** with no peering to the main VPC or ElastiCache, and is **not** on the overnight-shutdown schedule. Whether tracking can live there depends on measured headroom (§16.3).

> **Early read:** ERPNext (MariaDB + workers) on 8 GB of RAM typically leaves limited headroom, so **Scenario B is the likely outcome**. The measurements in §16.3 decide.

### 16.1 Scenario A: the box has spare capacity

**Layout**

```mermaid
flowchart LR
  subgraph OpsBox["Existing ops/ERPNext EC2 box"]
    NP[nginx-proxy + acme]
    OPS[ops-prod container]
    TRK["tracking container<br/>(TS → Rust)<br/>cpus 0.5 · mem 256 MB"]
    RD[(ops Redis)]
    ERP[ERPNext]
  end
  PG[(ops Postgres)]
  NP --> OPS & TRK
  OPS -- pub/sub tracking:order-status --> RD --> TRK
  TRK --> RD
  TRK --> PG
  OPS --> PG
```

**How it works:**
- tracking-service is one more service in the existing `ops-prod` compose file.
- It gets its own `VIRTUAL_HOST` (e.g. `track-api.pricepally.com`), so `nginx-proxy` routes it and `acme-companion` issues TLS automatically. No manual nginx config.
- **Ops → tracking** uses ops Redis pub/sub. Tracking's hot state lives in the same Redis under a `trk:` prefix (or a separate logical DB index).
- **History** goes to the ops Postgres `tracking` schema.
- **Logs:** picked up automatically by the box's existing Promtail and shipped to Loki (§3.3a).
- **Hard resource caps** protect ops and ERPNext: `cpus: 0.5`, `mem_limit: 256m`, plus a Redis `maxmemory` budget for `trk:` keys. nginx rate limits apply to `/v1/track/*` and `/v1/driver/*`.
- **Valhalla** (if added later) goes here only if ≥ 2 GB RAM remains free after the measurements in §16.3. Otherwise it goes to a small instance as in Scenario B.

| Aspect | Assessment |
|---|---|
| **Extra cost** | **~$0** (plus S3 for tiles, which is negligible) |
| **Time to deploy** | Fastest: same compose, same deploy runbook (`docker compose … up -d tracking`) |
| **Latency** | Lowest: Redis and ops are local |
| **Main risk** | **Noisy neighbour / shared blast radius.** A traffic spike on tracking, or an ERPNext batch job, can degrade the others. A box failure takes down ops, ERPNext *and* tracking together |
| **Mitigations** | Container caps; rate limits; tracking's read path never touches Postgres; CloudWatch/Grafana alerts on box CPU, memory and swap (node-exporter already exists); the tracking page degrades to "live updates paused" |
| **Language note** | Both fit. The **Rust** binary (~50 MB RAM) leaves much more headroom than a Node process (~150–250 MB) on a shared box, which is one more reason to move the hot path to Rust in Phase 2 |
| **Exit triggers → move to Scenario B** | Any of the following: box CPU p95 > 60% at peak (Fri 09:00–11:00) for a week; free RAM < 1 GB; tracking throttled by its cap; ~10× volume reached; or ERPNext/ops owners request isolation. The move is a DNS/compose change plus switching ops → tracking from Redis pub/sub to the webhook (already supported) |

### 16.2 Scenario B: the box has no spare capacity

**Layout**

```mermaid
flowchart LR
  subgraph OpsBox["Existing ops/ERPNext EC2 box (unchanged)"]
    OPS[ops-prod]
    RD[(ops Redis)]
    ERP[ERPNext]
  end
  subgraph TrkBox["New: tracking instance (ARM, same VPC)"]
    NP2[nginx-proxy + acme]
    TRK["tracking container<br/>(TS → Rust)"]
    TR[(tracking Redis<br/>small Valkey/Redis container)]
    V["Valhalla (if added)"]
  end
  PG[(ops Postgres)]
  OPS -- "signed webhook (BullMQ retry)" --> NP2 --> TRK
  TRK -- "assigned stops (cached)" --> OPS
  TRK <--> TR
  TRK --> PG
  TRK -. route/ETA .-> V
```

**How it works:**
- **One new small instance**, defined with the existing Terraform `ec2` module in `pricepally-automation`.
  - **Placement option 1:** in the **ops box's isolated VPC**, for direct private access to ops. Security groups are locked to the two hosts.
  - **Placement option 2:** in the **main VPC**, reaching ops privately over the **existing Headscale tailnet**.
  - Either way it uses the same Docker + `nginx-proxy` + `acme-companion` pattern as ops, plus the same Promtail compose for logs, so the team operates it the same way.
- **Instance size:**
  - **t4g.small** (2 vCPU / 2 GB, ~$12/month on-demand) without Valhalla.
  - **t4g.medium** (4 GB, ~$25/month) with Valhalla.
  - Savings plans reduce either by ~30–40%. **Check first** whether the existing **m5 Savings Plan** has unused commitment. If it does, an `m5.large` may effectively cost nothing extra, at the price of x86 instead of ARM.
- **Its own small Redis** for hot state (a container capped at ~256 MB). This avoids exposing the ops Redis container across hosts.
- **Ops → tracking** uses an **HMAC-signed HTTP webhook** on status changes. It is sent through ops's existing BullMQ queue, so it retries and survives tracking downtime. Tracking re-pulls a driver's stop list from ops on each webhook and every ≤ 60 s, so it self-heals.
- **History:** written to the ops Postgres `tracking` schema over the private network, if ops Postgres is reachable (e.g. RDS). If ops Postgres is a container on the ops box, use a small Postgres container on the tracking instance instead (§18, question 4).

| Aspect | Assessment |
|---|---|
| **Extra cost** | **~$12–25/month** (one small instance; more only at 100×) |
| **Time to deploy** | +1–2 days: provision the instance, DNS, security groups, deploy pipeline |
| **Latency** | +1–2 ms per call to ops over the private network. Irrelevant at a 3–15 s refresh |
| **Benefits** | **Isolation:** tracking spikes cannot hurt ops/ERPNext and vice versa. Independent scaling and deploys. Clean path to 100× (§6.3: add replicas behind this instance's nginx, or a second instance) |
| **Main risk** | One more host to patch and monitor. Mitigated by the same Docker/`nginx-proxy` pattern and runbook as ops |
| **Language note** | **Rust matters more here.** At 10× a single t4g.small comfortably runs the Rust service, Redis and nginx. The TS service at 10× is likely to need the 4 GB size. At 100×, Rust needs ~2–3 small instances against ~4–8 Node processes, roughly halving the instance cost of the tracking tier |

**Alternatives considered for Scenario B** (not recommended):

| Alternative | Why not |
|---|---|
| Vertically resize the shared box | Keeps the shared blast radius, and the resize means downtime for ops and ERPNext |
| Move ERPNext off the box | Larger organisational change, outside this project's scope |
| Run tracking on the Medusa EC2 fleet | Couples to the Medusa AMI pipeline, and the ops box's isolated VPC complicates the private path to ops |

### 16.3 How to choose (Phase 0, ~2 weeks of measurement)

Measure the ops/ERPNext box over **at least two weeks, including Fridays 09:00–11:00 and ERPNext scheduled jobs**:
- CloudWatch CPU (p95, max), plus memory and swap via the CloudWatch agent
- `docker stats` per container
- `free -m`, disk I/O wait (`iostat`)
- `redis-cli info memory` on the ops Redis

| Signal at peak | Scenario A (co-locate) | Scenario B (dedicated) |
|---|---|---|
| CPU p95 | < 40% | ≥ 40%, or bursty spikes > 80% |
| Free RAM (excl. cache) | ≥ 1.5 GB (≥ 3 GB if Valhalla will be co-located) | below that |
| Swap use | none | any sustained swapping |
| Disk I/O wait | < 5% | ≥ 5% |
| Ops / ERPNext owners | comfortable sharing | prefer isolation |

**Recommendation:**
- If the numbers are borderline, **choose Scenario B**. It costs ~$12–25/month, buys isolation for a customer-facing service, and is where tracking ends up by ~10× anyway.
- If there's clear headroom, **start with Scenario A** to save a little cost and setup. The ops → tracking webhook should be built from day one (with Redis pub/sub as the local fast path), so the move to B is a config change.

---

## 17. Evolution: from order tracking to Pricepally Logistics

**Vision.** Pricepally owns its logistics end to end:
- **first mile** from farmers and vendors
- **middle mile** between states and hubs
- **last mile** to customers

Over time it **offers that network as a service** to partners and farmers. The tracking ecosystem in this proposal is the first building block: whoever can see every shipment can eventually plan, price and sell them.

This section is a roadmap, not a commitment. Each stage starts only when its **trigger** is met, keeping the lean principle (§4.1).

### 17.1 Building blocks already in progress

| Workstream | Where (branch, not yet in `main`) | What it has | Logistics relevance |
|---|---|---|---|
| **Partners API** | Gateway: **`pricepally-partners`** (NestJS; endpoints, validation, signing, rate limits done). Medusa side: `pp-2.0` → `partners-integration-3` (in progress) | `pp-partner` accounts. **Scoped API keys** (`catalog:read`, `wallet:read`, `orders:write`) with **HMAC request signing** and secret rotation. Partner catalogue, regions and **region areas**. **Wallet-funded checkout** with delivery-area, date and **batch** selection (same capacity rules as the storefront). Partner order reads by id or `external_reference`. Idempotent, signed writes | Partner orders are delivered by the own fleet and **already look like web orders to ops** (same metadata). So **partner tracking (Stage 3a) is nearly free once Stage 0 exists**: expose the same snapshot through the gateway. Later: **delivery-only bookings** |
| **Farmers project** | `pp-2.0` → `feat/pp-farmers` (+ admin list/detail, status workflow, email branches) | `pp-farmers` submissions: farm state, LGA, nearest city, partner type (smallholder / processor / aggregator), weekly supply range, availability months, **`can_deliver_to_hub`, `vehicle_available`, `cold_storage`, `logistics_notes`**, settlement preferences. Status flow: New → Contacted → Verified → Onboarded | The onboarding form already captures **first-mile logistics capability**. That is the seed of inbound pickup planning |
| **Procurement** | `main`: `pp-procurement`, vendors synced from Odoo, purchasing officers, market returns | Purchase flow and vendor master | Inbound shipments (vendor or farm → hub) can be tracked like outbound ones |
| **Invoxa** (prototype) | `pricepally-invoxa` (Next.js): photo of a paper invoice → vision-model extraction → **draft ERPNext Purchase Receipt**, with a log of human corrections | **Hub intake for the first mile:** digitise farmers' and vendors' paper invoices, waybills and delivery notes when goods arrive. That closes the inbound shipment with structured data, in the same way PoD closes an outbound one |
| **Own-fleet pricing** | `main`: `pp-fulfillment` components (area rate, batch discount, dynamic weight, carriage) | A working **rate engine** | Becomes the **rate card** for partner delivery bookings |
| **Carrier adapters** | Designed in §10.3 | Carrier milestone normalisation | The same pattern onboards **3PL / partner fleets** for overflow and interstate legs |

### 17.2 Stages

| Stage | Scope | Trigger to start | Main additions (reuse first) |
|---|---|---|---|
| **0. Order tracking** *(this proposal)* | Last-mile visibility for Pricepally orders | Now | tracking-service, tracking page, drivers-app location (§4) |
| **1. Own the last mile fully** | Dispatch planning, fleet and driver management, proof of delivery, returns | Stage 0 live in all regions, or around 10× volume, or manual dispatch becoming a bottleneck | Route planning and re-routing are **pulled forward into this proposal** (Phases 4–5, §9.6); Stage 1 extends them to fleet management. Zone polygons (PostGIS extension on ops Postgres). Vehicle records (documents, maintenance, fuel). **Driver earnings per drop.** Reverse logistics for returns, extending the existing market-returns flow. Cost-per-drop reporting |
| **2. First mile: farmers and vendors → hubs** | Scheduled pickups from farms and vendors; consolidation points; interstate trunk legs to Lagos/Abuja hubs; cold chain | Farmers project live and inbound supply significant (e.g. > 20% of volume from onboarded farmers) | **Inbound shipments** in the same tracking model. Pickup stops in the drivers app (same app, new stop type). Collection points per LGA / nearest city. Trunk legs via own trucks **or partner carriers** (adapter pattern, §10.3). Cold-chain flag (from `cold_storage`), with optional temperature logging. **Purchasing officers and QCI see inbound ETAs** so floor planning starts before goods arrive |
| **3. Logistics for partners** | (a) **Tracking for partner orders.** This can be **pulled forward to ship with Stage 0 Phase 1–2**, since it is mostly gateway plumbing (§15.1). (b) **Delivery-as-a-service:** partners book Pricepally's fleet to deliver *their own* goods | Partners API live, plus partner demand | (a) New `tracking:read` scope, per-order snapshot endpoint, **signed webhooks** (reuse the partner HMAC util), white-label tracking link. (b) **Delivery-only orders** (pickup, drop-off, parcel size/weight, window) priced with the `pp-fulfillment` rate engine, paid from the partner wallet. Capacity shared with own orders via batch capacity rules |
| **4. Farmers as shippers / marketplace logistics** | Farmers and aggregators ship produce to buyers (including Pricepally) on the network; settlement tied to delivery | Stages 2 and 3 proven | Farmer-facing booking and status via **WhatsApp/SMS/USSD** (many farmers won't use an app). Payout triggered by proof of delivery, honouring the existing `settlement_window`. Quality checks at hub before acceptance |
| **5. Pricepally Logistics as a product** | Multi-tenant logistics for third parties; SLA contracts; mixed fleet (own + 3PL + independent riders) | Stage 3 revenue justifies a separate unit | Tenant isolation, contracts and invoicing, insurance and claims, cash-on-delivery reconciliation, public API docs, partner dashboard, **dedicated logistics-core service** (see §17.4) |

### 17.3 Design choices to make now (cheap) to keep these doors open

These cost little in Phases 0–2 but avoid rewrites later:

1. **Key tracking by a generic shipment reference, not only `order_id`.** Use `shipment_ref` with a source prefix: `order:<id>` now; `po:<id>`, `partner:<partner_id>:<ref>`, `farm:<submission_id>:<ref>` later. Snapshot, history and `stop_result` use it. Tokens carry it.
2. **Stops have a type** (`dropoff` now; `pickup` later) and a **direction** (`outbound` / `inbound`). These are one column each.
3. **Tokens and APIs carry an `audience` / `tenant`** (already `buyer`/`recipient`, §11). Add `partner:<id>` when Stage 3 starts. No schema change.
4. **The OpenAPI contract is public-ready:** versioned (`/v1`), stable IDs, no internal fields leaked. Partner tracking (Stage 3a) is then mostly exposing the same snapshot under partner auth.
5. **Carrier abstraction:** "own fleet" is just one carrier. International carriers (§10.3), 3PLs and partner fleets plug in through the same adapter interface.
6. **Rust hot path (§4.6):** multi-tenant tracking multiplies viewers and pings far beyond Pricepally's own orders. This is the strongest long-term argument for Rust.
7. **Keep pricing in `pp-fulfillment`** (Medusa), and keep dispatch authority in the ops backend, until Stage 5. Don't fork the rate or assignment logic early.

### 17.4 When the lean architecture should grow

Several components removed in §4.1 come back **only** when a stage needs them:

| Component | Returns at | Why |
|---|---|---|
| Route optimisation (VROOM) | **Pulled forward to Phases 4–5 (§9.6)** | Part of this proposal. Stage 2 adds pickup stops and multi-depot planning |
| PostGIS zones (extension on ops Postgres) | Stage 1–2 | Collection points, service areas and partner coverage need real geometry |
| Dedicated logistics-core service (dispatch, fleet, bookings, rating), extracted from the ops backend | Stage 3b–5 | Third-party bookings shouldn't depend on Pricepally's order pipeline. Ops keeps floor and QC |
| Message bus (NATS or similar) | Stage 3–5 | Multiple tenants and consumers need replayable event streams and partner webhook fan-out |
| Valhalla (if not already added) | Stage 2 | Interstate trunk legs and pickup routing need road-accurate times |
| Dedicated hosting tier | Stage 3+ | Scenario B (§16.2), scaled out per §6.3 |

### 17.5 Business, regulatory and operational considerations (Nigeria)

| Area | Consideration |
|---|---|
| **Licensing** | Carrying goods **for third parties** (Stages 3–5) is courier/logistics activity, which is regulated by **NIPOST** (Courier & Logistics Regulatory Department) under its licensing regime. Obtain the appropriate licence before offering delivery to partners. Delivering Pricepally's own orders (Stages 0–2) is not affected. *(Confirm the current requirements with legal.)* |
| **State rules** | Lagos restrictions on commercial motorcycles in several LGAs affect bike-based delivery. Check route coverage and rider registration. Interstate haulage needs vehicle permits and roadworthiness documents (tracked in fleet records, Stage 1) |
| **Insurance and liability** | Goods-in-transit insurance; a claims process for damage or loss; partner contracts that define liability limits |
| **Food safety and cold chain** | Perishables from farms need temperature-appropriate handling and transit-time limits. Processed foods from partners may carry regulatory labelling obligations (NAFDAC) |
| **Data protection (NDPA)** | Partners' end-customer data processed by Pricepally needs **data processing agreements**. Tenant isolation for tracking data. Farmer bank details (already captured in submissions) must stay restricted to settlement |
| **Tax** | VAT on delivery services sold to third parties. Invoicing per partner |
| **Payments** | Partner wallet funding (the partner API notes that self-service funding isn't built yet). Cash on delivery would need reconciliation and driver cash handling |
| **Fleet model** | Own vehicles vs contracted riders vs 3PL overflow. Driver classification and pay per drop. Utilisation across own and partner orders |

### 17.6 Metrics that signal readiness for each stage

| Metric | Why it matters |
|---|---|
| Cost per drop and drops per driver-hour (own fleet) | Can Pricepally deliver cheaper than a 3PL? That is the premise of selling logistics |
| On-time % within the promised window, and failed-delivery rate | Service quality partners would be buying |
| Fleet utilisation by batch (idle capacity) | Spare capacity in off-peak batches (e.g. B/C/D vs A, §3.5) is what can be sold first, at low marginal cost |
| Inbound lead time and spoilage (farm → hub) | First-mile value for procurement margins |
| Partner order share and tracking API usage | Demand for Stage 3 |

---

## 18. Open questions

1. **Ops box measurements** (§16.3) to pick Scenario A or B. *Decided by: Tech Lead, Tech Team Lead.*
2. **Rust capacity:** can the team staff or upskill one engineer for the Phase 2 Rust service (§4.6)? If not, the TS service carries Phase 2. *Decided by: Tech Lead, Tech Team Lead.*
3. **Ops web app:** confirm its stack and repo (host for the fleet map). *Decided by: Tech Lead, Tech Team Lead.*
4. **Ops Postgres:** where it's hosted (RDS or a container on the ops box). This decides where tracking history lives in Scenario B. *Decided by: Tech Lead, Tech Team Lead.*
5. **Drivers app:** confirm React Native, owner, and release cadence for background location. *Decided by: Tech Lead, Tech Team Lead.*
6. **Pin-drop at checkout:** in scope for the storefront team? It strongly improves ETA and "nearby" accuracy. *Decided by: Product Lead.*
7. **Driver contact:** *now a setting* (§4.9: call / WhatsApp / both / hidden). The remaining question is only whether masked numbers (a paid service) will ever be needed. *Decided by: Product Lead.*
8. **Seasonality:** pre-July-2026 data to validate the 3× spike factor. *Decided by: Tech Lead, Tech Team Lead.*
9. **Lagos boundary:** how far into Ogun State delivery reaches (polygon extent). *Decided by: Product Lead, with Operations.*
10. **International intent:** is cross-border shipping (§10.2 Case A) on the roadmap, and with which carrier(s)? If yes, the stub providers must be replaced with real integrations first (§10.3). *Decided by: Company Lead.*
11. **Placeholder country codes:** who owns migrating domestic regions to `ng` + city/state fields (§10.3 prerequisite 2)? *Decided by: Tech Lead, Tech Team Lead.*
12. **Gift policy defaults:** *now settings* (§4.9). Review the proposed defaults (Standard; item list hidden until delivered). *Decided by: Product Lead.*
13. **Rescheduling:** *now a setting* (§4.9: off / request / self-service via order edit). Review the default (`request`). *Decided by: Product Lead.*
14. **Pricepally Logistics ambition (§17):** which stage is the 12–18-month target? This decides whether the cheap design choices in §17.3 are worth adopting from Phase 0 (recommended: yes). *Decided by: Company Lead.*
15. **Partners API timeline:** when does the Medusa side (`partners-integration-3`) merge, and should partner order tracking (`tracking` in order responses + webhooks) ship with it? Recommended: in Phase 1–2, with the tracking link sent to the delivery-address phone as the answer to the gateway's open notification decision. Also, where is the partners gateway deployed? Its deployment doc is still a TODO. *Decided by: Company Lead (timeline); Tech Lead, Tech Team Lead (deployment).*
16. **Farmers project scope:** does it include pickup logistics (first mile), or onboarding only for now? Who owns inbound transport today? *Decided by: Company Lead, with the Product Lead.*
17. **Third-party delivery licensing:** legal review of NIPOST courier licensing before any delivery-as-a-service offer (§17.5). *Decided by: Company Lead.*
18. **Support-channel baseline:** where do "where is my order?" contacts arrive today (WhatsApp Business, phone, CRM), and can they be tagged from Phase 0 to measure the −50% target (§1.6)? *Decided by: Product Lead, with customer experience.*
19. **Bulk status recording:** the data shows delivery statuses are mostly recorded in bulk (§3.5). Is this a drivers-app limitation (connectivity, UX) or a process habit? The answer shapes the Phase 2 driver UX. *Decided by: Product Lead, with Operations.*
20. **Planning baseline:** who plans each batch today, how long it takes, and do drivers choose their own stop order? This sets the planner-time and adherence baselines (§9.6). *Decided by: Product Lead, with Operations.*
21. **Route solver:** VROOM (mature, C++, one container) or the Rust `vrp` solver, decided by a Phase 0 spike on production-shaped batches (§9.6). *Decided by: Tech Lead, Tech Team Lead.*
22. **Vehicle and shift data:** are vehicle types, capacities and driver shifts recorded anywhere today? If not, they start as settings per vehicle type (§4.9). *Decided by: Product Lead, with Operations.*
23. **Far-Island stops from Ketu:** at Lagos daytime speeds, the Lekki/Chevron corridor and Ajah are more than 2 hours by road from the hub, and in a local solver test 7–9 of 120 synthetic Batch A stops couldn't be reached by 12:00 even with more drivers ([experiments/valhalla/FINDINGS.md](experiments/valhalla/FINDINGS.md)). Options: earlier Island departures, Island-first planning rules, Island-specific windows, or an Island cross-dock (§17, stage 1). Calibrate with real departure-time data first. *Decided by: Product Lead, with Operations; cross-dock: Company Lead.*

---

## Appendix: pricing sources for §1.2

SaaS prices are as published or reported in November 2026. Third-party listings disagree in places, so confirm with each vendor before budgeting.

- Onfleet: [FareEye: Onfleet pricing 2026](https://fareye.com/resources/blogs/onfleet-pricing) · [Routific: Onfleet competitors](https://www.routific.com/blog/onfleet-competitors) · [Upper: Onfleet pricing](https://www.upperinc.com/blog/onfleet-pricing/)
- Shipday: [Shipday pricing (official)](https://www.shipday.com/pricing)
- Tookan: [Upper: Tookan pricing](https://www.upperinc.com/blog/tookan-pricing.txt) · [Shipday: Tookan alternatives](https://www.shipday.com/post/7-best-tookan-alternatives-for-delivery-management-in-2026) (competitor sources; verify at the vendor)
- Track-POD: [Capterra: Track-POD pricing](https://www.capterra.com/p/178880/Track-POD/pricing) · [Track-POD licensing FAQ](https://track-pod.com/blog/licensing-model-faq/)

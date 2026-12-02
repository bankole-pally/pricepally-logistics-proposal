# Pricepally Logistics: Business Case

Status: Draft | Sponsor: Company Lead | Version: 0.1 | Last updated: 2026-12-01
Product: Product Lead | Technical: Tech Lead, Tech Team Lead
References: pricepally-logistics-proposal.md (full proposal), PRODUCT.md (users U-, journeys J-, features FT-, requirements FR-), TECHNICAL.md (components, ADR-)
<!-- review:focus DEC-01, DEC-02, DEC-03, DEC-04, DEC-05, DEC-06, OD-01, OD-02, OD-03, OD-04, OD-05, OD-06 -->

## How this file works
This is the business view of the proposal, for decision makers. It summarises the proposal's §0–§1, §3.5, §6 and §17; the full reasoning lives there.

Items carry stable IDs:
- objectives: `OBJ-`
- benefits: `BEN-`
- risks: `RISK-`
- decisions requested: `DEC-`
- open questions: `OD-`
- evolution stages: `EVO-`

Reviews refer to these IDs. Never renumber or reuse them; mark removed items as withdrawn instead.

People costs and target dates are intentionally out of scope for this version.

## Stakeholders
| Role | Name | Responsible for in this proposal |
|---|---|---|
| Owner and sponsor | Company Lead | The business case: build vs buy, investment, the Pricepally Logistics ambition (EVO-), legal and commercial decisions |
| Product | Product Lead | The product case: scope, features, journeys, customer and driver policies, settings defaults (PRODUCT.md) |
| Tech leadership | Tech Lead (backend lead), Tech Team Lead (frontend lead); both own all components | The technical case: architecture, hosting, ADRs, delivery of each milestone (TECHNICAL.md) |
| Operations and customer experience | Leads to be named | Input on batches, driver policy, support baselines and rollout readiness |

## Summary
Pricepally customers can't see where their order is between "order placed" and the doorbell. Delivery events aren't captured in real time either, so support, operations and management are also working without visibility.

The proposal is to build **Pricepally Logistics tracking**: a lean, self-hosted order-tracking ecosystem on top of the existing Medusa and operations backends. It covers:
- a customer tracking link and page: milestones, promised window, live map, ETA, "driver nearby", proof of delivery
- a support view and an operations live map
- driver location reporting in the existing drivers app
- route planning for logistics admins (manual, assisted, or automated with optional sign-off) and live re-routing

It needs **one new service**, **₦0 map-API spend**, and **no new infrastructure up to ~10× today's volume**. Owning the platform is also the first step towards **Pricepally Logistics** as a business (EVO-1 to EVO-5).

## Problem and evidence
Measured from production (Medusa; last 90 days; aggregates only). See proposal §3.5.

| ID | Finding | Value | Why it matters |
|---|---|---|---|
| EV-01 | Delivered by end of the promised window (as recorded) | **68%** overall: A 80% · **B 43%** · C 62% · D 78% | One in three promises is broken, and almost three in five for Batch B |
| EV-02 | Orders with a recorded delivery time | **58%** | Delivery outcomes are invisible for 42% of orders |
| EV-03 | Recorded shipped → delivered | median **3 min** | Statuses are entered in bulk afterwards, not as they happen |
| EV-04 | Order placed → delivered (recorded) | median **21.3 h** | Mostly next-day: a long wait with no visibility |
| EV-05 | "Where is my order?" contacts | **Not in any database** (33 contact forms in 90 days, 5 about delivery) | The real support load sits in WhatsApp or phone. It must be measured in Phase 0 (DEC-04) |
| EV-06 | Post-order feedback | 81 ratings (average 4.4), 243 skipped (**25%** response) | Little feedback today, and none specific to delivery |
| EV-07 | Volume | ~103 orders/day; peak 243 deliveries per delivery date; 38 drivers; Lagos 89% | Small today, so the system is sized for growth to 10× and 100× |

**Customer expectation.** Lagos customers already get live tracking from ride-hailing and food-delivery apps. A grocery order with a ~46-item basket and a half-day window is exactly where "where is my order?" anxiety is highest.

## Objectives and success measures
Targets apply after the Lagos-wide rollout. SLA definitions are configurable in admin settings (PRODUCT.md BR-, TECHNICAL.md CFG-).

| ID | Objective | Baseline | Target | Measured by |
|---|---|---|---|---|
| OBJ-01 | Keep delivery promises | 68% on time (B 43%) | **≥ 85%** overall; no batch < 75% | `stop_result` |
| OBJ-02 | Capture delivery events in real time | 58% have a delivered time; 3-min shipped → delivered | **≥ 98%** of stops with real arrival and delivery times | `stop_result`, ops audit |
| OBJ-03 | Customers serve themselves | — | Tracking link opened on **≥ 60%** of orders | tracking-service metrics |
| OBJ-04 | Reduce "where is my order?" contacts | Phase 0 measurement | **−50%** | Support channel tags |
| OBJ-05 | Fewer failed first attempts | Phase 0 measurement (ops audit) | **−30%** | Ops driver audit |
| OBJ-06 | Trustworthy ETAs | No ETA today | Next-stop ETA **p80 error ≤ 10 min** | `stop_result` |
| OBJ-07 | Hear from customers about delivery | 25% response, 4.4 average | ≥ 30% response, ≥ 4.5 average | Tracking-page rating |
| OBJ-08 | Plan routes in minutes, not hours | Phase 0 measurement (planner time per batch) | **−70%** | route-planning audit |
| OBJ-09 | Drive less per delivery | Not measured (no routes today) | **−15%** km per drop against zone auto-assignment | `pp-sim`, then planned vs actual |
| OBJ-10 | Drivers follow the plan | — | **≥ 85%** of stops delivered in the planned order | `stop_result` vs plan |

## Build or buy
Full comparison in proposal §1.

**Time to a live-tracking MVP:**

| Option | Conventional | AI-accelerated | Note |
|---|---|---|---|
| Homegrown (this proposal) | ~8–10 weeks | **~6 weeks** | The milestone-only release is live in **~3 weeks** |
| SaaS integration (Onfleet, Tookan, Track-POD, Shipday) | ~6–9 weeks | ~5–8 weeks | Order and status sync, driver migration or two driver apps. Excludes pre-dispatch stages, gifting and partners (+4–8 weeks for parity) |

**Monthly running cost:**

| Volume | SaaS (indicative, USD) | Homegrown infrastructure |
|---|---|---|
| Today (~3.2k deliveries/month, 38 drivers) | ~$340–3,400 | ~$0–25 |
| 10× | ~$3k–34k | ~$25–50 |
| 100× | ~$32k to $190k+ | ~$100–200 |

SaaS prices are per task or per driver and paid in USD, so they carry naira exchange-rate risk. Notification fees (WhatsApp/SMS) apply in both options. Sources are listed in the proposal appendix.

**Why a generic SaaS fits poorly:**
- **Pre-dispatch stages:** the sourcing → packing → QC pipeline that customers care about isn't modelled.
- **Batches:** batches A–D with capacity and discounts would be duplicated.
- **Existing tools:** the dispatch and drivers app would be displaced.
- **Gifting:** buyer and recipient views aren't supported.
- **Partners:** the partners gateway would need a second integration.
- **Messaging:** WhatsApp-first messaging through existing modules is lost.
- **Data:** learned delivery points and location data stay with the vendor.

**Strategic reasons:**
- A rented platform can't be resold as **Pricepally Logistics** (EVO-3 to EVO-5).
- Delivery data compounds into better ETAs and dispatch.
- No vendor lock-in.
- Low build risk: one new service, TypeScript first, phased.

**When SaaS would win:** no engineering capacity, a simple standard fleet, or short-term operations. None applies today. A SaaS stop-gap is **not recommended**: it means two driver apps and throw-away integration work.

## Benefits
Formulas to fill with the Phase 0 baselines (DEC-04). Values are deliberately not invented here.

| ID | Benefit | How to quantify |
|---|---|---|
| BEN-01 | Support time saved | "Where is my order?" contacts avoided × minutes per contact × support cost per minute |
| BEN-02 | Fewer failed deliveries | Reduction in failed first attempts × (re-delivery driver time + fuel + spoilage of perishables + refunds or credits) |
| BEN-03 | Retention | Repeat-order rate of customers with on-time, tracked deliveries compared with late ones (measurable once `stop_result` exists) |
| BEN-04 | Batch B recovery | Lifting B from 43% to ≥ 75% on time fixes the most frequent broken promise (~21% of orders) |
| BEN-05 | Operational insight | Cost per drop, drops per driver-hour and fleet utilisation. These don't exist today, and they are the basis of the logistics business (EVO-) |
| BEN-06 | Avoided SaaS spend | Indicative $4k–40k per year at today's volume, growing with volume (Build or buy) |
| BEN-07 | Fuel and driver time | km saved per batch × cost per km, plus driver hours saved (OBJ-09) |
| BEN-08 | Planner time | Planner hours saved per batch × cost per hour (OBJ-08); automated plans free planners for exceptions |

## Rough development period
AI-accelerated where safe (proposal §14.5). These are rough periods, not target dates.

| Milestone | What a user can do | Live after (cumulative) |
|---|---|---|
| M0 Foundation | — (contracts, settings, map tiles, simulator, hosting measurement) | ~1 week |
| M1 Milestone tracking | Customers follow order progress through a link; support sees the timeline; partners get tracking in API responses | **~3 weeks** |
| M2 Live tracking pilot | Customers watch the driver arrive with an ETA; drivers report location; logistics admins see the fleet | **~6 weeks** |
| M3 Hardening and Lagos rollout | Proof of delivery, exceptions, disputes, ratings; all Lagos drivers | **~8 weeks** |
| M5 Route planning | Logistics admins plan batches manually, with a solver draft, or automatically with sign-off | **~11 weeks** (the manual board can start alongside M3) |
| M6 Live re-routing | The system suggests or applies re-routes within guardrails during the day | **~14 weeks** |
| M4 Other regions | FCT, Port Harcourt, Ibadan by feature flag | after Lagos is stable |

The main non-code dependency is the **drivers-app store release plus driver training**. Both start in M1.

## Running cost and scale
Proposal §6 and §16.

| Scale | New infrastructure | Note |
|---|---|---|
| 1× (today) | ~none: one capped container on the ops server (Scenario A) **or** one small instance (~$12–25/month, Scenario B) | Likely Scenario B: the ops server is an m5.large shared with ERPNext. Check for unused m5 Savings Plan commitment first |
| 10× | 0–1 small instance | Same design |
| 100× | ~3 small instances | ~9,000 page requests/s and ~1,000 driver pings/s |

**Largest variable cost at scale:** WhatsApp/SMS fees (~75k messages/day at 100×). Mitigation: push notifications first, plus per-milestone channel settings.

## Evolution: Pricepally Logistics
Proposal §17. Each stage starts only when its trigger is met.

| ID | Stage | Trigger |
|---|---|---|
| EVO-0 | Order tracking (this proposal) | Now |
| EVO-1 | Own the last mile fully: fleet and driver pay, returns. Route planning and re-routing are pulled forward into this proposal (M5–M6) | Tracking live in all regions, or ~10× volume |
| EVO-2 | First mile: farmer and vendor pickups to hubs, cold chain, hub intake (Invoxa) | Farmers project live; inbound supply significant |
| EVO-3 | Logistics for partners: (a) tracking via the partners API, which can ship in M1–M2; (b) delivery-as-a-service | Partners API live plus demand |
| EVO-4 | Farmers as shippers; payout on proof of delivery | EVO-2 and EVO-3 proven |
| EVO-5 | Pricepally Logistics as a product (multi-tenant, SLA contracts, mixed fleet) | EVO-3 revenue justifies a separate unit |

**Readiness signals:**
- cost per drop below 3PL rates
- on-time ≥ 85%
- spare fleet capacity in off-peak batches (B, C, D)
- partner API usage

## Regulatory and compliance
| ID | Area | Consideration |
|---|---|---|
| RC-01 | Data protection (NDPA 2023) | Driver location only while on a trip, 30-day retention. Recipient data used only for delivery. Data processing agreements for partners' customers (EVO-3+) |
| RC-02 | Courier licensing | Delivering **for third parties** (EVO-3+) is NIPOST-regulated courier and logistics activity. Legal review is needed before offering it (OD-03) |
| RC-03 | Lagos motorcycle restrictions | Affect bike delivery coverage in some LGAs |
| RC-04 | Food safety and cold chain | Perishables from farms (EVO-2); NAFDAC labelling for processed partner goods |
| RC-05 | Map data licence | OpenStreetMap data (ODbL): show "© OpenStreetMap contributors" on maps |
| RC-06 | Tax | VAT on delivery services sold to third parties (EVO-3+) |

## Risks
| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| RISK-01 | Background location killed on low-end Android phones (Tecno, Infinix, itel) | High | High | Foreground service, per-make setup guide, server heartbeat and alerts, milestone-only fallback |
| RISK-02 | Drivers don't adopt it (switch off location, privacy worries, data cost) | Medium | High | On-trip-only collection, consent, optional data stipend, training, visible benefit for drivers |
| RISK-03 | Ops statuses keep being recorded in bulk (EV-03) | High | High | Driver-app actions drive statuses; adherence reports; at-risk alerts |
| RISK-04 | Poor address accuracy | High | Medium | Pin-drop, learned delivery points, ETA ranges |
| RISK-05 | ETA inaccuracy erodes trust | Medium | Medium | Ranges with confidence; heuristic, then Valhalla if needed |
| RISK-06 | Not enough room on the ops server | Medium | Medium | Scenario A/B measurement gate |
| RISK-07 | Rust skills not available in time | Medium | Low | TypeScript first; same contract |
| RISK-08 | Privacy incident (token leak) | Low | High | Threat-model controls; minimal data on the page; revocable tokens |
| RISK-09 | Notification fatigue or WhatsApp cost growth | Medium | Medium | Channel matrix, message caps, push first |
| RISK-10 | Scope creep into a full logistics suite | Medium | Medium | Lean scope with triggers; MVP priority table |
| RISK-11 | Dependency delays (drivers-app release, partners API merge) | Medium | Medium | M1 needs neither; feature flags |
| RISK-12 | OSM map gaps in estates | Medium | Low | Learned delivery points; contribute fixes to OSM |
| RISK-13 | Bad delivery locations produce bad routes | High | Medium | Pin-drop, learned delivery points; unplaceable stops listed with a reason. A local test found 4% of synthetic points on unconnected or gated roads |
| RISK-14 | Planners or drivers don't trust automated plans | Medium | High | Graduated rollout (manual → assisted → automated with sign-off); KPIs against today's assignment; locks; adherence reports |
| RISK-15 | Re-routing churn confuses drivers | Medium | Medium | Freeze window, re-route cap, minimum benefit, driver acknowledgement, approval for moves between drivers |

## Decisions requested
| ID | Decision | Recommendation | Decided by |
|---|---|---|---|
| DEC-01 | Approve the **build** route (homegrown, not SaaS) | Approve | Company Lead, on the recommendation of the Tech Lead and Tech Team Lead |
| DEC-02 | Approve the **M0–M2 scope** (PRODUCT.md, Must features) | Approve | Product Lead; endorsed by the Company Lead |
| DEC-03 | **Hosting:** run the two-week ops-server measurement, then choose Scenario A or B | Approve the measurement. Expect Scenario B | Tech Lead, Tech Team Lead |
| DEC-04 | **Baseline access:** read-only access to support channels (WhatsApp Business, phone, CRM tags) and the ops database, from M0 | Approve | Company Lead (grants access); Product Lead runs the baseline |
| DEC-05 | **Driver policy:** on-trip-only collection, consent text, optional data stipend (amount configurable) | Approve the policy; decide whether to offer a stipend | Product Lead (policy); Company Lead (stipend budget) |
| DEC-06 | **Route planning and re-routing:** approve the scope (M5–M6) and the graduated rollout, manual → assisted → automated with sign-off | Approve | Product Lead; endorsed by the Company Lead. Solver choice: Tech Lead, Tech Team Lead |

## Open questions
| ID | Question | Decided by |
|---|---|---|
| OD-01 | Which Pricepally Logistics stage (EVO-) is the 12–18-month ambition? This decides how early to invest beyond tracking | Company Lead |
| OD-02 | Is cross-border shipping on the roadmap? If yes, the RedStar, RTG and export carrier stubs need real integrations first | Company Lead |
| OD-03 | Legal review of NIPOST courier licensing before any delivery-as-a-service offer | Company Lead |
| OD-04 | Where do "where is my order?" contacts arrive today, and can they be tagged from M0? | Product Lead, with customer experience |
| OD-05 | Who plans each batch today, how long does it take, and do drivers choose their own stop order? (sets OBJ-08 and OBJ-10 baselines) | Product Lead, with Operations |
| OD-06 | How should far-Island stops (Lekki/Chevron, Ajah: over 2 hours by road from Ketu) make Batch A? Earlier Island departures, Island-first rules, Island windows, or an Island cross-dock | Product Lead, with Operations; cross-dock: Company Lead |

## Approval
Each approver records a verdict in the review tool (index.html) and submits the exported review as a pull request to `bankole-pally/pricepally-logistics-proposal`, which adds it to `docs/reviews/` (see README.md).

| Role | Name | Approves | Revision | Date |
|---|---|---|---|---|
| Owner and sponsor | Company Lead | The business case; DEC-01, DEC-04, DEC-05 (stipend) | — | — |
| Product | Product Lead | DEC-02, DEC-05 (policy) | — | — |
| Tech leadership | Tech Lead, Tech Team Lead | DEC-03 and the technical basis of DEC-01 | — | — |

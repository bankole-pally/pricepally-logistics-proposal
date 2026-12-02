# Development Roadmap: Pricepally Logistics (order tracking)

Status: Draft | Owner: Product Lead, with the Tech Lead and Tech Team Lead | Version: 0.1 | Last updated: 2026-12-01
Sponsor: Company Lead
References: FEATURES.md, PRD.md, TECHNICAL.md, ../BUSINESS.md (rough development period), ../pricepally-logistics-proposal.md §14–§15

The original template is kept in `templates/ROADMAP.md`.

## Milestones
This table is the source of truth for milestone names; GitHub milestones in the affected repositories must match exactly.

M0 (foundation) comes first and the Lagos rollout last. The milestones in between are slices of the journeys in FEATURES.md: each one delivers whole journeys end to end, so it ends with something a user can try. Periods are rough and AI-accelerated (proposal §14.5); they are not target dates.

To add, split or move a milestone, edit this table (a journey belongs to at most one milestone), then update the Milestone column of the journeys in FEATURES.md by hand. A journey too large for one milestone is split into two journeys in FEATURES.md first.

| Milestone | Outcome | Journeys | Exit criteria | Rough period |
|---|---|---|---|---|
| M0 - Foundation | Contracts, settings schema, map tiles, simulator skeleton, hosting measurement | — | The M0 checklist below is done; TC-000 passes | ~1 week |
| M1 - Customers follow progress | Customers follow their order's milestones through a link; support sees the timeline; admins tune settings; partners get tracking in API responses | J-01, J-06, J-08, J-09 | A synthetic day is correct end to end in `pp-sim`; internal staff pilot in production | ~2 weeks (cumulative ~3) |
| M2 - Live tracking pilot | Customers watch the driver arrive with an ETA; drivers report location; logistics admins see the fleet; gift recipients track; health alerts on | J-02, J-04, J-05, J-07, J-10 | NFR-001 and FR-004 met in sim; the 10× scenario passes; 5-driver pilot in one Lagos zone | ~3 weeks (cumulative ~6) |
| M3 - Hardening and Lagos rollout | Proof of delivery, ratings, exceptions and disputes; all Lagos drivers live | J-03, J-11, J-12 | All Lagos drivers live; OBJ- dashboards in place; security checks pass; rollout approved | ~2 weeks (cumulative ~8) |
| M4 - Other regions (post-launch) | FCT, Port Harcourt, Ibadan by feature flag; deferred items | Deferred journeys | Region map data built; per-region flags; defined per release | After Lagos is stable |
| M5 - Route planning | Logistics admins plan batches manually, with a solver draft, or automatically with sign-off; drivers follow an ordered route | J-13, J-15, J-16 | Solver plans beat zone auto-assignment in `pp-sim`; a shadow week with planners; assisted mode live in Lagos | ~3 weeks (cumulative ~11; the manual board can start alongside M3) |
| M6 - Live re-routing | The system suggests or applies re-routes within guardrails during the day | J-14 | Suggestions within 60 s in chaos runs; guardrails hold; pilot in one Lagos zone | ~2–3 weeks (cumulative ~14) |

### M0 checklist
This project spans existing repositories plus one new one (`pricepally-tracking`), so the template's monorepo items are adapted.
- [ ] `pricepally-tracking` repository created: `contracts/`, `sim/`, `regions/`, and the M2 Rust service skeleton; toolchain versions pinned (ADR-012).
- [ ] OpenAPI contract for the snapshot, staff, driver and config endpoints committed; typed clients generated for the storefront, Medusa admin, ops web app, drivers app and partners gateway, with a check that fails when they are out of date.
- [ ] The tracking process answers a health check that includes Redis and Postgres, with request IDs and the standard error body.
- [ ] Local defaults (TECHNICAL.md, Local development): uncommon ports, `127.0.0.1`, trust-auth Postgres and Redis in `docker-compose.yml`.
- [ ] Each changed app's `.env.example` documents the new variables (tracking URL, signing keys, settings cache).
- [ ] CORS on the tracking-service for the storefront, Medusa admin and ops web app origins, from configuration.
- [ ] Tracking settings schemas (CFG-) with defaults and bounds; Medusa admin settings page scaffold.
- [ ] Region polygons and PMTiles extracts uploaded; the dev region (`lagos-island-dev`) runs locally.
- [ ] `pp-sim` places and advances orders on dev; notification sink configured.
- [ ] A Bruno collection for the tracking API, checked against the spec.
- [ ] CI in `pricepally-tracking` with a required check; `smoke-dev-region` scenario wired in.
- [ ] Ops-server measurement running (../BUSINESS.md DEC-03); support-contact tagging agreed (DEC-04).
- [ ] Drivers-app release plan, including store review time, and driver consent text drafted.
- [ ] TC-000: on a fresh clone of `pricepally-tracking`, every README step works, and the dev tracking page shows a simulated order moving. A human checks it in a browser, including the browser console.

## Work breakdown
Ordered infrastructure → contract → servers → clients within each milestone. Test IDs (TC-) are `pp-sim` scenarios or contract tests; they are defined in `pricepally-tracking/sim` in M0.

| Task key | Outcome | App | Features | Requirement IDs | Tests | Milestone | Depends on | Priority | Issue |
|---|---|---|---|---|---|---|---|---|---|
| TASK-001 | OpenAPI contract and generated clients | pricepally-tracking (contracts) | all | FR-001–FR-014 | TC-001 contract tests | M0 | None | High | TBD |
| TASK-002 | Tracking settings schemas, defaults and bounds; admin page scaffold | pp-2.0 | FT-022, FT-023 | FR-011 | TC-002 settings bounds | M0 | None | High | TBD |
| TASK-003 | Region polygons, PMTiles extracts, dev compose | pricepally-tracking (regions) | FT-003 | FR-003, FR-015 | TC-000 | M0 | None | High | TBD |
| TASK-004 | `pp-sim` orders + ops modes; notification sink | pricepally-tracking (sim) | FT-027 | FR-013 | TC-000 | M0 | TASK-001 | High | TBD |
| TASK-005 | Ops status publisher (pub/sub + signed webhook) | pricepally-operations-backend | FT-002 | FR-002 | TC-005 stage-to-milestone | M1 | TASK-001 | High | TBD |
| TASK-006 | Token signing subscriber; `tracking_url` in message templates | pp-2.0 | FT-001 | FR-001 | TC-006 link-in-every-order | M1 | TASK-001 | High | TBD |
| TASK-007 | TS tracking process: snapshot (milestones + window), staff API, revocation | pricepally-operations-backend (tracking module) | FT-002, FT-016, FT-031 | FR-002, FR-009 | TC-005, TC-007 audiences | M1 | TASK-005 | High | TBD |
| TASK-008 | Tracking page (timeline) | pricepally-storefront | FT-002, FT-006, FT-030 | FR-002, FR-005, FR-014, FR-015 | TC-008 page budget | M1 | TASK-007 | High | TBD |
| TASK-009 | Support widget (timeline, resend, revoke) | pp-2.0 (admin) | FT-016, FT-017, FT-031 | FR-009 | TC-009 | M1 | TASK-007 | High | TBD |
| TASK-010 | Partner `tracking` object | pricepally-partners | FT-024 | FR-012 | TC-010 partners mode | M1 | TASK-007 | Medium | TBD |
| TASK-011 | Rust ingest, ETA, geofence, snapshot (contract tests pass) | pricepally-tracking (service) | FT-003, FT-004, FT-005, FT-028 | FR-003, FR-004 | TC-001, TC-011 ETA error | M2 | TASK-007 | High | TBD |
| TASK-012 | Background location, setup checklist, arrival | drivers app | FT-012, FT-013 | FR-008 | TC-012 device matrix | M2 (start in M1: store review) | TASK-001 | High | TBD |
| TASK-013 | Live map + ETA on the tracking page; gift recipient view | pricepally-storefront | FT-003, FT-004, FT-011 | FR-003, FR-004, FR-007 | TC-013 visibility and gift rules | M2 | TASK-011 | High | TBD |
| TASK-014 | Fleet map, silent drivers, at-risk lists | ops web app | FT-019, FT-020, FT-021 | FR-010 | TC-014 | M2 | TASK-011 | High | TBD |
| TASK-015 | Grafana dashboards and alerts; fleet + viewers sim; 10× run | infra (pricepally-automation) / pricepally-tracking (sim) | FT-026, FT-027 | FR-013 | TC-015 10× load | M2 | TASK-011 | High | TBD |
| TASK-016 | PoD photo, not available, reschedule, rating, replay | drivers app / tracking / storefront / admin (one task per app when planned) | FT-007, FT-008, FT-009, FT-014, FT-015, FT-018 | FR-005, FR-006, FR-008, FR-009 | TC-016 | M3 | TASK-013 | Medium | TBD |
| TASK-017 | Plan tables, `route_sequence` and `route_plan_id`; `route-planning` module (draft, versions, publish through ops, audit) | pricepally-operations-backend | FT-032, FT-036 | FR-016, FR-019 | TC-017 publish is atomic | M5 | TASK-005 | High | TBD |
| TASK-018 | Travel-time matrix endpoint (heuristic; Valhalla later) | pricepally-tracking (service) | FT-033 | FR-017 | TC-018 | M5 | TASK-011 | High | TBD |
| TASK-019 | VROOM container behind `RouteSolver`; solver spike vs Rust `vrp` (ADR-014) | pricepally-tracking (solver) / infra | FT-033, FT-034 | FR-017 | TC-019 300 stops ≤ 30 s | M5 | TASK-018 | High | TBD |
| TASK-020 | Planning board: manual mode, locks, re-optimise, compare, sign-off queue | ops web app | FT-032, FT-034, FT-035 | FR-016, FR-017, FR-018 | TC-020 | M5 | TASK-017 | High | TBD |
| TASK-021 | Planning settings (CFG-24 to CFG-32) and permissions `routes.plan`, `routes.approve` | pp-2.0 | FT-043 | FR-018 | TC-002 settings bounds | M5 | TASK-002 | High | TBD |
| TASK-022 | Ordered route and re-ordering with a reason | drivers app | FT-037 | FR-019 | TC-012 device matrix | M5 | TASK-017 | High | TBD |
| TASK-023 | Planning scenarios and plan-vs-actual report | pricepally-tracking (sim) / ops web app | FT-042, FT-044 | FR-021 | TC-023 comparison report | M5 | TASK-019 | Medium | TBD |
| TASK-024 | Re-route triggers, suggestions, guardrails, auto-apply; route-update acknowledgement; vehicle-issue button | pricepally-operations-backend / pricepally-tracking / ops web app / drivers app (one task per app when planned) | FT-038, FT-039, FT-040, FT-041 | FR-020 | TC-024 chaos runs | M6 | TASK-020 | Medium | TBD |

## Planning rules
- Plan only the next useful milestone in detail. FEATURES.md is the whole map; tasks are created only for the next slice.
- Plan from approved features (status `approved` in FEATURES.md, signed off by the Product Lead) and their requirements, never from features that are only proposed. Today every feature is `proposed`, so the tasks above are a draft.
- Each task belongs to one repository. A feature spanning repositories becomes one task per repository, ordered infrastructure → contract → servers → clients.
- Where several tasks build on one shared interface (the OpenAPI contract, the ops status event), write the interface down in the milestone's parent issue first, so the tasks can run in parallel.
- The drivers-app release needs store review time and driver training. Start both in M1, so they don't block the M2 pilot.
- Set up the tracking-service release workflow and hosting (Scenario A or B, ../BUSINESS.md DEC-03) before its first production release, not during it.
- Map every issue to feature IDs, requirement IDs and tests (TC-).
- Record dependencies and issue URLs; GitHub is the source of truth for task status.
- Reconcile scope changes with FEATURES.md and the approved PRD before generating new tasks.

## Approval
| Role | Name | Approves | Revision | Date |
|---|---|---|---|---|
| Product | Product Lead | Milestone scope and order | — | — |
| Tech leadership | Tech Lead, Tech Team Lead | Work breakdown, dependencies and periods | — | — |
| Sponsor | Company Lead | Go-ahead for each milestone | — | — |

# Findings: what the local Valhalla experiments mean for the proposal

Measured on 2 December 2026 with Valhalla 3.5.1 (`ghcr.io/nilsnolde/docker-valhalla`), VROOM 1.14.0 and the Geofabrik Nigeria extract of 1 December 2026. Hub: Ikorodu Road at Ketu. 120 synthetic stops in 12 well-known Lagos neighbourhoods (no customer data). Details and raw numbers: [calibration](results/calibration.md), [solver spike](results/solver-spike.md) (and [with 14 drivers](results/solver-spike-fleet14.md)), [isochrones](results/isochrones.md); JSON and GeoJSON alongside them in `results/`. How to re-run: `experiments/valhalla/README.md`. Proposal: [pricepally-logistics-proposal.md](../../pricepally-logistics-proposal.md) §4.5, §5, §9.6.

**Two caveats apply throughout:**
- **No traffic data.** Valhalla's default speeds are free-flow (median 65 km/h here), about 3.6× faster than the proposal's Lagos daytime assumption of 18 km/h. Everything below therefore uses Valhalla for **road geometry** (distances, one-ways, bridges, disconnected roads) and 18 km/h for time. Real times will come from `stop_result` once tracking runs.
- **Synthetic stops.** Real delivery points cluster differently. Re-run with real (aggregated, anonymised) delivery points in Phase 0 before treating any percentage as final.

## 1. Region-scoped data is small (proposal §5): confirmed

| Data | Size |
|---|---|
| Nigeria extract (Geofabrik) | 719 MB |
| Lagos clip | 78 MB (11%) |
| FCT · Ibadan · Port Harcourt clips | 22 · 28 · 8 MB |
| All four served regions | 137 MB (19%) |
| Lagos-island-dev clip (laptop development) | 3 MB |
| Lagos routing tiles | 54 MB |
| Valhalla memory while serving Lagos | ~235 MB |
| Lagos tile build | ~14 min (one-off; includes downloading time-zone data) |
| All four served regions: routing tiles | 113 MB |
| Valhalla memory while serving all four regions | ~245 MB |
| All-regions tile build | ~11 min |

The proposal's "<1 GB RAM" budget for a routing container holds with a wide margin.

## 2. ETAs: one global detour factor isn't good enough (§4.5, ADR-005)

Road distance ÷ straight-line distance (car):

| Trip | Median | p80 | p95 |
|---|---|---|---|
| Hub → stop | 1.47 | 1.70 | 2.37 |
| Across the lagoon | 1.43 | 1.58 | 1.74 |
| Same side, > 5 km | 1.47 | 1.70 | 2.14 |
| Nearby areas (≤ 5 km) | 1.64 | 2.08 | 2.55 |
| **Same neighbourhood** | **1.86** | **2.65** | **6.26** |

- Long trips are predictable: a factor of about 1.45 is good.
- **Short hops are not.** Within a neighbourhood the road distance is often 2–6× the straight line (one-ways, estate gates, missing links). These are exactly the trips behind "driver nearby" and the next-stop ETA.
- **Recommendation:** start the heuristic ETA with **detour factors by distance band** (≤ 2 km, 2–5 km, > 5 km, lagoon crossing), learned per zone from `stop_result`, not one global factor. For the last stop before a customer, prefer Valhalla's route distance once it is available.
- Valhalla's raw times (free-flow) would *not* improve ETAs on their own. Its value is geometry; speeds still have to be learned from real trips.

## 3. Route planning needs a road-aware matrix (§9.6, ADR-014): Valhalla moves from "maybe" to "needed for planning"

One synthetic Batch A (120 stops, 08:00–12:00, 6 min service, 12 drivers × 14 stops, departing 09:00), every plan scored on Valhalla road distance at 18 km/h:

| Plan | Total km | Late stops | Last return | Unplaced |
|---|---|---|---|---|
| Zone baseline (like today: one driver per area, nearest-neighbour order) | 667 | 13 | 15:46 | 0 |
| VROOM + straight-line heuristic matrix | 782 (**+17%**) | **22** | 14:55 | 0 |
| VROOM + Valhalla matrix | 648 (−3%) | **0** | 13:59 | 9 (can't be reached by 12:00) |

- **A solver fed straight-line estimates produced a worse plan than today's zone assignment.** It optimises confidently for distances that don't exist (lagoon crossings, one-ways). The heuristic is acceptable for ETAs, which only need the current trip, but not for planning, which compares thousands of pairs.
- **With Valhalla's matrix:** no late stops, every driver back two hours earlier, and the stops that can't make the window are flagged (unplaced, with the reason) instead of being delivered late.
- **VROOM speed:** a 120-stop batch solved in 10–14 s (plus container start), comfortably inside NFR-009's 30 s.
- **Recommendation:** in §9.6 and ADR-014, make **Valhalla's matrix part of Phase 4** (route planning), not "only if the ETA target is missed". Keep the heuristic for ETAs until real data says otherwise.

## 4. From Ketu, the far Island can't make a 12:00 window: a planning and network question

- **Reach at 18 km/h from the hub** (isochrones): in 30 min, the nearby mainland (Gbagada, Ikeja GRA, Magodo). In 60 min, Yaba, Surulere and Ogba as well. In 90 min, Victoria Island, Ikoyi and Festac. In 120 min, Lekki Phase 1. **The Lekki/Chevron corridor and Ajah are beyond 2 hours.**
- **In the solver spike, 7–9 far-Island stops couldn't be served by 12:00** even with 14 drivers. The constraint is hub location, departure time and window length, not the fleet or the routing.
- **This matches production data:** Batch A is 80% on time, and on-time rates differ by batch (§3.5).
- **Options to evaluate** (each a setting or a planning rule, not code):
  - earlier departures for Island trips
  - Island-specific windows
  - Island stops first in the batch
  - a small **Island cross-dock or micro-hub** (an EVO-1 question)
- 18 km/h all day is pessimistic for early mornings. Calibrate with real departure-time data before deciding.

## 5. Bad locations are common enough to design for (RISK-13, BR-14)

- 5 of 125 candidate points (4%) were rejected:
  - 2 were on roads **not connected** to the network from the hub (Ikoyi, Surulere): private or estate roads.
  - 3 needed **> 3.5× detours** (two in Magodo, a gated estate; one in Festac).
- Real addresses will behave the same. The planner must flag such stops ("location unknown / unreachable") rather than guess, as §9.6 already proposes. Pin-drop at checkout (PRODUCT OD-01) and learned delivery points matter for planning, not just for ETAs.

## 6. Motorcycles: Valhalla adds little

- Motorcycle routing gave almost the same distances as car routing, and slightly *smaller* reach, because it avoids some expressway links.
- Valhalla doesn't model what makes bikes faster in Lagos (filtering through traffic).
- **Recommendation:** model bikes with their own **learned speeds** (proposal default 25 km/h), not a different routing profile. Use routing exclusions only for restricted areas (RC-03).

## 7. Operating notes

- **Windows development:** keep Valhalla tiles in a **Docker volume**, not a Windows folder. The tile build stalled for over 20 minutes on a bind mount; in a volume it finished in 14. This doesn't affect Linux servers.
- **Compose:** give each Compose project an explicit `name:`. Two folders both called `valhalla` would otherwise be treated as the same project.
- **Region-scoped dev setup:** the `lagos-island-dev` clip (3 MB) is enough for laptop development and `pp-sim` (proposal §7).

## Suggested proposal changes

1. **§4.5 / ADR-005:** heuristic ETA with detour factors by distance band; Valhalla's free-flow times don't replace learned speeds.
2. **§9.6 / ADR-014 / §14.3 Phase 4:** a Valhalla matrix is required for assisted and automated planning; the heuristic matrix is for ETAs only.
3. **§5:** add the measured sizes (served regions 137 MB; Lagos tiles 54 MB; ~235 MB RAM).
4. **§18:** new open question: how to serve far-Island stops within Batch A from Ketu (earlier departures, Island-first rules, Island windows, or an Island cross-dock).
5. **RISK-13:** cite the 4% unreachable or extreme-detour rate from synthetic points; re-measure with real points in Phase 0.

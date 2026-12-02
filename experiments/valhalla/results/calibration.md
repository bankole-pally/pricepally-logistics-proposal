# Experiment 1: heuristic vs road network (Lagos)

Generated 2026-12-02T04:48:52.847Z by `calibrate.mjs`. Synthetic stops: 120 (10 per neighbourhood, snapped to roads; no customer data). Hub: Hub: Ikorodu Road at Ketu (approximate, ~100 m; nearest point on Ikorodu Road/A1 to OSM's Ketu place point).

Candidate points rejected before sampling succeeded: **not connected to the road network from the hub**: Ikoyi 1, Surulere 1; **extreme detour (> 3.5×)**: Magodo 2, Festac 1.

**Detour factor** = road distance ÷ straight-line distance. **Free-flow** speeds are Valhalla’s defaults with no traffic data, so they show road geometry, not Lagos congestion.

### Car (14,340 pairs, matrix in 34.1 s)

| Pair type | Pairs | Detour median | p80 | p95 | Straight km (median) | Road km (median) | Free-flow km/h (median) |
|---|---|---|---|---|---|---|---|
| hub → stop | 120 | 1.47 | 1.7 | 2.37 | 14.6 | 19.3 | 71.8 |
| same area | 1020 | 1.86 | 2.65 | 6.26 | 1.1 | 2.4 | 33.8 |
| nearby areas (≤ 5 km) | 910 | 1.64 | 2.08 | 2.55 | 4 | 6.3 | 47.1 |
| same side, > 5 km | 5290 | 1.47 | 1.7 | 2.14 | 10.6 | 15.5 | 61.1 |
| island ↔ mainland | 7000 | 1.43 | 1.58 | 1.74 | 20.8 | 29.5 | 72.5 |

### Motorcycle (14,340 pairs, matrix in 36.4 s)

| Pair type | Pairs | Detour median | p80 | p95 | Straight km (median) | Road km (median) | Free-flow km/h (median) |
|---|---|---|---|---|---|---|---|
| hub → stop | 120 | 1.48 | 1.7 | 2.37 | 14.6 | 20 | 72.4 |
| same area | 1020 | 1.94 | 2.89 | 7.12 | 1.1 | 2.4 | 34 |
| nearby areas (≤ 5 km) | 910 | 1.67 | 2.17 | 2.92 | 4 | 6.4 | 47.9 |
| same side, > 5 km | 5290 | 1.48 | 1.74 | 2.17 | 10.6 | 15.6 | 61.2 |
| island ↔ mainland | 7000 | 1.46 | 1.61 | 1.77 | 20.8 | 30.2 | 72.8 |

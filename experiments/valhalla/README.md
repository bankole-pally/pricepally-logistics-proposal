# Valhalla experiments and demos

Local experiments that turn two "decide later" items in the proposal into measurements:
- **Is a routing engine needed for ETAs?** (proposal §4.5, ADR-005)
- **Which travel-time matrix does route planning need, and how good are solver plans?** (§9.6, ADR-014)

They also check the region-scoped size claim (§5) and look at reach from the hub (zones, batch cut-offs). Two interactive demos come with them: a **Valhalla demo** and a **delivery simulation**. Neither is part of the proposal, and neither is published on the review site.

## Quick start (Docker only)

```bash
cd experiments/valhalla
docker compose up -d
```

| What | Where |
|---|---|
| Valhalla demo: route, reach, optimised trip, road inspector | http://127.0.0.1:18080 |
| Delivery simulation: customer, driver, support, operations and admin views on Valhalla | http://127.0.0.1:18090 |
| Valhalla API (used by the experiment scripts) | http://127.0.0.1:18002 |
| VROOM API | http://127.0.0.1:13000 |

**First run:** Compose downloads the Nigeria extract from Geofabrik (~0.7 GB), clips Lagos with osmium, and builds the Lagos routing tiles (~10–15 min; `docker compose logs -f valhalla` shows progress). The demos start once Valhalla reports healthy. **Later runs** start in seconds.

**Stop:** `docker compose down`. Tiles stay in the `pp-valhalla-tiles-lagos` volume.

**Disk:** ~1 GB (the Nigeria download can be deleted after clipping).

**Network:** all ports are published on `127.0.0.1` only. The pages need internet only for the basemap (OpenFreeMap) and the MapLibre script; all routing and planning run locally.

**The simulation runs on synthetic orders** (made-up names and items, `sim/sample.mjs`) unless `sim/data/orders.json` exists. Someone with read-only production access can extract a real, minimised batch instead (see `sim/README.md`). That data is git-ignored and never leaves the machine.

## Services

| Service | Image | Role |
|---|---|---|
| `osm` | `ubuntu:24.04` | One-off: downloads and clips the map data for `$REGION` (`prepare-osm.sh`); skipped once tiles exist |
| `valhalla` | `ghcr.io/nilsnolde/docker-valhalla/valhalla` | Routing engine; builds tiles on first start |
| `vroom` | `ghcr.io/vroom-project/vroom-docker:v1.14.0` | Route solver (vroom-express HTTP API) |
| `demo` | `node:22-alpine` | Valhalla demo (`demo/`) |
| `sim-plan` | `node:22-alpine` | One-off: synthetic orders if none exist, then plans them with Valhalla + VROOM (`sim/plan.mjs`) |
| `sim` | `node:22-alpine` | Delivery simulation (`sim/`) |

**Other regions** (the demos assume Lagos): `REGION=fct|ibadan|port-harcourt|served-regions|lagos-island-dev docker compose up -d valhalla`. Each region keeps its tiles in its own volume (`pp-valhalla-tiles-<region>`), so switching back doesn't rebuild.

## Experiments

They need Node 18+ on the host and the stack running (Valhalla on 127.0.0.1:18002):

```bash
node calibrate.mjs        # Experiment 1: heuristic vs road network
node solver-spike.mjs     # Experiment 2: zone baseline vs VROOM (heuristic) vs VROOM (Valhalla)
node isochrones.mjs       # Experiment 3: reach from the hub
```

**No customer data is used.** Stops are synthetic points inside well-known Lagos neighbourhoods (`regions.json`), snapped to roads. `data/` (map extracts, solver inputs) is git-ignored; only the scripts and the aggregate results in `results/` are committed. `extract.sh` is the manual alternative to the `osm` service: it clips every region at once.

## Results

See `results/` (Markdown summaries and JSON) and [FINDINGS.md](FINDINGS.md) for what they mean for the proposal. Both are also readable in the proposal review tool, under **Experiments**.

## Notes

- **Windows and macOS:** tiles live in a Docker volume on purpose. Built into a bind-mounted host folder, the tile build stalled for over 20 minutes; in a volume it takes 11–14 minutes.
- **Project name:** the Compose file sets `name: pp-valhalla-experiments`. Without it, Compose uses the folder name (`valhalla`) and can replace containers from any other project in a folder with the same name.
- **Hub:** `regions.json` and `sim/zones.json` hold an approximate hub point (Ikorodu Road at Ketu, ~100 m).
- **Without Docker Compose:** each demo also runs with plain Node (`node demo/server.mjs`, `node sim/server.mjs`) against a Valhalla on 127.0.0.1:18002. `sim/plan.mjs` then uses `docker run` for VROOM unless `VROOM_URL` is set.

## Licences

OpenStreetMap data © OpenStreetMap contributors (ODbL). Valhalla (MIT), VROOM (BSD-2), osmium (GPL-3, used as a tool only), MapLibre GL JS (BSD-3), OpenFreeMap basemap (OpenMapTiles, ODbL data).

# Valhalla experiments

Local experiments that turn two "decide later" items in the proposal into measurements:
- **Is a routing engine needed for ETAs?** (proposal §4.5, ADR-005)
- **Which travel-time matrix does route planning need, and how good are solver plans?** (§9.6, ADR-014)

They also check the region-scoped size claim (§5) and look at reach from the hub (zones, batch cut-offs).

**No customer data is used.** Stops are synthetic points inside well-known Lagos neighbourhoods (`regions.json`), snapped to roads. The hub location is an assumption; replace it in `regions.json` with the real one.

Data (`data/`: map extracts, routing tiles, solver inputs) is git-ignored and never published. Only the scripts and the aggregate results in `results/` are committed.

## Run

Needs Docker and Node 18+. Disk: ~0.7 GB for the Nigeria download (can be deleted after clipping), plus a few hundred MB for clips and tiles.

```bash
cd experiments/valhalla
curl -L -o data/nigeria-latest.osm.pbf https://download.geofabrik.de/africa/nigeria-latest.osm.pbf
bash extract.sh                                   # clip to served regions with osmium (Ubuntu package, in a throwaway container)
REGION=lagos docker compose up -d                 # first start builds the Lagos tiles; then serves on 127.0.0.1:18002
node calibrate.mjs                                # Experiment 1: heuristic vs road network
node solver-spike.mjs                             # Experiment 2: zone baseline vs VROOM (heuristic) vs VROOM (Valhalla)
node isochrones.mjs                               # Experiment 3: reach from the hub
docker compose down
```

To measure another region, run `extract.sh` once, then `REGION=served-regions docker compose up -d` (all four served regions), `REGION=fct ...`, and so on. Switching `REGION` replaces the container, but each region keeps its tiles in its own Docker volume (`pp-valhalla-tiles-<region>`), so switching back doesn't rebuild.

**Notes:**
- **Windows:** tiles live in a Docker volume on purpose. Built into a bind-mounted Windows folder, the tile build stalled for over 20 minutes; in a volume it takes 11–14 minutes.
- **Project name:** the Compose file sets `name: pp-valhalla-experiments`. Without it, Compose uses the folder name (`valhalla`) and can replace containers from any other project in a folder with the same name.
- **Hub:** `regions.json` holds an approximate hub point (Ikorodu Road at Ketu, ~100 m).
- **Results:** they are also readable in the proposal review tool, under **Experiments**.

## Results

See `results/` (Markdown summaries and JSON) and [FINDINGS.md](FINDINGS.md) for what they mean for the proposal.

## Licences

OpenStreetMap data © OpenStreetMap contributors (ODbL). Valhalla (MIT), VROOM (BSD-2), osmium (GPL-3, used as a tool only).

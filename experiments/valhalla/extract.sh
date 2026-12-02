#!/usr/bin/env bash
# Clips the Nigeria OpenStreetMap extract to the regions Pricepally serves (regions.json),
# using osmium from Ubuntu's own packages in a throwaway container. Output: data/<region>.osm.pbf
# and data/served-regions.osm.pbf (all served regions merged), plus their sizes.
#
#   curl -L -o data/nigeria-latest.osm.pbf https://download.geofabrik.de/africa/nigeria-latest.osm.pbf
#   bash extract.sh
set -euo pipefail
cd "$(dirname "$0")"
[ -f data/nigeria-latest.osm.pbf ] || { echo "data/nigeria-latest.osm.pbf missing (see the comment above)"; exit 1; }

# region name -> "minlon,minlat,maxlon,maxlat"
boxes=$(node -e '
  const r = require("./regions.json").regions;
  for (const [k, b] of Object.entries(r)) console.log(k + " " + b.join(","));')

cmds="apt-get update -qq >/dev/null && apt-get install -y -qq osmium-tool >/dev/null"
while read -r name box; do
  cmds="$cmds && osmium extract --overwrite --strategy smart -b $box /data/nigeria-latest.osm.pbf -o /data/$name.osm.pbf"
done <<< "$boxes"
cmds="$cmds && osmium merge --overwrite /data/lagos.osm.pbf /data/fct.osm.pbf /data/port-harcourt.osm.pbf /data/ibadan.osm.pbf -o /data/served-regions.osm.pbf"

MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd)/data:/data" ubuntu:24.04 bash -c "$cmds"
ls -la data/*.osm.pbf

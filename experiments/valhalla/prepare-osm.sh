#!/usr/bin/env bash
# One-off step run by Docker Compose (service "osm") before Valhalla starts.
# Makes sure the routing tiles volume has the map data for $REGION:
#   - tiles already built → nothing to do
#   - otherwise: download the Nigeria extract once (resumable), clip $REGION with osmium, hand it to Valhalla
# Regions: lagos (default) · fct · port-harcourt · ibadan · lagos-island-dev · served-regions (the four merged)
set -euo pipefail
REGION="${REGION:-lagos}"

if [ -f /custom_files/valhalla_tiles.tar ]; then
  echo "Routing tiles for '$REGION' already built; nothing to do."
  exit 0
fi

if [ ! -s "/data/$REGION.osm.pbf" ]; then
  echo "Installing osmium (Ubuntu package)…"
  apt-get update -qq >/dev/null && apt-get install -y -qq osmium-tool curl jq >/dev/null
  if [ ! -s /data/nigeria-latest.osm.pbf ] || ! osmium fileinfo /data/nigeria-latest.osm.pbf >/dev/null 2>&1; then
    echo "Downloading the Nigeria extract from Geofabrik (~0.7 GB, resumable)…"
    curl -fL --retry 10 --retry-delay 5 -C - -o /data/nigeria-latest.osm.pbf https://download.geofabrik.de/africa/nigeria-latest.osm.pbf
  fi
  clip() {
    local box; box=$(jq -r --arg r "$1" '.regions[$r] | join(",")' /work/regions.json)
    [ "$box" != "null" ] && [ -n "$box" ] || { echo "Unknown region '$1' (see regions.json)"; exit 1; }
    echo "Clipping $1 ($box)…"
    osmium extract --overwrite --strategy smart -b "$box" /data/nigeria-latest.osm.pbf -o "/data/$1.osm.pbf"
  }
  if [ "$REGION" = served-regions ]; then
    for r in lagos fct port-harcourt ibadan; do [ -s "/data/$r.osm.pbf" ] || clip "$r"; done
    osmium merge --overwrite /data/lagos.osm.pbf /data/fct.osm.pbf /data/port-harcourt.osm.pbf /data/ibadan.osm.pbf -o /data/served-regions.osm.pbf
  else
    clip "$REGION"
  fi
fi

cp "/data/$REGION.osm.pbf" "/custom_files/$REGION.osm.pbf"
echo "Map data for '$REGION' ready ($(du -h "/custom_files/$REGION.osm.pbf" | cut -f1)); Valhalla builds its tiles on first start (~10–15 min)."

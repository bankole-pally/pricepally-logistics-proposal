// Experiment 1 — is the heuristic ETA good enough, and what detour factors should it start with?
// Compares straight-line distance with Valhalla road distance and free-flow time for synthetic
// Lagos stops (hub → stop, stop → stop), by pair type, for car and motorcycle.
//
//   node calibrate.mjs            (Valhalla running on 127.0.0.1:18002 with the Lagos tiles)
import { CONFIG, syntheticStops, rejectedSummary, matrix, haversineKm, quantile, round, save } from './lib.mjs';

const hub = { id: 'hub', area: 'hub', side: 'mainland', lat: CONFIG.hub.lat, lon: CONFIG.hub.lon };
const stops = await syntheticStops(10, 42);
const pts = [hub, ...stops];
console.log(`${stops.length} synthetic stops in ${new Set(stops.map(s => s.area)).size} areas`);

const out = { generated: new Date().toISOString(), hub: CONFIG.hub, stops: stops.length, costing: {} };
const md = [];
for (const costing of ['auto', 'motorcycle']) {
  const t0 = Date.now();
  const { dur, km } = await matrix(pts, costing);
  const ms = Date.now() - t0;
  const buckets = {};
  const add = (k, v) => (buckets[k] = buckets[k] || []).push(v);
  for (let i = 0; i < pts.length; i++) for (let j = 0; j < pts.length; j++) {
    if (i === j || km[i][j] == null) continue;
    const a = pts[i], b = pts[j], straight = haversineKm(a, b);
    if (straight < 0.3) continue;                                   // too short to say anything
    const kind = a.id === 'hub' ? 'hub → stop' : b.id === 'hub' ? null
      : a.area === b.area ? 'same area' : a.side !== b.side ? 'island ↔ mainland' : straight <= 5 ? 'nearby areas (≤ 5 km)' : 'same side, > 5 km';
    if (!kind) continue;
    add(kind, { detour: km[i][j] / straight, kmh: km[i][j] / (dur[i][j] / 3600), straight, road: km[i][j], min: dur[i][j] / 60 });
  }
  const rows = Object.entries(buckets).map(([k, v]) => ({
    pair: k, n: v.length,
    detour_median: round(quantile(v.map(x => x.detour), 0.5)), detour_p80: round(quantile(v.map(x => x.detour), 0.8)), detour_p95: round(quantile(v.map(x => x.detour), 0.95)),
    straight_km_median: round(quantile(v.map(x => x.straight), 0.5), 1), road_km_median: round(quantile(v.map(x => x.road), 0.5), 1),
    freeflow_kmh_median: round(quantile(v.map(x => x.kmh), 0.5), 1), freeflow_min_median: round(quantile(v.map(x => x.min), 0.5), 1),
  }));
  out.costing[costing] = { matrix_ms: ms, pairs: rows.reduce((a, r) => a + r.n, 0), buckets: rows };
  md.push(`### ${costing === 'auto' ? 'Car' : 'Motorcycle'} (${out.costing[costing].pairs.toLocaleString()} pairs, matrix in ${(ms / 1000).toFixed(1)} s)`, '',
    '| Pair type | Pairs | Detour median | p80 | p95 | Straight km (median) | Road km (median) | Free-flow km/h (median) |', '|---|---|---|---|---|---|---|---|',
    ...rows.map(r => `| ${r.pair} | ${r.n} | ${r.detour_median} | ${r.detour_p80} | ${r.detour_p95} | ${r.straight_km_median} | ${r.road_km_median} | ${r.freeflow_kmh_median} |`), '');
}

// What a single global detour factor gets wrong, against Valhalla road distance (car).
const all = out.costing.auto.buckets;
save('calibration.json', out);
save('calibration.md', [
  '# Experiment 1: heuristic vs road network (Lagos)', '',
  `Generated ${out.generated} by \`calibrate.mjs\`. Synthetic stops: ${stops.length} (10 per neighbourhood, snapped to roads; no customer data). Hub: ${CONFIG.hub.name}.`, '',
  rejectedSummary(), '',
  '**Detour factor** = road distance ÷ straight-line distance. **Free-flow** speeds are Valhalla’s defaults with no traffic data, so they show road geometry, not Lagos congestion.', '',
  ...md].join('\n'));

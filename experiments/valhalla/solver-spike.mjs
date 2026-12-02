// Experiment 2 — route solver spike (proposal §9.6, ADR-014).
// One synthetic Batch A (08:00–12:00) in Lagos, planned three ways and all scored on the same
// "truth" (Valhalla road distance, and Valhalla time scaled to Lagos daytime speed):
//   1. Zone baseline: one driver per neighbourhood, nearest-neighbour order (like today: zone
//      assignment, drivers choose their own order)
//   2. VROOM with the heuristic matrix (straight line × detour factor ÷ speed): no routing engine
//   3. VROOM with Valhalla's matrix
//
//   node solver-spike.mjs     (Valhalla on 127.0.0.1:18002; Docker for the VROOM container)
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { HERE, CONFIG, syntheticStops, rejectedSummary, matrix, haversineKm, quantile, round, save } from './lib.mjs';

const VROOM_IMAGE = process.env.VROOM_IMAGE || 'ghcr.io/vroom-project/vroom-docker:v1.14.0';
const LAGOS_KMH = 18;                         // proposal default daytime car speed (§4.9)
const SERVICE_S = 360, CAPACITY = 14, FLEET = +(process.env.FLEET || 12);
const WIN = [8 * 3600, 12 * 3600], SHIFT = [9 * 3600, 14 * 3600];

const hub = { id: 'hub', area: 'hub', lat: CONFIG.hub.lat, lon: CONFIG.hub.lon };
const stops = await syntheticStops(10, 42);
const pts = [hub, ...stops], n = pts.length;

// truth: Valhalla road distance at the proposal's Lagos daytime speed. Valhalla has no Lagos traffic
// data, so its own free-flow times are not used (Experiment 1); what it adds is road geometry.
const V = await matrix(pts, 'auto');
const ffKmh = quantile(V.km.flatMap((r, i) => r.map((d, j) => i !== j && d > 0.3 ? d / (V.dur[i][j] / 3600) : NaN)), 0.5);
const congestion = ffKmh / LAGOS_KMH;
const truthKm = V.km;
const truthS = truthKm.map(r => r.map(k => Math.round(k / LAGOS_KMH * 3600)));

// heuristic: straight line × median detour (car, from the same matrix) ÷ 18 km/h
const detour = quantile(V.km.flatMap((r, i) => r.map((d, j) => { const h = haversineKm(pts[i], pts[j]); return i !== j && h > 0.3 ? d / h : NaN; })), 0.5);
const heurKm = pts.map(a => pts.map(b => haversineKm(a, b) * detour));
const heurS = heurKm.map(r => r.map(k => Math.round(k / LAGOS_KMH * 3600)));

function score(routes) {                       // routes: arrays of point indices (without the hub)
  let km = 0, driveS = 0, late = 0, latest = 0, longest = 0;
  for (const r of routes) {
    let t = SHIFT[0], at = 0, rkm = 0;
    for (const j of [...r, 0]) {
      rkm += truthKm[at][j]; driveS += truthS[at][j]; t += truthS[at][j];
      if (j) { t = Math.max(t, WIN[0]); if (t > WIN[1]) late++; t += SERVICE_S; }
      at = j;
    }
    km += rkm; latest = Math.max(latest, t); longest = Math.max(longest, t - SHIFT[0]);
  }
  const hhmm = s => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`;
  return { drivers: routes.filter(r => r.length).length, km: round(km, 1), drive_h: round(driveS / 3600, 1), late_stops: late, last_return: hhmm(latest), longest_trip_h: round(longest / 3600, 1) };
}

// 1. zone baseline: one driver per area, nearest-neighbour by straight line from the hub
const byArea = {};
stops.forEach((s, i) => (byArea[s.area] = byArea[s.area] || []).push(i + 1));
const zoneRoutes = Object.values(byArea).map(ids => {
  const left = [...ids], order = []; let at = 0;
  while (left.length) { left.sort((a, b) => haversineKm(pts[at], pts[a]) - haversineKm(pts[at], pts[b])); at = left.shift(); order.push(at); }
  return order;
});

// 2 + 3. VROOM with a given matrix
function vroom(durations, distancesKm, label) {
  const input = {
    vehicles: [...Array(FLEET)].map((_, v) => ({ id: v + 1, profile: 'car', start_index: 0, end_index: 0, capacity: [CAPACITY], time_window: SHIFT })),
    jobs: stops.map((s, i) => ({ id: i + 1, location_index: i + 1, service: SERVICE_S, delivery: [1], time_windows: [WIN] })),
    matrices: { car: { durations, distances: distancesKm.map(r => r.map(k => Math.round(k * 1000))) } },
  };
  const file = join(HERE, 'data', `vroom-${label}.json`);
  writeFileSync(file, JSON.stringify(input));
  const t0 = Date.now();
  const out = JSON.parse(execFileSync('docker', ['run', '--rm', '-v', `${join(HERE, 'data')}:/w`, '--entrypoint', 'vroom', VROOM_IMAGE, '-i', `/w/vroom-${label}.json`, '-x', '5'], { encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, MSYS_NO_PATHCONV: '1' } }));
  const ms = Date.now() - t0;
  const routes = out.routes.map(r => r.steps.filter(s => s.type === 'job').map(s => s.location_index));
  return { routes, unassigned: (out.unassigned || []).length, wall_ms: ms, vroom_ms: out.summary.computing_times && (out.summary.computing_times.loading + out.summary.computing_times.solving) };
}

const vh = vroom(heurS, heurKm, 'heuristic');
const vv = vroom(truthS, truthKm, 'valhalla');
const rows = [
  ['Zone baseline (one driver per area, nearest-neighbour order)', score(zoneRoutes), '—', 0],
  ['VROOM + heuristic matrix (no routing engine)', score(vh.routes), `${vh.vroom_ms} ms (${(vh.wall_ms / 1000).toFixed(1)} s incl. container start)`, vh.unassigned],
  ['VROOM + Valhalla matrix', score(vv.routes), `${vv.vroom_ms} ms (${(vv.wall_ms / 1000).toFixed(1)} s incl. container start)`, vv.unassigned],
];
const base = rows[0][1];
const pct = (a, b) => `${a > b ? '+' : ''}${Math.round((a - b) / b * 100)}%`;
const SUFFIX = process.env.FLEET ? `-fleet${FLEET}` : '';
save(`solver-spike${SUFFIX}.json`, { generated: new Date().toISOString(), stops: stops.length, fleet: FLEET, capacity: CAPACITY, detour_median: round(detour), freeflow_kmh_median: round(ffKmh, 1), congestion_factor: round(congestion), results: rows.map(r => ({ plan: r[0], ...r[1], solve: r[2], unassigned: r[3] })) });
save(`solver-spike${SUFFIX}.md`, [
  '# Experiment 2: route solver spike (Lagos, one synthetic Batch A)', '',
  `Generated by \`solver-spike.mjs\`. ${stops.length} synthetic stops (10 in each of ${Object.keys(byArea).length} neighbourhoods), window 08:00–12:00, ${SERVICE_S / 60} min service, up to ${FLEET} drivers with ${CAPACITY} stops each, trips start 09:00 at the hub (Ikorodu Road, Ketu). Solver: ${VROOM_IMAGE}.`, '',
  `All three plans are **scored on the same truth**: Valhalla road distance at ${LAGOS_KMH} km/h (the proposal's Lagos daytime speed; Valhalla's own free-flow median is ${round(ffKmh, 1)} km/h, ×${round(congestion)} too fast for Lagos traffic). The heuristic plans with straight-line distance × ${round(detour)} (median detour) at the same speed. So the comparison isolates **road geometry**: what a routing engine knows that a straight line doesn't.`, '',
  rejectedSummary(), '',
  '| Plan | Drivers | Total km | vs baseline | Driving hours | Late stops | Last return | Longest trip (h) | Unplaced | Solve time |',
  '|---|---|---|---|---|---|---|---|---|---|',
  ...rows.map(([name, s, solve, un]) => `| ${name} | ${s.drivers} | ${s.km} | ${pct(s.km, base.km)} | ${s.drive_h} | ${s.late_stops} | ${s.last_return} | ${s.longest_trip_h} | ${un} | ${solve} |`), ''].join('\n'));

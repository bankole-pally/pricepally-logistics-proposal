// Builds the simulation plan from data/orders.json with Valhalla (road network) and VROOM (route
// solver): places each order on a road near its zone, invents a fleet, assigns and orders stops,
// and fetches road geometry for every leg. Writes data/plan.json.
//
//   node plan.mjs            (Valhalla on 127.0.0.1:18002 with the Lagos tiles; Docker for VROOM)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const VALHALLA = process.env.VALHALLA_URL || 'http://127.0.0.1:18002';
const VROOM_IMAGE = process.env.VROOM_IMAGE || 'ghcr.io/vroom-project/vroom-docker:v1.14.0';
const VROOM_URL = process.env.VROOM_URL || '';     // set by Docker Compose (vroom-express); otherwise VROOM runs via `docker run`
const { hub } = JSON.parse(readFileSync(join(HERE, 'zones.json'), 'utf8'));
const data = JSON.parse(readFileSync(join(HERE, 'data', 'orders.json'), 'utf8'));
const SOURCE = data.source || 'unknown';
const win = typeof data.window === 'string' ? JSON.parse(data.window) : data.window || {};
const hm = s => { const [h, m] = String(s || '').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const WINDOW = [hm(win.start_time || '07:00'), hm(win.end_time || '12:00')];
const DEPART = WINDOW[0] + 30, SHIFT_END = WINDOW[1] + 150;               // trips leave 30 min after the window opens
const SPEED = { car: 18, bike: 25 };                                     // Lagos daytime km/h (proposal defaults)
const FLEET = [
  ['Tunde', 'car', 'LND-412XY'], ['Ifeoma', 'car', 'KJA-208AB'], ['Musa', 'car', 'EKY-771KL'], ['Bola', 'car', 'APP-345GH'],
  ['Chika', 'car', 'LSD-903QT'], ['Emeka', 'car', 'FKJ-118MN'], ['Halima', 'bike', 'BK-5512'], ['Segun', 'bike', 'BK-7741']]
  .map(([name, vehicle, plate], i) => ({ id: i + 1, name, vehicle, plate, capacity_kg: vehicle === 'car' ? 320 : 60, max_stops: vehicle === 'car' ? 11 : 6 }));
const COLORS = ['#fc6a05', '#2a9d8f', '#c0569b', '#5b7bd5', '#8a6408', '#e76f51', '#3f8a3f', '#7a4f8c'];

async function v(endpoint, body) {
  const r = await fetch(`${VALHALLA}/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) throw new Error(`${endpoint}: ${j.error || r.status}`); return j;
}
function decode(str) { let i = 0, lat = 0, lon = 0; const out = []; while (i < str.length) { for (const k of [0, 1]) { let b, s = 0, res = 0; do { b = str.charCodeAt(i++) - 63; res |= (b & 31) << s; s += 5; } while (b >= 32); const d = res & 1 ? ~(res >> 1) : res >> 1; if (k) lon += d; else lat += d; } out.push([+(lon / 1e6).toFixed(6), +(lat / 1e6).toFixed(6)]); } return out; }
function seeded(n) { let s = n >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 1. place every order on a road near its zone centre, reachable from the hub and back
const H = { lat: hub.lat, lon: hub.lon };
for (const o of data.orders) {
  const rnd = seeded(o.number);
  for (let attempt = 0; attempt < 12; attempt++) {
    const r = attempt < 10 ? 0.0055 : 0;                                   // ≈ 600 m jitter, then the centre itself
    const p = { lat: o.zone_lat + (rnd() - 0.5) * 2 * r, lon: o.zone_lon + (rnd() - 0.5) * 2 * r };
    const [loc] = await v('locate', { locations: [p], costing: 'auto' });
    const e = loc.edges && loc.edges[0]; if (!e) continue;
    const s = { lat: e.correlated_lat, lon: e.correlated_lon };
    const m = await v('sources_to_targets', { sources: [H, s], targets: [H, s], costing: 'auto', units: 'kilometers' });
    const out = m.sources_to_targets[0][1].distance, back = m.sources_to_targets[1][0].distance;
    if (out == null || back == null) continue;
    o.lat = +s.lat.toFixed(6); o.lon = +s.lon.toFixed(6); break;
  }
  if (o.lat == null) { o.lat = o.zone_lat; o.lon = o.zone_lon; o.unplaceable = true; }
}

// 2. road-distance matrices (car and motorcycle) for hub + orders
const pts = [H, ...data.orders.map(o => ({ lat: o.lat, lon: o.lon }))];
async function kmMatrix(costing) {
  const n = pts.length, km = [...Array(n)].map(() => Array(n).fill(0));
  for (let i = 0; i < n; i += 50) for (let j = 0; j < n; j += 50) {
    const r = await v('sources_to_targets', { sources: pts.slice(i, i + 50), targets: pts.slice(j, j + 50), costing, units: 'kilometers' });
    r.sources_to_targets.forEach((row, a) => row.forEach((c, b) => { km[i + a][j + b] = c.distance == null ? 999 : c.distance; }));
  }
  return km;
}
const KM = { car: await kmMatrix('auto'), bike: await kmMatrix('motorcycle') };

// 3. VROOM: assign and order stops (window, capacity, max stops, service time by floors)
const service = o => 6 * 60 + (o.floor || 0) * 60 + (o.premium ? 120 : 0);
const toS = (km, kmh) => Math.round(km / kmh * 3600);
const input = {
  vehicles: FLEET.map(d => ({ id: d.id, profile: d.vehicle, start_index: 0, end_index: 0, capacity: [Math.round(d.capacity_kg * 10), d.max_stops], time_window: [DEPART * 60, SHIFT_END * 60] })),
  jobs: data.orders.map((o, i) => ({ id: i + 1, location_index: i + 1, service: service(o), delivery: [Math.max(1, Math.round(o.weight_kg * 10)), 1], time_windows: [[WINDOW[0] * 60, WINDOW[1] * 60]], priority: o.premium ? 50 : 0 })),
  matrices: Object.fromEntries(['car', 'bike'].map(p => [p, { durations: KM[p].map(r => r.map(k => toS(k, SPEED[p]))), distances: KM[p].map(r => r.map(k => Math.round(k * 1000))) }])),
};
writeFileSync(join(HERE, 'data', 'vroom-input.json'), JSON.stringify(input));
const t0 = Date.now();
async function solveHttp() {                                   // vroom-express may still be starting: retry
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(VROOM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...input, options: { x: 5 } }) });
      const j = await r.json(); if (r.ok && j.code === 0) return j; throw new Error(j.error || `VROOM ${r.status}`);
    } catch (e) { if (i === 29) throw e; await new Promise(res => setTimeout(res, 2000)); }
  }
}
const sol = VROOM_URL ? await solveHttp() : JSON.parse(execFileSync('docker', ['run', '--rm', '-v', `${join(HERE, 'data')}:/w`, '--entrypoint', 'vroom', VROOM_IMAGE, '-i', '/w/vroom-input.json', '-x', '5'],
  { encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, MSYS_NO_PATHCONV: '1' } }));
const solveMs = Date.now() - t0;

// 4. road geometry per leg from Valhalla
const drivers = [];
for (const [k, d] of FLEET.entries()) {
  const route = sol.routes.find(r => r.vehicle === d.id);
  const stops = route ? route.steps.filter(s => s.type === 'job').map(s => s.location_index - 1) : [];
  const legs = [];
  if (stops.length) {
    const locs = [H, ...stops.map(i => ({ lat: data.orders[i].lat, lon: data.orders[i].lon })), H];
    const r = await v('route', { locations: locs, costing: d.vehicle === 'bike' ? 'motorcycle' : 'auto', units: 'kilometers' });
    r.trip.legs.forEach(l => legs.push({ km: +l.summary.length.toFixed(2), shape: decode(l.shape) }));
  }
  stops.forEach((oi, seq) => Object.assign(data.orders[oi], { driver: d.id, seq: seq + 1 }));
  drivers.push({ ...d, color: COLORS[k], stops, legs, km: +legs.reduce((a, l) => a + l.km, 0).toFixed(1) });
}
const unassigned = (sol.unassigned || []).map(u => u.id - 1);
unassigned.forEach(i => { data.orders[i].unassigned = true; });

const plan = {
  built: new Date().toISOString(), delivery_date: data.delivery_date, batch: data.batch, window: WINDOW, window_label: win.label || '', depart: DEPART,
  hub: { ...H, name: hub.name }, speeds: SPEED, source: SOURCE, solver: { engine: 'VROOM 1.14 + Valhalla matrix', ms: solveMs, routes: sol.routes.length, unassigned: unassigned.length },
  drivers, orders: data.orders.map(({ zone_lat, zone_lon, ...o }) => o),
};
writeFileSync(join(HERE, 'data', 'plan.json'), JSON.stringify(plan));
console.log(`wrote data/plan.json: ${plan.orders.length} orders · ${drivers.filter(d => d.stops.length).length} drivers used · ${drivers.reduce((a, d) => a + d.km, 0).toFixed(0)} km · unassigned ${unassigned.length} · unplaceable ${plan.orders.filter(o => o.unplaceable).length} · VROOM ${solveMs} ms`);
drivers.forEach(d => console.log(`  ${d.name.padEnd(7)} ${d.vehicle.padEnd(4)} ${String(d.stops.length).padStart(2)} stops ${String(d.km).padStart(6)} km`));

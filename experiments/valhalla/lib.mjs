// Shared helpers for the Valhalla experiments. No dependencies (Node 18+ fetch).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const CONFIG = JSON.parse(readFileSync(join(HERE, 'regions.json'), 'utf8'));
export const VALHALLA = process.env.VALHALLA_URL || 'http://127.0.0.1:18002';

// Deterministic random numbers, so every run samples the same synthetic stops.
export function rng(seed = 42) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function haversineKm(a, b) {
  const R = 6371, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLon = (b.lon - a.lon) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export async function valhalla(endpoint, body) {
  const r = await fetch(`${VALHALLA}/${endpoint}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(`${endpoint} ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}

// Snap a point to the nearest drivable road (Valhalla /locate); null if none within ~300 m.
export async function snap(p, costing = 'auto') {
  const j = await valhalla('locate', { locations: [{ lat: p.lat, lon: p.lon }], costing, verbose: false });
  const e = j[0] && j[0].edges && j[0].edges[0];
  if (!e) return null;
  const s = { lat: e.correlated_lat, lon: e.correlated_lon };
  return haversineKm(p, s) <= 0.3 ? s : null;
}

// Synthetic stops: `perArea` random points per neighbourhood box, snapped to roads. A point is only
// accepted if the hub can reach it and it can get back without an extreme detour (> MAX_DETOUR × straight
// line): points on disconnected, private or gated roads are rejected and counted, like an address the
// planner can't place.
export const MAX_DETOUR = 3.5;
export const REJECTED = [];
export async function syntheticStops(perArea = 10, seed = 42) {
  const rand = rng(seed), stops = [], hub = { lat: CONFIG.hub.lat, lon: CONFIG.hub.lon };
  for (const [name, a] of Object.entries(CONFIG.areas)) {
    if (name.startsWith('_')) continue;
    let placed = 0, tries = 0;
    while (placed < perArea && tries < perArea * 10) {
      tries++;
      const [x0, y0, x1, y1] = a.box;
      const s = await snap({ lon: x0 + rand() * (x1 - x0), lat: y0 + rand() * (y1 - y0) });
      if (!s) continue;
      const r = await valhalla('sources_to_targets', { sources: [hub, s], targets: [hub, s], costing: 'auto', units: 'kilometers' });
      const out = r.sources_to_targets[0][1].distance, back = r.sources_to_targets[1][0].distance, straight = haversineKm(hub, s);
      if (out == null || back == null) { REJECTED.push({ area: name, reason: 'not connected to the road network from the hub' }); continue; }
      if (Math.max(out, back) / straight > MAX_DETOUR) { REJECTED.push({ area: name, reason: `detour ${round(Math.max(out, back) / straight, 1)}× straight line` }); continue; }
      stops.push({ id: `${name}#${placed + 1}`, area: name, side: a.side, ...s }); placed++;
    }
  }
  return stops;
}
export function rejectedSummary() {
  if (!REJECTED.length) return 'No candidate points were rejected.';
  const by = {}; REJECTED.forEach(r => { const k = r.reason.startsWith('detour') ? 'extreme detour (> ' + MAX_DETOUR + '×)' : r.reason; by[k] = by[k] || {}; by[k][r.area] = (by[k][r.area] || 0) + 1; });
  return 'Candidate points rejected before sampling succeeded: ' + Object.entries(by).map(([k, v]) => `**${k}**: ` + Object.entries(v).map(([a, n]) => `${a} ${n}`).join(', ')).join('; ') + '.';
}

// Full time/distance matrix between points, in chunks Valhalla accepts.
export async function matrix(points, costing = 'auto', chunk = 50) {
  const n = points.length, dur = [...Array(n)].map(() => Array(n).fill(null)), km = [...Array(n)].map(() => Array(n).fill(null));
  const loc = p => ({ lat: p.lat, lon: p.lon });
  for (let i = 0; i < n; i += chunk) for (let j = 0; j < n; j += chunk) {
    const src = points.slice(i, i + chunk), tgt = points.slice(j, j + chunk);
    const r = await valhalla('sources_to_targets', { sources: src.map(loc), targets: tgt.map(loc), costing, units: 'kilometers' });
    r.sources_to_targets.forEach((row, a) => row.forEach((c, b) => { dur[i + a][j + b] = c.time; km[i + a][j + b] = c.distance; }));
  }
  return { dur, km };
}

export const quantile = (xs, q) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
export const round = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
export function save(name, data) { mkdirSync(join(HERE, 'results'), { recursive: true }); writeFileSync(join(HERE, 'results', name), typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n'); console.log('wrote results/' + name); }

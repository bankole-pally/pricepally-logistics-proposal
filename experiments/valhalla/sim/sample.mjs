// Generates a SYNTHETIC delivery batch (data/orders.json) in the same format as extract.cjs, so the
// simulation runs for anyone, without production access. Names, items and totals are made up.
//
//   node sample.mjs                    write data/orders.json (overwrites)
//   node sample.mjs --if-missing       keep an existing data/orders.json (e.g. a real extract)
//   node sample.mjs --orders 80 --seed 7 --out /tmp/orders.json
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('--out', join(HERE, 'data', 'orders.json'));
if (process.argv.includes('--if-missing') && existsSync(OUT)) { console.log(`kept existing ${OUT}`); process.exit(0); }
const N = +arg('--orders', 60), SEED = +arg('--seed', 42);

let s = SEED >>> 0;
const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];

const { zones } = JSON.parse(readFileSync(join(HERE, 'zones.json'), 'utf8'));
const Z = Object.entries(zones).map(([name, [lat, lon, side]]) => ({ name, lat, lon, side }));
const island = Z.filter(z => z.side === 'island'), mainland = Z.filter(z => z.side === 'mainland');
const FIRST = ['Ada', 'Bisi', 'Chidi', 'Dayo', 'Efe', 'Funmi', 'Gbenga', 'Halima', 'Ifeanyi', 'Jide', 'Kemi', 'Lola', 'Musa', 'Ngozi', 'Ola', 'Peju', 'Rotimi', 'Sade', 'Tobi', 'Uche', 'Wale', 'Yemi', 'Zainab', 'Amaka', 'Bayo', 'Chioma', 'Damola', 'Eniola', 'Femi', 'Ireti'];
const ITEMS = [['Tomatoes (basket)', 4.0], ['Red bell pepper (tatashe)', 0.5], ['Scotch bonnet (ata rodo)', 0.3], ['Onions', 1.0], ['Ugu leaves', 0.3], ['Spinach (efo tete)', 0.3], ['Plantain (bunch)', 3.0], ['Yam tuber', 2.5], ['Irish potatoes', 2.0], ['Sweet potatoes', 2.0], ['Carrots', 0.5], ['Cucumber', 0.4], ['Garden eggs', 0.5], ['Okra', 0.4], ['Ginger', 0.2], ['Garlic', 0.2], ['Fresh fish (titus)', 1.0], ['Chicken (whole)', 1.5], ['Beef (1 kg)', 1.0], ['Eggs (crate)', 1.8], ['Rice (5 kg)', 5.0], ['Beans (honey, 2 kg)', 2.0], ['Garri (ijebu, 2 kg)', 2.0], ['Palm oil (1 L)', 1.0], ['Groundnut oil (1 L)', 1.0], ['Crayfish', 0.2], ['Pineapple', 1.5], ['Watermelon', 4.0], ['Oranges', 1.5], ['Bananas', 1.0], ['Apples', 1.0], ['Avocado', 0.5], ['Lemons', 0.3], ['Bread (sliced)', 0.6], ['Milk (powdered, 400 g)', 0.4]];

const orders = [];
for (let i = 0; i < N; i++) {
  // Like real demand: mostly the Island, and zones.json lists zones roughly by order volume, so favour the top.
  const list = rnd() < 0.7 ? island : mainland, z = list[Math.floor(rnd() ** 2 * list.length)];
  const lines = 6 + Math.floor(rnd() * 16), items = [], used = new Set();
  let kg = 0, total = 2500;
  while (items.length < lines && used.size < ITEMS.length) {
    const [title, w] = pick(ITEMS); if (used.has(title)) continue; used.add(title);
    const qty = rnd() < 0.7 ? 1 : 2; items.push({ title, qty }); kg += w * qty; total += Math.round((800 + rnd() * 6000) * qty / 50) * 50;
  }
  orders.push({
    number: 20001 + i, zone: z.name, zone_lat: z.lat, zone_lon: z.lon, side: z.side, area: z.name,
    customer: `${pick(FIRST)} ${String.fromCharCode(65 + Math.floor(rnd() * 26))}.`,
    premium: rnd() < 0.05, floor: rnd() < 0.25 ? 1 + Math.floor(rnd() * 4) : 0, weight_kg: Math.round(kg * 10) / 10, total,
    items: items.sort((a, b) => b.qty - a.qty),
  });
}
const out = {
  extracted: new Date().toISOString(), source: 'synthetic (sample.mjs)', delivery_date: new Date().toISOString().slice(0, 10), batch: 'A',
  window: { batch: 'A', label: 'Early Delivery', start_time: '07:00', end_time: '12:00' }, orders,
};
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`wrote ${OUT}: ${N} synthetic orders · ${new Set(orders.map(o => o.zone)).size} zones · island ${orders.filter(o => o.side === 'island').length}`);

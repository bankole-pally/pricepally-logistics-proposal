// Extracts ONE real Lagos delivery batch from the production database (read-only) for the local
// simulation demo, keeping only what the simulation needs. Writes data/orders.json (git-ignored).
//
// Kept:   order number, batch/window, zone + area name, premium, carry-to-floor floor, weight,
//         items (product titles, quantities), order total, customer FIRST NAME + LAST INITIAL.
// Never:  street address, phone, email, full name, delivery notes, payment data.
//
//   node extract.cjs <file containing DATABASE_URL=...> <folder with node_modules/pg> <RDS CA bundle .pem>
const fs = require('fs');
const path = require('path');
const [, , envFile, pgDir, caFile] = process.argv;
if (!envFile || !pgDir || !caFile) { console.error('usage: node extract.cjs <env file> <dir with node_modules/pg> <ca.pem>'); process.exit(1); }
const { Client } = require(path.join(pgDir, 'node_modules', 'pg'));
const env = fs.readFileSync(envFile, 'utf8');
const url = new URL((env.match(/^DATABASE_URL=(.*)$/m) || [])[1].trim().replace(/^["']|["']$/g, '')); url.searchParams.delete('sslmode');

const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').replace(/\s*-\s*/g, '-').trim();
const ZONES = JSON.parse(fs.readFileSync(path.join(__dirname, 'zones.json'), 'utf8')).zones;
const known = new Map(Object.entries(ZONES).map(([k, v]) => [norm(k), { name: k, lat: v[0], lon: v[1], side: v[2] }]));

(async () => {
  const c = new Client({ connectionString: url.toString(), ssl: { ca: fs.readFileSync(caFile), rejectUnauthorized: true } });
  await c.connect();
  await c.query('begin read only');
  const zr = await c.query(`select id, city from geo_zone where deleted_at is null`);
  const zoneById = new Map(zr.rows.filter(r => known.has(norm(r.city))).map(r => [r.id, known.get(norm(r.city))]));
  const ids = [...zoneById.keys()];

  // Most recent delivery date + batch with a demo-sized number of orders in known Lagos zones.
  const groups = await c.query(`
    select to_char(((o.metadata->>'pp_delivery_date')::timestamptz at time zone 'Africa/Lagos'), 'YYYY-MM-DD') d,
           o.metadata->>'delivery_batch' b, max(o.metadata->>'pp_delivery_window') w, count(*) n
    from "order" o
    where o.deleted_at is null and coalesce(o.is_draft_order, false) = false and o.status <> 'canceled'
      and o.created_at > now() - interval '45 days' and o.metadata->>'geo_zone_id' = any($1)
      and o.metadata->>'pp_delivery_date' is not null and o.metadata->>'delivery_batch' is not null
    group by 1, 2 having count(*) between 35 and 90 order by 1 desc, 4 desc limit 1`, [ids]);
  if (!groups.rows.length) throw new Error('no suitable batch found');
  const g = groups.rows[0];

  const rows = await c.query(`
    select o.id, o.display_id, o.version, o.metadata->>'geo_zone_id' zone_id, o.metadata->>'delivery_batch' batch,
           o.metadata->>'pp_delivery_window' win, o.metadata->>'is_premium_delivery' premium_delivery, o.metadata->>'is_premium' premium,
           o.metadata->>'carriage_config_floor' floor, o.metadata->>'weight_total_grams' grams,
           a.first_name, a.last_name, a.metadata->>'area' area,
           (select coalesce((s.totals->>'current_order_total')::numeric, (s.totals->>'original_order_total')::numeric)
              from order_summary s where s.order_id = o.id and s.deleted_at is null order by s.version desc limit 1) total
    from "order" o left join order_address a on a.id = o.shipping_address_id
    where o.deleted_at is null and coalesce(o.is_draft_order, false) = false and o.status <> 'canceled'
      and o.metadata->>'geo_zone_id' = any($1)
      and to_char(((o.metadata->>'pp_delivery_date')::timestamptz at time zone 'Africa/Lagos'), 'YYYY-MM-DD') = $2
      and o.metadata->>'delivery_batch' = $3
    order by o.display_id`, [ids, g.d, g.b]);
  const items = await c.query(`
    select oi.order_id, li.title, li.product_title, oi.quantity::float q
    from order_item oi join "order" o on o.id = oi.order_id and oi.version = o.version
    join order_line_item li on li.id = oi.item_id
    where oi.order_id = any($1) and oi.deleted_at is null`, [rows.rows.map(r => r.id)]);
  await c.query('rollback'); await c.end();

  const byOrder = new Map();
  items.rows.forEach(r => (byOrder.get(r.order_id) || byOrder.set(r.order_id, []).get(r.order_id)).push({ title: r.product_title || r.title, qty: r.q }));
  // order_address.metadata.area is a JSON object ({ id, name, zone, priority, sub_region }); keep its name only.
  const areaName = v => { if (!v) return ''; try { const j = typeof v === 'string' ? JSON.parse(v) : v; return j && j.name ? String(j.name) : String(v); } catch { return String(v); } };
  const cap = s => s ? s.trim().charAt(0).toUpperCase() + s.trim().slice(1).toLowerCase() : '';
  const orders = rows.rows.map(r => {
    const z = zoneById.get(r.zone_id), its = byOrder.get(r.id) || [];
    return {
      number: r.display_id, zone: z.name, zone_lat: z.lat, zone_lon: z.lon, side: z.side, area: areaName(r.area) || z.name,
      customer: [cap((r.first_name || '').split(/\s+/)[0]), r.last_name ? r.last_name.trim().charAt(0).toUpperCase() + '.' : ''].filter(Boolean).join(' ') || 'Customer',
      premium: r.premium_delivery === 'true' || r.premium === 'true', floor: Number(r.floor) || 0, weight_kg: Math.round((Number(r.grams) || 0) / 100) / 10,
      total: r.total == null ? null : Math.round(Number(r.total)),
      items: its.sort((a, b) => b.qty - a.qty).map(i => ({ title: i.title, qty: i.qty })),
    };
  });
  const out = { extracted: new Date().toISOString(), source: 'production (read-only), minimised', delivery_date: g.d, batch: g.b, window: g.w, orders };
  fs.writeFileSync(path.join(__dirname, 'data', 'orders.json'), JSON.stringify(out, null, 1));
  const sides = orders.reduce((a, o) => (a[o.side] = (a[o.side] || 0) + 1, a), {});
  console.log(`wrote data/orders.json: ${orders.length} orders · delivery date ${g.d} · batch ${g.b} (${g.w}) · ${new Set(orders.map(o => o.zone)).size} zones · ` +
    Object.entries(sides).map(([k, v]) => `${k} ${v}`).join(', ') + ` · avg ${Math.round(orders.reduce((a, o) => a + o.items.length, 0) / orders.length)} lines/order · premium ${orders.filter(o => o.premium).length}`);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });

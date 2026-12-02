#!/usr/bin/env node
// Local server for the Valhalla simulation demo (no dependencies). Listens on 127.0.0.1 (or HOST inside
// Docker, where Compose publishes it on 127.0.0.1 only): data/plan.json may be derived from real
// (minimised) orders and must not be exposed beyond this machine.
//
//   node server.mjs            then open http://127.0.0.1:18090
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 18090);
const VALHALLA = process.env.VALHALLA_URL || 'http://127.0.0.1:18002';
const HOST = process.env.HOST || '127.0.0.1';

createServer(async (req, res) => {
  try {
    const url = req.url.split('?')[0];
    if (url === '/' || url === '/index.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(readFileSync(join(HERE, 'index.html'))); }
    if (url === '/plan.json') {
      const f = join(HERE, 'data', 'plan.json');
      if (!existsSync(f)) { res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{"error":"data/plan.json missing: run extract.cjs, then plan.mjs"}'); }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(readFileSync(f));
    }
    if (url.startsWith('/valhalla/')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await fetch(VALHALLA + url.slice('/valhalla'.length), { method: 'POST', headers: { 'content-type': 'application/json' }, body: chunks.length ? Buffer.concat(chunks) : '{}' });
      res.writeHead(r.status, { 'content-type': 'application/json' }); return res.end(Buffer.from(await r.arrayBuffer()));
    }
    res.writeHead(404); res.end('Not found');
  } catch (e) {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: `Can't reach Valhalla at ${VALHALLA}`, detail: String(e.message || e) }));
  }
}).listen(PORT, HOST, () => console.log(`Pricepally Valhalla simulation: http://127.0.0.1:${PORT}  (Valhalla: ${VALHALLA})`));

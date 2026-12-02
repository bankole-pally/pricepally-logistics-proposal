#!/usr/bin/env node
// Tiny local server for the Valhalla demo (no dependencies).
// Serves index.html and proxies /valhalla/* to the local Valhalla, so the browser makes
// same-origin requests (Valhalla doesn't answer CORS preflight requests).
//
//   node demo/server.mjs          then open http://127.0.0.1:18080
//   PORT=18081 VALHALLA_URL=http://127.0.0.1:18002 node demo/server.mjs
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 18080);
const VALHALLA = process.env.VALHALLA_URL || 'http://127.0.0.1:18002';
const HOST = process.env.HOST || '127.0.0.1';   // 0.0.0.0 inside Docker; Compose still publishes on 127.0.0.1 only
const config = JSON.parse(readFileSync(join(HERE, '..', 'regions.json'), 'utf8'));

createServer(async (req, res) => {
  try {
    if (req.url === '/' || req.url === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(readFileSync(join(HERE, 'index.html')));
    }
    if (req.url === '/config') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ hub: config.hub, areas: config.areas }));
    }
    if (req.url.startsWith('/valhalla/')) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await fetch(VALHALLA + req.url.slice('/valhalla'.length), {
        method: req.method, headers: { 'content-type': 'application/json' }, body: req.method === 'GET' ? undefined : Buffer.concat(chunks),
      });
      res.writeHead(r.status, { 'content-type': 'application/json' });
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    res.writeHead(404); res.end('Not found');
  } catch (e) {
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: `Can't reach Valhalla at ${VALHALLA}. Start it with: REGION=lagos docker compose up -d`, detail: String(e.message || e) }));
  }
}).listen(PORT, HOST, () => console.log(`Valhalla demo: http://127.0.0.1:${PORT}  (Valhalla: ${VALHALLA})`));

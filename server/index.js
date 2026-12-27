import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Hub } from './hub.js';
import { TICK_MS } from '../shared/config.js';

const PORT = Number(process.env.PORT) || 8080;
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.json': 'application/json',
};

function serve(req, res) {
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  const file = path.join(DIST, rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(DIST + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found. Run "npm run build" first.'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(data);
  });
}

const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address);
const debug = process.env.GAME_DEBUG === '1' ? await import('./debug.js') : null;
const hub = new Hub({ lan: ips.map((ip) => `http://${ip}:${PORT}`), debug });
const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
  const c = hub.connect(ws);
  ws.on('error', () => {});
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    c.receive(m);
  });
  ws.on('close', c.close);
});

setInterval(() => hub.tick(Date.now()), TICK_MS);

function attach(server) {
  server.on('upgrade', (req, socket, head) => {
    if (new URL(req.url, 'http://x').pathname !== '/ws') { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });
  return server;
}

attach(http.createServer(serve)).listen(PORT, () => {
  console.log(`\n  SQUAD STRIKE\n  Máy này:   http://localhost:${PORT}`);
  for (const ip of ips) console.log(`  LAN:       http://${ip}:${PORT}`);
});

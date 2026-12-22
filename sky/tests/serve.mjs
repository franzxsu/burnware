// Runs the site on this computer with the pretend traffic:  node sky/tests/serve.mjs  ->  http://localhost:8790/sky/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crowd, traffic } from './traffic.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
export const knobs = { mode: 'ok', asked: 0 }; // ok, busy, down, empty, crowd
export const server = createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/api/planes') {
    knobs.asked++; if (knobs.mode === 'down') { q.socket.destroy(); return; }
    if (knobs.mode === 'busy') { r.writeHead(503, { 'content-type': 'application/json' }); r.end('{"error":"busy"}'); return; }
    const { GET } = await import('../../api/planes.mjs'), real = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify(knobs.mode === 'empty' ? { ac: [], now: Date.now() } : knobs.mode === 'crowd' ? crowd() : traffic()));
    try { const a = await GET(new Request(`http://x${q.url}`)); r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(await a.text()); } finally { globalThis.fetch = real; }
    return;
  }
  let p = normalize(decodeURIComponent(u.pathname)); if (p.endsWith('/')) p += 'index.html';
  try { const d = await readFile(join(root, p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); } catch { r.writeHead(404); r.end('not found'); }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(8790, () => console.log('http://localhost:8790/sky/'));
  createServer((q, r) => { knobs.mode = q.url.split('?')[1] || 'ok'; r.end(knobs.mode); }).listen(8791); // /knob?busy plays a problem
}

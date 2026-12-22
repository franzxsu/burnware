// Serves the site on this computer:  node subs/tests/serve.mjs  then open http://localhost:8792/subs/
// It asks the real YouTube. With PRETEND=1 it makes up channels and videos instead, so everything can be tried without internet.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GET } from '../../api/subs.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
if (process.env.PRETEND) { const { pretend } = await import('./pretend.mjs'); globalThis.fetch = pretend; }
createServer(async (q, a) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/api/subs') { const r = await GET(new Request(`http://x${q.url}`, { headers: { 'sec-fetch-site': q.headers['sec-fetch-site'] ?? '' } })); a.writeHead(r.status, Object.fromEntries(r.headers)); a.end(await r.text()); return; }
  const p = normalize(decodeURIComponent(u.pathname)).replace(/\/$/, '/index.html'); if (p.includes('..')) { a.writeHead(400).end(); return; }
  try { const d = await readFile(root + p); a.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }); a.end(d); } catch { a.writeHead(404, { 'content-type': 'text/plain' }).end('not here'); }
}).listen(Number(process.env.PORT) || 8792, () => console.log(`http://localhost:${process.env.PORT || 8792}/subs/`));

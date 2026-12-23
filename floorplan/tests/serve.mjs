// Serves the site on this computer:  node floorplan/tests/serve.mjs  then open http://localhost:8793/floorplan/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as carry from '../../api/plan.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url)), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
createServer(async (q, a) => {
  // the one server function, called the way Vercel calls it
  if (q.url.startsWith('/api/plan')) { const parts = []; for await (const c of q) parts.push(c); const r = await (carry[q.method] ?? (() => new Response('', { status: 405 })))(new Request(`http://localhost${q.url}`, { method: q.method, headers: q.headers, ...(q.method === 'POST' && { body: Buffer.concat(parts) }) })); a.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer())); return; }
  const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html'); if (p.includes('..')) { a.writeHead(400).end(); return; }
  try { const d = await readFile(root + p); a.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }); a.end(d); } catch { a.writeHead(404, { 'content-type': 'text/plain' }).end('not here'); }
}).listen(Number(process.env.PORT) || 8793, () => console.log(`http://localhost:${process.env.PORT || 8793}/floorplan/`));

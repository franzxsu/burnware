// Runs the site on this computer:  node landmarks/tests/serve.mjs            with a made-up world, no internet needed
//                                  node landmarks/tests/serve.mjs real       with the real map servers
// Then open http://localhost:8794/landmarks/. In the made-up world tap "Look from somewhere else" and type Testville.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { world } from './world.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), port = Number(process.env.PORT) || 8794, real = process.argv.includes('real');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
if (!real) globalThis.pretend = world;
const { GET } = await import('../../api/land.mjs');
createServer(async (q, r) => {
  const u = new URL(q.url, `http://localhost:${port}`);
  if (u.pathname === '/api/land') { const a = await GET(new Request(u)); r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(Buffer.from(await a.arrayBuffer())); return; }
  const p = normalize(decodeURIComponent(u.pathname)).replace(/[/\\]$/, '/index.html'); if (p.includes('..')) { r.writeHead(400).end(); return; }
  // the made-up world is only in this server, so the page isn't allowed to ask anyone else
  try { const d = await readFile(root + p); r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-cache', ...(!real && extname(p) === '.html' && { 'content-security-policy': "connect-src 'self'" }), ...(!real && extname(p) === '.js' && { 'content-security-policy': "connect-src 'self'" }) }); r.end(d); } catch { r.writeHead(404, { 'content-type': 'text/plain' }).end('not here'); }
}).listen(port, () => console.log(`http://localhost:${port}/landmarks/${real ? '' : '  (made-up world: look from Testville)'}`));

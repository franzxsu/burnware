// Runs the app on this computer, to look at a change before it goes online:  node genshin/tools/serve.mjs [port]
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { build } from './build-api.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url)), port = +process.argv[2] || 8000;
const TYPE = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', wasm: 'application/wasm', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2' };
const { GET } = await import(`data:text/javascript;base64,${Buffer.from(build()).toString('base64')}`);
createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${port}`);
  try {
    if (u.pathname === '/api/genshin') { const r = await GET(new Request(u, { headers: { accept: req.headers.accept ?? '*/*' } })); res.writeHead(r.status, Object.fromEntries([...r.headers].filter(([k]) => k !== 'content-encoding' && k !== 'content-length'))); return res.end(Buffer.from(await r.arrayBuffer())); }
    if (u.pathname === '/' || u.pathname === '/genshin') { res.writeHead(302, { location: '/genshin/' }); return res.end(); }
    const p = path.normalize(path.join(root, decodeURIComponent(u.pathname), u.pathname.endsWith('/') ? 'index.html' : '')); if (!p.startsWith(path.join(root, 'genshin'))) throw new Error('outside');
    const data = await readFile(p); res.writeHead(200, { 'content-type': TYPE[path.extname(p).slice(1)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data);
  } catch { if (!res.headersSent) res.writeHead(404); res.end('Not here'); }
}).listen(port, () => console.log(`Open http://localhost:${port}/genshin/\nCtrl+C stops it.`));

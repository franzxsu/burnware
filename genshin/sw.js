// Keeps a complete copy of the app on the device, so it opens at once, and the map pictures that were loaded before.
// A new version is downloaded whole and checked before it replaces the old one.
const PRE = 'genshin-app-', HOME = '/genshin/', MAP = 'genshin-map-1', BIG = 'genshin-lib-1', API = '/api/genshin';

const print = async (data) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
/** Gives one file: from the version before if it is still the same, otherwise fetched. Makes sure it belongs to this version: while a deploy is spreading, it might not. */
async function get([path, want], old) {
  const kept = await old?.match(path); if (kept && await print(await kept.clone().arrayBuffer()) === want) return [path, kept];
  const r = await fetch(path, { cache: 'reload' });
  if (!r.ok || await print(await r.clone().arrayBuffer()) !== want) throw new Error(`${path} is from another version`);
  return [path, r];
}

let working = null;
const update = () => (working ??= (async () => {
  const r = await fetch(`${HOME}files.json`, { cache: 'no-store' });
  if (!r.ok) return;
  const { version, files, later = {} } = await r.json(), name = PRE + version, had = (await caches.keys()).filter((k) => k.startsWith(PRE));
  if (had.includes(name) && await (await caches.open(name)).match(HOME)) return;
  const old = had.length ? await caches.open(had.at(-1)) : null, all = await Promise.all(Object.entries(files).map((f) => get(f, old))), c = await caches.open(name), big = await caches.open(BIG);
  for (const k of await big.keys()) { const path = new URL(k.url).pathname, hit = await big.match(k); if (await print(await hit.arrayBuffer()) !== later[path]) await big.delete(k); }
  // the page itself goes in last, so a copy without it is known to be unfinished
  for (const [path, res] of all) if (path !== HOME) await c.put(path, res);
  await c.put(HOME, all.find(([path]) => path === HOME)[1]);
  for (const k of had) if (k !== name) await caches.delete(k);
  if (had.length) for (const w of await self.clients.matchAll()) w.postMessage('updated');
})().finally(() => { working = null; }));

/** Big parts that not everybody needs (reading text) are fetched at their first use and then kept. */
async function part(path) { const c = await caches.open(BIG), hit = await c.match(path); if (hit) return hit; const r = await fetch(path); if (r.ok) await c.put(path, r.clone()); return r; }

/** Pictures of the map never change under the same address. Lists come from the copy at once and are renewed behind it. */
async function map(req, u, e) {
  const q = u.searchParams, what = q.get('do'), c = await caches.open(MAP), hit = await c.match(req);
  const fresh = async () => { const r = await fetch(req); if (r.ok) { await c.put(req, r.clone()); if (what === 'info') e.waitUntil(tidy(c, r.clone())); } return r; };
  if (['pack', 'tile', 'floor', 'point'].includes(what)) return hit ?? fresh();
  if (!hit) return fresh(); const go = fresh().catch(() => null); if (what !== 'info') { e.waitUntil(go); return hit; }
  const r = await Promise.race([go, new Promise((ok) => setTimeout(ok, 3500))]); return r?.ok ? r : hit;
}
/** After a game update the pictures of the old map go. */
async function tidy(c, info) {
  const { maps } = await info.json(), now = new Set(maps.map((m) => m.v)), keys = await c.keys(); let n = 0;
  for (const k of keys) { const v = new URL(k.url).searchParams.get('v'); if (v && !now.has(v)) await c.delete(k); else n++; }
  if (n > 900) for (const k of keys.filter((q) => /do=(tile|point|floor)/.test(q.url)).slice(0, n - 700)) await c.delete(k);
}

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(update().catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => { if (e.data === 'check') e.waitUntil(update().catch(() => {})); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname === API && ['info', 'land', 'points', 'pack', 'tile', 'floor', 'point'].includes(u.searchParams.get('do'))) { e.respondWith(map(e.request, u, e)); return; }
  if (!u.pathname.startsWith(HOME) || /files\.json$|sw\.js$/.test(u.pathname)) return;
  if (u.pathname.startsWith(`${HOME}lib/`)) { e.respondWith(part(u.pathname)); return; }
  e.respondWith((async () => { const names = (await caches.keys()).filter((k) => k.startsWith(PRE)); for (const n of names) { const hit = await (await caches.open(n)).match(e.request.mode === 'navigate' ? HOME : u.pathname); if (hit) return hit; } return fetch(e.request); })());
});

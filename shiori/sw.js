/* Shiori's service worker: the app itself works offline, covers are kept,
   MangaDex answers are remembered (so pages you visited open without signal).
   Bump VERSION whenever any app file changes, so phones fetch the new copy. */
const VERSION = 'shiori-v13';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/reader.css', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
  'js/app.js', 'js/install.js', 'js/lib/dom.js', 'js/lib/icons.js', 'js/lib/img.js', 'js/lib/md.js', 'js/lib/nav.js', 'js/lib/offline.js', 'js/lib/recs.js', 'js/lib/hide.js', 'js/lib/order.js', 'js/lib/stats.js', 'js/lib/store.js', 'js/lib/track.js', 'js/lib/update.js', 'js/lib/achieve.js', 'js/lib/cadence.js', 'js/lib/canvas.js', 'js/lib/gestures.js', 'js/lib/saved.js', 'js/lib/scores.js',
  'js/reader/paged.js', 'js/reader/pages.js', 'js/reader/reader.js', 'js/reader/rmenu.js', 'js/reader/scroll.js', 'js/reader/pagehold.js',
  'js/ui/chapters.js', 'js/ui/downloads.js', 'js/ui/history.js', 'js/ui/home.js', 'js/ui/library.js', 'js/ui/dlmenu.js', 'js/ui/quick.js', 'js/ui/list.js', 'js/ui/manga.js', 'js/ui/more.js', 'js/ui/parts.js', 'js/ui/search.js', 'js/ui/settings.js', 'js/ui/stats.js', 'js/ui/wrapped.js', 'js/ui/updates.js', 'js/ui/achieve.js', 'js/ui/flight.js', 'js/ui/rate.js', 'js/ui/saved.js', 'js/ui/tier.js', 'js/ui/upcoming.js'];
const COVERS = 'shiori-covers', API = 'shiori-api';

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('shiori-v') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

async function trim(name, max) { const c = await caches.open(name), ks = await c.keys(); for (let i = 0; i < ks.length - max; i++) await c.delete(ks[i]); }
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); if (u.origin !== location.origin) return;
  /* covers: keep them, they rarely change */
  if (u.pathname.endsWith('/api/img') && u.search.includes('covers')) {
    e.respondWith(caches.open(COVERS).then(async c => { const hit = await c.match(req); if (hit) return hit; const r = await fetch(req); if (r.ok) { c.put(req, r.clone()); trim(COVERS, 600); } return r; }));
    return;
  }
  if (u.pathname.endsWith('/api/img')) return;   // chapter pages: straight to the network (downloads are read from their own store)
  /* MangaDex answers: fresh when online, remembered for offline */
  if (u.pathname.endsWith('/api/md')) {
    if (u.search.includes('at-home')) return;
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cl = r.clone(); caches.open(API).then(c => { c.put(req, cl); trim(API, 400); }); } return r; }).catch(async () => (await caches.match(req)) || new Response(JSON.stringify({ result: 'error', errors: [{ detail: 'You are offline.' }] }), { status: 503, headers: { 'content-type': 'application/json', 'x-offline': '1' } })));
    return;
  }
  /* the app: pages from the network when possible, everything else from the cache first */
  if (req.mode === 'navigate') { e.respondWith(fetch(req).catch(async () => (await caches.match('index.html')) || (await caches.match('./')))); return; }
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const cl = r.clone(); caches.open(VERSION).then(c => c.put(req, cl)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});

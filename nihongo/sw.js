/* Hanasou's service worker: every file of the app is saved on the phone when it installs,
   so lessons, audio scripts and drills all work offline (on the plane, in the subway).
   Made by tools/build_sw.py: it bumps VERSION whenever any app file changes, so phones fetch the new copy. */
const VERSION = 'hanasou-v9';
const FILES = ["./", "index.html", "manifest.webmanifest", "css/app.css", "css/study.css", "data/signs.json", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable.png", "js/app.js", "js/install.js", "data/speak/qa.json", "data/speak/quick.json", "data/trip/airport.json", "data/trip/basics.json", "data/trip/cafe.json", "data/trip/directions.json", "data/trip/emergency.json", "data/trip/health.json", "data/trip/hotel.json", "data/trip/index.json", "data/trip/konbini.json", "data/trip/money.json", "data/trip/newyear.json", "data/trip/onsen.json", "data/trip/restaurant.json", "data/trip/shopping.json", "data/trip/sightseeing.json", "data/trip/smalltalk.json", "data/trip/taxi.json", "data/trip/train.json", "js/lib/activity.js", "js/lib/data.js", "js/lib/dom.js", "js/lib/gestures.js", "js/lib/icons.js", "js/lib/nav.js", "js/lib/numbers.js", "js/lib/plan.js", "js/lib/recorder.js", "js/lib/ruby.js", "js/lib/speech.js", "js/lib/store.js", "js/ui/emergency.js", "js/ui/home.js", "js/ui/more.js", "js/ui/n3.js", "js/ui/nums.js", "js/ui/parts.js", "js/ui/qa.js", "js/ui/quick.js", "js/ui/rp.js", "js/ui/saved.js", "js/ui/sayit.js", "js/ui/settings.js", "js/ui/shadow.js", "js/ui/signs.js", "js/ui/sit.js", "js/ui/speak.js", "js/ui/stats.js", "js/ui/trip.js"];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hanasou-v') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); if (u.origin !== location.origin) return;
  /* the page itself: from the network when possible (so updates show), else the saved copy */
  if (req.mode === 'navigate') { e.respondWith(fetch(req).catch(async () => (await caches.match('index.html')) || (await caches.match('./')))); return; }
  /* everything else: the saved copy first, refreshed in the background */
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(r => { if (r.ok) { const cl = r.clone(); caches.open(VERSION).then(c => c.put(req, cl)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});

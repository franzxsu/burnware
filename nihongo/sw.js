/* Hanasou's service worker: every file of the app is saved on the phone when it installs,
   so lessons, audio scripts and drills all work offline (on the plane, in the subway).
   Made by tools/build_sw.py: it bumps VERSION whenever any app file changes, so phones fetch the new copy. */
const VERSION = 'hanasou-v19';
const FILES = ["./", "index.html", "manifest.webmanifest", "css/app.css", "css/cards.css", "css/n3.css", "css/study.css", "data/signs.json", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable.png", "js/app.js", "js/install.js", "data/grammar/change.json", "data/grammar/contrast.json", "data/grammar/degree.json", "data/grammar/feelings.json", "data/grammar/guess.json", "data/grammar/if.json", "data/grammar/index.json", "data/grammar/intent.json", "data/grammar/keigo.json", "data/grammar/only.json", "data/grammar/quote.json", "data/grammar/reason.json", "data/grammar/relation.json", "data/grammar/should.json", "data/grammar/spoken.json", "data/grammar/time.json", "data/grammar/verbs.json", "data/kanji/kanji.json", "data/kanji/strokes-n3.json", "data/kanji/strokes-n4.json", "data/kanji/strokes-n5.json", "data/speak/qa.json", "data/speak/quick.json", "data/trip/airport.json", "data/trip/basics.json", "data/trip/cafe.json", "data/trip/directions.json", "data/trip/emergency.json", "data/trip/health.json", "data/trip/hotel.json", "data/trip/index.json", "data/trip/konbini.json", "data/trip/money.json", "data/trip/newyear.json", "data/trip/onsen.json", "data/trip/restaurant.json", "data/trip/shopping.json", "data/trip/sightseeing.json", "data/trip/smalltalk.json", "data/trip/taxi.json", "data/trip/train.json", "data/vocab/ex.json", "data/vocab/words.json", "js/lib/activity.js", "js/lib/data.js", "js/lib/dom.js", "js/lib/fsrs.js", "js/lib/gestures.js", "js/lib/grammar.js", "js/lib/icons.js", "js/lib/nav.js", "js/lib/numbers.js", "js/lib/plan.js", "js/lib/recorder.js", "js/lib/ruby.js", "js/lib/speech.js", "js/lib/srs.js", "js/lib/store.js", "js/lib/vocab.js", "js/ui/cards.js", "js/ui/emergency.js", "js/ui/gparts.js", "js/ui/gpoint.js", "js/ui/gquiz.js", "js/ui/grammar.js", "js/ui/home.js", "js/ui/kanji.js", "js/ui/kparts.js", "js/ui/more.js", "js/ui/n3.js", "js/ui/nums.js", "js/ui/parts.js", "js/ui/qa.js", "js/ui/quick.js", "js/ui/review.js", "js/ui/rp.js", "js/ui/saved.js", "js/ui/sayit.js", "js/ui/settings.js", "js/ui/shadow.js", "js/ui/signs.js", "js/ui/sit.js", "js/ui/speak.js", "js/ui/stats.js", "js/ui/trip.js", "js/ui/words.js"];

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

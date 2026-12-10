"""Writes sw.js: the list of every file the app needs offline, and a version number that goes up
whenever any of those files changes (so phones fetch the new copy). Run after every change:
    python3 tools/build_sw.py
"""
import hashlib
import json
import os

ROOT = os.path.join(os.path.dirname(__file__), "..")
SKIP_DIRS = {"tools", "content", "tests", "node_modules", ".git"}
SKIP_FILES = {"sw.js", "README.md", "sw-state.json"}
STATE = os.path.join(ROOT, "tools", "sw-state.json")

files = []
for dp, dns, fns in os.walk(ROOT):
    dns[:] = sorted(d for d in dns if d not in SKIP_DIRS)
    for fn in sorted(fns):
        if fn in SKIP_FILES or fn.startswith("."):
            continue
        rel = os.path.relpath(os.path.join(dp, fn), ROOT).replace(os.sep, "/")
        files.append(rel)
files.sort(key=lambda p: (p.count("/"), p))
h = hashlib.sha256()
for f in files:
    h.update(f.encode())
    h.update(open(os.path.join(ROOT, f), "rb").read())
digest = h.hexdigest()[:16]
state = json.load(open(STATE)) if os.path.exists(STATE) else {"n": 0, "hash": ""}
if state["hash"] != digest:
    state = {"n": state["n"] + 1, "hash": digest}
    json.dump(state, open(STATE, "w"))
size = sum(os.path.getsize(os.path.join(ROOT, f)) for f in files)

sw = f"""/* Hanasou's service worker: every file of the app is saved on the phone when it installs,
   so lessons, audio scripts and drills all work offline (on the plane, in the subway).
   Made by tools/build_sw.py: it bumps VERSION whenever any app file changes, so phones fetch the new copy. */
const VERSION = 'hanasou-v{state["n"]}';
const FILES = {json.dumps(['./'] + files, ensure_ascii=False)};

self.addEventListener('install', (e) => {{ e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(u => new Request(u, {{ cache: 'reload' }})))).then(() => self.skipWaiting())); }});
self.addEventListener('activate', (e) => {{ e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hanasou-v') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); }});
self.addEventListener('fetch', (e) => {{
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); if (u.origin !== location.origin) return;
  /* the page itself: from the network when possible (so updates show), else the saved copy */
  if (req.mode === 'navigate') {{ e.respondWith(fetch(req).catch(async () => (await caches.match('index.html')) || (await caches.match('./')))); return; }}
  /* everything else: the saved copy first, refreshed in the background */
  e.respondWith(caches.match(req, {{ ignoreSearch: true }}).then(hit => {{
    const net = fetch(req).then(r => {{ if (r.ok) {{ const cl = r.clone(); caches.open(VERSION).then(c => c.put(req, cl)); }} return r; }}).catch(() => hit);
    return hit || net;
  }}));
}});
"""
open(os.path.join(ROOT, "sw.js"), "w", encoding="utf-8").write(sw)
print(f"sw.js: hanasou-v{state['n']} · {len(files)} files · {size / 1e6:.2f} MB")

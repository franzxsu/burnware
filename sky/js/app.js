// Starts everything, and draws the view many times a second.
import { angle, cam, close as camOff, focal, open as camOn, stuck } from './camera.js';
import * as D from './draw.js';
import { DEG, RAD, azOf, clamp, declination, dot, elOf, km, place, seaLevel, setGrid, turn, wrap } from './geo.js';
import { Look, facing } from './look.js';
import * as P from './panel.js';
import { cities, doing, feed, fetchPlanes, loadNames, planes, route, spotAt } from './planes.js';
import { findPasses, glide, loadSats, place as placeSats, sats } from './sats.js';
import { heaven, loadStars, turnSky } from './stars.js';
import { change, keep, kept, set } from './store.js';

const $ = (s) => document.querySelector(s), stage = $('#stage'), canvas = $('#sky'), video = $('#cam'), card = $('#card'), start = $('#start'), turnto = $('#turnto'), sayer = $('#say'), dialog = $('#photo');
const get = async (f) => { const r = await fetch(new URL(`../${f}`, import.meta.url)); if (!r.ok) throw new Error(`${f} ${r.status}`); return r.json(); };
const look = new Look(); look.trimUp = set.trimUp;
const drag = { az: 270, el: -5 }; // where you look when you drag instead of pointing
const GUESS = { lat: 14, lon: -new Date().getTimezoneOffset() / 4, h: 0 }; // roughly, from the time zone, until the real place is known
const LAG = 60; // milliseconds the camera picture is behind the motion sensor
let live = false, zoom = 1, spot = null, view = null, focus = null, items = [], cityList = [], clouds = null, shot = null;
const last = {}; // when things were last done
let order = new Map();

const app = {
  spot: null, spotAt: 0, city: '', aim: null,
  live: () => live && look.kind != null,
  facing: () => (view ? azOf(view.ahead) : drag.az),
  /** Every plane with its direction and distance, the easiest to see first. */
  around() {
    const now = Date.now(); if (!spot) return [];
    return [...planes.values()].filter((p) => !p.ground && p.h != null).map((p) => { const q = spotAt(p, now), s = spot.see(q.lat, q.lon, q.h); return { p, d: s.d, el: elOf(s.v), az: azOf(s.v) }; }).filter((q) => q.el > 0).sort((a, b) => a.d - b.d);
  },
  /** High and close enough that you could really see it. */
  clear: (q) => q.el >= 6 && q.d < 80e3,
  /** The same for the list, which only changes its order now and then, so rows don't swap while you read. */
  listed() {
    const all = app.around(), now = Date.now(); if (now - (last.order ?? 0) > 6000) { last.order = now; order = new Map(all.map((q, i) => [q.p.hex, i])); }
    const at = (q) => order.get(q.p.hex) ?? order.size; return all.sort((a, b) => at(a) - at(b));
  },
  cloudsAt(t) { const h = clouds?.hourly, i = h ? Math.round((t - clouds.t0) / 3600e3) : -1; return h?.[i] ?? null; },
  cities(q) { const o = spot ?? GUESS; return cityList.filter((a) => a.key.startsWith(q) || a.key.includes(` ${q}`) || a.iata.toLowerCase() === q).sort((a, b) => km(o.lat, o.lon, a.lat, a.lon) - km(o.lat, o.lon, b.lat, b.lon)).slice(0, 12); },
  go(a) { settle(a.lat, a.lon, 30, a.city); P.list(); say(`Looking from ${a.city}.`); },
  async gps() { if (await locate()) P.list(); },
  say, aimAt, aimed,
  forget() { change({ trimUp: 0, fov: 69, wide: false }); look.trimUp = 0; look.reset(); },
  readings: () => JSON.stringify({ app: 'sky', agent: navigator.userAgent, live, kind: look.kind, acc: look.acc, sure: look.sure, off: look.off && +look.off.toFixed(1), bias: +look.bias.toFixed(1), trimUp: +look.trimUp.toFixed(1), decl: +look.decl.toFixed(1), last: last.e, facing: view && [+azOf(view.ahead).toFixed(1), +elOf(view.ahead).toFixed(1)], turned: screen.orientation?.angle ?? window.orientation, size: [innerWidth, innerHeight, devicePixelRatio], cam: { on: cam.on, why: cam.why, label: cam.label, w: video.videoWidth, h: video.videoHeight, ...(cam.track?.getSettings?.() ?? {}), deviceId: undefined, groupId: undefined }, planes: [feed.state, feed.from, planes.size], sats: [sats.state, sats.list.length] }),
};

// ---------- messages ----------
let hush = 0;
function say(t, ms = 4200) { sayer.textContent = t; sayer.hidden = !t; clearTimeout(hush); if (t) hush = setTimeout(() => { sayer.hidden = true; }, ms); }

// ---------- where you are ----------
function settle(lat, lon, alt, city = '') {
  spot = place(lat, lon, (alt ?? 20) + seaLevel(lat, lon) + 2); app.spot = spot; app.city = city; app.spotAt = Date.now(); look.decl = declination(lat, lon);
  keep('spot', { lat, lon, alt, city, at: Date.now() });
  planes.clear(); heaven.at = 0; last.sats = 0; last.order = 0; sats.passes = null; if (sats.list.length) findPasses(spot, P.paint);
  poll(true); weather(); P.paint();
}
function locate() {
  return new Promise((ok) => {
    if (!navigator.geolocation) { say('This browser can’t tell where you are. Pick a city instead.'); ok(false); return; }
    navigator.geolocation.getCurrentPosition(({ coords: c }) => { settle(c.latitude, c.longitude, c.altitude ?? null); ok(true); }, (e) => {
      if (!spot) say(e.code === 1 ? 'Location is off, so pick a city in the list below.' : 'Couldn’t find where you are. Pick a city below, or try again outside.', 7000);
      else if (app.city === '') say('Couldn’t update your location, so this is from where you were last time.', 6000);
      ok(false);
    }, { enableHighAccuracy: false, maximumAge: 120e3, timeout: 12e3 });
  });
}
async function weather() {
  if (!spot || (clouds && Date.now() - clouds.at < 1800e3 && clouds.lat === spot.lat.toFixed(1))) return;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${spot.lat.toFixed(1)}&longitude=${spot.lon.toFixed(1)}&hourly=cloud_cover&forecast_days=4&timeformat=unixtime`, { signal: AbortSignal.timeout(9000) }), d = await r.json();
    if (d.hourly?.cloud_cover?.length) { clouds = { at: Date.now(), lat: spot.lat.toFixed(1), t0: d.hourly.time[0] * 1000, hourly: d.hourly.cloud_cover }; P.paint(); }
  } catch { /* only a hint, fine without */ }
}

// ---------- planes, every few seconds while the app is open ----------
let timer = 0, asking = null, fails = 0;
async function poll(now) {
  clearTimeout(timer); if (!spot || document.hidden) return;
  if (now) asking?.abort(); else if (asking) return;
  const mine = asking = new AbortController(), t = setTimeout(() => mine.abort(), 12e3);
  try { await fetchPlanes(spot, mine.signal); fails = 0; feed.state = 'ok'; } catch (e) { if (asking !== mine) return; fails++; if (fails > 1 || !planes.size) feed.state = e.status === 503 ? 'busy' : 'offline'; } finally { clearTimeout(t); }
  if (asking !== mine) return; asking = null;
  // names for the closest ones, so the labels can say where they're going
  for (const q of app.around().slice(0, 14)) route(q.p);
  timer = setTimeout(poll, fails ? Math.min(30e3, 4000 * 2 ** fails) : planes.size ? 5000 : 12e3);
}

// ---------- starting ----------
function welcome() {
  const back = kept('used'), app = matchMedia('(display-mode: standalone)').matches || navigator.standalone, iphone = /iPhone|iPad/.test(navigator.userAgent);
  start.innerHTML = back ? '<button class="go">Point at the sky</button>' : `<h1>Point your phone at the sky</h1><p>It names the planes, satellites, planets and stars you’re looking at.</p><button class="go">Start</button><p class="small">Your phone will ask for motion, location and the camera. The camera picture never leaves your phone.</p>${iphone && !app ? '<p class="small">To keep it as an app: tap Share, then Add to Home Screen.</p>' : ''}`;
  start.hidden = false; start.querySelector('.go').addEventListener('click', begin); $('#tools').hidden = true;
}
async function begin() {
  // the question about motion has to come straight from the tap, so it goes first
  const O = window.DeviceOrientationEvent, ask = O?.requestPermission ? O.requestPermission().catch(() => 'denied') : 'granted';
  start.hidden = true; $('#tools').hidden = false; keep('used', true);
  const motion = await ask;
  if (motion === 'granted' && O) { live = true; addEventListener('deviceorientation', feel); addEventListener('deviceorientationabsolute', feel); setTimeout(() => { if (!look.kind) { live = false; if (look.acc !== -1) say('This device has no compass, so drag to look around.', 6000); toggleLook(); } }, 2500); }
  else say('Motion is off, so drag to look around. To turn it on, close the app completely and open it again.', 8000);
  drag.el = 20; const found = locate();
  if (set.camera && live) await picture(true);
  await found; stayAwake(); toggleLook();
}
function feel(e) { last.e = [e.alpha, e.beta, e.gamma, e.webkitCompassHeading, e.webkitCompassAccuracy].map((v) => (typeof v === 'number' ? +v.toFixed(1) : null)); if (!live) { if (typeof e.webkitCompassHeading !== 'number' && !e.absolute) return; live = true; toggleLook(); } look.feed(e, performance.now()); }
async function picture(on) {
  if (on && !(await camOn(video)) && cam.why) say(cam.why === 'denied' ? 'The camera is off, so the sky is drawn instead. Everything else works.' : cam.why === 'none' ? 'No camera here, so the sky is drawn instead.' : 'Another app is using the camera. The sky is drawn for now.', 6000);
  if (!on) camOff(video);
  toggleLook();
}
function toggleLook() { $('#camtoggle').setAttribute('aria-pressed', cam.on); $('#camtoggle').hidden = !live; $('#camtoggle').setAttribute('aria-label', cam.on ? 'Turn the camera picture off' : 'Turn the camera picture on'); }
$('#startoggle').addEventListener('click', () => { change({ stars: !set.stars }); say(set.stars ? 'Stars and planets are back.' : 'Stars and planets are hidden.', 2600); P.paint(); });
$('#camtoggle').addEventListener('click', async () => { const on = !cam.on; await picture(on); change({ camera: on ? cam.on : false }); });

let lock = null;
async function stayAwake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; } }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clearTimeout(timer); return; }
  look.restart(); poll(true); weather(); if (start.hidden) { stayAwake(); if (set.camera && live) setTimeout(() => { if (stuck(video)) picture(true); }, 700); if (Date.now() - app.spotAt > 600e3 && !app.city) locate(); }
});
addEventListener('online', () => poll(true));

// ---------- touching the view ----------
const fingers = new Map(); let pinch = 0, zoom0 = 1, tap = null;
stage.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) { pinch = gap(); zoom0 = zoom; tap = null; } else tap = [e.clientX, e.clientY, e.timeStamp]; try { stage.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } });
stage.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f[0], dy = e.clientY - f[1]; fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 9) tap = null;
  if (fingers.size === 2 && pinch) { zoom = clamp(zoom0 * gap() / pinch, 1, 6); return; }
  if (!view || (live && look.kind)) return;
  drag.az = turn(drag.az - dx / D.frame.f * DEG / Math.max(0.25, Math.cos(drag.el * RAD))); drag.el = clamp(drag.el + dy / D.frame.f * DEG, -35, 90);
});
const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
const lift = (e) => { fingers.delete(e.pointerId); pinch = 0; if (e.type === 'pointerup' && tap && e.timeStamp - tap[2] < 500) touch(e.clientX, e.clientY); tap = null; };
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
stage.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clamp(zoom * Math.exp(-e.deltaY / 500), 1, 6); }, { passive: false });
for (const n of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault());
function touch(x, y) {
  if (P.ui.page === 'aim') return; const r = canvas.getBoundingClientRect(); x -= r.left; y -= r.top;
  const near = items.map((i) => [i, Math.min(Math.hypot(i.p[0] - x, i.p[1] - y), i.label ? Math.hypot(clamp(x, i.label[0] - 40, i.label[0] + 40) - x, clamp(y, i.label[1] - 12, i.label[1] + 18) - y) : 999)]).sort((a, b) => a[1] - b[1])[0];
  if (near && near[1] < 40) pickItem(near[0]); else if (P.ui.page === 'one' && P.ui.at !== 'full') P.list();
}
const pickItem = (i) => P.open(i.kind, i.kind === 'plane' ? i.o.hex : i.kind === 'sat' ? i.o.id : i.o.name);
card.addEventListener('click', () => { if (focus) pickItem(focus); });
addEventListener('keydown', (e) => { const s = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (!s || live || /INPUT/.test(e.target.tagName) || e.target.closest?.('#panel')) return; drag.az = turn(drag.az + s[0]); drag.el = clamp(drag.el + s[1], -35, 90); });

// ---------- lining up by hand ----------
function aimAt(pick) {
  app.aim = null; if (pick === false) return;
  const t = pick && P.thing(pick), can = [];
  if (t && pick[0] === 'plane') can.push({ name: t.title, kind: 'plane', o: t }); else if (t?.name) can.push({ name: t.name, kind: pick[0], o: t });
  for (const b of heaven.bodies) if (b.el > 8 && (b.kind === 'moon' ? b.part > 0.08 : b.kind === 'sun')) can.push({ name: b.name, kind: b.kind, o: b });
  if (heaven.sun < -5) for (const b of heaven.bodies) if (b.kind === 'planet' && b.el > 12 && b.mag < 0.5) can.push({ name: b.name, kind: b.kind, o: b });
  const q = app.around().find((x) => x.el > 10 && x.d < 25e3); if (q) can.push({ name: q.p.title, kind: 'plane', o: q.p });
  app.aim = live && look.kind ? can.find((c) => vec(c, Date.now())?.[2] > 0.05) ?? null : null; zoom = 1; P.page('aim');
  if (app.aim && !cam.on) picture(true).then(() => { if (!cam.on) { app.aim = null; P.list(); say('Lining up needs the camera, so you can see the real thing.', 6000); } });
}
function aimed() {
  const a = app.aim, v = a && vec(a, Date.now()); if (!v || !view) return;
  if (a.second) {
    // the angle between the middle and the upper cross is known now, so this camera's width is too
    const deep = dot(v, view.ahead), f = D.frame.h * D.HIGH / (dot(v, view.up) / deep), wide = deep > 0 && f > 0 ? angle(video, D.frame.w, D.frame.h, f) : 0;
    app.aim = null; P.list(); if (wide > 52 && wide < 95) { change({ fov: +wide.toFixed(1), wide: true }); say('Done. Labels fit your camera now, up to the edges.'); } else say('That second one didn’t fit, so I left it out. The middle is lined up.', 6000);
    return;
  }
  const by = Math.abs(look.aim(view, azOf(v), elOf(v))), was = by < 1 ? 'It was already lined up.' : `Lined up, it was ${Math.round(by)}° off.`; change({ trimUp: look.trimUp });
  if (!set.wide && cam.on && elOf(v) > 5) { a.second = was; P.paint(); } else { app.aim = null; P.list(); say(was); }
}
/** The direction of anything right now. */
function vec(i, now) {
  if (i.kind === 'plane') { const q = spotAt(i.o, now); return q.h == null ? null : spot.see(q.lat, q.lon, q.h).v; }
  if (i.kind === 'sat') return i.o.v ? glide(i.o, now) : null;
  if (i.kind === 'pass') { const t = i.o.path; if (now < t[0][0]) return t[0].slice(1); const k = t.findIndex((s) => s[0] > now); if (k < 1) return t.at(-1).slice(1); const [a, b] = [t[k - 1], t[k]], f = (now - a[0]) / (b[0] - a[0]); return [1, 2, 3].map((n) => a[n] + (b[n] - a[n]) * f); }
  return i.o.v;
}

// ---------- taking a picture ----------
$('#shoot').addEventListener('click', async () => {
  const k = Math.min(3, Math.max(2, devicePixelRatio || 1)), w = D.frame.w, h = D.frame.h, c = document.createElement('canvas'), bar = 54; c.width = w * k; c.height = (h + bar) * k;
  const g = c.getContext('2d'); g.scale(k, k);
  if (cam.on && video.videoWidth) { const s = Math.max(w / video.videoWidth, h / video.videoHeight) * zoom, vw = video.videoWidth * s, vh = video.videoHeight * s; g.drawImage(video, (w - vw) / 2, (h - vh) / 2, vw, vh); }
  g.drawImage(canvas, 0, 0, w, h);
  g.fillStyle = '#0d2740'; g.fillRect(0, h, w, bar); g.fillStyle = '#fff'; g.textBaseline = 'middle';
  const f = focus ?? items.find((i) => i.sel), line = f ? [f.name, f.kind === 'plane' ? P.trip(f.o).replaceAll('&#39;', '’').replaceAll('&amp;', '&') : ''] : ['The sky', app.city];
  g.font = '700 17px B612, sans-serif'; g.fillText(line[0], 16, h + bar / 2); const x = 26 + g.measureText(line[0]).width; g.font = '400 15px B612, sans-serif'; g.fillStyle = '#b3cbe0'; g.fillText(line[1], x, h + bar / 2);
  g.textAlign = 'right'; const when = new Date().toLocaleDateString('en', { month: 'short', day: 'numeric' }) + `, ${P.clock(Date.now())}`; if (x + g.measureText(line[1]).width + g.measureText(when).width < w - 40) g.fillText(when, w - 16, h + bar / 2);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)); if (!blob) { say('That didn’t work. Try again.'); return; }
  if (shot) URL.revokeObjectURL(shot.url);
  shot = { url: URL.createObjectURL(blob), file: new File([blob], `sky-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.jpg`, { type: 'image/jpeg' }) };
  dialog.querySelector('img').src = shot.url; dialog.querySelector('img').alt = `Picture of ${line[0]}`; dialog.showModal();
});
$('#share').addEventListener('click', async () => {
  try { if (navigator.canShare?.({ files: [shot.file] })) await navigator.share({ files: [shot.file] }); else { const a = document.createElement('a'); a.href = shot.url; a.download = shot.file.name; a.click(); } } catch (e) { if (e.name !== 'AbortError') say('Couldn’t share it. Hold the picture to save it instead.'); }
});
$('#closephoto').addEventListener('click', () => dialog.close());

// ---------- drawing ----------
function tick(t) {
  requestAnimationFrame(tick); if (document.hidden) return;
  const now = Date.now(), w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  D.setup(canvas, w, h);
  const camera = cam.on && !video.hidden && video.videoWidth > 0;
  D.frame.top = top(); D.frame.f = (camera ? focal(video, w, h, set.fov) : Math.max(h, w * 0.9) / 2 / Math.tan(31 * RAD)) * zoom;
  const z = camera && zoom > 1 ? `scale(${zoom.toFixed(3)})` : ''; if (video.style.transform !== z) video.style.transform = z;
  const v = live ? look.view(t, screen.orientation?.angle ?? window.orientation ?? 0, camera ? LAG : 0) : null;
  view = v ?? facing(drag.az, drag.el); if (v) { drag.az = azOf(v.ahead); drag.el = clamp(elOf(v.ahead), -35, 90); } D.frame.v = view;
  if (heaven.state === 'ok' && now - heaven.at > 3000) turnSky(spot ?? GUESS, now);
  if (spot && sats.list.length && now - (last.sats ?? 0) >= 1000) { last.sats = now; placeSats(spot, now); }

  D.clear(camera);
  const aiming = P.ui.page === 'aim', pick = P.ui.page === 'one' ? P.ui.pick : null, tab = P.ui.tab;
  items = [];
  if (heaven.state === 'ok' && !(P.ui.page === 'aim' && camera)) items.push(...D.starry({ lines: set.lines, all: tab === 'stars', hide: !set.stars && tab !== 'stars' }));
  if (!camera) D.ground(start.hidden);
  if (spot) {
    const dark = heaven.sun < -4;
    for (const s of sats.list) {
      const mine = pick?.[0] === 'sat' && s.id === +pick[1]; if (!s.v || (!mine && (s.el < 5 || !(tab === 'sats' || (tab === 'planes' && dark && s.lit && s.mag < 3.2))))) continue;
      const p = D.spot(glide(s, now)); if (D.inside(p, 20)) items.push({ kind: 'sat', o: s, p, name: s.name, rank: mine ? 0 : s.star ? 8 : s.lit && dark ? 40 + s.mag : 75, lit: s.lit && dark, star: s.star, sel: mine });
    }
    // the lists also decide what you see: planes on the first one, and only what the other two are about on those
    for (const q of app.around()) {
      const mine = pick?.[0] === 'plane' && q.p.hex === pick[1], clear = app.clear(q); if (!mine && (tab !== 'planes' || q.el < 0.7 || q.d > 115e3)) continue;
      const a = spotAt(q.p, now), v1 = spot.see(a.lat, a.lon, a.h), p = D.spot(v1.v); if (!D.inside(p, 30)) continue;
      const b = spotAt(q.p, now + 2500), p2 = D.spot(spot.see(b.lat, b.lon, b.h).v), what = doing(q.p);
      items.push({ kind: 'plane', o: q.p, q: q.p, p, name: q.p.title, sub: what === 'landing' || what === 'taking off' ? what : P.height(q.p.ft), far: q.d / 1000, low: !clear, rank: mine ? 0 : q.d / 1000 / 3 + (clear ? 0 : 60), ang: p2 ? Math.atan2(p2[1] - p[1], p2[0] - p[0]) + Math.PI / 2 : 0, sel: mine, tail: tail(q.p, p, now) });
    }
  }
  if (aiming) items = []; // only the real thing counts now, so nothing drawn gets in the way
  for (const i of items) if (!i.sel && pick && i.kind === pick[0] && i.o.name === pick[1]) { i.sel = true; i.rank = 0; }

  // low, far planes are usually behind something: with many around, they get a mark but no name
  const near = items.filter((i) => i.kind === 'plane'); if (near.length > 4) for (const i of near) if (i.low && !i.sel) i.quiet = true;

  // what's in the middle
  const sel = items.find((i) => i.sel), mid = (i) => Math.hypot(i.p[0] - D.frame.cx, i.p[1] - D.frame.cy) + (i.kind === 'star' ? 45 : (i.kind === 'sat' && !i.lit) || i.low ? 30 : 0) - (focus && i.o === focus.o ? 22 : 0);
  const best = aiming || pick || !start.hidden ? null : items.map((i) => [i, mid(i)]).filter((x) => x[1] < 88).sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
  focus = best; const f = sel ?? focus, size = f ? (f.kind === 'plane' ? clamp(70 - f.far * 0.9, 30, 62) : 30) : 0; if (f) { f.framed = size; f.quiet = !f.sel; } // the card already says what the one in the middle is
  const taken = f ? [[f.p[0] - size - 4, f.p[1] - size - 4, f.p[0] + size + 4, f.p[1] + size + 4]] : [];
  if (start.hidden) taken.push([w - 74, h - $('#tools').offsetHeight - 22, w, h]); // no names under the round buttons
  if (!card.hidden || !turnto.hidden) taken.push([0, h - (card.hidden ? turnto : card).offsetHeight - 20, w - 70, h]);
  D.settle(items, taken, visible(h));
  if (pick?.[0] === 'pass') { const p = P.thing(pick); if (p) D.arc(p.path, P.clock, now); }
  for (const i of items) if (i.kind === 'sat') D.satellite(i); else if (i.kind !== 'plane') D.starName(i);
  for (const i of items.filter((x) => x.kind === 'plane').sort((a, b) => b.far - a.far)) D.plane(i, { camera });
  if (f) D.corners(...f.p, size, f.sel ? '#ffd23c' : '#fff');
  if (aiming && app.aim) D.cross(app.aim.second);
  const az = azOf(view.ahead); D.tape(az, tab === 'planes' || !spot ? app.around().filter((q) => q.el > 4 && q.d < 80e3).map((q) => ({ az: q.az, sel: pick?.[1] === q.p.hex })) : []);

  // the way to something you picked that isn't in the picture
  let way = '';
  if (pick && spot) { const o = P.thing(pick), v2 = o && vec({ kind: pick[0], o }, now); if (v2) { const p = D.spot(v2), seen = p && p[0] > 24 && p[1] > D.frame.top + 50 && p[0] < w - 24 && p[1] < visible(h) - 24; if (!seen) { D.pointer(v2); way = turnText(v2, az); } } }
  if (turnto.textContent !== way) { turnto.textContent = way; turnto.hidden = !way; }
  if (now - (last.card ?? 0) > 200) { last.card = now; showCard(); P.arrows(); starButton(tab); }
  if (now - (last.list ?? 0) > 1000) { last.list = now; P.paint(); if (live) checkCompass(); if (now - (last.pass ?? now) > 3600e3) { last.pass = now; findPasses(spot, P.paint); } last.pass ??= now; }
}
/** The stars have their own button, because it's what people switch off most. On the Stars list they always show, so it goes away there. */
function starButton(tab) { const b = $('#startoggle'); if (b.hidden !== (tab === 'stars')) b.hidden = tab === 'stars'; if (b.getAttribute('aria-pressed') !== String(set.stars)) { b.setAttribute('aria-pressed', set.stars); b.setAttribute('aria-label', set.stars ? 'Hide the stars' : 'Show the stars'); } }
const visible = (h) => (P.isWide() ? h : Math.min(h, innerHeight - $('#panel').offsetHeight));
let topbar = null; const top = () => (topbar ??= parseFloat(getComputedStyle(sayer).top) - 74 || 0); addEventListener('resize', () => { topbar = null; });
function tail(p, at, now) {
  const out = []; for (const s of p.trail) { if (now - s[0] > 70e3 || s[3] == null) continue; if (s.at !== spot) { s.at = spot; s.v = spot.see(s[1], s[2], s[3]).v; } const q = D.spot(s.v); if (q) out.push(q); }
  if (out.length) out.push(at); return out;
}
function turnText(v, az) {
  const side = wrap(azOf(v) - az), up = elOf(v) - elOf(view.ahead);
  if (Math.abs(side) > 150) return 'It’s behind you'; if (Math.abs(side) > 14 && elOf(v) < 80) return `Turn ${side > 0 ? 'right' : 'left'} ${Math.round(Math.abs(side) / 5) * 5}°`;
  return elOf(v) < -2 ? 'It’s below the horizon' : `Look ${up > 0 ? 'higher' : 'lower'}`;
}
let shownCard = '';
function showCard() {
  let html = ''; const i = focus;
  if (i && i.kind === 'plane') { const p = i.o, q = app.around().find((x) => x.p === p), t = P.trip(p), what = doing(p), l3 = [p.v > 1 && `${Math.round(p.v * 3.6)} km/h`, q && `${P.away(q.d)} from here`].filter(Boolean).join(', '); html = `<b>${P.esc(p.title)}</b>${t ? `<span>${t}</span>` : ''}<small>${P.esc([p.line, p.model].filter(Boolean).join(', '))}<br>${P.height(p.ft) ?? ''}${what ? `, ${what}` : ''}<br>${l3}</small>`; }
  else if (i && i.kind === 'sat') html = `<b>${P.esc(i.name)}</b><small>${P.esc(i.o.about)}<br>${Math.round(i.o.high)} km up${i.lit ? '' : heaven.sun < -5 ? ', in the Earth’s shadow' : ', hidden by daylight'}</small>`;
  else if (i) html = `<b>${P.esc(i.name)}</b><small>${P.esc(i.o.about)}${heaven.sun > -4 && i.kind !== 'sun' && i.kind !== 'moon' ? '<br>Hidden by daylight right now' : ''}</small>`;
  if (html !== shownCard) { shownCard = html; card.innerHTML = html; card.hidden = !html; }
}
let unsure = 0;
function checkCompass() {
  if (look.lost) { look.lost = false; say('You were away for a moment. If the labels are off, line up again.', 6000); }
  if (look.kind !== 'iphone') return;
  if (look.acc == null || look.acc < 0) { if (++unsure === 4) say('No answer from the compass. Check that Location Services is on in Settings, under Privacy & Security.', 9000); } else if (look.acc > 35) { if (++unsure === 4) say('The compass is unsure. Move the phone in a figure 8, away from metal.', 6000); } else unsure = 0;
}

// ---------- go ----------
if (!location.pathname.startsWith('/sky/')) location.replace('/sky/'); // without the slash the app couldn't be kept on the phone
P.begin(app); welcome(); requestAnimationFrame(tick);
(async () => {
  setGrid(await get('data/earth.json').catch(() => null));
  const old = kept('spot'); if (old) settle(old.lat, old.lon, old.alt, old.city), app.spotAt = old.at;
  await Promise.all([
    loadNames(get).then(() => { cityList = cities(); }),
    loadStars(get), loadSats(get).then(() => { if (spot) findPasses(spot, P.paint); P.paint(); }),
  ]).catch(() => say('Part of Sky couldn’t load. Check your internet and open it again.', 8000));
  P.paint();
})();
// iOS 27.0 and 27.1 only show a home-screen icon that is part of the page itself
if (/Version\/27\.[01]/.test(navigator.userAgent)) fetch('icons/apple-touch-icon.png').then((r) => r.blob()).then((b) => { const f = new FileReader(); f.onload = () => { $('link[rel=apple-touch-icon]').href = f.result; }; f.readAsDataURL(b); }).catch(() => {});
if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw/.test(location.search))) {
  // looks for a new version at every start, and when you come back to it
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => { const check = () => { if (!document.hidden) r.active?.postMessage('check'); }; check(); document.addEventListener('visibilitychange', check); }).catch(() => {});
  // a new version is ready: switch to it, but never while you're looking around
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'updated' && !start.hidden) location.reload(); });
}

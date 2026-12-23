// Starts everything, listens to the phone, and draws the view many times a second.
import { cam, close as camOff, focal, grab, open as camOn, stuck } from './camera.js';
import * as D from './draw.js';
import { DEG, RAD, apart, azOf, beside, clamp, declination, elOf, metres, setGrid, turn, wrap } from './geo.js';
import { ask } from './load.js';
import { Maps } from './boil.js';
import { Look, facing } from './look.js';
import * as P from './panel.js';
import { change, far, keep, kept, set, tall } from './store.js';
import { sunAt } from './sun.js';

const $ = (s) => document.querySelector(s), stage = $('#stage'), canvas = $('#view'), video = $('#cam'), start = $('#start'), sayer = $('#say'), turnto = $('#turnto'), dialog = $('#photo'), chips = $('#kinds'), where = $('#where');
const look = new Look(); look.trimUp = set.trimUp;
const drag = { az: 0, el: 10 }; // where you look when you drag instead of pointing
let live = false, opening = false, zoom = 1, view = null, items = [], shot = null, sight = null, lastSun = -1e9, sun = { az: 240, el: 6 };
const phone = matchMedia('(pointer: coarse)').matches && !!navigator.mediaDevices?.getUserMedia; // only something you can point has use for its camera
const KIND = { hills: ['peak', 'volcano', 'island'], houses: ['building', 'bridge'], towns: ['city', 'town', 'water', 'airport'] };
const group = (t) => (KIND.hills.includes(t.kind) ? 'hills' : KIND.houses.includes(t.kind) ? 'houses' : 'towns');

const app = {
  spot: null, there: null, scene: null, focus: null, busy: null, trouble: null,
  live: () => live && look.kind != null, facing: () => (view ? azOf(view.ahead) : drag.az), say,
  /** Everything with a name that isn't switched off: what you can see, and what is hidden. */
  lists() { const all = (app.scene?.things ?? []).filter((t) => set[group(t)] && !t.here); return { seen: all.filter((t) => t.seen), hidden: all.filter((t) => !t.seen && t.rank > 4) }; },
  thing: (key) => app.scene?.things.find((t) => t.key === key) ?? (app.focus?.key === key ? app.focus : null) ?? (app.picked?.key === key ? app.picked : null) ?? app.kept?.[key] ?? null,
  missing() { const m = app.scene?.miss; if (!m) return ''; const w = [m.names && 'mountains and towns', m.houses && 'buildings', m.known && 'Wikipedia', m.land > 2 && 'parts of the land'].filter(Boolean); return w.length ? `Couldn’t load ${w.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : ''; },
  learn, face, find: (q) => search(q), gps: () => locate(true), stand, again: () => { app.scene = null; go(app.place); P.paint(); }, visit, climb,
  changed() { D.forget(); chipState(); },
  forget() { change({ trimUp: 0, fov: 69, wide: false, lag: 60 }); look.trimUp = 0; look.reset(); app.fix = null; last.guide = null; sight?.postMessage({ do: 'clear' }); say('Done. The compass decides again.'); },
  readings: () => JSON.stringify({ app: 'landmarks', agent: navigator.userAgent, live, kind: look.kind, acc: look.acc, held: look.held, north: look.north && +look.north.toFixed(1), trimUp: +look.trimUp.toFixed(1), decl: +look.decl.toFixed(1), last: last.e, facing: view && [+azOf(view.ahead).toFixed(1), +elOf(view.ahead).toFixed(1)], fov: set.fov, wide: set.wide, lag: set.lag, fit: last.fit, size: [innerWidth, innerHeight, devicePixelRatio], cam: { on: cam.on, why: cam.why, label: cam.label, w: video.videoWidth, h: video.videoHeight }, fix: app.fix && [app.fix.e, app.fix.n].map(Math.round), shake: last.shake && +last.shake.toFixed(2), sun: Math.round(sun.el), gps: app.spot && { acc: Math.round(app.spot.acc ?? 0), speed: app.spot.speed, alt: app.spot.alt && Math.round(app.spot.alt), altAcc: app.spot.altAcc && Math.round(app.spot.altAcc) }, scene: app.scene && { up: app.scene.spot.up, floor: Math.round(app.scene.spot.floor), things: app.scene.things.length, seen: app.scene.things.filter((t) => t.seen).length, miss: app.scene.miss, ms: app.scene.ms, talk: app.scene.talk }, there: !!app.there }),
};
const last = {}; // when things were last done, and the latest readings

// ---------- messages ----------
let hush = 0;
function say(t, ms = 4200) { sayer.textContent = t; sayer.hidden = !t; clearTimeout(hush); if (t) hush = setTimeout(() => { sayer.hidden = true; }, ms); }

// ---------- working out what can be seen, in its own thread ----------
const worker = new Worker(new URL('./work.js', import.meta.url), { type: 'module' }); let turnNo = 0;
worker.onmessage = ({ data: m }) => {
  if (m.is === 'inside') return waiting.get(m.ask)?.(m.list); if (m.id !== turnNo) return;
  if (m.is === 'busy') { app.busy = m; if (!app.scene) P.paint(); }
  else if (m.is === 'here') { app.busy ??= { done: 0, all: 1 }; }
  else if (m.is === 'fail') { if (app.scene) { say('Couldn’t load the new place. Check your internet.', 6000); return; } app.trouble = m.why === 'offline' ? ['No internet', 'The hills and buildings around you have to be loaded once. After that this place works without internet.', [['gps', 'Try again']]] : ['Couldn’t load the land around you', 'The server with the heights doesn’t answer. Check your internet and try again.', [['gps', 'Try again'], ['places', 'Another place']]]; P.paint(); }
  else if (m.is === 'scene') {
    const old = app.scene; if (old?.final && !m.final && old.place === app.place) return; // no going back to a half finished one
    m.place = app.place; const had = new Map(old?.things.map((t) => [t.key, t])); for (const t of m.things) { t.key = `${t.kind}:${t.name}:${t.lat.toFixed(3)},${t.lon.toFixed(3)}`; const o = had.get(t.key); if (o) { t.facts = o.facts; t.inside = o.inside; } t.v = [Math.sin(t.az * RAD), Math.cos(t.az * RAD), Math.tan(t.el * RAD)]; }
    app.kept = Object.fromEntries((old?.things ?? []).filter((t) => t.key === P.ui.pick).map((t) => [t.key, t])); app.scene = m; app.trouble = null; if (app.picked) samePlace(app.picked, m); app.byId = new Map(m.things.filter((t) => t.id != null).map((t) => [t.id, t])); app.house = new Map(m.houses.map((h) => [h.i, h]));
    if (!old || old.place !== m.place) first(m); if (last.found) { last.found = false; last.auto = performance.now(); } if (app.there && m.risen !== !!old?.risen) sign(); chipState(); P.paint(); skyline(m); if (m.final) { app.busy = null; keep('spot', { ...app.place, there: app.there }); }
  }
};
/** A tapped building keeps its page when the view is worked out again, but it can have another number then. */
function samePlace(t, { spot, houses }) { const x = (t.lon - spot.lon) * 111195 * Math.cos(spot.lat * RAD), y = (t.lat - spot.lat) * 111195; t.id = houses.find((h) => Math.abs(h.e - x) < 3 && Math.abs(h.n - y) < 3)?.i ?? null; }
const waiting = new Map(); let askNo = 0;
const shops = (i) => new Promise((ok) => { const n = ++askNo; waiting.set(n, (l) => { waiting.delete(n); ok(l); }); worker.postMessage({ do: 'inside', i, ask: n }); });
function go(place) { app.place = place; app.trouble = null; app.busy = { done: 0, all: 1 }; look.decl = declination(place.lat, place.lon); worker.postMessage({ do: 'go', id: ++turnNo, mine: !app.there, latin: !/^(ja|zh|ko)/.test(navigator.language), ...place }); lastSun = -1e9; }
/** A new place is on the screen: when you're dragging, turn to the best thing first. */
function first(m) { if (app.live() && !app.there) return; const az = app.place.az; if (az != null) { drag.az = az; drag.el = 10; return; } const best = m.things.filter((t) => t.seen && !t.here)[0]; if (best) { drag.az = best.az; drag.el = clamp(best.el * 0.4 + 8, -4, 18); } }

// ---------- where you are ----------
let watch = null;
const heard = ({ coords: c }) => {
  const p = { lat: c.latitude, lon: c.longitude, alt: c.altitude ?? undefined, altAcc: c.altitudeAccuracy ?? undefined, acc: c.accuracy, speed: c.speed >= 0 ? c.speed : null }; if (app.spot?.hand && p.acc > 150) return; // what you typed is better than that
  const old = app.spot?.hand ? null : app.spot; app.spot = p; if (app.there) return; if (!old) { app.trouble = null; sign(); } if (p.acc > 400 && !last.rough) last.rough = setTimeout(() => { if (app.spot?.acc > 400 && !app.there) say('Your phone only gives a rough location. For buildings close by, turn on Precise Location for this app in the Settings app.', 9000); }, 9000);
  // a new view only when you really moved, or when the first guess was much worse
  const moved = old ? metres(old.used?.lat ?? old.lat, old.used?.lon ?? old.lon, p.lat, p.lon) : 1e9, was = old?.used; p.used = was;
  if (was && app.fix && still(p)) { p.used = { lat: p.lat, lon: p.lon, acc: p.acc }; return; }
  if (!was || (moved > Math.max(18, Math.min(60, p.acc * 0.8)) && Date.now() - (last.go ?? 0) > 5000) || (was.acc > 80 && p.acc < 30)) { p.used = { lat: p.lat, lon: p.lon, acc: p.acc }; last.go = Date.now(); const [lat, lon] = better(p); go({ lat, lon, alt: p.alt, altAcc: p.altAcc, acc: p.acc, up: app.up }); }
  else if (app.fix && metres(app.place.lat, app.place.lon, ...better(p)) > 8) shiftTo(...better(p));
};
/** The camera found your exact spot (`fix` = where the location said you were, and how far off that was). Later locations are just as far off, less and less as you walk. */
function better(p) { const f = app.fix; if (!f) return [p.lat, p.lon]; const k = Math.exp(-metres(f.lat, f.lon, p.lat, p.lon) / 60); return beside(p.lat, p.lon, f.e * k, f.n * k); }
/** While you stand, a location that wanders around is only the phone's mistake. */
function still(p) { const [e, n] = apart(p.lat, p.lon, app.place.lat, app.place.lon); if (moving() || Math.hypot(e, n) > (p.speed === 0 || last.shake < 0.5 ? 60 : Math.max(22, p.acc * 1.2))) return false; app.fix = { lat: p.lat, lon: p.lon, e, n }; return true; }
function shiftTo(lat, lon, more) { Object.assign(app.place, { lat, lon }); worker.postMessage({ do: 'move', id: turnNo, lat, lon, ...more }); }
/** Walking or standing? The location knows the speed, and the phone shakes with every step. */
const moving = () => { const v = app.spot?.speed, s = last.shake; return v == null ? s > 1.3 : v > 0.6 && !(s < 0.7); };
function shaken(e) { const a = e.acceleration?.x != null ? e.acceleration : e.accelerationIncludingGravity; if (a?.x == null) return; const m = Math.hypot(a.x, a.y, a.z), k = Math.min(1, (e.interval > 1 ? e.interval / 1000 : e.interval || 0.016) / 0.8); last.pull = (last.pull ?? m) + (m - (last.pull ?? m)) * k; last.vary = (last.vary ?? 0) + ((m - last.pull) ** 2 - (last.vary ?? 0)) * k; last.shake = Math.sqrt(last.vary); }
function locate(again) {
  return new Promise((ok) => {
    app.trouble = null; if (again) { app.spot = null; app.fix = null; app.scene = null; if (app.there) visit(null, true); sign(); P.home(); }
    if (!navigator.geolocation) { lost(); ok(false); return; }
    const no = (e) => { if (!app.spot) { app.deny = e.code === 1; lost(); } ok(false); };
    navigator.geolocation.getCurrentPosition((g) => { heard(g); ok(true); }, no, { enableHighAccuracy: true, maximumAge: 60e3, timeout: 15e3 });
    if (watch == null) watch = navigator.geolocation.watchPosition(heard, () => {}, { enableHighAccuracy: true, maximumAge: 10e3, timeout: 30e3 });
  });
}
function lost() {
  if (app.spot || app.there) return; const old = kept('spot'); if (old && !old.there && !app.scene && !app.deny) { say('Couldn’t find where you are, so this is from last time.', 6000); go(old); return; }
  app.trouble = app.deny ? ['Your location is off', 'The app needs it to know what’s in front of you. Turn it on, or type where you are.', [['help', 'Turn it on'], ['stand', 'Type where I am']]] : ['Couldn’t find where you are', 'Try again near a window or outside, or type where you are.', [['gps', 'Try again'], ['stand', 'Type where I am']]]; P.paint();
}
/** Look from another place, or from your own again: then the camera comes back too. */
function visit(p, quiet) {
  app.there = p; app.up = undefined; app.scene = null; app.focus = null; app.trouble = null; zoom = 1; start.hidden = true;
  if (p) { if (cam.on) camOff(video); go({ lat: p.lat, lon: p.lon, up: p.up ?? 0, rise: p.up == null, acc: 1, az: p.az }); }
  else if (!quiet) { const s = app.spot; if (s) { s.used = { lat: s.lat, lon: s.lon, acc: s.acc }; const [lat, lon] = better(s); go({ lat, lon, alt: s.alt, altAcc: s.altAcc, acc: s.acc }); } if (s && live) { if (set.camera) picture(true); } else begin(); }
  sign(); tools(); P.paint();
}
/** The phone doesn't say where you are, so you typed it. It counts as your own place, with the camera, until the phone finds out after all. */
function stand(p) {
  Object.assign(app, { there: null, up: undefined, scene: null, focus: null, trouble: null, fix: null, spot: { lat: p.lat, lon: p.lon, acc: 40, hand: p.name, used: { lat: p.lat, lon: p.lon, acc: 40 } } }); zoom = 1; go({ lat: p.lat, lon: p.lon, acc: 40 });
  if (!live) begin(); else if (set.camera && !cam.on) picture(true); sign(); tools(); P.paint();
}
/** The label at the top: where you're looking from, unless that's simply where you are. */
function sign() { const t = app.there ? `${app.scene?.risen ? 'Above' : 'From'} ${app.there.name}` : app.spot?.hand ? `At ${app.spot.hand}` : ''; where.hidden = !t; where.querySelector('span').textContent = t; where.setAttribute('aria-label', app.there ? `${t}. Go back to where you are` : `${t}. Find where you are again`); }
/** Higher up or lower: the first steps are floors, then bigger ones. */
function climb(by) { const S = app.scene; if (!S) return; const steps = [0, 4, 8, 12, 16, 20, 26, 33, 40, 50, 65, 80, 100, 125, 150, 180, 220, 260, 300, 350, 400, 450, 500, 600, 800], now = S.spot.up ?? 0, i = by > 0 ? steps.findIndex((s) => s > now + 0.5) : steps.findLastIndex((s) => s < now - 0.5); if (i < 0) return; app.up = steps[i]; S.spot.up = app.up; P.paint(); clearTimeout(climb.t); climb.t = setTimeout(() => worker.postMessage({ do: 'up', up: app.up }), 160); }
async function search(q) { const near = app.place ? `&near=${app.place.lat.toFixed(1)},${app.place.lon.toFixed(1)}` : ''; try { const r = await ask(`/api/land?find=${encodeURIComponent(q)}${near}`, { ms: 7000 }); if (r.ok) return (await r.json()).list; } catch { /* then the phone asks by itself */ } return (await new Maps(ask).find(q, app.place?.lat, app.place?.lon)).list; }

/** Turns the drawn view to something, into the part above the sheet. When you're pointing the phone, only you can do that. */
function face(key) { const t = app.thing(key); if (!t || t.here || (app.live() && !app.there)) return; app.turning = { t, from: { ...drag }, at: performance.now() }; }
function turnTo(now) {
  const { t, from, at: t0 } = app.turning, k = clamp((now - t0) / 550, 0, 1), e = 1 - (1 - k) ** 3, mid = (D.frame.top + visible(stage.clientHeight)) / 2 + 26, el = clamp(t.el - Math.atan((stage.clientHeight / 2 - mid) / D.frame.f) * DEG * -1 * -1, -60, 80);
  drag.az = turn(from.az + wrap(t.az - from.az) * e); drag.el = from.el + (el - from.el) * e; if (k >= 1) app.turning = null;
}

// ---------- facts about one thing ----------
const WIKI = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&action=query&redirects=1&prop=extracts%7Cpageimages%7Cinfo%7Cdescription&exintro=1&explaintext=1&inprop=url&piprop=thumbnail&pithumbsize=900';
const same = (a, b) => { const s = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').toLowerCase().replace(/\(.*?\)|,.*$/g, '').replace(/[^\p{L}\p{N}]+/gu, ''); const x = s(a), y = s(b); return x && y && (x === y || (Math.min(x.length, y.length) > 4 && (x.includes(y) || y.includes(x)))); };
async function learn(key) {
  const t = app.thing(key); if (!t) return;
  if (t.id != null && t.d < 700 && t.inside === undefined && !t.asking) { t.asking = true; shops(t.id).then((l) => { t.asking = false; t.inside = l; P.paint(); }); }
  if (t.kind === 'house' || t.facts !== undefined) return;
  try {
    let title = t.wiki?.t, page = null;
    if (title) page = (await (await ask(`${WIKI}&titles=${encodeURIComponent(title)}`, { ms: 9000 })).json()).query?.pages?.[0];
    else { // no article is known yet: look for one with that name at that spot
      const word = t.name.replace(/["“”():]/g, ' '), d = await (await ask(`${WIKI}%7Ccoordinates&generator=search&gsrlimit=5&exlimit=5&gsrsearch=${encodeURIComponent(`nearcoord:${group(t) === 'houses' ? '1km' : '4km'},${t.lat.toFixed(4)},${t.lon.toFixed(4)} ${word}`)}`, { ms: 9000 })).json();
      page = (d.query?.pages ?? []).sort((a, b) => a.index - b.index).find((p) => same(p.title, t.name) || (t.other && same(p.title, t.other)));
    }
    const text = page?.extract?.replace(/\s+/g, ' ').replace(/\s*\((?:[^()]*(?:listen|pronounced|IPA)[^()]*)\)/gi, '').trim() ?? ''; let short = ''; for (const s of text.match(/[^.!?]+[.!?]+(?=\s+[\p{Lu}\d"“]|$)/gu) ?? [text]) { if (short && short.length + s.length > 340) break; short += s; if (short.length > 260) break; }
    t.facts = page && !page.missing ? { text: short, url: page.fullurl, pic: page.thumbnail?.source } : null;
  } catch { t.facts = null; setTimeout(() => { if (t.facts === null) t.facts = undefined; }, 20e3); }
  P.paint();
}

// ---------- starting ----------
function welcome() {
  const used = kept('used'), home = matchMedia('(display-mode: standalone)').matches || navigator.standalone, iphone = /iPhone|iPad/.test(navigator.userAgent);
  const go1 = `<button class="go" data-go="1">${phone ? 'Open the camera' : 'Look around'}</button>`, go2 = `<button class="quiet" data-go="2">${phone ? 'No camera, look from another place' : 'Look from another place'}</button>`;
  $('#hello').innerHTML = used ? go1 + go2 : `<h1>What am I looking at?</h1><p>Point your phone at a skyline or a mountain, and it names what you see.</p>${go1}${phone ? '<p class="small">Your phone will ask for motion, location and the camera. The camera picture never leaves your phone.</p>' : ''}${iphone && !home ? '<p class="small">To keep it as an app: tap Share, then Add to Home Screen.</p>' : ''}${go2}`;
  start.hidden = false; document.body.classList.add('fresh'); frameArt(); $('#hello').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.go === '1') begin(); else { leave(); P.page('places'); } };
}
/** The picture on the start screen keeps its names in view: a tall space gets more sky, a wide one loses some at the top. */
function frameArt() { const a = $('.art'), r = a.getBoundingClientRect(); if (r.width) a.setAttribute('preserveAspectRatio', r.height / r.width > 560 / 430 ? 'xMidYMax meet' : 'xMidYMax slice'); }
addEventListener('resize', () => { if (!start.hidden) frameArt(); });
function leave() { start.hidden = true; document.body.classList.remove('fresh'); keep('used', true); tools(); }
async function begin() {
  // the question about motion has to come straight from the tap, so it goes first
  const O = window.DeviceOrientationEvent, may = O?.requestPermission ? O.requestPermission().catch(() => 'denied') : 'granted'; opening = phone && set.camera; leave(); P.paint(); const motion = await may;
  if (motion === 'granted' && O) { addEventListener('devicemotion', shaken); if (!live) { live = true; addEventListener('deviceorientation', feel); addEventListener('deviceorientationabsolute', feel); setTimeout(() => { if (!look.kind) { live = false; if (look.acc !== -1) say('This device has no compass, so drag to look around.', 6000); tools(); } }, 2500); } }
  else if (O && phone) say('Motion is off, so drag to look around. To turn it on, close the app completely and open it again.', 8000); else say('Drag to look around.');
  const found = app.there || app.spot?.hand ? null : locate(); if (set.camera && live && !app.there) await picture(true); opening = false; tools(); await found; stayAwake(); tools();
}
function feel(e) { last.e = [e.alpha, e.beta, e.gamma, e.webkitCompassHeading, e.webkitCompassAccuracy].map((v) => (typeof v === 'number' ? +v.toFixed(1) : null)); if (!live) { if (typeof e.webkitCompassHeading !== 'number' && !e.absolute) return; live = true; tools(); } look.feed(e, performance.now()); }
async function picture(on) {
  if (on && !(await camOn(video)) && cam.why) say(cam.why === 'denied' ? `The camera isn’t allowed, so the view is drawn. ${matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'Close the app completely, open it again' : 'Reload the page'} and allow the camera.` : cam.why === 'none' ? 'No camera here, so the view is drawn instead.' : 'Another app is using the camera. The view is drawn for now.', 6000);
  if (!on) camOff(video); tools();
}
function tools() { const on = !start.hidden; $('#tools').hidden = on; chips.hidden = on; const c = $('#camtoggle'), real = (cam.on || opening) && !app.there; c.hidden = !phone; c.setAttribute('aria-pressed', real); c.setAttribute('aria-label', real ? 'Turn the camera picture off' : 'Use my camera'); const s = $('#shoot'); s.classList.toggle('save', phone && !real); s.setAttribute('aria-label', phone && !real ? 'Save this picture' : 'Take a picture'); }
$('#camtoggle').addEventListener('click', () => { if (cam.on && !app.there) { change({ camera: false }); picture(false); return; } change({ camera: true }); if (app.there) visit(null); else if (live) picture(true); else begin(); }); // straight from the tap, or the phone won't ask for motion
where.addEventListener('click', () => (app.there ? visit(null) : locate(true)));
chips.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; change({ [b.dataset.kind]: !set[b.dataset.kind] }); chipState(); P.paint(); });
/** Mountains, Buildings and Places can be switched off right on the view. Only the ones there are around here show up. */
function chipState() { const has = new Set((app.scene?.things ?? []).filter((t) => !t.here && (t.seen || t.rank > 4)).map(group)); for (const b of chips.children) { const k = b.dataset.kind; b.setAttribute('aria-pressed', set[k]); b.hidden = !has.has(k) && set[k]; } }

let lock = null;
async function stayAwake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (watch != null) { navigator.geolocation.clearWatch(watch); watch = null; } return; } look.restart(); sight?.postMessage({ do: 'clear' }); if (start.hidden) { stayAwake(); if (!app.there) { if (set.camera && live) setTimeout(() => { if (stuck(video)) picture(true); }, 700); if (app.spot) locate(); } } });
addEventListener('online', () => { if (app.trouble || (app.scene && Object.values(app.scene.miss).some(Boolean))) { if (app.place) go(app.place); } });

// ---------- touching the view ----------
const fingers = new Map(); let pinch = 0, zoom0 = 1, tap = null, pull = null;
const bare = (e) => !e.target.closest('button, #start');
stage.addEventListener('pointerdown', (e) => { if (!bare(e)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); pull = null; if (fingers.size === 2) { pinch = gap(); zoom0 = zoom; tap = null; } else tap = [e.clientX, e.clientY, e.timeStamp]; try { stage.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } });
stage.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f[0], dy = e.clientY - f[1]; fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 9) { tap = null; if (fingers.size === 1 && app.live() && !app.there) { pull = { from: look.north ?? 0 }; last.slide = null; } }
  app.turning = null; if (fingers.size === 2 && pinch) { zoom = clamp(zoom0 * gap() / pinch, 1, 9); return; } if (!view || tap) return; const k = DEG / D.frame.f, flat = Math.max(0.25, Math.cos(elOf(view.ahead) * RAD));
  if (app.live() && !app.there) { if (pull) { look.shift(-dx * k / flat, dy * k); last.hand = performance.now(); } return; } // the names move with the finger, onto the real thing
  drag.az = turn(drag.az - dx * k / flat); drag.el = clamp(drag.el + dy * k, -60, 80);
});
const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
const lift = (e) => { fingers.delete(e.pointerId); pinch = 0; if (e.type === 'pointerup' && tap && e.timeStamp - tap[2] < 500) touch(e.clientX, e.clientY); if (pull) { pull = null; change({ trimUp: look.trimUp }); sight?.postMessage({ do: 'near', north: look.north, up: look.trimUp }); if (!kept('hand')) { keep('hand', true); say('Lined up. Everything else moves along with it.'); } } tap = null; };
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
stage.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clamp(zoom * Math.exp(-e.deltaY / 500), 1, 9); }, { passive: false });
for (const n of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault());
function touch(x, y) {
  const r = canvas.getBoundingClientRect(); x -= r.left; y -= r.top; const near = D.touched(items, x, y); if (near && near[1] < 14) return P.open(near[0].t.key);
  const t = at(D.under(x, y)); if (t) { app.focus = app.picked = t; P.open(t.key); } else if (P.ui.page === 'one') P.home();
}
/** What stands in that direction: the building that's hit first, named or not. */
function at(v) {
  const S = app.scene; if (!S || !set.houses) return null; const V = S.view, az = azOf(v), s = Math.floor(az * 10) % 3600, tan = v[2] / Math.hypot(v[0], v[1]); let i = -1; for (let k = V.from[s]; k < V.from[s + 1]; k++) if (tan < V.hi[k]) { if (tan >= V.lo[k] - 0.002) i = V.id[k]; break; }
  if (i < 0) return null; const t = app.byId.get(i); if (t) return t; const h = app.house.get(i); if (!h || h.near > 900) return null;
  return (h.t ??= { key: `house:${i}`, id: i, kind: 'house', name: h.name || (({ house: 'A house', detached: 'A house', apartments: 'Flats', residential: 'Flats', office: 'Offices', hotel: 'A hotel', school: 'A school', hospital: 'A hospital', church: 'A church', retail: 'Shops', commercial: 'Shops or offices', parking: 'A car park', train_station: 'A station' })[h.cls] ?? 'A building'), cls: h.cls, tall: h.tall ?? h.h, sure: h.sure, floors: h.floors, d: h.near, az: turn(Math.atan2(h.e, h.n) * DEG), el: 0, seen: true, show: 1, lat: S.spot.lat + h.n / 111195, lon: S.spot.lon + h.e / 111195 / Math.cos(S.spot.lat * RAD) });
}
addEventListener('keydown', (e) => { const s = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[e.key]; if (e.key === 'Escape' && P.ui.page !== 'list') return P.home(); if (!s || (app.live() && !app.there) || /INPUT/.test(e.target.tagName) || e.target.closest?.('#panel') || !start.hidden) return; drag.az = turn(drag.az + s[0] / Math.sqrt(zoom)); drag.el = clamp(drag.el + s[1] / Math.sqrt(zoom), -60, 80); });

// ---------- lining up with the edge of the sky, by itself ----------
// The camera pictures are compared with the known edge of the land and the buildings. Until that worked, the compass decides.
// In a street that edge is different after every few steps, so there the camera also finds out where exactly you are.
function skyline(m) {
  app.line = Float32Array.from({ length: 1440 }, (_, i) => { let a = -9; for (let k = 0; k < 3; k++) a = Math.max(a, m.sky[Math.min(3599, Math.floor(i * 2.5) + k)]); return Math.atan(a) * DEG; }); if (m.walls) app.walls = { houses: m.walls, lat: m.spot.lat, lon: m.spot.lon, no: m.no }; if (!sight || !m.ready) return; // with half of the houses it would find the wrong thing
  const p = app.place, w = last.wall; if (!w || metres(w.lat, w.lon, p.lat, p.lon) > 60) { sight.postMessage({ do: 'clear' }); last.wall = { lat: p.lat, lon: p.lon }; }
  if (!m.street) sight.postMessage({ do: 'line', line: app.line }); else if (app.walls && app.walls !== last.walls) { last.walls = app.walls; sight.postMessage({ do: 'houses', ...app.walls }); }
}
function eyeOn() {
  if (sight) return; try { sight = new Worker(new URL('./eye.js', import.meta.url), { type: 'module' }); } catch { return; }
  sight.onmessage = ({ data: m }) => {
    last.busy = false; if (m.is === 'lens') { if (Math.abs(m.fov - set.fov) < 9) change({ fov: m.fov, wide: true }); return; } if (m.late) change({ lag: Math.round(clamp(set.lag + m.late * 1000, 0, 260)) }); last.fit = m.last ?? last.fit; const r = m.ok; if (m.is === 'stand' && !r && m.last) turned(m.last.cols / 360); if (!r || !look.kind || pull) return;
    const by = wrap(r.north - (look.north ?? 0)); if (m.is === 'stand') { found(r, by); return; }
    const up = clamp(r.up, -12, 12) - look.trimUp; last.slide = { by, up }; if (!r.first) return; last.auto = performance.now(); change({ trimUp: clamp(r.up, -12, 12) }); if (r.sure && Math.abs(by) > 1.5) lined('Lined up with the edge of the sky.');
  };
  if (app.line) skyline(app.scene);
}
const lined = (t) => { if ((kept('auto') ?? 0) < 4) { keep('auto', (kept('auto') ?? 0) + 1); say(t, 2600); } };
/** The camera found your spot in the street: the names turn to where they belong, and everything is seen from there. */
function found(r, by) {
  last.slide = { by, up: 0 }; const s = app.spot, [lat, lon] = beside(r.from.lat, r.from.lon, r.e, r.n); if (s && !s.hand) { const [e, n] = apart(s.lat, s.lon, lat, lon); app.fix = { lat: s.lat, lon: s.lon, e, n }; s.used = { lat: s.lat, lon: s.lon, acc: s.acc }; }
  // the houses' heights come along, as far as the camera could see their roofs
  const had = last.roofs?.no === r.no ? last.roofs : (last.roofs = { no: r.no, at: 0, f: new Map() }), t = performance.now(), news = r.roofs.filter(([i, f]) => !(Math.abs(Math.log(f / (had.f.get(i) ?? 99))) < 0.12));
  if (r.first || metres(app.place.lat, app.place.lon, lat, lon) > 1.5 || (news.length > 1 && t - had.at > 4000)) { for (const [i, f] of r.roofs) had.f.set(i, f); had.at = t; shiftTo(lat, lon, { roofs: r.roofs, no: r.no }); last.found = r.first; } if (r.first) lined('Lined up with the roofs around you.'); if (last.guide) last.guide.step = 9;
}
/** In a street the app has to see the roofs around you once. It asks for that, and says how far you are. */
function guide(t) {
  const S = app.scene; if (!S?.street || !S.final || app.there || !cam.on || look.held || pull) { if (last.guide?.step === 0) last.guide = null; return; } const g = last.guide ??= { t, step: 0 };
  if (g.step === 0 && t - g.t > 1500) { g.step = 1; say('Turn around once, slowly. Then the names move onto the right buildings.', 9000); }
}
function turned(part) { const g = last.guide; if (g?.step !== 1 || look.held) return; if (part > 0.93) { g.full = (g.full ?? 0) + 1; if (g.full > 2) { g.step = 9; say('Couldn’t line up by itself here. Drag the names onto the real thing with one finger.', 7000); } } else if (part > 0.2 && look.speed > 4) say(`Keep turning, slowly. ${Math.round(part * 100)} % seen.`, 2600); }
/** Passes a small picture on every fifth of a second, but not while the phone is swinging around: then it would be blurred. */
function peek(t) {
  if (!sight || last.busy || pull || t - (last.shot ?? 0) < 200 || look.speed > 45 || !look.q || t - (last.hand ?? -9e9) < 600) return; const img = grab(video, 160), view = look.raw(t, screen.orientation?.angle ?? window.orientation ?? 0, set.lag); if (!img || !view) return;
  last.shot = t; last.busy = true; sight.postMessage({ do: 'see', img, view, fov: set.fov, about: look.north ?? 0, doubt: look.doubt, ...(app.scene.street && last.walls && standing(t)) }, [img.data.buffer]);
}
/** What the search in a street needs to know: the compass, where you should be, whether you walk, and whether it's dark. */
function standing(t) {
  const { lat, lon } = last.walls, s = app.spot && !app.spot.hand ? app.spot : { ...app.place, acc: 40 }, f = app.fix, far = clamp((s.acc ?? 15) * 1.1, 8, 20), [north, off] = look.compassOnly;
  return { t: t / 1000, compass: [north, off], held: look.held ? look.north : null, gps: [...apart(lat, lon, s.lat, s.lon), far], at: [...apart(lat, lon, ...better(s)), f ? clamp(3 + metres(f.lat, f.lon, s.lat, s.lon) * 0.25, 3, 12) : far], moving: moving(), turn: look.swing(t, set.lag), night: clamp((-3 - sun.el) / 5, 0, 1) };
}
/** Corrections slide in, so nothing jumps. */
function slide(dt) { const s = last.slide; if (!s) return; const k = 1 - Math.exp(-dt / 130); look.shift(s.by * k, s.up * k); s.by *= 1 - k; s.up *= 1 - k; if (Math.abs(s.by) < 0.01 && Math.abs(s.up) < 0.01) last.slide = null; }

// ---------- taking a picture ----------
$('#shoot').addEventListener('click', async () => {
  const k = Math.min(3, Math.max(2, devicePixelRatio || 1)), w = D.frame.w, h = D.frame.h, c = document.createElement('canvas'), bar = 56; c.width = w * k; c.height = (h + bar) * k; const g = c.getContext('2d'); g.scale(k, k); draw(performance.now(), true);
  if (cam.on && video.videoWidth) { const s = Math.max(w / video.videoWidth, h / video.videoHeight) * zoom, vw = video.videoWidth * s, vh = video.videoHeight * s; g.drawImage(video, (w - vw) / 2, (h - vh) / 2, vw, vh); }
  g.drawImage(canvas, 0, 0, w, h); g.fillStyle = '#2a2140'; g.fillRect(0, h, w, bar); g.textBaseline = 'middle'; const F = '"Red Hat Display", system-ui, sans-serif', f = app.focus ?? items.find((i) => i.sel)?.t, name = f?.name ?? (app.there ? `From ${app.there.name}` : 'The view'), more = f ? `${far(f.d)} away` : '';
  g.font = `900 18px ${F}`; g.fillStyle = '#fff'; g.fillText(name, 18, h + bar / 2, w * 0.62); const x = 28 + Math.min(w * 0.62, g.measureText(name).width); g.font = `500 15px ${F}`; g.fillStyle = '#cfc6e4'; if (x + 60 < w - 100) g.fillText(more, x, h + bar / 2);
  g.textAlign = 'right'; g.fillText(new Date().toLocaleDateString('en', { month: 'short', day: 'numeric' }), w - 18, h + bar / 2);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)); if (!blob) { say('That didn’t work. Try again.'); return; } if (shot) URL.revokeObjectURL(shot.url);
  shot = { url: URL.createObjectURL(blob), file: new File([blob], `view-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.jpg`, { type: 'image/jpeg' }) }; dialog.querySelector('img').src = shot.url; dialog.querySelector('img').alt = `Picture of ${name}`; dialog.showModal();
});
$('#share').addEventListener('click', async () => { try { if (navigator.canShare?.({ files: [shot.file] })) await navigator.share({ files: [shot.file] }); else { const a = document.createElement('a'); a.href = shot.url; a.download = shot.file.name; a.click(); } } catch (e) { if (e.name !== 'AbortError') say('Couldn’t share it. Hold the picture to save it instead.'); } });
$('#closephoto').addEventListener('click', () => dialog.close());

// ---------- drawing ----------
const visible = (h) => (P.isWide() ? h : Math.min(h, innerHeight - $('#panel').offsetHeight));
let topbar = null; const top = () => (topbar ??= P.isWide() ? 12 : chips.getBoundingClientRect().bottom + 10 || 60); // next to the sheet the names can go beside the chips addEventListener('resize', () => { topbar = null; });
const tick = (t) => { requestAnimationFrame(tick); if (!document.hidden && start.hidden) draw(t); };
/** One picture of the view. `plain` leaves out what only helps while you're pointing: that's for photos. */
function draw(t, plain) {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; D.setup(canvas, w, h);
  const S = app.scene, camera = cam.on && !video.hidden && video.videoWidth > 0 && !app.there; D.frame.top = !where.hidden && !P.isWide() ? Math.max(top(), where.getBoundingClientRect().bottom + 10) : top();
  D.frame.f = (camera ? focal(video, w, h, set.fov) : Math.max(h, w * 0.9) / 2 / Math.tan(26 * RAD)) * zoom; const z = camera && zoom > 1 ? `scale(${zoom.toFixed(3)})` : ''; if (video.style.transform !== z) video.style.transform = z;
  if (app.turning) turnTo(t); const v = live && !app.there ? look.view(t, screen.orientation?.angle ?? window.orientation ?? 0, camera ? set.lag : 0) : null; view = v ?? facing(drag.az, drag.el); if (v) { drag.az = azOf(v.ahead); drag.el = clamp(elOf(v.ahead), -60, 80); } D.frame.v = view;
  if (S && t - lastSun > 60e3) { lastSun = t; sun = app.there ? { az: S.spot.lat >= 0 ? 238 : 302, el: 3.5 } : sunAt(S.spot.lat, S.spot.lon); }
  slide(Math.min(100, t - (last.tick ?? t))); last.tick = t; if (camera && S && live) { eyeOn(); peek(t); }
  D.clear(camera); items = []; app.focus = null;
  if (!camera) D.scenery(S ?? BLANK, sun, !S || S.spot.floor > 0.6);
  if (!S) { if (camera) D.ring(false); return; }
  if (plain) { /* nothing extra */ } else if (camera && (pull || t - (last.hand ?? -9e9) < 1400)) D.outline(S.sky, pull ? 1 : clamp(1 - (t - last.hand - 500) / 900, 0, 1)); else if (camera && t - (last.auto ?? -9e9) < 1600) D.outline(S.sky, clamp(1 - (t - last.auto - 700) / 900, 0, 1));
  names(S, t, w, h, plain); if (t - (last.list ?? 0) > 260) { last.list = t; P.paint(); P.arrows(); if (live) checkCompass(t); }
}
const WHEEL = 2 * Math.PI / 1440, BLANK = { spot: { lat: 40, lon: 0, eye: 2, up: 0 }, houses: [], land: { n: 1440, bands: [2e3, 9e3, 3e4, 9e4], layers: [0, 1, 2, 3].map((b) => Float32Array.from({ length: 1440 }, (_, i) => [-0.03, 0.012, 0.035, 0.075][b] + [0.004, 0.012, 0.018, 0.026][b] * (Math.sin(i * WHEEL * 10 + b * 2) + 0.6 * Math.sin(i * WHEEL * 23 + b) + 0.3 * Math.sin(i * WHEEL * 56)))), tops: [0, 1, 2, 3].map(() => new Float32Array(1440).fill(50)), sky: new Float32Array(1440).fill(0.1), away: new Float32Array(1440).fill(3e4) } };

function names(S, t, w, h, plain) {
  const pick = P.ui.page === 'one' ? P.ui.pick : null, bottom = visible(h), cx = D.frame.cx, cy = D.frame.cy, mid = at(view.ahead), all = [];
  for (const o of S.things) {
    if (o.here || !(set[group(o)] || o.key === pick)) continue; const sel = o.key === pick; if (!o.seen && !sel && (set.hidden === 'off' || (S.street && set.hidden !== 'on') || o.rank < (set.hidden === 'on' ? 6 : 12))) continue;
    let p = D.spot(o.v); if (!p || p[0] < -20 || p[0] > w + 20) { continue; }
    // the top of something big can be off the screen while the rest of it is in view: then the dot sits on the wall
    if (p[1] < D.frame.top + 64 && o.low != null) { const q = D.spot([o.v[0], o.v[1], Math.tan(o.low * RAD)]); if (q && q[1] > D.frame.top + 90) p = [p[0] + (q[0] - p[0]) * 0.4, clamp(D.frame.top + 84, p[1], q[1] - 6)]; }
    if (p[1] < D.frame.top + 4 || p[1] > bottom - 4) continue; all.push({ key: o.key, t: o, p, sel, ghost: !o.seen, rank: sel ? 999 : o.rank - (o.seen ? 0 : 40) });
  }
  all.sort((a, b) => b.rank - a.rank); const near = (i) => Math.hypot(i.p[0] - cx, i.p[1] - cy) - (i.t === app.was ? 22 : 0) + (i.ghost ? 26 : 0);
  // what's in the middle: the building the ring is on, or else the closest dot
  let f = mid && mid.kind !== 'house' ? mid : null; if (!f) { const n = all.map((i) => [i, near(i)]).filter((x) => x[1] < 84).sort((a, b) => a[1] - b[1])[0]; f = n ? n[0].t : mid; } app.focus = app.was = f;
  // in a street nearly everything is hidden behind something, so what's hidden stays off the picture there
  const seen = all.filter((i) => !i.ghost).length, street = S.street, most = street ? Math.round(clamp(w / 65, 5, 12)) : Math.round(clamp(w / 34, 9, 26)), ghosts = set.hidden === 'on' ? most : street || seen > 1 ? 0 : 3 - seen; let g = 0, n = 0; const low = 7 - 9 * Math.log2(zoom); items = all.filter((i) => i.sel || i.t === f || (i.ghost ? g++ < ghosts : n++ < 5 || i.rank > low)).slice(0, most); // the small ones show up when you zoom in
  if (f && f.kind !== 'house' && !items.some((i) => i.t === f)) { const i = all.find((o) => o.t === f); if (i) items.push(i); } let big = 0;
  for (const i of items) { const o = i.t, on = i.sel || (!pick && o === f); i.sel = on; i.big = on || (!i.ghost && big < (street ? 2 : 4)); if (i.big) big++; i.name = o.name; i.sub = i.ghost ? `${far(o.d)} away, hidden` : group(o) === 'hills' || !o.tall ? `${far(o.d)} away` : `${tall(o.tall)} high`; }
  items.sort((a, b) => b.sel - a.sel || b.rank - a.rank); const taken = []; if (P.isWide()) for (const b of [...chips.children, where]) { const r = b.getBoundingClientRect(); if (r.width) taken.push([r.left - 4, 0, r.right + 4, r.bottom + 4]); } if (!$('#tools').hidden) taken.push([w - $('#tools').offsetWidth - 24, bottom - $('#tools').offsetHeight - 24, w, bottom]); if (!sayer.hidden) taken.push([0, sayer.getBoundingClientRect().top - 6, w, bottom]); D.settle(items, taken, t);
  const sel = pick ? S.things.find((o) => o.key === pick) ?? app.thing(pick) : null, h0 = (sel ?? f)?.id != null ? app.house.get((sel ?? f).id) : null; if (h0 && !plain && (sel || h0.near < 900)) D.around(h0, S.spot.eye, sel ? 1 : 0.55);
  if (!plain) D.ring(!!f); D.tags(items);
  let way = ''; if (sel && !sel.here) { const p = sel.v && D.spot(sel.v), on = p && p[0] > 20 && p[0] < w - 20 && p[1] > D.frame.top && p[1] < bottom - 10; if (sel.v && !on) { D.pointer(sel.az, sel.el, bottom); const s = wrap(sel.az - azOf(view.ahead)); way = Math.abs(s) > 150 ? 'It’s behind you' : Math.abs(s) > 12 ? `Turn ${s > 0 ? 'right' : 'left'} ${Math.round(Math.abs(s) / 5) * 5}°` : elOf(view.ahead) < sel.el ? 'Look higher' : 'Look lower'; } } if (turnto.textContent !== way) { turnto.textContent = way; turnto.hidden = !way; }
}
let unsure = 0;
function checkCompass(t) {
  if (look.lost) { look.lost = false; last.guide = null; if (!app.scene?.street) say('You were away for a moment. If the names are off, drag them onto the real thing.', 6000); } guide(t);
  if (cam.on && !app.there && app.scene?.final && !app.scene.street && !look.held && !kept('hand') && !last.hint && t - (last.ready ??= t) > 9000) { last.hint = true; say('Names a bit off? Drag them onto the real thing with one finger.', 7000); }
  if (look.kind !== 'iphone' || look.held) return; if (look.acc == null || look.acc < 0) { if (++unsure === 16) say('No answer from the compass. Check that Location Services is on in Settings, under Privacy & Security.', 9000); } else unsure = 0;
}

// ---------- go ----------
if (!location.pathname.startsWith('/landmarks/')) location.replace('/landmarks/'); // without the slash the app couldn't be kept on the phone
P.begin(app); welcome(); requestAnimationFrame(tick); document.fonts?.ready.then(D.forget);
fetch(new URL('../data/compass.json', import.meta.url)).then((r) => r.json()).then((g) => { setGrid(g); if (app.place) look.decl = declination(app.place.lat, app.place.lon); }).catch(() => {});
// iOS 27.0 and 27.1 only show a home-screen icon that is part of the page itself
if (/Version\/27\.[01]/.test(navigator.userAgent)) fetch('icons/apple-touch-icon.png').then((r) => r.blob()).then((b) => { const f = new FileReader(); f.onload = () => { $('link[rel=apple-touch-icon]').href = f.result; }; f.readAsDataURL(b); }).catch(() => {});
if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw/.test(location.search))) {
  // looks for a new version at every start, and when you come back to it
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => { const check = () => { if (!document.hidden) r.active?.postMessage('check'); }; check(); document.addEventListener('visibilitychange', check); }).catch(() => {});
  // a new version is ready: switch to it, but never while you're looking around
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'updated' && !start.hidden) location.reload(); });
}

// The Map screen: shows what is around him and leads him from one thing to the next. Where he is comes from the shared game window
// (PC, or an Xbox that streams to Discord), from the camera, or simply from what he taps.
import { el, icon, sheet, toast, hush, toggle, count, many } from '../ui.js';
import { kept, keep, set, change } from '../store.js';
import { world, compass, CHESTS, OCULI, WAYS, SHRINES } from './land.js';
import { painter } from './draw.js';
import { tracker } from './track.js';
import { aim } from './aim.js';
import { float, canFloat } from './float.js';
import * as source from './source.js';
import * as routes from './route.js';
import { waterAround } from './water.js';

const FIRST = { id: 2, x: 330, y: 60 }, now = () => performance.now(), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const QUICK = [['Chests', CHESTS], ['Oculi', OCULI], ['Shrines of Depths', SHRINES], ['Teleports and statues', WAYS]];

export async function open(root, app) {
  const canvas = el('canvas', { 'aria-label': 'Map' }), P = painter(canvas), video = el('video', { playsInline: true, muted: true, autoplay: true, hidden: true }), store = el('div', { hidden: true }, video);
  const lens = el('canvas', { width: 136, height: 136 }), lensBox = el('button.lens', { hidden: true, 'aria-label': 'Set the circle again', onclick: () => openAim() }, lens), hereName = el('span', 'Genshin'), hereMore = el('small', 'Getting the map'), here = el('div.here', hereName, hereMore), chipText = el('span.grow'), chip = el('button.chip', { hidden: true, onclick: () => { only = null; again(); } }, chipText, icon('close'));
  const sound = el('button.round', { onclick: () => { change({ sound: !set.sound }); mute(); if (set.sound) ping(); } }), mute = () => { sound.replaceChildren(icon(set.sound ? 'sound' : 'mute')); sound.setAttribute('aria-label', set.sound ? 'Sound on' : 'Sound off'); };
  const back = el('button.round', { hidden: true, 'aria-label': 'Back to me', onclick: () => { free = 0; wake(); } }, icon('me')), pop = el('button.round', { hidden: true, 'aria-label': 'Float on top of the game', onclick: () => floatOut() }, icon('float')), end = el('button.round', { hidden: true, 'aria-label': 'Stop following', onclick: () => stopLive() }, icon('close'));
  const way = el('button.round', { hidden: true, 'aria-label': 'Route', onclick: () => (run ? routeSheet() : plan()) }, icon('route'));
  const sign = el('div.signwrap'), box = el('div', { id: 'map' }, canvas, el('div.mapbar', lensBox, here, el('div.grow'), sound, el('button.round', { 'aria-label': 'What to show', onclick: () => layers() }, icon('layers'))), chip, el('div.mapside', pop, way, back, end), sign, store);
  root.append(box); mute();

  let W, L, T, mode = 'idle', me = null, to = null, target = null, floor = null, free = 0, raf = 0, last = 0, aimBox = null, auto = null, track = null, lenses = [], lensId = null, kind = '', seenAt = 0, lastKeep = 0, pip = null, run = null, course = null, stepAt = 0, looked = 0;
  const skip = new Set(), near = new Map(), pinged = new Set();
  let only = null; // { ids, name }: another part of the app wants to see just these, for as long as he likes
  const shownKinds = () => (only ? [...only.ids, ...WAYS] : kept('map.show', [...CHESTS, ...OCULI, ...WAYS]));
  const win = () => canvas.ownerDocument.defaultView ?? window;

  /* ---- drawing ---- */
  P.onready = () => wake(); new ResizeObserver(() => { P.size(); wake(); }).observe(canvas);
  function wake() { if (!raf) { last = now(); raf = win().requestAnimationFrame(frame); } }
  function frame() {
    raf = 0; const t = now(), dt = Math.min(0.1, (t - last) / 1000); last = t; let more = false;
    if (me && to) {
      const age = Math.min((t - to.t) / 1000, 0.6), px = to.x + to.vx * age, py = to.y + to.vy * age, dx = px - me.x, dy = py - me.y, d = Math.hypot(dx, dy);
      if (d > 80) { me.x = px; me.y = py; } else if (d > 0.05) { const f = 1 - Math.exp(-dt * 5); me.x += dx * f; me.y += dy * f; more = true; }
      const v = Math.hypot(to.vx, to.vy); if (v > 1.6) { const want = compass(to.vx, to.vy).deg, turn = ((want - (me.deg ?? want) + 540) % 360) - 180; me.deg = ((me.deg ?? want) + turn * Math.min(1, dt * 7) + 360) % 360; if (Math.abs(turn) > 1) more = true; }
      me.sure = mode !== 'live' || t - seenAt < 2500;
    }
    if (me && t > free) { const f = 1 - Math.exp(-dt * 7), dx = me.x - P.view.x, dy = me.y - P.view.y; if (Math.hypot(dx, dy) * P.view.z > 0.3) { if (Math.hypot(dx, dy) * P.view.z > 1600) { P.view.x = me.x; P.view.y = me.y; } else { P.view.x += dx * f; P.view.y += dy * f; } more = true; } }
    if (free && t > free) { free = 0; back.hidden = true; }
    P.paint({ land: L, me, target, route: lines(), floor, showGot: set.showGot }); if (more || (free && me)) wake();
  }
  /* ---- moving the map by hand ---- */
  const fingers = new Map(); let moved = 0, downAt = 0;
  const lookAway = () => { if (me) { free = now() + (mode === 'live' ? 9000 : 1e9); back.hidden = false; } };
  const pt = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const zoomAt = (f, x, y) => { const [mx, my] = P.from(x, y); P.view.z = clamp(P.view.z * f, 0.06, 5); const [nx, ny] = P.from(x, y); if (!(me && now() > free)) { P.view.x += mx - nx; P.view.y += my - ny; } change({ zoom: P.view.z }); wake(); };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, pt(e)); if (fingers.size === 1) { moved = 0; downAt = now(); } });
  canvas.addEventListener('pointermove', (e) => {
    const old = fingers.get(e.pointerId); if (!old) return; const p = pt(e);
    if (fingers.size === 1) { moved += Math.hypot(p[0] - old[0], p[1] - old[1]); if (moved > 7) { lookAway(); P.view.x -= (p[0] - old[0]) / P.view.z; P.view.y -= (p[1] - old[1]) / P.view.z; wake(); } }
    else { moved = 99; const q = [...fingers].find(([i]) => i !== e.pointerId)[1], a = Math.hypot(old[0] - q[0], old[1] - q[1]), b = Math.hypot(p[0] - q[0], p[1] - q[1]); if (a > 8) zoomAt(b / a, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    fingers.set(e.pointerId, p);
  });
  const lift = (e) => { if (!fingers.delete(e.pointerId)) return; if (e.type === 'pointerup' && moved < 8 && now() - downAt < 600) tap(...pt(e)); };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0014), ...pt(e)); }, { passive: false });
  let tapped = { t: 0, x: 0, y: 0 };
  function tap(x, y) {
    if (!L) return; const [mx, my] = P.from(x, y), r = 30 / P.view.z; let best = null, far = r;
    for (const p of L.inside(mx - r, my - r, mx + r, my + r)) { if (L.has(p) && !set.showGot) continue; const d = Math.hypot(p.x - mx, p.y - my) + (L.kinds.get(p.k).way ? 3 / P.view.z : 0); if (d < far) { far = d; best = p; } }
    if (best) { pointSheet(best); return; }
    const t = now(); if (t - tapped.t < 350 && Math.hypot(x - tapped.x, y - tapped.y) < 40) { tapped.t = 0; lookAway(); const [a, b] = P.from(x, y); P.view.x += (a - P.view.x) / 2; P.view.y += (b - P.view.y) / 2; P.view.z = clamp(P.view.z * 2, 0.06, 5); change({ zoom: P.view.z }); wake(); } else tapped = { t, x, y }; // twice: closer
  }

  /* ---- what comes next ---- */
  const beep = { ctx: null }; const unlock = () => { try { beep.ctx ??= new (window.AudioContext ?? window.webkitAudioContext)(); beep.ctx.resume?.(); } catch { /* no sound then */ } };
  function ping() { const c = beep.ctx; if (!set.sound || !c) return; const t = c.currentTime; for (const [f, s] of [[740, 0], [988, 0.09]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + s); g.gain.linearRampToValueAtTime(0.16, t + s + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + s + 0.3); o.connect(g).connect(c.destination); o.start(t + s); o.stop(t + s + 0.32); } }
  const metres = (d) => Math.round(d / (L?.m.scale ?? 1));
  function choose() {
    if (!L || !me) { target = null; return; } const x = to?.x ?? me.x, y = to?.y ?? me.y;
    if (run) { // the route says what comes next; what was ticked off meanwhile falls out of it
      const gone = (q) => { const p = L.point(q.id); return !p || L.has(p) || skip.has(q.id); }; if (run.stops.some(gone)) { run = routes.next(run, { x, y, floor: floor?.id ?? 0 }, gone, { water: sea }); course = null; }
      else if (mode === 'live' && now() - stepAt > 2500) { stepAt = now(); run = routes.next(run, { x, y, floor: floor?.id ?? 0 }, null, { water: sea }); course = null; }
      if (run.stops.length) { target = L.point(run.stops[0].id); return; } if (target && !target.pinned) target = null; return;
    }
    if (target && (L.has(target) || skip.has(target.id) || !L.shown.includes(target.k))) target = null;
    if (target?.pinned) return; const n = L.nearest(x, y, floor?.id ?? 0, skip);
    if (!n) target = null; else if (!target || n.p !== target) { const old = target ? Math.hypot(target.x - x, target.y - y) : Infinity; if (n.d < old - 8) target = n.p; }
  }
  /* ---- a route through the things around ---- */
  const DOORS = [410, 521]; // ways into caves
  const within = (p, ms) => Promise.race([p.catch(() => null), new Promise((ok) => setTimeout(() => ok(null), ms))]);
  const ground = (water) => ({ teleports: WAYS.flatMap((k) => L.list(k)), floors: L.floors, doors: DOORS.flatMap((k) => L.list(k)), ...(water ? { water } : {}) });
  let sea; // where deep water is around here
  async function plan(minutes = set.minutes ?? 25) {
    if (!L || !me) return; const x = to?.x ?? me.x, y = to?.y ?? me.y, r = 2400, some = []; for (const p of L.inside(x - r, y - r, x + r, y + r)) if (!L.kinds.get(p.k).way && !L.has(p) && !skip.has(p.id) && p.sign < 2) some.push(p);
    const m = L.m, water = await within(waterAround(m, x, y, r), 3000); if (L.m !== m || !me) return; sea = water ?? undefined;
    if (some.length < 2) { toast('Too little around here for a route. Show more kinds of things.'); return; } if (target) target.pinned = false;
    run = routes.route(some, { x, y, floor: floor?.id ?? 0 }, { ...ground(water), budget: { minutes } }); course = null; run.all = run.stops.length; choose(); drawSign(); remember(); wake();
  }
  /** Starts a run that begins at a teleport. Without the live map he is taken to be there. */
  function begin(q) {
    const t = q.stops[0].path.find((p) => p.tele); if (mode === 'idle') mode = 'tap'; if (target) target.pinned = false; run = { ...q, all: q.stops.length }; course = null; if (mode === 'tap' && t) { me = { x: t.x, y: t.y, deg: null }; to = { x: t.x, y: t.y, vx: 0, vy: 0, t: now() }; free = 0; if (P.view.z < 0.7) P.view.z = 1.35; }
    end.hidden = way.hidden = false; choose(); drawSign(); title(); remember(); wake();
  }
  /** The route as lines: a new one starts at every teleport. */
  function lines() {
    if (!run?.stops.length || !me) return null;
    if (!course) { const out = []; let l = null; run.stops.forEach((s) => { for (const p of s.path) if (p.tele || !l) out.push(l = [p]); else l.push(p); if (!s.path.length) l?.push(s); }); course = { lines: out, stops: run.stops.map((s, i) => ({ x: s.x, y: s.y, n: (run.all ?? run.stops.length) - run.stops.length + i + 1 })) }; }
    if (mode === 'live' && run.stops[0].by === 'walk' && course.lines[0]?.length) course.lines[0][0] = me; return course;
  }
  const endRoute = () => { run = course = null; if (target) target.pinned = false; target = null; choose(); drawSign(); remember(); wake(); };
  const long = (s) => (s < 90 ? 'a minute' : `${Math.round(s / 60)} minutes`);
  /** A whole region, cut into runs of about 20 minutes. */
  async function regionSheet(a) {
    const kinds = shownKinds().filter((i) => L.kinds.get(i)?.once), some = kinds.flatMap((i) => L.list(i)).filter((p) => p.area === a.id && !L.has(p) && p.sign < 2); let s;
    s = sheet(a.name, el('p.soft', `${many(some.length, 'thing')} left. Working out the runs.`)); await new Promise((ok) => setTimeout(ok, 260));
    const xs = some.map((p) => p.x), ys = some.map((p) => p.y), lo = [Math.min(...xs), Math.min(...ys)], hi = [Math.max(...xs), Math.max(...ys)], water = await within(waterAround(L.m, (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 2 + 200), 4000), runs = routes.region(some, a.id, { ...ground(water), minutes: 20 });
    s.set(el('p.soft', runs.length > 1 ? `${many(some.length, 'thing')} left, in ${runs.length} runs of about 20 minutes. Every run starts at a teleport.` : `${many(some.length, 'thing')} left. It starts at a teleport.`), el('ol.stops', runs.map((q) => { const mid = q.stops[q.stops.length >> 1], at = L.place(mid.x, mid.y).name; return el('li', el('button.plain', { onclick: () => { s.close(); begin(q); } }, el('b', `${many(q.stops.length, 'thing')}, ${long(q.seconds)}`), el('small', `Around ${at === 'Teyvat' ? a.name : at}`))); })));
  }
  function regions() {
    const kinds = shownKinds().filter((i) => L.kinds.get(i)?.once), left = new Map(); for (const i of kinds) for (const p of L.list(i)) if (!L.has(p)) left.set(p.area, (left.get(p.area) ?? 0) + 1);
    const s = sheet('Clear a whole region', el('p.soft', left.size ? 'Pick one. It gets cut into runs of about 20 minutes, so nothing is forgotten.' : 'Nothing is left in any region. Switch on more kinds of things under "What to show".'), el('div.stack', L.areas.filter((a) => left.has(a.id)).map((a) => el('button.btn.wide.split', { onclick: () => { s.close(); regionSheet(a); } }, a.name, el('span.soft.num', `${count(left.get(a.id))} left`)))));
  }
  function routeSheet() {
    let s; const pick = (m) => el('button.btn', { 'aria-pressed': String((set.minutes ?? 25) === m), onclick: () => { change({ minutes: m }); s.close(); plan(m); } }, `${m} min`);
    s = sheet(run.stops.length ? `${many(run.stops.length, 'stop')}, about ${long(run.seconds)}` : 'This route is done', el('p.soft', 'How long do you want to run?'), el('div.choice', [10, 25, 45, 90].map(pick)), run.stops.length > 0 && el('ol.stops', run.stops.map((q, i) => el('li', el('button.plain', { onclick: () => { s.close(); lookAway(); P.view.x = q.x; P.view.y = q.y; wake(); } }, el('b', L.kinds.get(q.k)?.name ?? ''), el('small', routes.say(q, i ? null : { x: to?.x ?? me.x, y: to?.y ?? me.y })))))), el('button.btn.wide', { onclick: () => { s.close(); endRoute(); } }, 'No route, only the nearest'));
  }
  const go = (p) => {
    const far = me ? Math.hypot(p.x - (to?.x ?? me.x), p.y - (to?.y ?? me.y)) / L.m.scale : Infinity; skip.delete(p.id);
    if (far > (mode === 'live' ? 900 : 350)) { const [q] = routes.region([p], [p.x - 1, p.y - 1, p.x + 1, p.y + 1], ground(null)); if (q?.stops.length) { begin(q); return; } } // too far to walk: which teleport is best
    if (!me) { toast('Tap the teleport you are at first.'); return; }
    if (target) target.pinned = false; run = course = null; target = p; p.pinned = true; skip.delete(p.id); drawSign(); wake(); };
  function take(p) {
    L.take(p); if (target === p) { p.pinned = false; target = null; } if (run?.stops[0]?.id === p.id) { run = { ...routes.got(run, { water: sea }), all: run.all }; course = null; } if (mode === 'tap') { me = { x: p.x, y: p.y, deg: null }; to = { x: p.x, y: p.y, vx: 0, vy: 0, t: now() }; remember(); }
    choose(); drawSign(); wake(); toast(`Got it: ${L.kinds.get(p.k).name}`, { text: 'Undo', run: () => { L.take(p, false); choose(); drawSign(); wake(); } }, 4500);
  }
  /** Things he stood on for a moment are ticked off by themselves: either he opened it now, or it was gone already. */
  function walkedOver(dt) {
    if (!set.auto || !to || Math.hypot(to.vx, to.vy) > 4) return;
    const r = 7 * L.m.scale, on = new Set(); for (const p of L.inside(to.x - r, to.y - r, to.x + r, to.y + r)) { const k = L.kinds.get(p.k); if (k.way || !k.once || L.has(p) || p.sign > 1 || (p.floor || 0) !== (floor?.id ?? 0) || (p.sign === 1 && !p.floor) || Math.hypot(p.x - to.x, p.y - to.y) > r) continue; on.add(p.id); const t = (near.get(p.id) ?? 0) + dt; near.set(p.id, t); if (t > 2.6) { near.delete(p.id); take(p); return; } }
    for (const id of near.keys()) if (!on.has(id)) near.delete(id);
  }
  const arrow = (deg) => { const t = document.createElement('template'); t.innerHTML = `<svg class="dial" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22"/><path d="M24 9 36 36l-12-6-12 6z" transform="rotate(${Math.round(deg)} 24 24)"/></svg>`; return t.content.firstChild; };
  let signKey = '';
  function drawSign() {
    if (!L) return; let key, make;
    if (target && me) {
      const x = to?.x ?? me.x, y = to?.y ?? me.y, dx = target.x - x, dy = target.y - y, d = metres(Math.hypot(dx, dy)), c = compass(dx, dy), k = L.kinds.get(target.k), p = target, stop = run?.stops[0]?.id === p.id ? run.stops[0] : null, tele = stop?.by === 'teleport', where = [c.word, p.floor ? 'in a cave' : '', p.sign === 2 ? 'under water' : ''].filter(Boolean).join(', ');
      const words = stop ? routes.say(stop, mode === 'live' ? { x, y } : null).replace(tele ? /^$/ : /^[\d.]+ k?m /, '') : mode === 'tap' ? `${where} of here` : where;
      key = `t${p.id} ${d} ${Math.round(c.deg / 4)} ${words}`; make = () => { const s = el(`div.sign.${tele ? 'plainsign.teleport' : dx >= 0 ? 'east' : 'west'}`, tele ? el('div.dial', icon('jump')) : arrow(c.deg), el('button.grow.plain', { onclick: () => pointSheet(p) }, !tele && el('div.far.num', count(d), el('small', 'm')), el('div.what', k.name, el('small', words))), el('button.btn.go', { onclick: () => take(p) }, 'Got it')); return s; };
    } else if (run && me) { key = `done ${run.got.length}`; make = () => el('div.sign.plainsign', el('div.grow', el('div.what', 'Route done', el('small', `${count(run.got.length)} picked up${run.skipped.length ? `, ${count(run.skipped.length)} skipped` : ''}`))), el('button.btn.go', { onclick: () => plan() }, 'Next route'));
    } else if (mode !== 'idle') { key = `none ${mode} ${!!me}`; make = () => el('div.sign.plainsign', el('div.grow', el('div.what', me ? 'Nothing left around here' : 'Looking for you', el('small', me ? 'Show more kinds of things, or go somewhere else.' : 'Keep the small map in the picture.'))), me && el('button.btn', { onclick: () => layers() }, 'Show more')); }
    else { key = `idle ${!!only}`; make = startSign; }
    if (key !== signKey) { signKey = key; sign.replaceChildren(make()); }
  }
  function startSign() {
    if (source.canShare) return el('div.sign.plainsign', el('div.grow', el('div.what', 'Let the map follow you', el('small', 'Share the game window. Nothing is recorded or sent.'))), el('button.btn.go', { onclick: () => shareWindow() }, 'Share game'), el('div.signmore', el('button.link', { onclick: () => xboxHelp() }, 'Playing on Xbox?'), el('span.soft.small', 'Or tap the teleport you are at')));
    return el('div.sign.plainsign', el('div.grow', el('div.what', 'Which teleport are you at?', el('small', only ? 'Tap it on the map. Then it leads you there.' : 'Tap it on the map. Then it leads you from chest to chest.'))), el('button.round.dim', { onclick: () => useCamera(), 'aria-label': 'Use the camera instead' }, icon('camera')));
  }

  /* ---- one thing, up close ---- */
  function pointSheet(p) {
    const k = L.kinds.get(p.k), had = L.has(p), d = me ? metres(Math.hypot(p.x - (to?.x ?? me.x), p.y - (to?.y ?? me.y))) : null, note = el('div.note', el('p.soft', 'Looking up how to get it')); let s;
    const act = (text, run, cls = '') => el(`button.btn.wide${cls}`, { onclick: () => { s.close(); run(); } }, text);
    const more = k.way ? [act('I am here', () => startAt(p), '.go'), act('Go here', () => go(p))] : [had ? act('I don\'t have it', () => { L.take(p, false); choose(); drawSign(); wake(); }, '.go') : act('Got it', () => take(p), '.go'), !had && act('Go here', () => go(p)), !had && target === p && act('Skip for now', () => { skip.add(p.id); p.pinned = false; target = null; if (run?.stops[0]?.id === p.id) { run = { ...routes.skip(run, mode === 'tap', { water: sea }), all: run.all }; course = null; if (mode === 'tap') { me = { x: p.x, y: p.y, deg: null }; to = { x: p.x, y: p.y, vx: 0, vy: 0, t: now() }; } } choose(); drawSign(); remember(); wake(); })];
    s = sheet(k.name, el('p.soft', [L.place(p.x, p.y).name, d != null && `${count(d)} m away`, p.floor && 'in a cave', p.sign === 2 && 'under water'].filter(Boolean).join(', ')), el('div.stack', more), note);
    W.note(L.id, p.id).then((n) => { const t = (n.text ?? '').trim(); note.replaceChildren(...(t || n.img ? [t && el('p', t), n.img && el('img', { src: n.img, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onerror: (e) => e.target.remove() })].filter(Boolean) : [el('p.soft.small', 'The official map has no note for this one.')])); }).catch(() => note.replaceChildren(el('p.soft.small', 'No note right now.')));
  }

  /* ---- what is shown ---- */
  function again() { chip.hidden = !only; if (only) { chipText.textContent = `Only ${only.name}`; chip.setAttribute('aria-label', `Showing only ${only.name}. Show everything again`); } if (run) { run = course = null; } if (target) target.pinned = false; target = null; L?.show(shownKinds()); choose(); drawSign(); wake(); }
  /** Another part of the app wants to see something: ids of kinds, and what they are. */
  async function look(ids, name) {
    if (!L) return; if (L.id !== 2 && mode !== 'live') { stopLive(); await show(2); } // nearly everything is on the big map
    const some = ids.flatMap((i) => L.list(i)).filter((p) => !L.has(p)); if (!some.length) { toast('None of it is on this map.'); return; }
    only = { ids, name }; again(); if (me) return; // he is on the way: the next one leads him
    const { x, y } = P.view, d = (p) => Math.hypot(p.x - x, p.y - y), p = some.reduce((a, b) => (d(b) < d(a) ? b : a)); P.view.x = p.x; P.view.y = p.y; P.view.z = clamp(P.view.z, 0.45, 1.35); title(); wake();
  }
  function layers() {
    if (!L) return; let on = new Set(shownKinds()); const put = () => { only = null; chip.hidden = true; keep('map.show', [...on]); L.show([...on]); if (run) { run = course = null; if (target) target.pinned = false; target = null; plan(); } choose(); drawSign(); wake(); };
    const list = el('div.kinds'), row = (name, ids, img) => { const have = ids.filter((i) => L.kinds.has(i)), left = have.reduce((n, i) => n + L.list(i).filter((p) => !L.has(p)).length, 0); return have.length ? toggle([img && el('img', { src: img, alt: '', referrerPolicy: 'no-referrer', onerror: (e) => e.target.remove() }), name], have.some((i) => on.has(i)), (v) => { for (const i of have) if (v) on.add(i); else on.delete(i); put(); }, `${count(left)} ${left === 1 ? 'place' : 'places'}`) : null; };
    const draw = (q) => {
      const w = q.trim().toLowerCase(); if (!w) { const quick = QUICK.flatMap(([, ids]) => ids), extra = [...on].filter((i) => !quick.includes(i) && L.kinds.has(i)); list.replaceChildren(...QUICK.map(([n, ids]) => row(n, ids, L.kinds.get(ids.find((i) => L.kinds.has(i)))?.icon)).filter(Boolean), ...extra.map((i) => row(L.kinds.get(i).name, [i], L.kinds.get(i).icon))); return; }
      const hits = [...L.kinds.values()].filter((k) => k.count && k.name.toLowerCase().includes(w)).slice(0, 40); list.replaceChildren(...(hits.length ? hits.map((k) => row(k.name, [k.id], k.icon)) : [el('p.soft', 'Nothing with that name on this map.')]));
    };
    draw(''); const find = el('input', { type: 'search', placeholder: 'Find a flower, ore, enemy, book', 'aria-label': 'Find something on the map', oninput: () => draw(find.value) });
    const s = sheet('What to show', el('label.search', icon('search'), find), list, el('h3', 'While you play'), toggle('Tick off what I walk over', set.auto, (v) => change({ auto: v }), 'Stand on a chest for three seconds'), toggle('Sound when something is close', set.sound, (v) => { change({ sound: v }); mute(); }), toggle('Show what I already have', !!set.showGot, (v) => { change({ showGot: v }); wake(); }), L.areas.length > 1 && el('div.stack', el('button.btn.wide', { onclick: () => { s.close(); regions(); } }, 'Clear a whole region'), el('button.btn.wide', { onclick: () => { s.close(); finished(); } }, 'I have finished a region')), mode !== 'live' && W.maps.length > 1 && el('button.btn.wide.split', { onclick: () => { s.close(); others(); } }, 'Another map', el('span.soft', L.m.name)));
  }
  /** The places that have a map of their own. The live map finds them by itself. */
  function others() {
    const s = sheet('Another map', el('div.stack', W.maps.map((m) => el('button.btn.wide', { 'aria-pressed': String(m.id === L.id), onclick: async () => { s.close(); if (m.id === L.id) return; if (mode !== 'idle') stopLive(); try { await show(m.id); } catch { toast('That map does not load right now.'); return; } const w = WAYS.flatMap((i) => L.list(i)), p = w[w.length >> 1] ?? { x: 0, y: 0 }; P.view.x = p.x; P.view.y = p.y; keep('map.last', { id: m.id, x: Math.round(p.x), y: Math.round(p.y), floor: 0 }); drawSign(); title(); wake(); } }, m.name))));
  }
  function finished() {
    const kinds = shownKinds().filter((i) => L.kinds.get(i)?.once), per = new Map(); for (const i of kinds) for (const p of L.list(i)) if (!L.has(p)) { const l = per.get(p.area) ?? []; l.push(p); per.set(p.area, l); }
    const s = sheet('Finished regions', el('p.soft', per.size ? 'Everything you show on the map in that region counts as done. You can undo it.' : 'Everything you show on the map is ticked off already.'), el('div.stack', L.areas.filter((a) => per.has(a.id)).map((a) => el('button.btn.wide.split', { onclick: () => { const ps = per.get(a.id); L.take(ps); s.close(); choose(); drawSign(); wake(); toast(`${a.name}: ${count(ps.length)} ticked off`, { text: 'Undo', run: () => { L.take(ps, false); choose(); drawSign(); wake(); } }); } }, a.name, el('span.soft.num', count(per.get(a.id).length))))));
  }

  /* ---- where he is ---- */
  async function show(id) { if (L?.id === id) return L; const l = await W.open(id); L = l; L.show(shownKinds()); P.view.m = l.m; T?.floors(id, l.floors.map((f) => ({ ...f, box: f.box.map((v, i) => v + l.m.origin[i % 2]) }))); target = null; floor = null; return l; }
  const AWAY = 6 * 3600000; // a route is kept that long
  function remember() { if (mode === 'tap' && run && me) keep('map.run', { id: L.id, at: Date.now(), me: { x: me.x, y: me.y }, run }); else if (mode !== 'live') keep('map.run', null); if (me && L) keep('map.last', { id: L.id, x: Math.round(to?.x ?? me.x), y: Math.round(to?.y ?? me.y), floor: floor?.id ?? 0 }); }
  const title = (more) => { if (!L) return; const c = me && now() > free ? [to?.x ?? me.x, to?.y ?? me.y] : [P.view.x, P.view.y], p = L.place(...c); hereName.textContent = p.name; hereMore.textContent = more ?? (floor?.name || (p.region === p.name ? 'Teyvat' : p.region)); };
  function startAt(p) { unlock(); if (mode === 'idle') mode = 'tap'; me = { x: p.x, y: p.y, deg: null }; to = { x: p.x, y: p.y, vx: 0, vy: 0, t: now() }; free = 0; back.hidden = true; if (P.view.z < 0.7) P.view.z = 1.35; if (target) target.pinned = false; target = null; end.hidden = way.hidden = false; if (run?.stops.length && mode === 'tap' && run.stops.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 700 * L.m.scale)) { run = { ...routes.elsewhere(run, { x: p.x, y: p.y, k: p.k, floor: p.floor }, { water: sea }), all: run.all }; course = null; } else if (mode === 'tap') { run = course = null; plan(); } choose(); drawSign(); title(); remember(); wake(); }

  async function seen(r, pose, ms) {
    looked = now(); if (mode !== 'live') return;
    if (r.state === 'found' && r.map != null) {
      was = { W: video.videoWidth, H: video.videoHeight, pose }; const fresh = now() - seenAt > 6000, dt = Math.min(0.6, (now() - seenAt) / 1000); seenAt = now(); arrowAt = 0; auto = null; if (aimBox?.open) { aimBox.found(); const a = aimBox; aimBox = null; setTimeout(() => a.close(), 420); }
      if (L.id !== r.map) await show(r.map).catch(() => {}); if (L.id !== r.map) return; const { origin } = L.m; let x = r.x - origin[0], y = r.y - origin[1], vx = r.vx, vy = r.vy;
      if (to && Math.hypot(vx, vy) < 1.2 && Math.hypot(x - to.x, y - to.y) < 1.8) { x = to.x; y = to.y; vx = vy = 0; }
      const f = r.floor ? L.floors.find((q) => q.id === r.floor) ?? null : null; if (f !== floor) { floor = f; target = target?.pinned ? target : null; }
      to = { x, y, vx, vy, t: now() }; if (!me || fresh) me = { x, y, deg: null }; walkedOver(dt); choose();
      if (target && !pinged.has(target.id) && metres(Math.hypot(target.x - x, target.y - y)) < 38) { pinged.add(target.id); ping(); }
      drawSign(); title(); wake(); lensBox.classList.remove('wait'); if (now() - lastKeep > 8000) { lastKeep = now(); remember(); keep(`pose.${kind}`, { W: video.videoWidth, H: video.videoHeight, pose }); }
    } else {
      const gone = now() - seenAt; if (gone > 2500) { lensBox.classList.add('wait'); arrowAt = r.none || r.state === 'wait' ? 0 : arrowAt || now(); if (me) { title(kind === 'share' && arrowAt && now() - arrowAt > 6000 ? 'This place is not on the map' : gone > 15000 ? 'Can\'t see the small map' : 'Small map is hidden'); wake(); } }
      if (auto === 'try' && r.state === 'look' && !r.near && (r.none || r.tries >= patience + ((r.lead ?? 0) > 0.045 ? 1 : 0))) nextGuess();
      if (kind === 'share' && !auto && !aimBox?.open && r.state === 'look') { const wait = r.none ? 1800 : 20000; if (gone > wait && now() - scanAt > wait) scan(); } // a menu is open, or the window was moved
      if (aimBox?.open) aimBox.say(r.state === 'wait' ? loadText : aimBox.radius < 20 ? 'Too small in the picture. Zoom in, or make it bigger.' : r.near ? 'Nearly there' : now() - aimSince > 15000 ? 'Not found yet. The small map must fill the circle, with north at its top.' : 'Looking for this place');
    }
    if (now() - lensAt > 900 && pose && video.videoWidth && !document.hidden) { lensAt = now(); const S = Math.sqrt(Math.abs(pose.S[0] * pose.S[3] - pose.S[1] * pose.S[2])); try { lens.getContext('2d').drawImage(video, pose.x - S, pose.y - S, 2 * S, 2 * S, 0, 0, 136, 136); } catch { /* not ready */ } }
  }
  let lensAt = 0, loadText = 'Getting the map', aimSince = 0;
  function reader() {
    if (T) return T; const lastId = kept('map.last')?.id ?? 2;
    T = tracker({
      seen, loading: (d) => { loadText = d.part ? `Preparing the map, ${Math.round(100 * d.part)} %` : d.got > 1e5 ? `Getting the map, ${(d.got / 1e6).toFixed(1)} MB` : 'Getting the map'; if (mode === 'live' && !me) { hereMore.textContent = loadText; aimBox?.say(loadText); } },
      map: (id) => { W.open(id).then((l) => T.floors(id, l.floors.map((f) => ({ ...f, box: f.box.map((v, i) => v + l.m.origin[i % 2]) })))).catch(() => {}); if (id === (kept('map.last')?.id ?? 2)) hint(); }, trouble: () => { loadText = 'The map does not load. Checking again.'; if (!me) hereMore.textContent = loadText; },
      spots: found, ended: () => stopLive(), broken: () => { toast('This browser can\'t read the picture. Use Chrome, Edge or Safari from 2023 or newer.'); stopLive(); },
    });
    const all = [...W.maps].sort((a, b) => (b.id === lastId) - (a.id === lastId) || (b.id === 2) - (a.id === 2)); T.start(all); return T;
  }
  /** He probably goes on where he was the last time. */
  const hint = () => { const l = kept('map.last'), m = l && W.maps.find((q) => q.id === l.id); if (m && !me) T.guess({ id: l.id, x: l.x + m.origin[0], y: l.y + m.origin[1], units: 348 * (m.scale ?? 1), floor: l.floor || null }); };
  /* ---- where the small map sits in the shared picture: found by itself, by the bright arrow in its middle ---- */
  let arrowAt = 0, guesses = [], patience = 2, scans = 0, scanAt = 0, size = '', was = null, home = null; // was: the circle where the small map was a moment ago. home: a circle that surely is the small map, but he wasn't found with it yet
  const old = () => { const k = kept(`pose.${kind}`); return k && k.pose && k.W === video.videoWidth && k.H === video.videoHeight ? k.pose : null; };
  function scan() { auto = 'scan'; scanAt = now(); scans++; T.scan(); }
  function found(list, w, h) {
    if (auto !== 'scan') return; const p = was?.W === w && was.H === h ? was.pose : scans === 1 ? old() : null, sure = list.filter((q) => q.sure); home = sure[0] ?? null;
    const all = (sure.length && scans % 2 ? sure : list).map((q) => ({ ring: [q.x, q.y, q.r, true], wait: q.sure ? 6 : 2 })); if (scans % 3 === 1 && w && !sure.length) all.push(...source.guesses(w, h).map((ring) => ({ ring, wait: 2 })));
    size = `${w} ${h}`; guesses = p ? [{ pose: p, wait: 6 }, ...all.flatMap((g) => [g, { pose: p, wait: 6 }])] : all; auto = 'try'; nextGuess(); // where it was gets a look again and again, because menus close
  }
  const backTo = (p) => { T.pose = { ...p, rough: true, exact: true }; };
  function nextGuess() {
    const g = guesses.shift(); if (g) { patience = g.wait; if (g.pose) backTo(g.pose); else T.ring(...g.ring); return; }
    auto = null; if (was) backTo(was.pose); else if (home) T.ring(home.x, home.y, home.r, true);
    if (!me) { hereMore.textContent = home ? 'This place is not on the map' : 'Open the game, so the small map shows'; if (scans === 3 && !home) toast('Is the small map on the shared picture?', { text: 'Show it', run: () => openAim() }, 12000); }
    clearTimeout(rescan); rescan = setTimeout(() => { if (mode === 'live' && kind === 'share' && !auto && !aimBox?.open && now() - seenAt > 2500 && now() - looked > 1500) scan(); }, 1800); // only when there is no circle at all to look at
  }
  let rescan = 0;

  function live(tr, k) {
    unlock(); mode = 'live'; kind = k; track = tr; me = to = target = run = course = null; free = 0; back.hidden = true; way.hidden = false; seenAt = now() - 3000; lensBox.hidden = end.hidden = false; pop.hidden = !canFloat || source.phone || !!pip; tr.addEventListener('ended', () => track === tr && stopLive()); reader(); awake(true); hereName.textContent = 'Looking for you'; hereMore.textContent = loadText; signKey = ''; drawSign();
  }
  async function shareWindow() {
    const had = !!T; reader(); /* the map gets ready while he picks the window */ const r = await source.share(video); if (r.why) { if (!had) { T?.end(); T = null; } if (r.why !== 'denied') toast('This browser can\'t share a window. Chrome or Edge on a PC can.'); return; }
    live(r.track, 'share'); scans = 0; was = home = null; if (!T.stream(r.track)) T.watch(video); setTimeout(() => track === r.track && scan(), 500); if (canFloat) toast('Want the map on top of the game?', { text: 'Float it', run: () => floatOut() }, 12000);
  }
  async function useCamera(lens = null) {
    const r = await source.camera(video, lens); if (r.why) { toast(r.why === 'denied' ? 'The camera is off for this app. Turn it on in the settings of your phone.' : 'No camera found.'); return; }
    lenses = r.lenses; lensId = r.id; live(r.track, 'camera'); T.watch(video); openAim();
  }
  function openAim() {
    if (mode !== 'live' || aimBox?.open) return; aimSince = now(); auto = null;
    aimBox = aim(box, { video, keep: store, title: 'Put the small map in the circle', onring: (x, y, r) => { aimSince = now(); T.ring(x, y, r); }, onhold: (v) => { T.hold = v; }, onclose: () => { aimBox = null; if (!me) stopLive(); }, lens: kind === 'camera' && lenses.length > 1 ? async () => { const i = lenses.findIndex((q) => q.id === lensId), n = lenses[(i + 1) % lenses.length]; const r = await source.camera(video, n.id); if (!r.why) { track = r.track; lensId = r.id; T.watch(video); aimBox?.fit(); } } : null });
    aimBox.say(T.have.size ? 'Move and zoom the picture' : loadText); const go = () => aimBox?.fit(old() ?? (me ? T.pose : null)); if (video.videoWidth) go(); else video.addEventListener('loadedmetadata', go, { once: true });
  }
  function stopLive() { if (mode === 'live') { source.stop(video); T?.stop(); T?.end(); T = null; } track = null; auto = null; aimBox?.close(); aimBox = null; mode = 'idle'; remember(); me = to = target = floor = run = course = null; lensBox.hidden = pop.hidden = back.hidden = end.hidden = way.hidden = true; awake(false); signKey = ''; drawSign(); title(); wake(); }
  function xboxHelp() { sheet('Map for your Xbox, without a camera', el('ol.steps', el('li', 'On the Xbox: press the Xbox button, open Parties & chats, choose Discord and join a voice channel of your own server. Then choose Stream your game. The first time it asks you to link your Discord account.'), el('li', 'On this PC or laptop: open discord.com in another tab, join the same channel with your account and open the stream as big as possible.'), el('li', 'Come back here, press Share game and pick the Discord tab.'), el('li', 'The map finds you by itself after a few seconds.')), el('p.soft', 'You keep playing on the TV. Free Discord streams are sharp enough.'), el('button.btn.go.wide', { onclick: (e) => { e.target.closest('dialog').querySelector('header button').click(); shareWindow(); } }, 'Share the Discord tab')); }
  async function floatOut() { if (pip) { pip.close(); return; } pip = await float(box, () => { pip = null; pop.hidden = mode !== 'live'; app.home?.(); P.size(); wake(); }).catch(() => null); if (pip) { hush(); pop.hidden = true; raf = 0; P.size(); wake(); app.away?.('The map floats on top of the game now.', () => pip?.close(), 'If the game covers it, open the game\'s Settings, Graphics, Display Mode and choose Windowed or Borderless Window.'); } else toast('This browser can\'t float a window. Chrome or Edge on a PC can.'); }
  let lock = null; async function awake(on) { try { if (on) lock = await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch { /* the screen may go dark then */ } }
  document.addEventListener('visibilitychange', async () => { if (document.hidden || mode !== 'live') return; awake(true); if (kind === 'camera' && source.stuck(video, track)) { const r = await source.camera(video, lensId); if (!r.why) { track = r.track; T.watch(video); } } });

  /* ---- start ---- */
  P.view.z = set.zoom; const at = kept('map.last') ?? FIRST; P.view.x = at.x; P.view.y = at.y;
  for (let again = 0; ; again++) try { W ??= await world(); await show(W.maps.some((m) => m.id === at.id) ? at.id : 2); break; } catch (e) { hereName.textContent = 'No map'; hereMore.textContent = 'Trying again'; sign.replaceChildren(el('div.sign.plainsign', el('div.grow', el('div.what', 'The official map does not answer', el('small', String(e?.message ?? e)))))); await new Promise((ok) => setTimeout(ok, Math.min(20000, 2500 * (again + 1)))); }
  const last0 = kept('map.run'); if (last0?.run?.stops?.length && last0.id === L.id && Date.now() - last0.at < AWAY) { // he was in the middle of a route
    mode = 'tap'; run = last0.run; me = { ...last0.me, deg: null }; to = { ...last0.me, vx: 0, vy: 0, t: now() }; end.hidden = way.hidden = false; choose(); waterAround(L.m, me.x, me.y, 2400).then((f) => { sea = f; }, () => {});
  }
  P.size(); title(); drawSign(); wake(); setInterval(() => { if (mode !== 'live' && !document.hidden) title(); }, 1500);
  return {
    show() { P.size(); wake(); }, hide() {},
    look,
    get debug() { return { mode, me, to, target, floor, L, P, T, looked }; },
  };
}

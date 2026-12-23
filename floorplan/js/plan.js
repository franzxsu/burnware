// The plan on the screen: moving around in it, picking things, dragging them, and the panel at the bottom for what is picked.
import { DARK, LIGHT, fit, paint, piece, size, surface, toPlan, toScreen, turner, units } from './draw.js';
import { add, area, dist, inside, mulp, rot, simple, sub, toWall } from './math.js';
import { WALL, back, beside, bounds, corners, flat, freeAt, hold, makeRoom, moveRoom, newId, outline, reshape, resize, roof, roomAt, settleHoles, snap, snapRoom, span, swing, thingsIn, total, trouble, walls } from './shape.js';
import { headset } from './headset.js';
import { finish } from './solve.js';
import { planOf, savePlans } from './store.js';
import { GROUPS, KINDS, nameOf } from './things.js';
import { $, act, close, html, icon, open, put, say } from './ui.js';

export const E = { plan: null, view: null, pick: null, past: [], on: false };
const app = $('#app'), dark = matchMedia('(prefers-color-scheme: dark)'); let canvas, ctx, due = 0, foot, hooks = {};
export const colors = () => (dark.matches ? DARK : LIGHT);
dark.addEventListener('change', () => E.on && draw());

// ---------- opening, saving, undo ----------
export function openPlan(id, more = {}) {
  const p = planOf(id); if (!p) return false; Object.assign(E, { plan: p, pick: null, past: E.plan === p ? E.past : [], on: true }); Object.assign(hooks, more);
  put(app, html`<div class="edit" data-key="edit${id}"><header class="bar"><button data-do="home" class="ib" aria-label="All plans">${icon.back}</button><button data-do="name" class="name"></button><button data-do="undo" class="ib" aria-label="Undo">${icon.undo}</button><button data-do="share" class="ib" aria-label="Share">${icon.out}</button></header>
    <label class="list"><span>Pick</span><select></select></label><div class="field" data-own><canvas id="plan" tabindex="0" role="application" aria-label="The floor plan. Pick something with the list before it, then move it with the arrow keys."></canvas></div><button data-do="3d" class="three" aria-label="See it in 3D">3D</button><footer class="foot"></footer></div>`);
  canvas = $('#plan'); ctx = canvas.getContext('2d'); foot = $('.foot', app); events(canvas); new ResizeObserver(() => { if (E.on && canvas.isConnected) layout(); }).observe(canvas.parentNode); E.view = null; panel(); layout(); document.fonts.load('800 16px "Wix Madefor Display"').then(draw); return true;
}
export function leave() { E.on = false; E.plan = null; }
const snapshot = () => JSON.stringify({ rooms: E.plan.rooms, things: E.plan.things, name: E.plan.name });
/** Remembers how it is now, so the next change can be taken back. */
export function mark() { const s = snapshot(); if (E.past.at(-1) !== s) E.past.push(s); if (E.past.length > 80) E.past.shift(); }
export function done(redraw = true) { E.plan.at = Date.now(); if (!savePlans()) say('Your browser won’t let this be saved. Share the plan as a link so you don’t lose it.', { ms: 7000 }); if (redraw) { panel(); draw(); } }
act('undo', () => { let s = E.past.pop(); if (s === snapshot()) s = E.past.pop(); if (!s) { say('Nothing to undo.'); return; } Object.assign(E.plan, JSON.parse(s)); if (E.pick && !find(E.pick)) E.pick = null; done(); });
function find(p) { const r = p && E.plan.rooms.find((o) => o.id === p.id); return !p ? null : p.type === 'thing' ? E.plan.things.find((o) => o.id === p.id) : p.type === 'hole' ? E.plan.rooms.flatMap((o) => o.holes.map((h) => ({ r: o, h }))).find((q) => q.h.id === p.id) : p.type === 'wall' ? r && r.pts[p.i] && r : r; }

// ---------- the view ----------
function layout() {
  const b = canvas.parentNode.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); if (!b.width) return; canvas.width = Math.round(b.width * d); canvas.height = Math.round(b.height * d); ctx.setTransform(d, 0, 0, d, 0, 0);
  if (!E.view) show(); else { E.view.x += (b.width - E.view.w) / 2; Object.assign(E.view, { w: b.width, h: b.height }); draw(true); }
}
const wide = matchMedia('(min-width: 860px)');
/** The part of the drawing that the panel doesn't cover: the panel is at the bottom on a phone and at the left on a big screen. */
const free = () => { const b = canvas.parentNode.getBoundingClientRect(), x = wide.matches ? 376 : 0; return { x, w: b.width - x, h: b.height - (wide.matches ? 0 : foot.offsetHeight) }; };
/** Fits the whole plan into the part of the screen that is free. */
export function show() { const b = canvas.parentNode.getBoundingClientRect(), f = free(), v = fit(E.plan, f.w, f.h, 54); E.view = { ...v, x: v.x + f.x, w: b.width, h: b.height }; draw(true); }
export function draw(now) { if (now === true) { cancelAnimationFrame(due); due = 0; render(); } else due ||= requestAnimationFrame(() => { due = 0; render(); }); }
function render() { if (!E.on || !E.view) return; const C = colors(); ctx.fillStyle = C.paper; ctx.fillRect(0, 0, E.view.w, E.view.h); paint(ctx, E.plan, E.view, { colors: C, pick: E.pick, handles: true }); $('.three', app).hidden = !E.plan.rooms.length; }
/** Moves the view just enough to see these points above the panel. When they need more room than there is, their top stays in view. */
function reveal(pts, pad = 34) {
  const v = E.view, f = free(), q = pts.map((p) => toScreen(v, p)), side = (k, from, room) => { const a = Math.min(...q.map((p) => p[k])) - pad - from, b = Math.max(...q.map((p) => p[k])) + pad - from; return b - a > room ? (a > 0 ? -a : b < room ? room - b : 0) : a < 0 ? -a : Math.min(0, room - b); };
  v.x += side(0, f.x, f.w); v.y += side(1, 0, f.h);
}

// ---------- what is under the finger ----------
function hit(q) {
  const v = E.view, p = toPlan(v, q), near = (px) => px / v.s, P = E.plan;
  if (E.pick?.type === 'thing') { const t = find(E.pick); if (t && dist(q, toScreen(v, turner(t, v))) < 26) return { type: 'turn', id: t.id }; }
  if (E.pick?.type === 'corners') { const r = find(E.pick), pts = outline(r); let i = pts.findIndex((a) => dist(q, toScreen(v, a)) < 24); if (i >= 0) return { type: 'corner', id: r.id, i }; i = pts.findIndex((a, k) => { const b = pts[(k + 1) % pts.length]; return dist(a, b) * v.s > 74 && dist(q, toScreen(v, mulp(add(a, b), 0.5))) < 20; }); if (i >= 0) return { type: 'newcorner', id: r.id, i }; }
  // right under the finger wins, otherwise whatever is nearest: a wall behind a wardrobe can still be tapped
  const found = [], see = (d, pick) => { if (d < 13) found.push({ d, pick }); }, solid = [...P.things].reverse(), half = Math.max(4, WALL * v.s) / 2, px = (a, b, out) => { const o = mulp(out, half / v.s); return Math.max(0, toWall(p, add(a, o), add(b, o)).d * v.s - half); };
  for (const t of solid) if (!flat(t)) see(Math.min(...corners(t).map((c) => (inside(p, c) ? 0 : Math.min(...c.map((a, i) => toWall(p, a, c[(i + 1) % c.length]).d)) * v.s))) - (E.pick?.id === t.id ? 1 : 0), { type: 'thing', id: t.id });
  for (const r of P.rooms) { for (const h of r.holes) { const s = span(r, h); if (!s) continue; see(px(s.a, s.b, s.out) - 0.5, { type: 'hole', id: h.id }); const w = swing(r, h); if (w) see(Math.min(...w.slice(1).map((a, i, l) => toWall(p, a, l[i + 1] ?? w[0]).d)) * v.s + 3, { type: 'hole', id: h.id }); } for (const w of walls(r)) see(px(w.a, w.b, w.out), { type: 'wall', id: r.id, i: w.i }); }
  if (found.length) return found.reduce((a, b) => (b.d < a.d ? b : a)).pick;
  const t = solid.find((o) => flat(o) && corners(o).some((c) => inside(p, c))); if (t) return { type: 'thing', id: t.id }; const r = roomAt(P, p); return r ? { type: 'room', id: r.id } : null;
}
export function choose(pick, keepPanel) { E.pick = pick; if (!keepPanel) panel(); if (pick) { const t = find(pick), s = pick.type === 'hole' ? span(t.r, t.h) : pick.type === 'wall' ? walls(t)[pick.i] : null; if (s) reveal([s.a, s.b]); else reveal(pick.type === 'thing' ? corners(t).flat() : outline(t), pick.type === 'thing' ? 34 : 46); } draw(); }

// ---------- fingers, mouse and keys ----------
function events(el) {
  const at = (e) => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }, down = new Map(); let g = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return; el.setPointerCapture(e.pointerId); down.set(e.pointerId, at(e));
    if (down.size === 2) { if (g?.live) finishDrag(); const [a, b] = [...down.values()]; g = { two: true, d: dist(a, b), m: mulp(add(a, b), 0.5), v: { ...E.view } }; return; }
    if (down.size > 2) return; const q = at(e), h = hit(q), mine = h && E.pick && (h.id === E.pick.id || ['turn', 'corner', 'newcorner'].includes(h.type));
    g = { q, h, v: { ...E.view }, hold: h && (['turn', 'corner', 'newcorner'].includes(h.type) || (mine && ['thing', 'hole'].includes(h.type)) || (mine && h.type === 'room' && E.pick.type === 'room' && E.plan.rooms.length > 1) || (e.pointerType === 'mouse' && ['thing', 'hole'].includes(h.type))) };
  });
  el.addEventListener('pointermove', (e) => {
    if (!down.has(e.pointerId)) { if (e.pointerType === 'mouse') { const h = hit(at(e)); el.style.cursor = !h ? 'grab' : h.type === 'thing' || h.type === 'turn' || h.type.endsWith('corner') || h.type === 'hole' ? 'move' : 'pointer'; } return; }
    down.set(e.pointerId, at(e)); if (!g) return;
    if (g.two) { if (down.size < 2) return; const [a, b] = [...down.values()], k = Math.min(600 / g.v.s, Math.max(8 / g.v.s, dist(a, b) / Math.max(20, g.d))), m = mulp(add(a, b), 0.5); Object.assign(E.view, { s: g.v.s * k, x: m[0] - (g.m[0] - g.v.x) * k, y: m[1] - (g.m[1] - g.v.y) * k }); draw(); return; }
    const q = at(e); if (!g.moved && dist(q, g.q) < (e.pointerType === 'mouse' ? 3 : 7)) return;
    if (!g.moved) { g.moved = true; if (g.hold) startDrag(g); }
    if (g.live) { drag(g, q); draw(); } else { E.view.x = g.v.x + q[0] - g.q[0]; E.view.y = g.v.y + q[1] - g.q[1]; draw(); }
  });
  const finishDrag = () => { if (g?.live) { done(); } };
  const up = (e) => { const was = down.delete(e.pointerId); if (!was || !g) return; if (g.two) { if (!down.size) g = null; return; } if (g.live) finishDrag(); else if (!g.moved && e.type === 'pointerup') tap(g.h); g = null; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { e.preventDefault(); const q = at(e); if (!e.ctrlKey && Math.abs(e.deltaX) > 0 && Math.abs(e.deltaY) < 40) { E.view.x -= e.deltaX; E.view.y -= e.deltaY; } else { const k = Math.min(600 / E.view.s, Math.max(8 / E.view.s, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)))); Object.assign(E.view, { s: E.view.s * k, x: q[0] - (q[0] - E.view.x) * k, y: q[1] - (q[1] - E.view.y) * k }); } draw(); }, { passive: false });
}
function tap(h) {
  if (E.pick?.type === 'corners') { if (h?.type === 'corner') { const r = find(E.pick); if (r.pts.length <= 3) say('A room needs at least three corners.'); else if (!simple(r.pts.filter((_, j) => j !== h.i))) say('Without this corner two walls would cross.'); else { mark(); removeCorner(r, h.i); done(); } } else if (h?.type === 'newcorner') { mark(); const r = find(E.pick), a = r.pts[h.i], b = r.pts[(h.i + 1) % r.pts.length]; insertCorner(r, h.i, mulp(add(a, b), 0.5)); done(); } else if (!h || h.id !== E.pick.id) choose(null); return; }
  if (!h || h.type === 'turn') { if (!h) choose(null); return; } if (E.pick && h.id === E.pick.id && h.i === E.pick.i && h.type === 'room') { choose(null); return; } choose(h.type === 'wall' || h.type === 'thing' || h.type === 'hole' || h.type === 'room' ? h : null);
}
const loose = (r) => { delete r.raw; delete r.off; delete r.real; };
function insertCorner(r, i, p) { loose(r); r.pts.splice(i + 1, 0, p); for (const h of r.holes) { if (h.wall > i) h.wall++; else if (h.wall === i) { const l = dist(r.pts[i], p); if (h.at + h.w / 2 > l) { h.wall++; h.at -= l; } } } settleHoles(r); }
function removeCorner(r, i) { const n = r.pts.length, w = (i + n - 1) % n; loose(r); const l = dist(r.pts[w], r.pts[i]); for (const h of r.holes) if (h.wall === i) { h.wall = w; h.at += l; } r.pts.splice(i, 1); for (const h of r.holes) if (h.wall > i || h.wall >= r.pts.length) h.wall = Math.max(0, h.wall - 1); settleHoles(r); }
function startDrag(g) {
  mark(); g.live = true; const p = toPlan(E.view, g.q), h = g.h;
  if (h.type === 'newcorner') { const r = find(E.pick); insertCorner(r, h.i, back(r, p)); g.h = { type: 'corner', id: r.id, i: h.i + 1 }; return; }
  if (E.pick?.id !== h.id && h.type !== 'corner') choose({ type: h.type, id: h.id });
  if (h.type === 'thing') { const t = find(h); delete t.real; g.off = [t.x - p[0], t.y - p[1]]; g.inroom = null; } else if (h.type === 'hole') { const { r, h: o } = find(h), s = span(r, o); g.off = (p[0] - s.wall.a[0]) * s.dir[0] + (p[1] - s.wall.a[1]) * s.dir[1] - s.at; } else if (h.type === 'room') { const r = find(h); g.off = [r.x - p[0], r.y - p[1]]; g.things = thingsIn(E.plan, r); }
}
function drag(g, q) {
  const p = toPlan(E.view, q), h = g.h, tol = 13 / E.view.s;
  if (h.type === 'thing') { const t = find(h); t.x = p[0] + g.off[0]; t.y = p[1] + g.off[1]; const m = snap(E.plan, t, tol); t.x += m[0]; t.y += m[1]; verdict(); }
  else if (h.type === 'turn') { const t = find(E.pick); delete t.real; const k = 17 / E.view.s; let a = Math.atan2(p[1] - t.y, p[0] - t.x) - Math.atan2(-t.d / 2 - k, t.w / 2 + k); const step = Math.PI / 12, r = roomAt(E.plan, [t.x, t.y]), stops = [Math.round(a / step) * step, ...(r ? walls(r).map((w) => { const x = Math.atan2(w.dir[1], w.dir[0]), q = Math.PI / 2; return x + Math.round((a - x) / q) * q; }) : [])], near = stops.reduce((x, y) => (Math.abs(y - a) < Math.abs(x - a) ? y : x)); if (Math.abs(a - near) < 0.06) a = near; t.turn = a; verdict(); }
  else if (h.type === 'hole') { const f = find(h); let best = null; for (const r of E.plan.rooms) for (const w of walls(r)) { const d = toWall(p, w.a, w.b).d; if (w.len > 0.3 && (!best || d < best.d - (r === best.r ? 0 : 0.03))) best = { d, r, w }; } if (!best) return; const o = f.h; if (best.r !== f.r) { f.r.holes.splice(f.r.holes.indexOf(o), 1); best.r.holes.push(o); } const moved = o.wall !== best.w.i || best.r !== f.r; o.wall = best.w.i; if (moved) { g.off = o.w / 2; } o.w = Math.min(o.w, best.w.len); const x = (p[0] - best.w.a[0]) * best.w.dir[0] + (p[1] - best.w.a[1]) * best.w.dir[1] - g.off, free = freeAt(best.r, o, Math.round(x * 100) / 100); if (free != null) o.at = free; }
  else if (h.type === 'room') { const r = find(h), { things } = g; moveRoom(E.plan, r, [p[0] + g.off[0] - r.x, p[1] + g.off[1] - r.y], { things }); moveRoom(E.plan, r, snapRoom(E.plan, r, 22 / E.view.s, 11 / E.view.s), { things }); }
  else if (h.type === 'corner') { const r = find(E.pick), n = r.pts.length, i = h.i, c = back(r, p), a = r.pts[(i + n - 1) % n], b = r.pts[(i + 1) % n]; for (const k of [0, 1]) { const o = [a, b, ...r.pts.filter((_, j) => j !== i)].find((z) => Math.abs(z[k] - c[k]) < tol); c[k] = o ? o[k] : Math.round(c[k] * 100) / 100; } if (!simple(r.pts.map((q, j) => (j === i ? c : q)))) return; loose(r); r.pts[i] = c; settleHoles(r); }
}
document.addEventListener('keydown', (e) => {
  if (!E.on || e.target.closest('input, textarea, select, dialog') || $('#sheet').open || !$('#room3d').hidden || !$('#scan').hidden) return; const key = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && key === 'z') { e.preventDefault(); $('[data-do="undo"]', app).click(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (key === 'escape') { choose(null); return; } const t = E.pick && find(E.pick); if (!t) return;
  const step = e.shiftKey ? 0.01 : 0.05, d = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, step], arrowdown: [0, -step] }[key];
  if (d) { e.preventDefault(); mark(); if (E.pick.type === 'thing') { delete t.real; t.x += d[0]; t.y += d[1]; } else if (E.pick.type === 'hole') { const w = walls(t.r)[t.h.wall], f = freeAt(t.r, t.h, t.h.at + (d[0] * w.dir[0] + d[1] * w.dir[1] || step)); if (f != null) t.h.at = f; } else if (E.pick.type === 'room' && E.plan.rooms.length > 1) moveRoom(E.plan, t, d); done(); }
  else if (key === 'r') act_('turn'); else if (key === 'delete' || key === 'backspace') act_('drop');
});
const act_ = (n) => $(`.foot [data-do="${n}"]`, app)?.click();

// ---------- typed sizes ----------
/** Reads what someone types: "3.42", "342 cm", "11' 3". `small` fields count in centimetres (or inches) when nothing else is said. */
export function readSize(s, small) {
  s = String(s).trim().toLowerCase().replace(',', '.').replace(/[’′]/g, "'").replace(/[”″]|''/g, '"'); const f = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/); if (f) return (+f[1] + (+f[2] || 0) / 12) * 0.3048;
  const m = s.match(/^(\d*\.?\d+)\s*(cm|mm|m|"|in)?$/); if (!m) return null; const v = +m[1], u = m[2]; if (u === 'cm') return v / 100; if (u === 'mm') return v / 1000; if (u === 'm') return v; if (u === '"' || u === 'in') return v * 0.0254;
  if (units.feet) return small ? v * 0.0254 : v * 0.3048; return small ? (v < 5 && s.includes('.') ? v : v / 100) : v >= 30 ? v / 100 : v;
}
export const small = (m) => (units.feet ? String(Math.round(m / 0.0254)) : String(Math.round(m * 1000) / 10)), smallUnit = () => (units.feet ? 'in' : 'cm');
const box = (name, label, m, big) => html`<label class="num"><span>${label}</span><span class="in"><input type="text" inputmode="decimal" autocomplete="off" data-set="${name}" value="${big ? size(m).replace(/\sm$/, '') : small(m)}"><i>${big ? (units.feet ? '' : 'm') : smallUnit()}</i></span></label>`;

// ---------- the panel ----------
const saysTrouble = (x, t) => (!x ? null : x.why === 'wall' ? `${size(x.by, true)} too far into the wall` : x.why === 'thing' ? `${size(x.by, true)} into the ${nameOf(x.what).toLowerCase()}` : x.why === 'door' ? 'The door hits it' : x.why === 'roof' ? `${size(x.by, true)} taller than the room` : 'Outside the room');
function verdict() { const t = E.pick?.type === 'thing' && find(E.pick), el = $('.verdict', foot); if (!t || !el) return; const x = trouble(E.plan, t); el.textContent = x ? saysTrouble(x, t) : flat(t) ? '' : 'It fits'; el.classList.toggle('bad', !!x); }
const b = (name, ic, label, cls = '') => html`<button data-do="${name}" class="tool ${cls}">${ic}<span>${label}</span></button>`;
export function panel() {
  if (!E.on) return; const P = E.plan, p = E.pick, t = p && find(p); $('.name', app).textContent = P.name || 'Untitled plan'; if (p && !t) E.pick = null;
  app.firstElementChild.classList.toggle('busy', !!t); const head = (a, c = '') => html`<div class="ph"><b>${a}</b>${c}<button data-do="unpick" class="ib" aria-label="Done">${icon.close}</button></div>`; let h;
  if (!t) {
    const off = P.rooms.flatMap((r) => (r.off ?? []).filter((o, i) => o != null && !(r.real && i in r.real))), most = off.length ? Math.max(0.02, Math.ceil(off.reduce((s, o) => s + o, 0) / off.length * 1.5 * 50) / 50) : 0;
    h = P.rooms.length ? html`<div class="sum"><p><b>${surface(total(P))}</b>${most ? html`<button data-do="exact" class="link">Good to about ${size(most, true)}</button>` : html`<small>${P.rooms.length === 1 ? 'Tap a wall to change its length' : `${P.rooms.length} rooms`}</small>`}</p><button data-do="add" class="go">Add</button></div>` : html`<div class="sum none"><button data-do="measure" class="go">${headset ? 'Scan this room' : 'Measure a room'}</button><button data-do="type" class="alt">Type its sizes</button></div>`;
  } else if (p.type === 'thing') h = html`${head(nameOf(t), html`<span class="verdict" role="status"></span>`)}<div class="nums">${box('w', 'Wide', t.w)}${box('d', 'Deep', t.d)}${box('h', 'High', t.h)}</div><div class="tools">${b('turn', icon.turn, 'Turn')}${KINDS[t.kind]?.corner ? b('mirror', icon.flip, 'Mirror') : ''}${b('twin', icon.copy, 'Copy')}${b('drop', icon.bin, 'Delete')}</div>`;
  else if (p.type === 'wall') { const w = walls(t)[p.i], real = t.real?.[p.i] != null, off = t.off?.[p.i]; h = html`${head(`Wall, ${size(w.len)}`)}<div class="nums one">${box('wall', real ? 'You measured this one' : off ? `Could be ${size(Math.max(0.02, off * 1.5), true)} off. Measured it yourself?` : 'Length', w.len, true)}</div><div class="tools">${b('door', icon.plus, 'Door')}${b('window', icon.plus, 'Window')}${b('gap', icon.plus, 'Opening')}</div>`; }
  else if (p.type === 'hole') { const o = t.h; h = html`${head({ door: o.style === 'slide' ? 'Sliding door' : 'Door', window: 'Window', gap: 'Opening' }[o.kind])}<div class="nums">${box('hw', 'Wide', o.w)}${box('hh', 'High', o.h)}${o.kind === 'window' ? box('sill', 'Above floor', o.sill ?? 0.9) : ''}</div><div class="tools">${o.kind === 'door' && o.style !== 'slide' ? html`${b('hinge', icon.flip, 'Hinge side')}${b('swing', icon.turn, o.away ? 'Open inside' : 'Open outside')}` : ''}${o.kind === 'door' ? b('slide', icon.flip, o.style === 'slide' ? 'Swinging' : 'Sliding') : ''}${b('drop', icon.bin, 'Delete')}</div>`; }
  else if (p.type === 'corners') h = html`${head('Corners')}<p class="hint">Drag a corner to move it. Tap it to remove it. The small plus on a wall adds one.</p>`;
  else { h = html`${head(t.name, html`<small>${surface(area(t.pts))}</small>`)}<div class="nums two"><label class="num"><span>Name</span><span class="in"><input type="text" maxlength="40" autocomplete="off" data-set="rname" value="${t.name}"></span></label>${box('roof', 'Ceiling', roof(t), true)}</div><div class="tools">${b('corners', icon.corner, 'Corners')}${P.rooms.length > 1 ? b('turnroom', icon.turn, 'Turn') : ''}${t.raw ? b('square', icon.corner, t.raw.square === false ? 'Make square' : 'Not square') : ''}${b('drop', icon.bin, 'Delete')}</div>${P.rooms.length > 1 ? html`<p class="hint">Drag the room next to another one and it clicks into place.</p>` : ''}`; }
  put(foot, h); verdict();
  const opt = (type, id, name, i = '') => html`<option value="${type} ${id} ${i}">${name}</option>`, list = $('.list select', app);
  put(list, html`<option value="">Nothing</option>${P.things.map((o) => opt('thing', o.id, nameOf(o)))}${P.rooms.map((r) => html`${opt('room', r.id, r.name)}${walls(r).map((w) => opt('wall', r.id, `${r.name}, wall ${w.i + 1}, ${size(w.len)}`, w.i))}${r.holes.map((o) => opt('hole', o.id, `${r.name}, ${o.kind === 'gap' ? 'opening' : o.kind}`))}`)}`); list.value = t && p.type !== 'corners' ? `${p.type} ${p.id} ${p.i ?? ''}` : '';
}
app.addEventListener('change', (e) => { if (!e.target.matches('.list select')) return; const [type, id, i] = e.target.value.split(' '); choose(type ? { type, id, ...(i ? { i: +i } : {}) } : null); });
act('unpick', () => choose(null)); act('add', () => addSheet()); act('fitview', show);
act('exact', () => { open(html`<div class="sh"><h2>Make it exact</h2><p>Your phone worked these sizes out from how it was held, so they can be a little off. One real measurement fixes most of that, for the whole room at once.</p><ol><li>Measure one wall with a tape. The longer the wall, the better.</li><li>Tap that wall in the plan and type the length.</li></ol><button data-do="shut" class="go wide">Got it</button></div>`); }); act('shut', close);
act('turn', () => { const t = find(E.pick); if (E.pick?.type !== 'thing') return; mark(); delete t.real; const fine = !trouble(E.plan, t); hold(E.plan, t, { turn: Math.round((t.turn + Math.PI / 2) / (Math.PI / 2)) * Math.PI / 2 }); if (fine) settle(t, [t.turn], Math.max(t.w, t.d) * 0.75); done(); });
act('mirror', () => { mark(); const t = find(E.pick); t.flip = !t.flip; done(); });
act('twin', () => { mark(); const t = find(E.pick), n = { ...t, id: newId(), x: t.x + 0.25, y: t.y - 0.25 }; delete n.real; E.plan.things.push(n); E.pick = { type: 'thing', id: n.id }; settle(n); done(); });
act('drop', () => { const p = E.pick, t = find(p); if (!t) return; mark(); if (p.type === 'thing') E.plan.things = E.plan.things.filter((o) => o !== t); else if (p.type === 'hole') t.r.holes = t.r.holes.filter((o) => o !== t.h); else { const pts = outline(t); E.plan.things = E.plan.things.filter((o) => !inside([o.x, o.y], pts)); E.plan.rooms = E.plan.rooms.filter((o) => o !== t); } const what = p.type === 'thing' ? nameOf(t) : p.type === 'hole' ? 'Deleted' : t.name; E.pick = null; done(); say(p.type === 'hole' ? 'Deleted.' : `${what} deleted.`, { label: 'Undo', run: () => $('[data-do="undo"]', app).click() }); });
act('hinge', () => { mark(); const { h } = find(E.pick); h.flip = !h.flip; done(); }); act('swing', () => { mark(); const { h } = find(E.pick); h.away = !h.away; done(); }); act('slide', () => { mark(); const { h } = find(E.pick); h.style = h.style === 'slide' ? undefined : 'slide'; done(); });
act('corners', () => { E.pick = { type: 'corners', id: E.pick.id }; panel(); draw(); }); act('turnroom', () => { mark(); moveRoom(E.plan, find(E.pick), [0, 0], { turn: Math.PI / 2 }); done(); });
act('square', () => { mark(); const r = find(E.pick); r.raw.square = r.raw.square === false; reshape(E.plan, r, () => refit(r)); done(); });
const HOLES = { door: { kind: 'door', w: 0.82, h: 2.05 }, window: { kind: 'window', w: 1.2, h: 1.2, sill: 0.9 }, gap: { kind: 'gap', w: 0.9, h: 2.1 } };
for (const kind of ['door', 'window', 'gap']) act(kind, () => { const r = find(E.pick), i = E.pick.i, w = walls(r)[i], h = { id: newId(), wall: i, at: 0, ...HOLES[kind] }; h.w = Math.min(h.w, w.len * 0.9); const at = freeAt(r, h, (w.len - h.w) / 2); if (at == null) { say('There’s no room left on this wall.'); return; } mark(); h.at = at; r.holes.push(h); E.pick = { type: 'hole', id: h.id }; done(); });
app.addEventListener('change', (e) => {
  const k = e.target.dataset.set, t = E.on && k && find(E.pick); if (!t) return; const v = readSize(e.target.value, !['wall', 'roof'].includes(k)), bad = () => { say('That doesn’t look like a size. Try something like 3.42.'); panel(); };
  if (k === 'rname') { mark(); t.name = e.target.value.trim() || 'Room'; done(); return; } if (v == null || v < 0.01 || v > 60) { if (!(k === 'sill' && v === 0)) { bad(); return; } } mark();
  if (k === 'w' || k === 'd') { delete t.real; const fine = !trouble(E.plan, t), more = Math.abs(Math.min(v, 15) - t[k]); hold(E.plan, t, { [k]: Math.min(v, 15) }); if (fine) settle(t, [t.turn], more * 0.75 + 0.02); } else if (k === 'h') t.h = Math.min(v, 10); else if (k === 'roof') t.roof = v; else if (k === 'hw') { t.h.w = v; settleHoles(t.r); } else if (k === 'hh') t.h.h = v; else if (k === 'sill') t.h.sill = v; else if (k === 'wall') reshape(E.plan, t, () => setWall(t, E.pick.i, v));
  done(); if (k === 'wall') show();
});
app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.set) e.target.blur(); }); app.addEventListener('focusin', (e) => { if (e.target.dataset?.set) e.target.select?.(); });

/** One wall gets its real length. A measured room is worked out again with that knowledge, so the other walls get better too. */
export function setWall(r, i, l) {
  if (r.raw) { r.real = { ...r.real, [i]: l }; if (refit(r)) return; }
  r.pts = resize(r.pts, i, l, Object.keys(r.real ?? {}).map(Number)); r.real = { ...r.real, [i]: l }; settleHoles(r);
}
export function refit(r) {
  const s = finish({ ...r.raw, square: r.raw.square, lengths: r.real ?? {} }); if (!s || s.pts.length !== r.pts.length) return false;
  const old = r.pts, n = old.length; let k = 0; for (let i = 1; i < n; i++) if (dist(old[i], old[(i + 1) % n]) > dist(old[k], old[(k + 1) % n])) k = i;
  const a = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]), turn = a(old[k], old[(k + 1) % n]) - a(s.pts[k], s.pts[(k + 1) % n]); let pts = s.pts.map((p) => rot(p, turn)); const mid = (q) => [(Math.min(...q.map((p) => p[0])) + Math.max(...q.map((p) => p[0]))) / 2, (Math.min(...q.map((p) => p[1])) + Math.max(...q.map((p) => p[1]))) / 2], c = sub(mid(pts), mid(old)); pts = pts.map((p) => sub(p, c).map((v) => Math.round(v * 1e4) / 1e4));
  const share = r.holes.map((h) => (h.at + h.w / 2) / dist(old[h.wall], old[(h.wall + 1) % n])); r.pts = pts; r.holes.forEach((h, j) => { h.at = share[j] * dist(pts[h.wall], pts[(h.wall + 1) % n]) - h.w / 2; }); r.off = s.off; if (s.roof) r.roof = Math.round(s.roof * 100) / 100; settleHoles(r); return true;
}
/** Moves a piece to the nearest place where it fits, not further than `most` metres. Leaves it alone when there is none. */
function settle(t, turns = [t.turn, t.turn + Math.PI / 2], most = Infinity) {
  if (!trouble(E.plan, t)) return t; const r = roomAt(E.plan, [t.x, t.y]) ?? E.plan.rooms[0]; if (!r) return t;
  const was = { x: t.x, y: t.y, turn: t.turn }, close_ = most < 9, [x0, y0, x1, y1] = close_ ? [t.x - most, t.y - most, t.x + most, t.y + most] : bounds({ rooms: [r], things: [] }); let best = null;
  for (const turn of turns) for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
    Object.assign(t, { turn, x: x0 + (x1 - x0) * i / 24, y: y0 + (y1 - y0) * j / 24 }); const m = snap(E.plan, t, close_ ? 0.1 : 0.2); t.x += m[0]; t.y += m[1];
    const far = dist([t.x, t.y], [was.x, was.y]) + (turn === turns[0] ? 0 : 0.4); if (far <= most + 0.02 && (!best || far < best.far) && !trouble(E.plan, t)) best = { far, to: { x: t.x, y: t.y, turn } };
  }
  Object.assign(t, best?.to ?? was); return t;
}
export function addThing(kind) {
  const K = KINDS[kind], f = free(); mark(); const look = toPlan(E.view, [f.x + f.w / 2, f.h / 2]), r = roomAt(E.plan, look) ?? E.plan.rooms.find((o) => o.id === E.pick?.id) ?? E.plan.rooms[0], at = r && !inside(look, outline(r)) ? (() => { const c = bounds({ rooms: [r], things: [] }); return [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]; })() : look;
  const t = { id: newId(), kind, x: at[0], y: at[1], turn: 0, w: K.w, d: K.d, h: K.h }; E.plan.things.push(t); settle(t); E.pick = { type: 'thing', id: t.id }; done(); reveal(corners(t).flat()); draw(); return t;
}

// ---------- adding ----------
export function addSheet() {
  const C = colors(), el = open(html`<div class="sh add"><div class="sheethead"><h2>Add</h2><button data-do="shut" class="ib" aria-label="Close">${icon.close}</button></div><div class="big">${[['measure', headset ? icon.headset : icon.phone, headset ? 'Scan another room' : 'Measure another room'], ['type', icon.ruler, 'Type a room’s sizes']].map(([d, i, t]) => html`<button data-do="${d}">${i}<span>${t}</span></button>`)}</div><p class="hint">For a door or a window, tap a wall in the plan.</p>${GROUPS.map(([g, list]) => html`<h3>${g}</h3><div class="grid">${list.map((k) => html`<button data-do="put" data-kind="${k}"><canvas width="1" height="1" data-kind="${k}"></canvas><span>${KINDS[k].name}</span><small>${units.feet ? `${small(KINDS[k].w)} × ${small(KINDS[k].d)} in` : `${Math.round(KINDS[k].w * 100)} × ${Math.round(KINDS[k].d * 100)} cm`}</small></button>`)}</div>`)}</div>`);
  requestAnimationFrame(() => el.querySelectorAll('canvas').forEach((c) => { const d = Math.min(3, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight, K = KINDS[c.dataset.kind], x = c.getContext('2d'); c.width = W * d; c.height = H * d; x.scale(d, d); x.lineCap = 'round'; x.lineJoin = 'round'; const s = Math.min(46, (W - 10) / K.w, (H - 8) / K.d); piece(x, { s, x: W / 2, y: H / 2 }, { kind: c.dataset.kind, x: 0, y: 0, turn: 0, w: K.w, d: K.d, name: ' ' }, C, '', 1); }));
}
act('put', (el) => { close(); addThing(el.dataset.kind); });
act('type', () => {
  open(html`<div class="sh"><div class="sheethead"><h2>Type a room’s sizes</h2><button data-do="shut" class="ib" aria-label="Close">${icon.close}</button></div><form class="typed" data-shape="rect"><div class="seg" role="radiogroup" aria-label="Shape"><button type="button" data-do="shape" data-v="rect" role="radio" aria-checked="true">Rectangle</button><button type="button" data-do="shape" data-v="l" role="radio" aria-checked="false">L-shape</button></div><svg viewBox="0 0 240 150" aria-hidden="true"><path class="r" d="M50 20h140v110H50z"/><path class="l" d="M50 20h66v52h74v58H50z"/><g><text x="120" y="146">A</text><text x="38" y="80">B</text><text class="l" x="83" y="14">C</text><text class="l" x="203" y="105">D</text></g></svg><div class="nums">${['A', 'B', 'C', 'D'].map((k) => html`<label class="num ${k > 'B' ? 'l' : ''}"><span>${k}</span><span class="in"><input name="${k}" type="text" inputmode="decimal" autocomplete="off" placeholder="${units.feet ? { A: '10', B: '13', C: '5', D: '6' }[k] : { A: '3.00', B: '4.00', C: '1.60', D: '2.00' }[k]}"><i>${units.feet ? 'ft' : 'm'}</i></span></label>`)}</div><button class="go wide">Make the room</button></form></div>`);
});
act('shape', (el) => { const f = el.closest('form'); f.dataset.shape = el.dataset.v; f.querySelectorAll('[role=radio]').forEach((x) => x.setAttribute('aria-checked', x === el)); });
document.addEventListener('submit', (e) => {
  const f = e.target.closest('.typed'); if (!f) return; e.preventDefault(); const [A, B, C, D] = ['A', 'B', 'C', 'D'].map((k) => readSize(f.elements[k].value)), l = f.dataset.shape === 'l';
  if (!A || !B || (l && (!C || !D))) { say('Fill in every size first.'); return; } if (l && (C >= A || D >= B)) { say('C has to be shorter than A, and D shorter than B.'); return; } if (Math.min(A, B) < 0.4 || Math.max(A, B) > 60) { say('Those sizes don’t look right for a room.'); return; }
  close(); addRoom(makeRoom(l ? [[0, 0], [A, 0], [A, D], [C, D], [C, B], [0, B]] : [[0, 0], [A, 0], [A, B], [0, B]]));
});
/** Puts a finished room into the plan that is open, or into a new one. */
export function addRoom(r) { if (!E.on) { hooks.fresh?.(r); return; } mark(); const n = E.plan.rooms.length; if (r.name === 'Room' && n) r.name = `Room ${n + 1}`; beside(E.plan, r); E.plan.rooms.push(r); E.pick = null; done(); show(); }
export const onFresh = (f) => { hooks.fresh = f; };

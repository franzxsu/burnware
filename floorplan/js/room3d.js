// The plan as a small model you can turn around, and the furniture standing in your real room through the camera.
import { focal } from './camera.js';
import { FONT, LIGHT, fit, paint, size, toScreen } from './draw.js';
import { floors, thingMesh, wallMesh } from './build.js';
import { Mesh, Painter, camera, hex } from './gl.js';
import { RAD, add, axes, clamp, dist, inside, mulp, rot, slerp, sub } from './math.js';
import { headset } from './headset.js';
import { wake } from './phone.js';
import { E, colors, done, draw as drawPlan, mark } from './plan.js';
import { bounds, corners, outline, snap, walls } from './shape.js';
import { locate, stand } from './solve.js';
import { S } from './store.js';
import { $, act, buzz, close, html, icon, open, put, say } from './ui.js';

const el = $('#room3d'), calm = matchMedia('(prefers-reduced-motion: reduce)'); let V = null;
const norm = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); }, cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------- the model ----------
export function open3d() {
  put(el, html`<canvas class="gl" role="img" aria-label="The plan in 3D. Drag to turn it."></canvas><header class="hud3"><button data-do="shut3d" class="ib" aria-label="Back to the plan">${icon.close}</button></header><footer class="low3">${!headset && ('ontouchstart' in window || navigator.maxTouchPoints) ? html`<button data-do="ar" class="go">See it in the real room</button>` : html`<p>Drag to turn it. Scroll to come closer.</p>`}</footer>`); el.hidden = false; const canvas = $('.gl', el);
  let g; try { g = new Painter(canvas); } catch { el.hidden = true; say('This browser can’t show 3D.'); return; }
  const P = E.plan, b = bounds(P), mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0.9]; V = { g, canvas, mid, centre: [...mid], box: [0, 2.6].flatMap((z) => [[b[0], b[1], z], [b[2], b[1], z], [b[2], b[3], z], [b[0], b[3], z]]), yaw: -90 * RAD, pitch: 86 * RAD, far: 1, wide: Math.max(b[2] - b[0], b[3] - b[1], 1), walls: [] };
  g.load('floor', floors(P)); for (const r of P.rooms) for (const w of walls(r)) { const n = `${r.id}.${w.i}`; g.load(`${n}t`, wallMesh(r, w.i, false)); g.load(`${n}l`, wallMesh(r, w.i, true)); V.walls.push({ n, a: w.a, out: w.out }); }
  const m = new Mesh(); for (const t of P.things) thingMesh(m, t); g.load('things', m); fingers(canvas); size3(); const t0 = performance.now(), from = V.pitch, y0 = V.yaw, go = (t) => { if (!V || V.touched) return; const x = calm.matches ? 1 : clamp((t - t0) / 900, 0, 1), k = 1 - (1 - x) ** 3; V.pitch = from + (46 * RAD - from) * k; V.yaw = y0 + 24 * RAD * k; draw3(); if (x < 1) requestAnimationFrame(go); }; requestAnimationFrame(go);
}
act('shut3d', () => { V?.g.free(); V = null; el.hidden = true; el.replaceChildren(); drawPlan(); });
function size3() { if (!V) return; const b = el.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); V.w = b.width; V.h = b.height; V.canvas.width = Math.round(b.width * d); V.canvas.height = Math.round(b.height * d); draw3(); }
addEventListener('resize', size3);
function draw3() {
  if (!V) return; const { w, h, yaw, pitch } = V, fx = Math.min(2.9, 2.9 * h / w), fy = fx * w / h, dir = [Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)], F = dir.map((v) => -v), R = norm(cross3(F, [0, 0, 1])), U = cross3(R, F), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  // as close as possible with everything still in the picture, whichever way it is turned
  let r = 2; for (const p of V.box) { const q = p.map((v, i) => v - V.centre[i]), z = dot(q, dir); r = Math.max(r, z + Math.abs(dot(q, R)) * fx / 0.94, z + Math.abs(dot(q, U)) * fy / 0.74); } r *= V.far;
  const eye = V.mid.map((v, i) => v + dir[i] * r), M = camera(eye, R, U, F, fx, fy, 0.1, r + 60);
  const names = ['floor', ...V.walls.map((q) => q.n + ((eye[0] - q.a[0]) * q.out[0] + (eye[1] - q.a[1]) * q.out[1] > 0 ? 'l' : 't')), 'things']; V.g.clear(V.canvas.width, V.canvas.height, hex(colors().paper === LIGHT.paper ? '#dfe7ef' : '#0f1f33')); V.g.draw(M, names);
}
function fingers(c) {
  const down = new Map(); let g = null; const at = (e) => [e.clientX, e.clientY], start = () => { const p = [...down.values()]; g = p.length === 2 ? { d: dist(...p), m: mulp(add(...p), 0.5), far: V.far, mid: [...V.mid] } : { p: p[0], yaw: V.yaw, pitch: V.pitch }; };
  c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); down.set(e.pointerId, at(e)); V.touched = true; start(); });
  c.addEventListener('pointermove', (e) => { if (!down.has(e.pointerId) || !V) return; down.set(e.pointerId, at(e)); const p = [...down.values()]; if (p.length === 2 && g.d) { V.far = clamp(g.far * g.d / Math.max(30, dist(...p)), 0.25, 2.5); const m = sub(mulp(add(...p), 0.5), g.m), k = V.wide * V.far / V.w * 1.4, q = rot([-m[0] * k, m[1] * k], V.yaw + 90 * RAD); V.mid = [g.mid[0] + q[0], g.mid[1] + q[1], g.mid[2]]; } else if (g?.p) { V.yaw = g.yaw - (p[0][0] - g.p[0]) * 0.0085; V.pitch = clamp(g.pitch + (p[0][1] - g.p[1]) * 0.007, 12 * RAD, 88 * RAD); } draw3(); });
  const up = (e) => { down.delete(e.pointerId); if (down.size && V) start(); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', (e) => { e.preventDefault(); V.touched = true; V.far = clamp(V.far * Math.exp(e.deltaY * 0.0012), 0.25, 2.5); draw3(); }, { passive: false });
}

// ---------- in the real room ----------
let A = null; const box = $('#scan');
act('ar', () => { const rooms = E.plan.rooms.filter((r) => r.pts.length > 2); if (!E.plan.things.some((t) => !t.real)) { say(E.plan.things.length ? 'All of this is in your room already. Add something new to the plan first.' : 'Add some furniture to the plan first.', { ms: 6000 }); return; } if (rooms.length === 1) { real(rooms[0]); return; } open(html`<div class="sh"><h2>Which room are you in?</h2><div class="big">${rooms.map((r) => html`<button data-do="arroom" data-id="${r.id}"><span>${r.name}</span></button>`)}</div></div>`); });
act('arroom', (b) => { const r = E.plan.rooms.find((o) => o.id === b.dataset.id); real(r); });
async function real(room) {
  put(box, html`<video playsinline muted autoplay hidden></video><canvas class="over gl2" aria-hidden="true"></canvas><canvas class="over top2" aria-hidden="true"></canvas><div class="hud"><header><p class="tip" role="status"></p><button data-do="stopar" class="ib" aria-label="Stop">${icon.close}</button></header><canvas class="where" aria-hidden="true"></canvas><div class="ctl"></div></div>`); box.hidden = false; document.body.classList.add('scanning'); close();
  const video = $('video', box), me = A = { room, video, taps: [], pose: null, shown: null, seen: 0, order: order(room) }, got = await wake(video, () => {}, () => A === me); if (A !== me) return; if (!got) { endReal(); return; }
  A.feel = got.feel; A.off = got.stop; A.gl = $('.gl2', box); A.top = $('.top2', box); try { A.g = new Painter(A.gl); } catch { endReal(); say('This browser can’t show 3D.'); return; } sizeReal(); meshes(); controls(); hold(A.top); A.raf = requestAnimationFrame(view);
}
/** Three corners to line up with, the ones furthest apart, going around. */
function order(r) { const n = r.pts.length, pts = outline(r); let i = 0; pts.forEach((p, k) => { if (p[1] - p[0] * 0.2 > pts[i][1] - pts[i][0] * 0.2) i = k; }); const step = Math.max(1, Math.floor(n / 3)); return n === 4 ? [i, (i + 3) % 4, (i + 2) % 4] : [i, (i + n - step) % n, (i + n - 2 * step) % n]; }
function meshes() { const m = new Mesh(); for (const t of E.plan.things) if (!t.real && (inside([t.x, t.y], outline(A.room)) || A.drag?.t === t)) thingMesh(m, t); A.g.load('things', m); const l = new Mesh(), W = 0.014; for (const w of walls(A.room)) { const q = (p, o) => [...add(p, mulp(w.out, o)), 0.003]; l.quad(q(w.a, W), q(w.b, W), q(w.b, -W), q(w.a, -W), hex('#ff4b5c', 0.75)); } A.g.load('lines', l); }
function endReal() { cancelAnimationFrame(A?.raf); A?.off?.(); A?.g?.free(); A = null; box.hidden = true; box.replaceChildren(); document.body.classList.remove('scanning'); }
act('stopar', endReal); act('again', () => { A.taps = []; A.pose = null; controls(); });
function sizeReal() { if (!A?.gl) return; const b = box.getBoundingClientRect(), d = Math.min(2.5, devicePixelRatio || 1); Object.assign(A, { w: b.width, h: b.height, d }); for (const c of [A.gl, A.top]) { c.width = Math.round(b.width * d); c.height = Math.round(b.height * d); } }
addEventListener('resize', sizeReal);
function controls() {
  const n = A.taps.length, ready = !!A.pose, tip = $('.tip', box); tip.hidden = false; if (ready) setTimeout(() => { if (A?.pose) tip.hidden = true; }, 6000); tip.textContent = ready ? 'Look around from this spot. Drag a piece to move it.' : n === 0 ? 'Aim at the red corner on the floor and tap' : `Now the ${n === 1 ? 'next' : 'last'} red corner`;
  put($('.ctl', box), html`<div class="row"><span></span>${ready ? html`<button data-do="again" class="side">${icon.corner}<span>Line up again</span></button>` : html`<button class="shoot" aria-label="Tap at this corner"></button>`}<span></span></div>`); where();
}
/** A little map that shows which corner is meant. */
function where() {
  const c = $('.where', box); c.hidden = !!A.pose; if (A.pose) return; const d = A.d, W = 132, H = 132; c.width = W * d; c.height = H * d; const x = c.getContext('2d'); x.scale(d, d); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); const inroom = { rooms: [A.room], things: E.plan.things.filter((t) => inside([t.x, t.y], outline(A.room))) }, v = fit(inroom, W, H, 16, 60); paint(x, inroom, v, { colors: LIGHT, dims: false, names: false, grid: false, checks: false, k: 0.7 });
  outline(A.room).forEach((p, i) => { const k = A.order.indexOf(i); if (k < 0 || k > A.taps.length) return; const q = toScreen(v, p); x.beginPath(); x.arc(q[0], q[1], k === A.taps.length ? 9 : 6, 0, 7); x.fillStyle = k === A.taps.length ? '#ff4b5c' : '#0f8a5f'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2.500; x.stroke(); });
}
function shot(at) {
  if (!A?.feel || A.pose || performance.now() - A.shot < 400) return; A.shot = performance.now(); const a = A.feel.aim(at); if (!a || a.speed > 22 * RAD) return; if (a.el > -4 * RAD) { say('Aim at the floor, where the two walls end.'); return; } buzz(); A.taps.push({ p: outline(A.room)[A.order[A.taps.length]], az: a.az, el: a.el });
  if (A.taps.length === Math.min(3, A.order.length)) { const r = locate(A.taps, S.set.height ? [S.set.height, 0.09] : undefined); if (r.off > 3.2) { say('That doesn’t match this room. Check which corner is red on the little map, and try again.', { ms: 6000 }); A.taps = []; } else A.pose = r; } controls();
}
/** The camera's place and directions in the plan, for a way of holding the phone. */
function stance(q) { const T = A.pose.turn, r3 = (v) => [...rot(v, T), v[2]], [X, Y, N] = axes(q).map(r3), ang = (screen.orientation?.angle ?? window.orientation ?? 0) * RAD, ca = Math.cos(ang), sa = Math.sin(ang), F = N.map((v) => -v), s = stand(A.pose.grip, Math.atan2(F[1], F[0]), Math.asin(clamp(F[2], -1, 1))); return { C: [A.pose.at[0] + s[0], A.pose.at[1] + s[1], s[2]], R: X.map((v, i) => v * ca - Y[i] * sa), U: X.map((v, i) => v * sa + Y[i] * ca), F }; }
function view(now) {
  if (!A) return; A.raf = requestAnimationFrame(view); const p = A.feel.past, x = A.top.getContext('2d'), { w, h, d } = A; if (!p.length) return; const want = p.at(-1).t - S.set.late; let i = p.length - 1; while (i > 0 && p[i - 1].t > want) i--; const b = p[i], a = p[Math.max(0, i - 1)], q0 = a === b ? b.q : slerp(a.q, b.q, clamp((want - a.t) / (b.t - a.t || 1), 0, 1)), dt = clamp((now - A.seen) / 1000, 0, 0.2); A.seen = now; A.shown = A.shown && dt < 0.2 ? slerp(A.shown, q0, 1 - Math.exp(-dt / (0.012 + 0.09 / (1 + (A.feel.speed / (4 * RAD)) ** 2)))) : q0;
  x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); const RED = '#ff4b5c';
  if (!A.pose) { const v = A.video, vw = v.videoWidth, vh = v.videoHeight, cx = w / 2, cy = h / 2, Rr = 58; if (vw) { const k = Math.max(w / vw, h / vh), r = Rr / k / 2.200; x.save(); x.beginPath(); x.arc(cx, cy, Rr, 0, 7); x.clip(); x.drawImage(v, vw / 2 - r, vh / 2 - r, 2 * r, 2 * r, cx - Rr, cy - Rr, 2 * Rr, 2 * Rr); x.restore(); } x.lineCap = 'round'; for (const [c, t] of [['#fff', 9], [RED, 4.500]]) { x.strokeStyle = c; x.lineWidth = t; x.beginPath(); x.arc(cx, cy, Rr, 0, 7); x.stroke(); } x.lineWidth = 2.400; x.beginPath(); for (const [m, n] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(cx + m * 11, cy + n * 11); x.lineTo(cx + m * 73, cy + n * 73); } x.stroke(); A.g.clear(A.gl.width, A.gl.height, [0, 0, 0, 0]); return; }
  const c = A.view = stance(A.shown), f = A.f = focal(A.video, w, h, S.set.fov); A.g.clear(A.gl.width, A.gl.height, [0, 0, 0, 0]); A.g.draw(camera(c.C, c.R, c.U, c.F, f * 2 / w, f * 2 / h, 0.05, 60), ['things', 'lines']);
  const see = (q) => { const v = [q[0] - c.C[0], q[1] - c.C[1], q[2] - c.C[2]]; return [v[0] * c.R[0] + v[1] * c.R[1] + v[2] * c.R[2], v[0] * c.U[0] + v[1] * c.U[1] + v[2] * c.U[2], v[0] * c.F[0] + v[1] * c.F[1] + v[2] * c.F[2]]; };
  if (A.drag) { const t = A.drag.t, v = see([t.x, t.y, t.h + 0.12]); if (v[2] > 0.1) { x.font = `800 17px ${FONT}`; x.textAlign = 'center'; const s = `${size(t.w, true)} × ${size(t.d, true)}`, tw = x.measureText(s).width + 24, X = w / 2 + f * v[0] / v[2], Y = h / 2 - f * v[1] / v[2]; x.fillStyle = '#14263d'; x.beginPath(); x.roundRect(X - tw / 2, Y - 17, tw, 32, 16); x.fill(); x.fillStyle = '#fff'; x.fillText(s, X, Y + 5); } }
}
/** Moving furniture by dragging it in the picture. */
function hold(c) {
  const ray = (e) => { const b = c.getBoundingClientRect(), v = A.view, x = (e.clientX - b.left - A.w / 2) / A.f, y = -(e.clientY - b.top - A.h / 2) / A.f; return v.F.map((n, i) => n + v.R[i] * x + v.U[i] * y); }, on = (D, z) => { const C = A.view.C, t = (z - C[2]) / D[2]; return t > 0 && t < 40 ? [C[0] + D[0] * t, C[1] + D[1] * t] : null; };
  c.addEventListener('pointerdown', (e) => { if (!A) return; if (!A.pose) { shot((e.timeStamp || performance.now()) / 1000); return; } const D = ray(e); let best = null; for (const t of E.plan.things) if (!t.real) for (let k = 0; k <= 8; k++) { const z = t.h * k / 8, p = on(D, z); if (p && corners(t).some((q) => inside(p, q))) { const far = dist(p, A.view.C); if (!best || far < best.far) best = { t, z, far, off: [t.x - p[0], t.y - p[1]] }; } } if (!best) return; c.setPointerCapture(e.pointerId); mark(); A.drag = best; });
  c.addEventListener('pointermove', (e) => { if (!A?.drag) return; const g = A.drag, p = on(ray(e), g.z); if (!p) return; g.t.x = p[0] + g.off[0]; g.t.y = p[1] + g.off[1]; const m = snap(E.plan, g.t, 0.09); g.t.x += m[0]; g.t.y += m[1]; meshes(); });
  const up = () => { if (A?.drag) { A.drag = null; done(); } }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
}
box.addEventListener('pointerdown', (e) => { if (A && !A.pose && e.target.closest('.shoot')) { e.preventDefault(); shot((e.timeStamp || performance.now()) / 1000); } });
export const peekReal = () => A;

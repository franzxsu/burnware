// Scanning with a headset. A Quest already knows the walls, doors and furniture of a room, and a page may ask for them: shapes with
// a name on each, never a picture. Here they light up in the real room with their sizes, and known.js makes a plan out of them.
import { FONT, size, surface } from './draw.js';
import { Mesh, Painter, hex, times } from './gl.js';
import { plan as fromKnown } from './known.js';
import { RAD, add, area, clamp, dist, dotp, inside, mulp, rot, sub, toWall, unit, wrap } from './math.js';
import { outline, walls } from './shape.js';
import { nameOf } from './things.js';

/** Quest browsers say so in their name. Some phones can do parts of this too, but they can't tell a wall from a cupboard. */
export const headset = /OculusBrowser|Quest/i.test(navigator.userAgent) && !!navigator.xr;

let H = null; // the scan that is going on
const RED = '#ff4b5c', DOOR = '#ffb52e', GLASS = '#58c4ff', PIECE = '#ffffff', INK = '#14263d';

// ---------- what the headset says ----------
// The headset counts x to the right, y up and z towards you. The plan has x to the right, y away from you and z up.
const at = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], -(m[2] * x + m[6] * y + m[10] * z + m[14]), m[1] * x + m[5] * y + m[9] * z + m[13]];
const way = (m, i) => [m[4 * i], -m[4 * i + 2], m[4 * i + 1]], LAID = new Float32Array([1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]);
const FURNITURE = /^(table|desk|couch|bed|shelf|storage|cabinet|other)$/;

/** Older headsets leave out the name of a piece. Then its place says enough. */
const labelOf = (p, pts) => { if (p.semanticLabel) return p.semanticLabel.toLowerCase(); const z = pts.map((q) => q[2]), lo = Math.min(...z), hi = Math.max(...z); return hi - lo > 0.3 ? (hi - lo > 1.7 ? 'wall' : 'other') : hi < 0.25 ? 'floor' : hi > 1.9 ? 'ceiling' : 'table'; };
function boxOf(label, m, lo, hi) {
  const c = at(m, ...lo.map((v, i) => (v + hi[i]) / 2)), ext = hi.map((v, i) => v - lo[i]), ax = [0, 1, 2].map((i) => way(m, i)), up = [1, 2].reduce((x, i) => (Math.abs(ax[i][2]) > Math.abs(ax[x][2]) ? i : x), 0), [i, j] = [0, 1, 2].filter((k) => k !== up);
  return { label, x: c[0], y: c[1], z0: c[2] - ext[up] / 2, w: ext[i], d: ext[j], h: ext[up], ax: unit(ax[i]) };
}
/** A browser that wasn't allowed to tell says nothing, or complains. */
const told = (f, what) => { try { return f[what] ?? null; } catch { return null; } };
/** Everything the headset knows at this moment. */
function read(f) {
  const flats = [], boxes = [];
  for (const p of told(f, 'detectedPlanes') ?? []) { const q = f.getPose(p.planeSpace, H.ref); if (!q || !(p.polygon?.length > 2)) continue; const m = q.transform.matrix, pts = Array.from(p.polygon, (v) => at(m, v.x, v.y, v.z)); flats.push({ label: labelOf(p, pts), pts }); }
  for (const b of told(f, 'detectedMeshes') ?? []) {
    const label = (b.semanticLabel || 'other').toLowerCase(); if (/global|mesh|wall|floor|ceiling|door|window/.test(label)) continue; const q = f.getPose(b.meshSpace, H.ref); if (!q) continue; let e = H.sizes.get(b);
    if (!e || e.t !== b.lastChangedTime) { const v = b.vertices, lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; if (!(v?.length > 8)) continue; for (let i = 0; i < v.length; i++) { const k = i % 3; if (v[i] < lo[k]) lo[k] = v[i]; if (v[i] > hi[k]) hi[k] = v[i]; } H.sizes.set(b, e = { t: b.lastChangedTime, lo, hi }); }
    if (!b.semanticLabel && e.hi.filter((v, i) => v - e.lo[i] > 2).length === 3) continue; // without a name and as big as a room: that is the room
    boxes.push(boxOf(label, q.transform.matrix, e.lo, e.hi));
  }
  // furniture that only comes as a table top or a seat reaches from there down to the floor
  const ground = flats.find((q) => q.label === 'floor')?.pts[0][2] ?? 0;
  for (const q of flats) if (FURNITURE.test(q.label)) { const [a, b, c] = q.pts, mid = [0, 1, 2].map((i) => (a[i] + c[i]) / 2), h = mid[2] - ground; if (h > 0.15 && !boxes.some((o) => dist([o.x, o.y], mid) < 0.45)) boxes.push({ label: q.label, x: mid[0], y: mid[1], z0: ground, w: dist(a, b), d: dist(b, c), h, ax: unit(sub(b, a)) }); }
  return { flats, boxes };
}
const floorsOf = (s) => s.flats.filter((q) => q.label === 'floor').map((q) => q.pts), middle = (p) => { const x = p.map((q) => q[0]), y = p.map((q) => q[1]); return [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2]; };
const sameRoom = (a, b) => floorsOf(a).some((p) => floorsOf(b).some((q) => inside(middle(p), q) || inside(middle(q), p)));
const close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.03), has = (list, q, all) => list.some((o) => o.label === q.label && all(o).length === all(q).length && close(all(q), all(o)));
const alike = (a, b, all) => a.length === b.length && a.every((q) => has(b, q, all)), flatAll = (q) => q.pts.flat(), boxAll = (b) => [b.x, b.y, b.z0, b.w, b.d, b.h];
/**
 * Rooms stay known when you walk on into the next one and the headset only talks about that. Returns true when something is new.
 * A headset corrects itself by millimetres all the time. That isn't news, `drift` takes care of it.
 */
function remember(now) {
  if (!now.flats.length || (H.now && !H.again && alike(now.flats, H.now.flats, flatAll) && alike(now.boxes, H.now.boxes, boxAll))) return false; H.again = false;
  if (H.now && floorsOf(now).length && floorsOf(H.now).length && !sameRoom(H.now, now)) H.past.push(H.now); H.past = H.past.filter((s) => !sameRoom(s, now)); H.now = now; return true;
}
/** Where the rooms are in the plan that is open: the headset can find a spot again that it was asked to keep. */
function settled(f) {
  if (!H.spot || !H.mark) return null; const q = f.getPose(H.mark.anchorSpace, H.ref); if (!q) return null; const m = q.transform.matrix, p = at(m, 0, 0, 0), x = way(m, 0), turn = wrap(H.spot.turn - Math.atan2(x[1], x[0])); return { turn, off: sub([H.spot.x, H.spot.y], rot(p, turn)) };
}
/** Ties the lights to a wall or floor of the room, so that they move along when the headset corrects itself. */
function tie(f) {
  H.base = null; for (const p of told(f, 'detectedPlanes') ?? []) { const q = f.getPose(p.planeSpace, H.ref); if (q) { H.base = { space: p.planeSpace, back: new Float32Array(q.transform.inverse.matrix) }; H.drift = null; if (/floor|wall$/i.test(p.semanticLabel ?? '')) return; } }
}
function drift(f) { try { const q = H.base && f.getPose(H.base.space, H.ref); if (q) H.drift = times(q.transform.matrix, H.base.back); } catch { /* it stays where it was last */ } return H.drift; }
function understand(f) {
  const all = [...H.past, H.now], fix = settled(f) ?? H.fix, r = fromKnown(all.flatMap((s, g) => s.flats.map((q) => ({ ...q, g }))), all.flatMap((s) => s.boxes), { turn: fix?.turn }); H.fix = fix;
  if (fix) for (const o of [...r.rooms, ...r.things]) { o.x += fix.off[0]; o.y += fix.off[1]; } H.flats = all.flatMap((s) => s.flats); return r;
}

// ---------- drawing it into the room ----------
/** Writing on a small plate, or the panel with the buttons. */
class Plate {
  constructor(g, w, h, wide) { this.g = g; this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h; this.x = this.c.getContext('2d'); this.wide = wide; this.used = [w, h]; this.t = g.createTexture(); }
  /** `used` is the part of the canvas that counts, in pixels. */
  paint(f, used) { const { g, c, x } = this; this.used = used; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); f(x, ...used); g.bindTexture(g.TEXTURE_2D, this.t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); this.w = used[0] / c.width * this.wide; this.h = used[1] / c.width * this.wide; return this; }
  free() { this.g.deleteTexture(this.t); }
}
class Plates {
  constructor(g) {
    this.g = g; const p = this.p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, 'attribute vec2 q; uniform mat4 M; uniform vec2 S; varying vec2 u; void main() { u = vec2(q.x, 1. - q.y) * S; gl_Position = M * vec4(q - .5, 0., 1.); }'], [g.FRAGMENT_SHADER, 'precision mediump float; varying vec2 u; uniform sampler2D T; uniform float A; void main() { gl_FragColor = texture2D(T, u) * A; }']]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); g.attachShader(p, x); }
    g.bindAttribLocation(p, 0, 'q'); g.linkProgram(p); [this.M, this.S, this.T, this.A] = ['M', 'S', 'T', 'A'].map((n) => g.getUniformLocation(p, n)); this.b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.b); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
  }
  /** Every one in `list` is { plate, p: middle, r: to its right, u: up, a: how solid, big: how many times its size }. */
  draw(M, list) {
    const g = this.g; g.useProgram(this.p); g.bindBuffer(g.ARRAY_BUFFER, this.b); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); for (const i of [1, 2, 3]) g.disableVertexAttribArray(i); g.activeTexture(g.TEXTURE0); g.uniform1i(this.T, 0);
    g.disable(g.CULL_FACE); g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.depthMask(false);
    for (const { plate: k, p, r, u, a = 1, big = 1 } of list) { const w = k.w * big, h = k.h * big; g.bindTexture(g.TEXTURE_2D, k.t); g.uniform2f(this.S, k.used[0] / k.c.width, k.used[1] / k.c.height); g.uniform1f(this.A, a); g.uniformMatrix4fv(this.M, false, times(M, new Float32Array([r[0] * w, r[1] * w, r[2] * w, 0, u[0] * h, u[1] * h, u[2] * h, 0, 0, 0, 1, 0, p[0], p[1], p[2], 1]))); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
    g.depthMask(true); g.enable(g.DEPTH_TEST);
  }
}
const v3 = { sub: (a, b) => a.map((v, i) => v - b[i]), add: (a, b) => a.map((v, i) => v + b[i]), by: (a, k) => a.map((v) => v * k), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit: (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); } };
/** A bar from one point to another, as thick as t. It runs along the floor or straight up. */
function bar(m, a, b, t, col) {
  if (Math.abs(a[2] - b[2]) > 0.01) { const [lo, hi] = a[2] < b[2] ? [a, b] : [b, a]; m.box((x, y) => [lo[0] + x, lo[1] + y], -t / 2, -t / 2, lo[2] - t / 2, t / 2, t / 2, hi[2] + t / 2, col); return; }
  const u = unit(sub(b, a)), l = dist(a, b); m.box((x, y) => add(a, add(mulp(u, x), mulp([-u[1], u[0]], y))), -t / 2, -t / 2, a[2] - t / 2, l + t / 2, t / 2, a[2] + t / 2, col);
}
const frame4 = (m, pts, t, col) => { const s = pts.length > 4 && Math.hypot(...v3.sub(pts[0], pts.at(-1))) < 0.01 ? pts.slice(0, -1) : pts; s.forEach((p, i) => bar(m, p, s[(i + 1) % s.length], t, col)); };

function label(lines) {
  const k = new Plate(H.p.g, 512, 256, 0.46), big = `800 62px ${FONT}`, low = `600 50px ${FONT}`, w = Math.min(512, Math.max(...lines.map((t, i) => { k.x.font = i ? low : big; return k.x.measureText(t).width; })) + 64), h = lines.length > 1 ? 172 : 104;
  return k.paint((x) => { x.fillStyle = INK; x.beginPath(); x.roundRect(0, 0, w, h, lines.length > 1 ? 40 : 52); x.fill(); x.textAlign = 'center'; x.textBaseline = 'middle'; lines.forEach((t, i) => { x.font = i ? low : big; x.fillStyle = i ? '#cfdcec' : '#fff'; x.fillText(t, w / 2, lines.length > 1 ? 56 + i * 64 : 55, w - 40); }); }, [w, h]);
}
const flatSign = (plate, p, n, room) => ({ plate, p, n, room, r: [-n[1], n[0], 0], u: [0, 0, 1] }); // it faces the way n points
/** Builds everything that lights up. */
function light(r) {
  for (const s of H.signs) s.plate.free(); H.signs = []; H.names = []; H.rooms = new Map(); const g = H.p, keep = (n, m, room) => { g.load(n, m); H.names.push(n); H.rooms.set(n, room); };
  r.rooms.forEach((o, i) => {
    const { pts, z0, z1, from } = r.seen[i], n = pts.length, W = walls(o), mid = (a, b) => mulp(add(a, b), 0.5);
    pts.forEach((p, k) => { const q = pts[(k + 1) % n], m = new Mesh(), c = hex(RED); bar(m, [...p, z0 + 0.012], [...q, z0 + 0.012], 0.024, c); bar(m, [...p, z1 - 0.012], [...q, z1 - 0.012], 0.024, c); bar(m, [...p, z0], [...p, z1], 0.024, c); keep(`w${i}.${k}`, m, i); });
    W.forEach((w, k) => { if (w.len < 0.55) return; const a = pts[from[k]], b = pts[from[(k + 1) % from.length]], d = unit(sub(b, a)), inn = [-d[1], d[0]], p = add(mid(a, b), mulp(inn, 0.05)); H.signs.push(flatSign(label([size(w.len)]), [...p, Math.min(z1 - 0.14, z0 + 2.24)], inn, i)); });
  });
  const near = (p) => r.seen.map((s, room) => s.pts.map((a, k) => ({ room, d: toWall(p, a, s.pts[(k + 1) % s.pts.length]).d, dir: unit(sub(s.pts[(k + 1) % s.pts.length], a)) }))).flat().reduce((x, y) => (y.d < x.d ? y : x), { d: 9 });
  H.flats.forEach((f, i) => { if (f.label !== 'door' && f.label !== 'window') return; const c = middle(f.pts), z = f.pts.map((p) => p[2]), lo = Math.min(...z), hi = Math.max(...z), w = Math.max(...f.pts.map((p) => dist(p, f.pts[0]))), at_ = near(c); if (at_.d > 0.3) return; const m = new Mesh(); frame4(m, f.pts, 0.03, hex(f.label === 'door' ? DOOR : GLASS)); keep(`h${i}`, m, at_.room); const inn = [-at_.dir[1], at_.dir[0]]; H.signs.push(flatSign(label([f.label === 'door' ? 'Door' : 'Window', `${size(w, true)} × ${size(hi - lo, true)}`]), [...add(c, mulp(inn, 0.07)), f.label === 'door' ? lo + 1.5 : (lo + hi) / 2], inn, at_.room)); });
  r.shown.forEach(({ t, of }, i) => {
    const m = new Mesh(), c = hex(PIECE), glow = hex('#9fd0ff', 0.2), room = r.rooms.findIndex((o) => inside([t.x, t.y], outline(o))); let top = 0;
    for (const b of of) { const n = [-b.ax[1], b.ax[0]], T = (x, y) => add([b.x, b.y], add(mulp(b.ax, x), mulp(n, y))), w = b.w / 2, d = b.d / 2, z0 = b.z0, z1 = b.z0 + b.h, q = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => T(x, y)); m.box(T, -w, -d, z0, w, d, z1, glow); q.forEach((p, k) => { const e = q[(k + 1) % 4]; bar(m, [...p, z0], [...e, z0], 0.01, c); bar(m, [...p, z1], [...e, z1], 0.01, c); bar(m, [...p, z0], [...p, z1], 0.01, c); }); top = Math.max(top, z1); }
    keep(`t${i}`, m, room); const c0 = mulp(of.reduce((s, b) => add(s, [b.x, b.y]), [0, 0]), 1 / of.length); H.signs.push({ room, plate: label([nameOf(t), `${size(t.w, true)} × ${size(t.d, true)}`]), p: [...c0, top + 0.16] });
  });
  const what = H.names.length; if (H.lit == null || what !== H.what) { H.what = what; H.lit = H.time; } H.built = (H.built ?? 0) + 1;
}

// ---------- the panel ----------
const many = (n, one, more = `${one}s`) => (n === 1 ? `1 ${one}` : `${n} ${more}`), list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
function words() {
  const r = H.result, two = r?.rooms.length > 1;
  if (H.step === 'found') { const h = r.rooms.flatMap((o) => o.holes), n = (k) => h.filter((o) => o.kind === k).length, doors = n('door'), wins = n('window'); return { title: two ? `${r.rooms.length} rooms` : r.rooms[0].name, big: surface(r.rooms.reduce((s, o) => s + area(o.pts), 0)), text: `${list([many(r.rooms.reduce((s, o) => s + o.pts.length, 0), 'wall'), doors && many(doors, 'door'), wins && many(wins, 'window'), r.things.length && many(r.things.length, 'piece of furniture', 'pieces of furniture')].filter(Boolean))}.${H.asked ? '' : ' For another room, walk over there and scan again.'}`, keys: [['use', two ? 'Use these rooms' : 'Use this room'], H.asked || !H.s.initiateRoomCapture ? ['leave', 'Close'] : ['learn', 'Scan again']] }; }
  return { look: { title: 'Looking for your room', text: 'Look around slowly. This takes a few seconds.', keys: [['leave', 'Close']] }, new: { title: 'Your Quest doesn’t know this room yet', text: 'It has to see the walls, the floor and the furniture once. It shows you how.', keys: [['learn', 'Start'], ['leave', 'Close']] }, learn: { title: 'Do what your Quest says', text: 'When the room is done, it appears here.', keys: [] }, cant: { title: 'Scan this room in the settings', text: 'Open Settings, then Environment setup, then Space setup. Come back here when the room is done.', keys: [['leave', 'Close']] }, blocked: { title: 'This page may not see your room', text: 'Close this, allow spatial data for this page in the browser, and start again.', keys: [['leave', 'Close']] }, going: { title: 'One moment', text: 'Making the plan.', keys: [] } }[H.step];
}
const wrapText = (x, t, w) => { const out = ['']; for (const p of t.split(' ')) { const s = out.at(-1) ? `${out.at(-1)} ${p}` : p; if (x.measureText(s).width > w && out.at(-1)) out.push(p); else out[out.length - 1] = s; } return out; };
function panel() {
  const k = H.panel, t = words(), W = 1024, P = 64; H.keys = []; k.paint((x, w, h) => {
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect(0, 0, w, h, 60); x.fill(); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; let y = P + 58;
    x.fillStyle = INK; x.font = `800 60px ${FONT}`; for (const l of wrapText(x, t.title, W - 2 * P)) { x.fillText(l, P, y); y += 68; }
    if (t.big) { x.font = `800 104px ${FONT}`; x.fillText(t.big, P, y + 44); y += 112; }
    x.fillStyle = '#4a5d74'; x.font = `400 41px ${FONT}`; y += 4; for (const l of wrapText(x, t.text, W - 2 * P)) { x.fillText(l, P, y); y += 53; }
    const n = t.keys.length, gap = 24, bw = (W - 2 * P - gap * (n - 1)) / Math.max(1, n); t.keys.forEach(([id, name], i) => { const X = P + i * (bw + gap), Y = h - P - 124, on = H.over === id; x.fillStyle = i ? (on ? '#d3dfec' : '#e9eff6') : on ? '#2b4a73' : INK; x.beginPath(); x.roundRect(X, Y, bw, 124, 34); x.fill(); x.fillStyle = i ? INK : '#fff'; x.font = `600 47px ${FONT}`; x.textAlign = 'center'; x.fillText(name, X + bw / 2, Y + 78, bw - 30); x.textAlign = 'left'; H.keys.push({ id, x: X / W, y: Y / h, w: bw / W, h: 124 / h }); });
  }, [W, t.big ? 660 : t.keys.length ? 560 : 330]);
}
const step = (s) => { if (H.step === s) return; H.step = s; H.since = H.time; H.over = null; panel(); };

/** The panel floats low in front of you, and comes along when you turn or walk away from it. */
function follow(C, F, dt) {
  const level = Math.hypot(F[0], F[1]) > 0.35 || !H.seat, yaw = level ? Math.atan2(F[1], F[0]) : H.seat.yaw, here = [C[0], C[1]]; if (!H.seat) H.seat = { yaw, at: here, z: C[2] }; const s = H.seat, off = wrap(yaw - s.yaw), far = dist(here, s.at); if (Math.abs(off) > 40 * RAD || far > 0.5 || Math.abs(C[2] - s.z) > 0.25) s.go = true;
  if (s.go) { const k = 1 - Math.exp(-dt * 5); s.yaw += off * k; s.at = add(s.at, mulp(sub(here, s.at), k)); s.z += (C[2] - s.z) * k; if (Math.abs(off) < 3 * RAD && far < 0.03) s.go = false; }
  const p = [s.at[0] + Math.cos(s.yaw) * 0.92, s.at[1] + Math.sin(s.yaw) * 0.92, s.z - 0.4], n = v3.unit(v3.sub([s.at[0], s.at[1], s.z], p)), r = v3.unit(v3.cross([0, 0, 1], n)); H.seat.n = n; Object.assign(H.board, { p, r, u: v3.cross(n, r) });
}
/** Where a pointer hits the panel: how far away, and which button is there. */
function hit(o, d) { const b = H.board, n = H.seat?.n, k = n && v3.dot(d, n); if (!k || k > -0.05) return null; const t = v3.dot(v3.sub(b.p, o), n) / k; if (t < 0) return null; const q = v3.sub(v3.add(o, v3.by(d, t)), b.p), x = v3.dot(q, b.r) / b.plate.w + 0.5, y = 0.5 - v3.dot(q, b.u) / b.plate.h; if (x < -0.02 || x > 1.02 || y < -0.02 || y > 1.02) return null; const m = 0.012; return { t, p: v3.add(o, v3.by(d, t)), key: H.keys.find((c) => x > c.x - m && x < c.x + c.w + m && y > c.y - m && y < c.y + c.h + m)?.id ?? null }; }
const aim = (f, src) => { const q = src.targetRaySpace && f.getPose(src.targetRaySpace, H.ref); if (!q) return null; const m = q.transform.matrix; return { o: at(m, 0, 0, 0), d: v3.unit(way(m, 2).map((v) => -v)) }; };

// ---------- buttons ----------
async function press(id) {
  if (!H || performance.now() - (H.pressed ?? -9e9) < 500) return; H.pressed = performance.now(); const me = H;
  if (id === 'leave') { H.gone = true; H.s.end().catch(() => {}); return; }
  if (id === 'use') { step('going'); H.sure = true; H.pin = true; return; } // the next picture keeps the spot, then it ends
  if (id === 'learn') { H.asked = true; step('learn'); try { await H.s.initiateRoomCapture(); if (H === me) { H.again = true; H.back = true; step('look'); } } catch { if (H === me) { if (H.result?.rooms.length) step('found'); else step('cant'); } } }
}
/** Asks the headset to remember one spot, so a room scanned later lands next to this one, where it really is. */
async function pin(f) {
  const r = H.result, me = H, c = r.seen[0].pts.reduce((s, p) => add(s, mulp(p, 1 / r.seen[0].pts.length)), [0, 0]), wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); let id = null;
  if (H.spot && H.fix) { me.kept = H.spot; } else try { const a = await f.createAnchor?.(new XRRigidTransform({ x: c[0], y: 0, z: -c[1] }), H.ref); id = a && await Promise.race([a.requestPersistentHandle?.(), wait(1500)]); } catch { /* the plan is fine without it */ }
  if (id) { const p = rot(c, r.turn); me.kept = { id, x: p[0], y: p[1], turn: r.turn }; } me.s.end().catch(() => {});
}

// ---------- every picture ----------
function tick(time, f) {
  const me = H; if (!me || f.session !== me.s) return; me.s.requestAnimationFrame(tick); const v = f.getViewerPose(me.ref), g = me.p.g, dt = clamp((time - me.time) / 1000, 0, 0.1); if (me.time && time - me.time > 1000) me.since += time - me.time; me.time = time; const layer = me.s.renderState.baseLayer; g.bindFramebuffer(g.FRAMEBUFFER, layer.framebuffer); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); if (!v) return;
  if (me.first == null) { me.first = time; me.since = time; }
  // the room, a few times a second
  if (time - (me.asked_ ?? -9e9) > 280 && me.step !== 'going') {
    me.asked_ = time; const names = me.s.enabledFeatures, may = told(f, 'detectedPlanes') != null && (!names || Array.from(names).includes('plane-detection')); let r = me.result;
    if (may) { const fresh = remember(read(f)), late = !!me.spot && !me.fix && !!settled(f); if ((fresh || late) && me.now) { r = understand(f); if (r.rooms.length) { me.result = r; light(r); tie(f); if (me.step === 'found') panel(); } } }
    if (me.result?.rooms.length && (me.step === 'look' || me.step === 'new' || me.step === 'cant' || (me.step === 'learn' && me.back)) && time - me.since > 500) step('found');
    else if (me.step === 'look' && time - me.since > (may ? 6500 : 2500)) step(!may ? 'blocked' : me.s.initiateRoomCapture && !me.asked ? 'new' : 'cant');
  }
  if (me.pin) { me.pin = false; pin(f); }
  const m = v.transform.matrix, C = at(m, 0, 0, 0), F = way(m, 2).map((q) => -q); follow(C, F, dt);
  // pointers: a thin ray from every hand or controller, and a dot where it meets the panel
  const rays = []; let over = null; for (const src of me.s.inputSources) { if (src.targetRayMode === 'gaze' || src.targetRayMode === 'screen') continue; const a = aim(f, src); if (!a) continue; const h = hit(a.o, a.d); rays.push({ ...a, l: src.targetRayMode === 'tracked-pointer' ? (h ? h.t : 0.35) : 0, h }); if (h?.key) over = h.key; } if (over !== me.over) { me.over = over; panel(); }
  const lit = me.lit == null ? 0 : (time - me.lit) / 1000, home = me.result?.seen.findIndex((o) => inside([C[0], C[1]], o.pts)) ?? -1, mine = (room) => home < 0 || room === home, // of the other rooms only the walls shine through
    names = me.names.slice(0, Math.floor(lit * 26)).filter((n) => n[0] !== 't' || mine(me.rooms.get(n))), signs = me.signs.filter((s) => mine(s.room) && (!s.n || dotp(s.n, sub(C, s.p)) > 0)).map((s, i) => { const a = clamp((lit - 0.5 - i * 0.05) * 4, 0, 1); const big = clamp(Math.hypot(...v3.sub(s.p, C)) / 2.1, 0.45, 2); return { ...(s.r ? s : flatSign(s.plate, s.p, unit(sub(C, s.p)))), a, big }; }).filter((s) => s.a > 0.01).sort((a, b) => Math.hypot(...v3.sub(b.p, C)) - Math.hypot(...v3.sub(a.p, C)));
  const moved = drift(f); for (const eye of v.views) {
    const b = layer.getViewport(eye); g.viewport(b.x, b.y, b.width, b.height); const E = times(eye.projectionMatrix, eye.transform.inverse.matrix), M = times(E, LAID), R = moved ? times(times(E, moved), LAID) : M; me.p.draw(R, names); me.plates.draw(R, signs); me.plates.draw(M, [me.board]);
    for (const { o, d, l, h } of rays) { const s = v3.unit(v3.cross(d, Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), u = v3.cross(s, d); g.clear(g.DEPTH_BUFFER_BIT); if (l) me.p.draw(times(M, new Float32Array([...s, 0, ...v3.by(d, l), 0, ...u, 0, ...o, 1])), ['ray']); if (h) { const { r, u: w } = me.board, n = me.seat.n; me.p.draw(times(M, new Float32Array([...r, 0, ...w, 0, ...n, 0, ...v3.add(h.p, v3.by(n, 0.004)), 1])), ['dot']); } }
  }
}

/**
 * Starts a scan; has to be called straight from a click. `spot` is the spot an earlier scan of the same plan kept.
 * Resolves to { rooms, things, fixed, spot, sure }, where `sure` says that the button was pressed, or to { why } when nothing came of it.
 */
export async function scan({ spot = null } = {}) {
  if (H) return { why: 'busy' }; let s; const letters = Promise.all([400, 600, 800].map((w) => document.fonts.load(`${w} 40px ${FONT}`).catch(() => {})));
  try { s = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['local-floor'], optionalFeatures: ['plane-detection', 'mesh-detection', 'anchors', 'unbounded'] }); } catch (e) { return { why: e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'denied' : 'failed', what: String(e.message ?? e) }; }
  let end; const over = new Promise((ok) => { end = ok; }); s.addEventListener('end', () => end());
  try {
    const canvas = document.createElement('canvas'), p = new Painter(canvas, { xrCompatible: true }); await p.g.makeXRCompatible?.(); await letters; s.updateRenderState({ baseLayer: new XRWebGLLayer(s, p.g, { framebufferScaleFactor: clamp(XRWebGLLayer.getNativeFramebufferScaleFactor?.(s) || 1, 1, 1.5) }), depthNear: 0.05, depthFar: 60 }); const ref = await s.requestReferenceSpace('local-floor');
    const ray = new Mesh(), dot = new Mesh(), white = hex('#ffffff'); ray.box((x, y) => [x, y], -0.0016, 0.03, -0.0016, 0.0016, 1, 0.0016, white); dot.tube((x, y) => [x, y], 0, 0, 0, 0.001, 0.0085, 0.0085, hex(RED), null, 20); p.load('ray', ray); p.load('dot', dot);
    H = { s, p, ref, plates: new Plates(p.g), panel: new Plate(p.g, 1024, 1024, 0.56), signs: [], names: [], sizes: new WeakMap(), past: [], now: null, time: 0, spot, result: null }; H.board = { plate: H.panel }; const me = H; step('look');
    ref.addEventListener?.('reset', () => { me.past = []; me.seat = null; me.again = true; me.fix = null; }); if (spot) s.restorePersistentAnchor?.(spot.id).then((a) => { me.mark = a; }, () => {});
    s.addEventListener('select', (e) => { const a = aim(e.frame, e.inputSource), h = a && me.seat && hit(a.o, a.d); if (h?.key) press(h.key); }); s.requestAnimationFrame(tick);
  } catch (e) { H = null; s.end().catch(() => {}); await over; return { why: 'failed', what: String(e.message ?? e) }; }
  await over; const { result: r, sure, kept, fix, gone, step: last } = H; H.p.free(); H = null;
  if (!r?.rooms.length || (gone && !sure)) return { why: last === 'blocked' ? 'blocked' : 'left' }; return { rooms: r.rooms, things: r.things, turn: r.turn, fixed: !!fix, spot: kept ?? null, sure: !!sure };
}
/** For the tests. */
export const peek = () => H;

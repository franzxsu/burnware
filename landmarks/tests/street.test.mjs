// Finding the exact spot in a street. A made-up street is drawn as a camera would see it from the true spot. The app only gets a map
// with wrong heights, a location some metres off and a compass that's far off.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Street, around, pack } from '../js/street.js'; import { Walk } from '../js/eye.js'; import { facing } from '../js/look.js'; import { guess } from '../js/see.js'; import { RAD, wrap } from '../js/geo.js';

const dice = (s) => () => (s = (s * 48271) % 2147483647) / 2147483647;
/** Two streets that cross, with houses of 2 to 9 floors along them. */
function town(seed) {
  const r = dice(seed), out = [], row = (x0, y0, dx, dy, deep) => { let a = 0; while (a < 200) { const w = 7 + r() * 12, h = 6 + r() ** 2 * 24, x = x0 + dx * a, y = y0 + dy * a, X = x + dx * (w - 0.6) + dy * deep, Y = y + dy * (w - 0.6) - dx * deep; if (r() > 0.06) out.push({ p: Float32Array.of(Math.min(x, X), Math.min(y, Y), Math.max(x, X), Math.min(y, Y), Math.max(x, X), Math.max(y, Y), Math.min(x, X), Math.max(y, Y)), h }); a += w; } };
  for (const s of [1, -1]) for (const [x, deep] of [[4.5, 13], [-4.5, -13]]) row(x, s * 7, 0, s, s * deep); for (const s of [1, -1]) for (const [y, deep] of [[7, -14], [-7, 14]]) row(s * 20, y, s, 0, s * deep); return out;
}
const from = (list, x, y) => list.map((b) => { const p = b.p.map((v, i) => v - (i % 2 ? y : x)); let near = 1e9; for (let i = 0; i < 8; i += 2) { const j = (i + 2) % 8, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], t = Math.min(1, Math.max(0, -(p[i] * dx + p[i + 1] * dy) / (dx * dx + dy * dy))); near = Math.min(near, Math.hypot(p[i] + t * dx, p[i + 1] + t * dy)); } return { ...b, p, near, z: 0 }; });
/** The whole round view from a spot, half a degree per dot: walls with windows under a sky that gets lighter towards the horizon. */
function view(list, dark) {
  const W = 720, H = 210, out = new Uint8Array(W * H * 3); for (let i = 0; i < W; i++) {
    const s = Math.sin(i * RAD / 2), c = Math.cos(i * RAD / 2), hit = []; list.forEach((b, k) => { let d = 1e9, along = 0; for (let a = 0; a < 8; a += 2) { const e = (a + 2) % 8, dx = b.p[e] - b.p[a], dy = b.p[e + 1] - b.p[a + 1], q = s * dy - c * dx; if (Math.abs(q) < 1e-6) continue; const t = (b.p[a] * dy - b.p[a + 1] * dx) / q, u = (b.p[a] * c - b.p[a + 1] * s) / q; if (t > 0.3 && u >= 0 && u <= 1 && t < d) { d = t; along = u * Math.hypot(dx, dy) + a; } } if (d < 1e9) hit.push([d, b.h, k, along]); }); hit.sort((a, b) => a[0] - b[0]);
    for (let j = 0; j < H; j++) { const el = 80 - (j + 0.5) / 2, z = (d) => 1.6 + d * Math.tan(el * RAD), b = hit.find(([d, h]) => z(d) < h && z(d) >= 0), o = (j * W + i) * 3; let v; if (b) { const y = z(b[0]), wall = 70 + ((b[2] * 37) % 90), lit = y % 3.2 > 1 && y % 3.2 < 2.4 && b[3] % 2.6 > 0.6; v = dark ? (lit && (b[2] + Math.floor(y / 3.2) + Math.floor(b[3] / 2.6)) % 3 ? [230, 200, 130] : [34, 33, 34]) : lit ? [45, 55, 65] : [wall, wall * 0.96, wall * 0.9]; } else if (el < 0) v = dark ? [40, 38, 38] : [85, 85, 88]; else { const t = el / 80; v = dark ? [14, 13, 17] : [200 - 110 * t, 215 - 75 * t, 235 - 25 * t]; } out.set(v, o); }
  } return { W, H, out };
}
/** Pictures while turning by `deg` degrees at 30 degrees a second. The phone's own north is `made` off, and its camera a little late. */
function turnAround(V, deg, { start = 20, made = 137, late = 0, seed = 5 } = {}) {
  const r = dice(seed), w = 90, h = 160, f = 80 / Math.tan(69 * RAD / 2), n = Math.round(deg / 6), shots = []; for (let i = -2; i < n + 3; i++) {
    const az = start + Math.min(n, Math.max(0, i)) * 6, el = 13 + 4 * Math.sin(i / 5), turn = i >= 0 && i < n ? 30 : 0, v = facing(az, el), data = new Uint8ClampedArray(w * h * 4), light = 0.9 + 0.25 * Math.sin(i / 6); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (x + 0.5 - w / 2) / f, b = (h / 2 - y - 0.5) / f, d = [0, 1, 2].map((q) => v.ahead[q] + v.right[q] * a + v.up[q] * b), A = Math.floor(((Math.atan2(d[0], d[1]) / RAD + 360) % 360) * 2) % V.W, E = Math.min(V.H - 1, Math.max(0, Math.floor((80 - Math.atan2(d[2], Math.hypot(d[0], d[1])) / RAD) * 2))), o = (E * V.W + A) * 3, noise = (r() - 0.5) * 8; for (let q = 0; q < 3; q++) data[(y * w + x) * 4 + q] = V.out[o + q] * light + noise; }
    shots.push({ img: { w, h, data }, view: facing(az - made + turn * late, el), turn, t: 3 + i / 5 });
  } return { shots, f, north: made };
}
/** The map: half of the heights are guesses. */
const map = (list, seed) => { const r = dice(seed); return list.map((b) => { const sure = r() < 0.5; return { ...b, sure, cls: '', h: sure ? b.h * (0.94 + r() * 0.12) : 7 }; }); };
const AT = [0.8, -1.5], OFF = [-7, 5], real = (t) => from(t, ...AT), known = (t) => { const l = map(from(t, AT[0] + OFF[0], AT[1] + OFF[1]), 11); guess(l); return around(l, 1.6); }; // the location is 8.6 m off
const look = (t, turn, night = 0) => { const S = new Street(), l = known(t); S.set(pack(l, 1.6)); for (const s of turn.shots) S.add(s.img, s.view, turn.f, s.t, s.turn); return [S.solve({ about: turn.north - 21, doubt: 25, far: 12, night }), l, S]; };

test('one turn in a street, and the spot and the direction are known', () => {
  for (const seed of [3, 8]) { const t = town(seed), turn = turnAround(view(real(t)), 360), [r] = look(t, turn); assert.ok(Math.abs(wrap(r.north - turn.north)) < 1.5, `direction ${wrap(r.north - turn.north).toFixed(1)} off`); assert.ok(Math.hypot(r.e + OFF[0], r.n + OFF[1]) < 2.5, `spot ${Math.hypot(r.e + OFF[0], r.n + OFF[1]).toFixed(1)} m off`); assert.ok(r.sure > 0.95); }
});
test('at night too', () => { const t = town(3), turn = turnAround(view(real(t), true), 360), [r] = look(t, turn, 1); assert.ok(Math.abs(wrap(r.north - turn.north)) < 2 && Math.hypot(r.e + OFF[0], r.n + OFF[1]) < 3 && r.sure > 0.95, JSON.stringify(r)); });
test('a guessed height is put right by what the camera sees', () => {
  const t = town(3), turn = turnAround(view(real(t)), 360), [r, l] = look(t, turn), off = (h, b) => Math.abs(h / t[from(t, AT[0] + OFF[0], AT[1] + OFF[1]).findIndex((o) => o.p.every((v, i) => v === b.p[i]))].h - 1), mid = (a) => a.sort((x, y) => x - y)[a.length >> 1], some = r.roofs.filter(([i]) => !l[i].sure); assert.ok(some.length > 4); assert.ok(mid(some.map(([i, top]) => off(top + 1.6, l[i]))) < mid(some.map(([i]) => off(l[i].h, l[i]))) * 0.6);
});
test('a single wall is not enough, and it says so', () => { const t = town(3), turn = turnAround(view(real(t)), 6, { start: 88 }), [r] = look(t, turn); assert.ok(!r || r.sure < 0.95, `sure ${r?.sure}`); });
test('notices how late the camera is', () => { const t = town(8), turn = turnAround(view(real(t)), 180, { late: 0.08 }), [r, , S] = look(t, turn); assert.ok(Math.abs(S.late - 0.08) < 0.02, `measured ${S.late.toFixed(3)}`); assert.ok(Math.abs(wrap(r.north - turn.north)) < 1.5); });
test('says nothing until it is sure, moves along with the map, and forgets what you saw before you walked on', () => {
  const t = town(3), turn = turnAround(view(real(t)), 360), W = new Walk(), m = { compass: [turn.north - 21, 25], held: null, gps: [0, 0, 12], at: [0, 0, 12], moving: false, night: 0 }; W.set(pack(known(t), 1.6), 40, -74, 1); let first = null, seen = 0;
  for (const s of turn.shots) { const r = W.see(s.img, s.view, 69, { ...m, t: s.t, turn: s.turn }); if (r && !first) { first = r; seen = W.last.cols; } } assert.ok(first?.first); assert.ok(seen > 60, 'not from the first glance'); assert.ok(Math.abs(wrap(W.lock.north - turn.north)) < 1.5); assert.equal(first.no, 1);
  const { e, n } = W.lock; W.set(pack(known(t), 1.6), 40, -74 + 10 / 111195 / Math.cos(40 * RAD), 2); assert.ok(Math.abs(W.lock.e - e + 10) < 0.1 && Math.abs(W.lock.n - n) < 0.1, 'the middle of the map moved 10 m, so the spot is 10 m farther west in it');
  const last = turn.shots.at(-1); W.see(last.img, last.view, 69, { ...m, t: last.t + 1, turn: 0, moving: true }); assert.ok(W.street.shots.every((s) => s.t >= last.t - 2)); W.hand = true; assert.equal(W.see(last.img, last.view, 69, { ...m, t: last.t + 9, turn: 0 }), null, 'after lining up by hand it stays out of it');
});

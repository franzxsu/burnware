// Pretend people measure pretend rooms, and the plan has to come out close to the truth.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { Feel, Lift } from '../js/feel.js'; import { RAD, area, dist, quat, axes, aimOf } from '../js/math.js'; import { finish, locate, quick, solve, stand } from '../js/solve.js';
import { Body, Person, angles, hold, nor, reseed, uni } from './person.mjs';
const BOX = [[0, 0], [3.4, 0], [3.4, 4.6], [0, 4.6]], ELL = [[0, 0], [4.4, 0], [4.4, 2.6], [2.1, 2.6], [2.1, 5], [0, 5]], median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], walls = (p) => p.map((a, i) => dist(a, p[(i + 1) % p.length]));
/** Everything the app does, without the screen. `top`: corners tapped at the ceiling. */
function measured(pts, { back = false, close = true, top = [], only = pts.length, ...o } = {}) {
  const room = { pts: back ? [pts[0], ...pts.slice(1).reverse()] : pts, stand0: o.at ?? [1.2, 1.4], roof: 2.6 }, me = new Person(room, o), f = new Feel(), l = new Lift(f), out = (e) => { f.turn(e.o, e.t); f.move(e.m, e.t); l.step(e.t); };
  me.lie(out); me.lift(out); assert.equal(l.state, 'done'); const taps = []; f.since(); const ask = [...room.pts.keys()].slice(0, only); if (close) ask.push(0);
  for (const c of ask) for (const high of top.includes(c) && !taps.some((t) => t.top) ? [false, true] : [top.includes(c)]) { me.aim([...room.pts[c], high ? 2.6 : 0], out); const a = f.aim(me.b.t), m = f.since(); taps.push({ c, top: high, az: a.az, el: a.el, t: me.b.t, move: taps.length ? m : null }); }
  return { r: finish({ taps, corners: pts.length, height: [l.height, l.off, l.el], square: o.square ?? 'auto' }), truth: walls(pts), l, me };
}
const errors = (n, pts, o) => { const e = []; let failed = 0; for (let i = 0; i < n; i++) { reseed(100 + i); try { const { r, truth } = measured(pts, { ...o, ios: i % 2 === 0 }); walls(r.pts).forEach((w, k) => e.push(Math.abs(w - truth[k]) / truth[k])); } catch { failed++; } } assert.ok(failed <= n * 0.1, `${failed} of ${n} gave up`); e.sort((a, b) => a - b); return { mid: median(e), most: e[Math.floor(e.length * 0.9)] }; };

test('the browser’s three angles come back as the same attitude', () => {
  for (let i = 0; i < 200; i++) { reseed(i); const az = uni(-3, 3), el = uni(-85, 70) * RAD, R = hold(az, el, uni(-0.4, 0.4)), q = quat(...angles(R)), X = axes(q); for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) assert.ok(Math.abs(X[k][j] - R[j][k]) < 1e-9); const a = aimOf(q); assert.ok(Math.abs(a.el - el) < 1e-9); }
});
test('lifting the phone off the floor gives its height, on both kinds of phone', () => {
  const e = []; for (let i = 0; i < 60; i++) { reseed(i); const b = new Body({ ios: i % 2 === 0 }), f = new Feel(), l = new Lift(f), out = (x) => { f.turn(x.o, x.t); f.move(x.m, x.t); l.step(x.t); }; b.go({}, 1.2, out); b.go({ p: [0.1, 0.2, uni(1.1, 1.6)], el: -30 * RAD }, uni(1.1, 2.1), out, 1); b.go({}, 1.4, out); if (l.state === 'done') e.push(Math.abs(l.height - b.now.pose.p[2])); }
  assert.ok(e.length > 55, `${e.length} of 60 worked`); assert.ok(median(e) < 0.025, `typical ${median(e)}`);
});
test('a phone that isn’t lying flat is never taken for one that is', () => { reseed(1); const b = new Body(), f = new Feel(), l = new Lift(f), out = (x) => { f.turn(x.o, x.t); f.move(x.m, x.t); l.step(x.t); }; b.pose.el = -50 * RAD; b.lying = false; b.go({}, 3, out); assert.equal(l.state, 'lay'); });
test('a normal room is typically within 3%, and nine walls in ten within 6%', () => { const e = errors(60, BOX); assert.ok(e.mid < 0.03 && e.most < 0.06, JSON.stringify(e)); });
test('so is an L-shaped one, tapped the other way around', () => { const e = errors(40, ELL, { back: true }); assert.ok(e.mid < 0.035 && e.most < 0.08, JSON.stringify(e)); });
test('three corners are enough for a rectangle', () => { const e = errors(40, BOX, { only: 3, close: false }); assert.ok(e.mid < 0.035 && e.most < 0.07, JSON.stringify(e)); });
test('hidden corners can be tapped at the ceiling', () => { const e = errors(40, BOX, { top: [1, 2] }); assert.ok(e.mid < 0.04 && e.most < 0.09, JSON.stringify(e)); reseed(3); assert.ok(Math.abs(measured(BOX, { top: [1, 2] }).r.roof - 2.6) < 0.3); });
test('one real length makes the whole room better', () => {
  const e = []; for (let i = 0; i < 40; i++) { reseed(i + 7); let m; try { m = measured(BOX); } catch { continue; } const s = finish({ ...m.r.input, lengths: { 1: 4.6 } }), w = walls(s.pts); assert.ok(Math.abs(w[1] - 4.6) < 0.01); e.push(Math.abs(w[0] - 3.4) / 3.4); } assert.ok(median(e) < 0.02, `typical ${median(e)}`);
});
test('corners are exactly square, unless the room isn’t', () => {
  reseed(5); const { r } = measured(ELL); r.pts.forEach((p, i, a) => { const b = a[(i + 1) % a.length], c = a[(i + 2) % a.length], d = (b[0] - p[0]) * (c[0] - b[0]) + (b[1] - p[1]) * (c[1] - b[1]); assert.ok(Math.abs(d) < 1e-6); });
  reseed(6); const odd = [[0, 0], [4, 0], [4, 2.6], [2.7, 4.4], [0, 4.4]], s = measured(odd).r; assert.ok(Math.abs(area(s.pts) - area(odd)) / area(odd) < 0.12); assert.equal(s.square.filter(Boolean).length, 4);
});
test('two or three known corners tell where you stand', () => {
  for (let i = 0; i < 20; i++) { reseed(i); const at = [uni(1, 2.4), uni(1, 3.4)], turn = uni(-3, 3), h = uni(1.2, 1.6), g = { reach: 0.41, dip: 0.17, level: -30 * RAD, height: h }, taps = [0, 1, 2].map((c) => { let az = 0, el = -0.4; for (let k = 0; k < 40; k++) { const s = stand(g, az, el), x = BOX[c][0] - at[0] - s[0], y = BOX[c][1] - at[1] - s[1]; az = Math.atan2(y, x); el = Math.atan2(-s[2], Math.hypot(x, y)); } return { p: BOX[c], az: az - turn + nor(0.2) * RAD, el: el + nor(0.2) * RAD }; }); const r = locate(taps, [1.4, 0.14]); assert.ok(dist(r.at, at) < 0.12, `${r.at} ${at}`); assert.ok(Math.abs(Math.atan2(Math.sin(r.turn - turn), Math.cos(r.turn - turn))) < 3 * RAD); }
});
test('aiming level or at the sky never gives a corner', () => { const g = { reach: 0.4, dip: 0.2, height: 1.4, level: -0.5 }; assert.equal(quick(g, 0, 0), null); assert.equal(quick(g, 0, 0.4), null); assert.ok(quick(g, 0, -0.5)[0] > 1); assert.equal(solve({ taps: [], corners: 1, height: [1.4, 0.03] }), null); });

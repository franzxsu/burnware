// From what a headset reports to a plan. scans.json holds five real rooms that come with Meta's headset simulator
// (@iwer/sem, MIT licence, © Meta Platforms); the other rooms here are made up, with the faults that scans have.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { area, area2, dist, inside, rot, simple } from '../js/math.js';
import { corners, outline, trouble, walls } from '../js/shape.js';
import { kindOf, plan } from '../js/known.js';

const SCANS = JSON.parse(readFileSync(new URL('./scans.json', import.meta.url))), near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what ?? ''} ${a} instead of ${b}`);
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, off = (s) => (rnd() + rnd() + rnd() - 1.5) * s;
const mix = (a) => a.map((v) => [rnd(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
/** A made-up scan: walls in any order and either way around, every piece a little off, and the whole thing turned. */
function scan(pts, { turn = 0, at = [0, 0], fault = 0.02, holes = [], things = [], skip = [], roof = 2.6 } = {}) {
  const T = (p) => { const q = rot(p, turn); return [q[0] + at[0], q[1] + at[1]]; }, stand = (label, a, b, z0, z1) => { const [p, q] = (rnd() < 0.5 ? [a, b] : [b, a]).map((v) => T([v[0] + off(fault), v[1] + off(fault)])); return { label, pts: [[...p, z0], [...q, z0], [...q, z1], [...p, z1], [...p, z0]] }; };
  const flats = pts.map((a, i) => (skip.includes(i) ? null : stand('wall', a, pts[(i + 1) % pts.length], 0, roof))).filter(Boolean); for (const [kind, i, s, w, z0, z1] of holes) { const a = pts[i], b = pts[(i + 1) % pts.length], l = dist(a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; flats.push(stand(kind, [a[0] + u[0] * s, a[1] + u[1] * s], [a[0] + u[0] * (s + w), a[1] + u[1] * (s + w)], z0, z1)); }
  const x = pts.map((p) => p[0]), y = pts.map((p) => p[1]), B = [[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)], [Math.min(...x), Math.max(...y)]].map(T); flats.push({ label: 'floor', pts: B.map((p) => [...p, 0]) }, { label: 'ceiling', pts: B.map((p) => [...p, roof]) });
  return { flats: mix(flats), boxes: things.map(([label, cx, cy, w, d, h, t = 0, z0 = 0]) => { const c = T([cx, cy]); return { label, x: c[0], y: c[1], z0, w, d, h, ax: rot([1, 0], t + turn) }; }) };
}
const L = [[0, 0], [4.2, 0], [4.2, 2.6], [2.4, 2.6], [2.4, 5.1], [0, 5.1]];
const lengths = (r) => walls(r).map((w) => w.len), cycle = (a, b) => Math.min(...a.map((_, k) => Math.max(...a.map((v, i) => Math.abs(v - b[(i + k) % b.length])))));

test('the five real scans become the rooms they are', () => {
  const want = { living_room: [6, 25.7, 0, 2, 'Living room'], meeting_room: [8, 21.2, 1, 5, 'Room'], music_room: [6, 27.7, 1, 2, 'Living room'], office_small: [4, 5.9, 1, 1, 'Room'], office_large: [8, 13.2, 2, 1, 'Living room'] };
  for (const [n, [sides, size, doors, windows, name]] of Object.entries(want)) {
    const r = plan(SCANS[n].flats, SCANS[n].boxes), [o] = r.rooms, count = (k) => o.holes.filter((h) => h.kind === k).length; assert.equal(r.rooms.length, 1, n); assert.equal(o.pts.length, sides, n); near(area(o.pts), size, 0.06, n); assert.deepEqual([count('door'), count('window'), o.name], [doors, windows, name], n);
    assert.ok(area2(o.pts) > 0 && simple(o.pts)); for (const w of walls(o)) assert.ok(Math.min(Math.abs(w.dir[0]), Math.abs(w.dir[1])) < 1e-3, `${n}: a wall isn't straight`);
    for (const t of r.things) { assert.ok(inside([t.x, t.y], outline(o)), `${n}: ${t.kind} is outside`); assert.equal(trouble({ rooms: r.rooms, things: r.things }, t), null); } assert.equal(r.seen[0].from.length, sides);
  }
  assert.equal(plan(SCANS.music_room.flats, SCANS.music_room.boxes).things.filter((t) => t.kind === 'cornersofa').length, 1, 'two couches in an L are one corner sofa');
});
test('any order, any direction, a few centimetres off, turned by any angle', () => {
  const truth = L.map((p, i) => dist(p, L[(i + 1) % 6])); for (let k = 0; k < 300; k++) { const s = scan(L, { turn: rnd() * 6.28, at: [off(9), off(9)], fault: 0.03 }), r = plan(s.flats, s.boxes); assert.equal(r.rooms.length, 1); assert.equal(r.rooms[0].pts.length, 6); near(cycle(truth, lengths(r.rooms[0])), 0, 0.07, `try ${k}`); assert.ok(area2(r.rooms[0].pts) > 0); near(r.rooms[0].roof, 2.6, 1e-3); }
});
test('bays, cut corners, niches and pillars keep their shape, and a slanted wall never tilts the rest', () => {
  const shapes = [[[0, 0], [4, 0], [4, 2], [2.5, 4], [0, 4]], [[0, 0], [4, 0], [4, 2.9], [3.7, 3.2], [0, 3.2]], [[0, 0], [1, 0], [1.6, -0.6], [2.8, -0.6], [3.4, 0], [4.4, 0], [4.4, 3.5], [0, 3.5]], [[0, 0], [5, 0], [5, 3], [3.2, 3], [3.2, 3.4], [2, 3.4], [2, 3], [0, 3]], [[0, 0], [3.6, 0], [3.6, 2.7], [3.25, 2.7], [3.25, 3], [0, 3]], [[0, 0], [7, 0], [7, 1.1], [0, 1.1]], [[0, 0], [4, 0], [3.4, 3], [0, 3]]];
  for (const p of shapes) for (const [fault, tol] of [[0, 0.001], [0.01, 0.06]]) for (let k = 0; k < 40; k++) { const s = scan(p, { turn: rnd() * 6.28, fault }), r = plan(s.flats, s.boxes); assert.equal(r.rooms[0].pts.length, p.length); near(cycle(p.map((q, i) => dist(q, p[(i + 1) % p.length])), lengths(r.rooms[0])), 0, tol, JSON.stringify(p)); }
});
test('one missing wall is filled in', () => { for (let i = 0; i < 6; i++) { const s = scan(L, { skip: [i], turn: 1, fault: 0.01 }), r = plan(s.flats, s.boxes); assert.equal(r.rooms.length, 1, `without wall ${i}`); near(area(r.rooms[0].pts), area(L), 0.35, `without wall ${i}`); } });
test('without walls the floor is the room, without anything there is none', () => { const s = scan(L), r = plan(s.flats.filter((f) => f.label !== 'wall'), []); assert.equal(r.rooms.length, 1); near(area(r.rooms[0].pts), 4.2 * 5.1, 0.01); assert.deepEqual(plan([], []).rooms, []); });
test('two rooms keep their places, and the door between them swings once', () => {
  const B = [[0, 0], [3, 0], [3, 3.4], [0, 3.4]], a = scan(L, { turn: 0.4, fault: 0.01, holes: [['door', 1, 1.1, 0.8, 0, 2.05]] }), o = rot([4.32, 0], 0.4), b = scan(B, { turn: 0.4, at: o, fault: 0.01, holes: [['door', 3, 3.4 - 1.9, 0.8, 0, 2.05], ['window', 1, 1, 1.2, 0.9, 2.1]], things: [['bed', 1.5, 2.35, 1.6, 2.05, 0.55]] });
  const r = plan([...a.flats, ...b.flats], b.boxes); assert.equal(r.rooms.length, 2); const holes = r.rooms.flatMap((q) => q.holes.map((h) => h.kind)).sort(); assert.deepEqual(holes, ['door', 'gap', 'window']); assert.deepEqual(r.rooms.map((q) => q.name).sort(), ['Bedroom', 'Room']);
  const c = r.rooms.map((q) => outline(q).reduce((s, p) => [s[0] + p[0] / q.pts.length, s[1] + p[1] / q.pts.length], [0, 0])), m = (p) => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]), A = m(L), Bm = m(B); near(dist(c[0], c[1]), dist(A, [Bm[0] + 4.32, Bm[1]]), 0.05, 'distance between the rooms');
  const gap = Math.min(...walls(r.rooms[0]).flatMap((w) => walls(r.rooms[1]).filter((v) => Math.abs(w.dir[0] + v.dir[0]) + Math.abs(w.dir[1] + v.dir[1]) < 0.01).map((v) => Math.abs((v.a[0] - w.a[0]) * w.out[0] + (v.a[1] - w.a[1]) * w.out[1])))); near(gap, 0.12, 0.04, 'wall between the rooms');
});
test('a whole home at once: every room gets its own walls, however thin the ones between them', () => {
  const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; for (const t of [0.05, 0.12, 0.25]) for (let k = 0; k < 60; k++) {
    const a = 2.4 + rnd() * 2, b = 2.2 + rnd() * 2, c = 2 + rnd() * 2, h = 2.6 + rnd() * 2, cw = 1 + rnd() * 0.4, W = a + b + c + 2 * t, turn = rnd() * 6.28, home = [rect(0, 0, W, cw), rect(0, cw + t, a, h), rect(a + t, cw + t, b, h), rect(a + b + 2 * t, cw + t, c, h), [[0, -t - 3], [W * 0.55, -t - 3], [W * 0.55, -t - 1.6], [W, -t - 1.6], [W, -t], [0, -t]]];
    const r = plan(mix(home.flatMap((p) => { const s = scan(p, { turn, fault: 0.008 }); return s.flats.filter((f) => f.label === 'wall'); })), []); assert.deepEqual(r.rooms.map((o) => o.pts.length).sort(), [4, 4, 4, 4, 6]); const got = r.rooms.map((o) => area(o.pts)).sort((x, y) => x - y); home.map(area).sort((x, y) => x - y).forEach((v, i) => near(got[i], v, 0.2, `room ${i}`));
  }
});
test('a room whose walls are missing still counts, next to one that has them', () => { const a = scan(L, { fault: 0.01 }), b = scan([[0, 0], [3, 0], [3, 3], [0, 3]], { at: [6, 0], fault: 0 }), r = plan([...a.flats, ...b.flats.filter((f) => f.label !== 'wall')], []); assert.equal(r.rooms.length, 2); near(Math.min(...r.rooms.map((o) => area(o.pts))), 9, 0.05); });
test('the same wall reported twice counts once', () => { const s = scan(L, { fault: 0 }), r = plan([...s.flats, ...s.flats.filter((f) => f.label === 'wall').slice(0, 3)], []); assert.equal(r.rooms.length, 1); assert.equal(r.rooms[0].pts.length, 6); });
test('an angle from an earlier scan is kept', () => { const s = scan(L, { turn: 0.3 }), r = plan(s.flats, [], { turn: -0.3 }); near(r.turn, -0.3, 1e-9); for (const w of walls(r.rooms[0])) assert.ok(Math.min(Math.abs(w.dir[0]), Math.abs(w.dir[1])) < 1e-3); });
test('furniture stands with its back to the wall, and what is on a table is left out', () => {
  const R = [[0, 0], [5, 0], [5, 4], [0, 4]], s = scan(R, { turn: 2.2, fault: 0.01, things: [['couch', 2.5, 0.5, 2.1, 0.92, 0.8, 0.03], ['bed', 0.98, 3, 2.0, 1.6, 0.6], ['table', 4, 2.4, 1.3, 0.8, 0.74], ['lamp', 4, 2.4, 0.2, 0.2, 0.4, 0, 0.74], ['screen', 3.8, 2.4, 0.6, 0.2, 0.4, 0, 0.74], ['lamp', 4.7, 0.3, 0.3, 0.3, 1.6], ['storage', 2.6, 3.76, 1.2, 0.5, 2.1], ['screen', 4.95, 1.2, 1.3, 0.07, 0.75, Math.PI / 2, 1.1]] }), r = plan(s.flats, s.boxes), k = r.things.map((t) => t.kind).sort(); assert.deepEqual(k, ['bed150', 'box', 'sofa3', 'table4', 'tv', 'wardrobe']);
  const [o] = r.rooms; for (const kind of ['sofa3', 'bed150', 'wardrobe', 'tv']) { const t = r.things.find((q) => q.kind === kind), back = rot([0, t.d / 2], t.turn), p = [t.x + back[0], t.y + back[1]], d = Math.min(...walls(o).map((w) => Math.abs((p[0] - w.a[0]) * w.out[0] + (p[1] - w.a[1]) * w.out[1]))); near(d, 0, 0.012, `${kind}: its back is away from the wall by`); for (const q of corners(t).flat()) assert.ok(inside([q[0] * 0.999 + t.x * 0.001, q[1] * 0.999 + t.y * 0.001], outline(o)), `${kind} sticks out`); }
  const bed = r.things.find((t) => t.kind === 'bed150'); near(bed.w, 1.6, 1e-3); near(bed.d, 2, 1e-3); assert.ok(r.things.every((t) => t.real));
});
test('a door opens where it hits nothing', () => { const R = [[0, 0], [4, 0], [4, 3], [0, 3]], s = scan(R, { fault: 0, holes: [['door', 0, 0.1, 0.9, 0, 2]], things: [['storage', 0.3, 0.75, 0.5, 0.9, 1.8]] }), r = plan(s.flats, s.boxes), [h] = r.rooms[0].holes; assert.ok(h.flip || h.away); });
test('kinds go by name and size', () => { assert.deepEqual([kindOf('couch', 0.9, 0.85, 0.8), kindOf('couch', 1.6, 0.9, 0.8), kindOf('couch', 2.6, 1.8, 0.8), kindOf('table', 1.1, 0.6, 0.42), kindOf('table', 1.8, 0.9, 0.75), kindOf('bed', 0.95, 2, 0.5), kindOf('something new', 1, 1, 1)], ['armchair', 'sofa2', 'cornersofa', 'coffee', 'table6', 'bed90', 'box']); });

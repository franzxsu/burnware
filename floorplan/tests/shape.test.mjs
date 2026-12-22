// Run with:  node --test floorplan/tests/*.test.mjs
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { area, dist, rot } from '../js/math.js';
import { beside, bounds, freeAt, gaps, hold, makeRoom, nextTo, moveRoom, outline, reshape, resize, settleHoles, snap, snapRoom, span, swing, total, trouble, walls, WALL } from '../js/shape.js';
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} should be ${b}`);
const RECT = [[0, 0], [3, 0], [3, 4], [0, 4]], room = (o) => makeRoom(RECT, o), plan = (...things) => ({ rooms: [room()], things: things.map((t, i) => ({ id: `t${i}`, turn: 0, h: 0.7, ...t })) });
const L = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 5], [0, 5]];

test('a room keeps its size however it was turned, and stands upright', () => {
  for (const a of [0, 0.3, 1.2, 2.9]) { const r = makeRoom(RECT.map((p) => rot(p, a))), b = bounds({ rooms: [r], things: [] }); near(area(r.pts), 12); near(b[2] - b[0], 3); near(b[3] - b[1], 4); }
  assert.ok(walls(room()).every((w) => w.out[0] * (w.a[0] + w.b[0]) + w.out[1] * (w.a[1] + w.b[1]) > 0), 'outside is outside');
});
test('typing a wall length moves the opposite wall along', () => {
  const p = resize(RECT, 0, 3.5); near(dist(p[0], p[1]), 3.5); near(dist(p[2], p[3]), 3.5); near(dist(p[1], p[2]), 4); near(area(p), 14);
  const q = resize(L, 0, 4.4); near(dist(q[0], q[1]), 4.4); near(area(q), area(L) + 0.8); assert.deepEqual(q[4], [2, 5]);
  const o = resize(RECT, 1, 4.2, [3]); near(dist(o[1], o[2]), 4.2);
});
test('doors stay on their wall and never overlap', () => {
  const r = room({ holes: [{ id: 'a', kind: 'door', wall: 0, at: 0.2, w: 0.8, h: 2 }, { id: 'b', kind: 'window', wall: 0, at: 2.5, w: 1.2, h: 1 }] }); settleHoles(r); near(r.holes[1].at, 1.8);
  near(freeAt(r, { id: 'c', wall: 0, w: 0.7 }, 0.5), 1.0); assert.equal(freeAt(r, { id: 'c', wall: 0, w: 1.4 }, 0.5), null);
  const s = span(r, r.holes[0]); near(dist(s.a, s.b), 0.8); const w = swing(r, r.holes[0]); near(dist(w[0], w.at(-1)), 0.8); assert.ok(w.at(-1)[1] > s.a[1], 'it opens into the room');
});
test('says when something fits, and by how much it does not', () => {
  assert.equal(trouble(plan({ kind: 'desk', x: 0, y: 0, w: 1.2, d: 0.6 }), { id: 't0', kind: 'desk', x: 0, y: 1.7, w: 1.2, d: 0.6, h: 0.7, turn: 0 }), null);
  const p = plan({ kind: 'desk', x: 1, y: 1.7, w: 1.2, d: 0.6 }, { kind: 'chair', x: 0.9, y: 1.3, w: 0.45, d: 0.5 }, { kind: 'fridge', x: -1.2, y: 1.6, w: 0.6, d: 0.65, h: 2.8 }, { kind: 'coffee', x: 0.2, y: 1.65, w: 1, d: 0.5 });
  assert.equal(trouble(p, p.things[0]).why, 'wall'); near(trouble(p, p.things[0]).by, 0.1); assert.equal(trouble(p, p.things[2]).why, 'roof'); assert.equal(trouble(p, p.things[3]).why, 'thing');
  p.things[0].x = 0.85; p.things.pop(); assert.equal(trouble(p, p.things[1]), null, 'a chair goes under a desk');
  p.rooms[0].holes.push({ id: 'd', kind: 'door', wall: 2, at: 0.1, w: 0.8, h: 2 }); assert.equal(trouble(p, p.things[0]).why, 'door'); p.rooms[0].holes[0].away = true; assert.equal(trouble(p, p.things[0]), null);
  assert.equal(trouble(p, { ...p.things[0], x: 9 }).why, 'outside');
});
test('an L-shaped sofa may stand around a corner of an L-shaped room', () => {
  const r = makeRoom(L), c = outline(r).find((q, i, a) => { const n = a.length, u = a[(i + n - 1) % n], v = a[(i + 1) % n]; return (q[0] - u[0]) * (v[1] - q[1]) - (q[1] - u[1]) * (v[0] - q[0]) < 0; }), P = { rooms: [r], things: [] };
  assert.ok(c, 'the inner corner'); assert.equal(trouble(P, { id: 'x', kind: 'box', x: c[0], y: c[1], w: 0.6, d: 0.6, h: 0.5, turn: 0 }).why, 'wall');
});
test('gaps are measured to the nearest thing on each side', () => {
  const p = plan({ kind: 'bed140', x: -0.8, y: 1.05, w: 1.4, d: 1.9 }), g = gaps(p, p.things[0]).map((x) => x.d).sort((a, b) => a - b); assert.equal(g.length, 2); near(g[0], 1.6); near(g[1], 2.1);
});
test('furniture clicks against walls, rooms click against rooms', () => {
  const p = plan({ kind: 'desk', x: 0.85, y: 1.66, w: 1.2, d: 0.6 }), m = snap(p, p.things[0], 0.1); near(m[0], 0.05); near(m[1], 0.04);
  const a = room({ holes: [{ id: 'a', kind: 'door', wall: 1, at: 1, w: 0.8, h: 2 }] }), b = room({ holes: [{ id: 'b', kind: 'gap', wall: 3, at: 2, w: 0.8, h: 2 }] }), P = { rooms: [a], things: [] }; beside(P, b); P.rooms.push(b); b.x += 0.13; b.y += 0.1; const s = snapRoom(P, b, 0.25); near(s[0], -0.13); near(b.x + s[0] - 1.5 - 1.5, WALL); near(total(P), 24);
  const c = { rooms: [room()], things: [{ id: 'q', kind: 'box', x: 1, y: 1, w: 0.5, d: 0.5, h: 0.5, turn: 0 }] }; moveRoom(c, c.rooms[0], [1, 0], { turn: Math.PI / 2 }); near(c.things[0].x, 0); near(c.things[0].y, 1); assert.equal(trouble(c, c.things[0]), null);
});

test('a room that grows takes the furniture at its walls and the rooms next door along', () => {
  const a = room({ id: 'a' }), b = beside({ rooms: [a], things: [] }, room({ id: 'b' })), c = beside({ rooms: [a, b], things: [] }, room({ id: 'c' })), P = { rooms: [a, b, c], things: [{ id: 't', kind: 'desk', x: 1.2, y: 1.4, turn: Math.PI / 2, w: 1.2, d: 0.6, h: 0.7 }, { id: 'u', kind: 'plant', x: -1, y: -1, turn: 0, w: 0.4, d: 0.4, h: 1 }, { id: 'v', kind: 'plant', x: b.x, y: 0, turn: 0, w: 0.4, d: 0.4, h: 1 }] };
  assert.deepEqual(nextTo(P, a).map((n) => n.o.id), ['b']); assert.deepEqual(nextTo(P, b).map((n) => n.o.id).sort(), ['a', 'c']); const right = walls(a).find((w) => w.out[0] > 0.9).i, gap = () => [walls(b).find((w) => w.out[0] < -0.9).a[0] - walls(a)[right].a[0], walls(c).find((w) => w.out[0] < -0.9).a[0] - walls(b).find((w) => w.out[0] > 0.9).a[0]], bx = b.x;
  reshape(P, a, () => { a.pts = resize(a.pts, (right + 3) % 4, 3.5); }); near(gap()[0], WALL); near(gap()[1], WALL); near(b.x - bx, 0.5); assert.equal(trouble(P, P.things[0]), null); near(P.things[0].x, 1.7); near(P.things[1].x, -1); near(P.things[2].x, b.x);
});
test('turning and resizing keep a piece against the walls it stood at', () => {
  const P = plan({ kind: 'desk', x: 0.9, y: 1.7, w: 1.2, d: 0.6 }), t = P.things[0]; hold(P, t, { turn: Math.PI / 2 }); near(t.x, 1.2); near(t.y, 1.4); assert.equal(trouble(P, t), null); hold(P, t, { w: 0.8 }); near(t.x, 1.2); near(t.y, 1.6); hold(P, t, { d: 0.9 }); near(t.x, 1.05);
});

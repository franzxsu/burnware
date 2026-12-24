import test from 'node:test';
import assert from 'node:assert/strict';
import { route, next, got, skip, elsewhere, region, say, RULES } from '../js/map/route.js';

/** Repeatable random numbers. */
const dice = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const cloud = (n, size, seed) => { const r = dice(seed); return Array.from({ length: n }, (_, i) => ({ id: i + 1, k: 17, x: Math.round(r() * size), y: Math.round(r() * size), sign: 0, floor: 0 })); };
const poles = (n, size, seed) => cloud(n, size, seed).map((p, i) => ({ ...p, id: 9000 + p.id, k: i % 5 ? 3 : 2 }));
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), plain = { near: Infinity };
/** Seconds from a to b by the rules, without caves and water. */
const leg = (a, b, ways) => Math.min(d(a, b) / RULES.speed, ...ways.map((t) => RULES.hop + d(t, b) / RULES.speed)) + RULES.stop;
/** The best answer there is, by trying everything. */
function best(ps, from, ways, count, limit = Infinity) {
  let top = { n: 0, s: 0 };
  const go = (at, left, n, s) => { if (s > limit) return; if (n > top.n || (n === top.n && s < top.s)) top = { n, s }; if (n === count) return; for (const p of left) go(p, left.filter((q) => q !== p), n + 1, s + leg(at, p, ways)); };
  go(from, ps, 0, 0); return top;
}
const once = (stops) => assert.equal(new Set(stops.map((s) => s.id)).size, stops.length, 'a point is visited twice');
const ids = (r) => r.stops.map((s) => s.id);

test('as good as trying everything', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const ps = cloud(7, 700, seed), ways = poles(3, 700, seed + 500), from = { x: 350, y: 350 };
    for (const count of [4, 7]) { const r = route(ps, from, { teleports: ways, budget: { count }, ...plain }), b = best(ps, from, ways, count); once(r.stops); assert.equal(r.stops.length, count); assert.ok(r.seconds < b.s + 0.01, `seed ${seed}, ${count} stops: ${r.seconds} instead of ${b.s}`); }
    const r = route(ps, from, { teleports: ways, budget: { minutes: 3 }, ...plain }), b = best(ps, from, ways, 7, 180); assert.equal(r.stops.length, b.n, `seed ${seed}: as many as fit into 3 minutes`); assert.ok(r.seconds <= 180);
  }
});

test('the numbers add up', () => {
  const ps = cloud(120, 1500, 3), ways = poles(12, 1500, 4), r = route(ps, { x: 700, y: 700 }, { teleports: ways, budget: { count: 30 } }); let at = r.from, sum = 0; once(r.stops);
  for (const s of r.stops) {
    const p = ps.find((q) => q.id === s.id), start = s.by === 'teleport' ? ways.find((t) => t.id === s.via) : at; assert.deepEqual([s.x, s.y], [p.x, p.y]); assert.ok(Math.abs(s.metres - d(start, s)) <= 0.5);
    assert.ok(Math.abs(s.seconds - ((s.by === 'teleport' ? RULES.hop : 0) + d(start, s) / RULES.speed + RULES.stop)) < 1e-6); if (s.by === 'walk') assert.equal(s.via, undefined); at = s; sum += s.seconds;
  }
  assert.ok(Math.abs(sum - r.seconds) < 1e-6);
});

test('the same question gets the same answer, whatever the order of the list', () => {
  const ps = cloud(200, 2000, 8), ways = poles(20, 2000, 9), o = { teleports: ways, budget: { minutes: 15 } }, a = route(ps, ways[3], o); assert.deepEqual(route(ps, ways[3], o), a); assert.deepEqual(ids(route([...ps].reverse(), ways[3], o)), ids(a));
});

test('budgets, blocked points and teleports that are still locked', () => {
  const ps = cloud(80, 1200, 5), ways = poles(8, 1200, 6), from = { x: 0, y: 0 }, not = ps.slice(0, 30).map((p) => p.id), open = ways.slice(0, 2).map((t) => t.id);
  const r = route(ps, from, { teleports: ways, unlocked: open, blocked: not, budget: { count: 25 } }); assert.equal(r.stops.length, 25); assert.ok(r.stops.every((s) => !not.includes(s.id) && (!s.via || open.includes(s.via))));
  assert.ok(route(ps, from, { teleports: ways, budget: { minutes: 10 } }).seconds <= 600); assert.equal(route(ps, from, { teleports: ways }).stops.length, 80, 'no budget: everything');
  assert.deepEqual(ids(route(ps, from, { teleports: ways, budget: { minutes: 0.1 } })), []); assert.deepEqual(route([], from).stops, []); assert.equal(route(ps, null, { teleports: ways, budget: { count: 3 } }).stops[0].by, 'teleport');
  assert.equal(route(ps, from, { budget: { count: 5 } }).stops.length, 5, 'works without teleports');
});

test('from one island to the other only by teleport', () => {
  const west = cloud(8, 200, 11), east = cloud(8, 200, 12).map((p) => ({ ...p, id: p.id + 100, x: p.x + 300 })), ways = [{ id: 901, k: 3, x: 100, y: 100 }, { id: 902, k: 3, x: 400, y: 100 }];
  const water = (x0, y0, x1) => { const a = Math.min(x0, x1), b = Math.max(x0, x1); return b > a ? Math.max(0, Math.min(b, 300) - Math.max(a, 200)) / (b - a) : 0; }; // the sea lies between x = 200 and 300
  const cross = (r) => r.stops.filter((s, i) => (i ? r.stops[i - 1] : r.from).x < 250 !== s.x < 250), r = route([...west, ...east], ways[0], { teleports: ways, water }); assert.equal(r.stops.length, 16); assert.equal(cross(r).length, 1); assert.ok(cross(r).every((s) => s.by === 'teleport' && s.via === 902));
  const locked = route([...west, ...east], ways[0], { teleports: ways, water, unlocked: [901], budget: { minutes: 9 } }); assert.ok(locked.stops.length && locked.stops.every((s) => s.x < 250), 'no teleport over there: he stays here');
  const swim = route([...west, ...east], ways[0], { teleports: ways, water, unlocked: [901] }), s = cross(swim)[0]; assert.ok(s.deep > RULES.swim); assert.match(say(s), /over \d+ m of deep water/);
  const dive = [{ id: 50, k: 17, x: 1500, y: 0 }], away = route(dive, null, { teleports: [{ id: 903, k: 3, x: 0, y: 0, sign: 2 }, { id: 904, k: 3, x: 1300, y: 0 }], water: () => 0.5 }); assert.equal(away.stops[0].via, 904, 'a teleport under water far away is no bridge');
  const kept = next(JSON.parse(JSON.stringify(r)), ways[0], [], { water }); assert.ok(cross(kept).every((q) => q.by === 'teleport'));
});

test('caves are entered once, through their entrance', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const ps = cloud(60, 600, seed + 30).map((p, i) => (i % 3 ? p : { ...p, sign: 1, floor: 1 + (i % 4) })), floors = [{ id: 1, group: 70 }, { id: 2, group: 70 }, { id: 3, group: 80 }, { id: 4, group: 80 }], ways = poles(6, 600, seed);
    for (const budget of [{ count: 25 }, { minutes: 12 }, {}]) { const r = route(ps, { x: 300, y: 300 }, { teleports: ways, floors, doors: [{ id: 1, k: 410, x: 20, y: 20, floor: 1 }], budget }), seen = new Set(); let was = 0; once(r.stops); for (const s of r.stops) { if (s.cave !== was && s.cave) { assert.ok(!seen.has(s.cave), `seed ${seed}: cave ${s.cave} twice`); seen.add(s.cave); } was = s.cave; } }
  }
  const inside = [{ id: 1, labelId: 17, x: 100, y: 0, iconSign: 1, groupId: 5, floorId: 9 }, { id: 2, labelId: 17, x: 130, y: 0, iconSign: 1, groupId: 5, floorId: 9 }], r = route(inside, { x: 0, y: 0 }, { doors: [{ id: 3, labelId: 410, x: 60, y: 0, groupId: 5 }] });
  assert.equal(say(r.stops[0]), '60 m east to the cave entrance, then 40 m east'); assert.equal(say(r.stops[1]), '30 m east'); assert.equal(say(route(inside, { x: 0, y: 0 }).stops[0]), '100 m east, inside a cave');
  assert.equal(say(route(inside, { x: 58, y: 0 }, { doors: [{ id: 3, labelId: 410, x: 60, y: 0, groupId: 5 }] }).stops[0]), 'Into the cave right here, then 40 m east');
  const under = { id: 9, k: 3, x: 110, y: 0, sign: 1, floor: 9 }, at = route(inside.map((p) => ({ id: p.id, k: 17, x: p.x, y: p.y, sign: 1, floor: 9 })), under, { floors: [{ id: 9, group: 5 }] }); assert.deepEqual(at.stops.map((s) => say(s)), ['10 m west', '30 m east'], 'starts at a teleport inside the cave');
});

test('"Got it", "Skip" and "I\'m somewhere else"', () => {
  const ps = cloud(60, 900, 21), ways = poles(8, 900, 22); let r = route(ps, ways[0], { teleports: ways, budget: { count: 15 } }); const all = ids(r), first = r;
  for (let i = 0; i < 5; i++) { const words = r.stops.slice(1).map((s) => say(s)); r = got(r); assert.deepEqual(ids(r), all.slice(i + 1), 'the order stays'); assert.deepEqual(r.stops.map((s) => say(s)), words, 'and so do the words'); }
  assert.deepEqual(r.got, all.slice(0, 5)); assert.equal(first.stops.length, 15, 'the old run is untouched, so it can be undone');
  const out = r.stops[0].id, place = r.from, s = skip(r, false); assert.deepEqual(s.skipped, [out]); assert.ok(!ids(s).includes(out)); assert.deepEqual([s.from.x, s.from.y], [place.x, place.y]); assert.deepEqual([skip(r).from.x, skip(r).from.y], [r.stops[0].x, r.stops[0].y]);
  const e = elsewhere(s, ways[5]); assert.deepEqual([...ids(e)].sort(), [...ids(s)].sort()); assert.deepEqual([e.from.x, e.from.y], [ways[5].x, ways[5].y]); assert.deepEqual(e.got, r.got);
  let end = JSON.parse(JSON.stringify(e)); while (end.stops.length) end = got(end); assert.equal(end.seconds, 0); assert.equal(end.got.length + end.skipped.length, 15); assert.equal(got(end), end);
});

test('the order does not flip back and forth', () => {
  const r = dice(5), ways = poles(10, 1000, 41); let changes = 0, turns = 0;
  for (let seed = 1; seed <= 15; seed++) { let run = route(cloud(60, 1000, seed + 60), { x: 500, y: 500 }, { teleports: ways, budget: { count: 20 } }); const at = { x: 500 + 90 * r(), y: 500 + 90 * r() }; run = next(run, at); for (let i = 0; i < 40; i++) { const n = next(run, { x: at.x + 24 * r() - 12, y: at.y + 24 * r() - 12 }); if (ids(n).join() !== ids(run).join()) changes++; if (n.stops[0].by !== run.stops[0].by) turns++; run = n; } }
  assert.ok(changes <= 1 && turns <= 1, `${changes} new orders, ${turns} times walk or teleport`);
  const line = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, k: 17, x: 100 * (i + 1), y: 0 })), run = route(line, { x: 0, y: 0 }); assert.deepEqual(ids(run), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); assert.equal(ids(next(run, { x: 1010, y: 0 }))[0], 10, 'he wandered to the other end'); assert.deepEqual(ids(next(run, { x: 210, y: 0 }, [1, 2])), [3, 4, 5, 6, 7, 8, 9, 10]);
  let slow = run; for (let x = 0; x <= 1010; x += 5) slow = next(slow, { x, y: 60 }); assert.equal(ids(slow)[0], 10, 'he went there step by step'); assert.equal(elsewhere(run, { x: 1010, y: 0 }).ground.rules.calm, RULES.calm);
});

test('a region is cut into runs of about 20 minutes, nothing is left out', () => {
  const ps = cloud(400, 2200, 51).map((p) => ({ ...p, area: p.id % 10 ? 1 : 2, ...(p.x < 200 && p.y < 200 ? { sign: 1, floor: 7 } : {}) })), ways = poles(50, 2200, 52), runs = region(ps, 1, { teleports: ways }), stops = runs.flatMap((q) => q.stops); once(stops); assert.equal(stops.length, ps.filter((p) => p.area === 1).length);
  for (const q of runs) { assert.equal(q.stops[0].by, 'teleport'); assert.ok(q.seconds > 600 && q.seconds < 1800, `${Math.round(q.seconds / 60)} minutes`); assert.match(say(q.stops[0]), /^Teleport to the (waypoint|Statue of The Seven)(,| then)/); } assert.equal(runs.filter((q) => q.stops.some((s) => s.cave)).length, 1, 'the cave is in one run');
  const box = region(ps, [0, 0, 500, 500], { teleports: ways, minutes: 10 }); assert.equal(box.flatMap((q) => q.stops).length, ps.filter((p) => p.x <= 500 && p.y <= 500).length); assert.deepEqual(region(ps, 77, { teleports: ways }), []); assert.deepEqual(region(ps, 1, { teleports: ways }), runs);
});

test('the words', () => {
  const at = { x: 0, y: 0 }, one = (p, o = {}) => say(route([{ id: 1, k: 17, ...p }], at, o).stops[0]), statue = { id: 7, k: 2, x: -36, y: -36 };
  assert.equal(one({ x: 0, y: 80 }), '80 m south'); assert.equal(one({ x: 3, y: 3 }), 'Right here'); assert.equal(one({ x: 0, y: 1200 }), '1.2 km south'); assert.equal(one({ x: -71, y: -71 }, { landmarks: [statue] }), '100 m north-west, past the Statue of The Seven');
  assert.equal(one({ x: 200, y: 0 }, { landmarks: [{ ...statue, x: 200, y: 40 }] }), '200 m east, 40 m north of the Statue of The Seven'); assert.equal(one({ x: 200, y: 0 }, { landmarks: [{ id: 8, x: 210, y: 0, name: 'big tree' }] }), '200 m east, right at the big tree');
  assert.equal(one({ x: 600, y: -520 }, { teleports: [{ id: 5, k: 3, x: 600, y: -600 }] }), 'Teleport to the waypoint 850 m north-east of here, then 80 m south'); assert.equal(one({ x: 600, y: -598 }, { teleports: [{ id: 5, k: 154, x: 600, y: -600 }] }), 'Teleport to the domain 850 m north-east of here, it is right there');
  const r = route([{ id: 1, k: 17, x: 0, y: 80 }], at); assert.equal(say(r.stops[0], { x: 80, y: 80 }), '80 m west', 'from somewhere else'); assert.equal(one({ x: 50, y: 0, sign: 1 }), '50 m east, underground'); assert.equal(one({ x: 50, y: 0, sign: 2, floor: 78 }), '50 m east, under water');
  assert.equal(say(region([{ id: 1, k: 17, x: 9, y: 9, area: 1 }], 1)[0].stops[0]), 'Start at the point on the map'); assert.equal(say(undefined), '');
});

test('quick enough', () => {
  const ps = cloud(400, 2500, 71), ways = poles(300, 6000, 72).map((p) => ({ ...p, x: p.x - 1700, y: p.y - 1700 })), water = (x0, y0, x1, y1) => ((x0 + x1 + y0 + y1) % 5 < 1 ? 0.3 : 0); let ms = Infinity, step = Infinity;
  const clock = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; }; // work done, so that other programs don't spoil it
  for (let i = 0; i < 6; i++) { const t = clock(), r = route(ps, ways[0], { teleports: ways, water, budget: { count: 40 } }); ms = Math.min(ms, clock() - t); const u = clock(); next(r, { x: 1200, y: 1200 }, [r.stops[0].id]); step = Math.min(step, clock() - u); }
  assert.ok(ms < 700, `route: ${ms.toFixed(0)} ms`); assert.ok(step < 250, `next: ${step.toFixed(0)} ms`);
});

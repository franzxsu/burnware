// Finds a small round map on a big one, in a made-up land. Run: node --test genshin/tests/find.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { wake } from '../js/map/eye.js'; import { atlas } from '../js/map/atlas.js'; import { finder, TOWN } from '../js/map/find.js'; import { piece } from '../js/map/crop.js'; import { INFO, pixels, picture } from './world.mjs';

const both = await Promise.all(['eye.wasm', 'eye-plain.wasm'].map(async (f) => { const eye = await wake(readFileSync(new URL(`../js/map/${f}`, import.meta.url))), at = atlas(eye, pixels); return { eye, at, maps: [await at.rough(INFO)] }; })), w = both[0];
const fresh = (o = w) => { const f = finder(o.eye, o.at, o.maps); f.ring(133, 127, 65); return f; };
/** Plays a walk: list of places. Gives what the finder said to each picture. */
async function play(f, places, o = {}) { const out = []; let t = o.t0 ?? 1000; for (const [i, p] of places.entries()) { t += 220; const r = await f.look({ ...picture({ seed: i + 1, ...o, ...p }), t }); out.push({ ...r, off: r.x == null ? null : Math.hypot(r.x - p.x, r.y - p.y) }); } return out; }
const walk = (x, y, n, dx = 1.5, dy = 0.9) => Array.from({ length: n }, (_, i) => ({ x: x + dx * i, y: y + dy * i }));

for (const [name, o] of [['with SIMD', both[0]], ['without', both[1]]]) test(`finds eight places it has never seen (${name})`, async () => {
  let good = 0; for (const [x, y] of [[1200, 1400], [2600, 900], [3900, 2100], [4700, 3600], [2100, 3300], [3300, 4200], [900, 2700], [5000, 1300]]) { const r = (await play(fresh(o), walk(x, y, 7))).at(-1); if (r.state === 'found' && r.off < 9) good++; } assert.ok(good >= 7, `${good} of 8`);
});
test('follows a walk and stays within a few metres', async () => { const r = (await play(fresh(), walk(2600, 900, 40, 2, 1.4))).filter((q) => q.state === 'found'), off = r.map((q) => q.off).sort((a, b) => a - b); assert.ok(r.length >= 34, `${r.length} of 40`); assert.ok(off[off.length >> 1] < 4, `median ${off[off.length >> 1]}`); assert.ok(off.at(-1) < 14, `worst ${off.at(-1)}`); });
test('a slanted screen', async () => { const S = [0.9, 0.05, -0.04, 1.03], r = (await play(fresh(), walk(3900, 2100, 14), { S })).at(-1); assert.equal(r.state, 'found'); assert.ok(r.off < 9, `${r.off}`); });
test('the picture is nudged: finds the small map again', async () => { const f = fresh(), a = walk(3300, 4200, 34).map((p, i) => (i < 16 ? p : { ...p, cx: 158, cy: 112 })), r = await play(f, a); assert.equal(r.at(-1).state, 'found'); assert.ok(r.at(-1).off < 12, `${r.at(-1).off}`); assert.ok(Math.hypot(f.pose.x - 158, f.pose.y - 112) < 6); });
test('a teleport', async () => { const r = await play(fresh(), [...walk(1200, 1400, 14), ...walk(4700, 3600, 26)]); assert.equal(r.at(-1).state, 'found'); assert.ok(r.at(-1).off < 9); });
test('a town, where the small map shows less', async () => { const r = await play(fresh(), [...walk(2100, 3300, 12), ...walk(2118, 3311, 16, 0.6, 0.3).map((p) => ({ ...p, units: TOWN }))]); assert.equal(r.at(-1).state, 'found'); assert.equal(r.at(-1).units, TOWN); assert.ok(r.at(-1).off < 9); });
test('the small map is hidden for a while: keeps the place, says so, goes on', async () => { const a = walk(2600, 900, 30, 0.3, 0.2).map((p, i) => ({ ...p, hidden: i >= 12 && i < 20 })), r = await play(fresh(), a); assert.ok(r.slice(12, 20).every((q) => q.state !== 'found')); assert.equal(r.at(-1).state, 'found'); assert.ok(r.at(-1).off < 9); });
test('never claims a place when there is no map in the circle', async () => { const r = await play(fresh(), walk(2600, 900, 16).map((p) => ({ ...p, hidden: true }))); assert.ok(r.every((q) => q.state !== 'found')); });
test('the piece that is cut out never gets bigger than needed', () => { const p = piece({ x: 700, y: 400, S: [300, 0, 0, 300] }, 3840, 2160); assert.ok(p.w < 350 && Math.abs(p.size - 930) < 3 && Math.abs(p.size / p.w - p.k) < 1e-9); });

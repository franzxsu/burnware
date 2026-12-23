// Run with:  node --test landmarks/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { DEG, DROP, RAD, azOf, bearing, declination, dir, go, metres, pieces, setGrid, wrap } from '../js/geo.js';
import { Archive, heights, mvt } from '../js/files.js';
import { Maps, claims, houses, named } from '../js/boil.js';
import { Ground, needed } from '../js/ground.js';
import { COLS, STEP, Wall } from '../js/match.js';
import { facing } from '../js/look.js';
import { gather, look as see, over } from '../js/see.js';
import { HOME, HOUSES, archive, at, height, peaks, picture, piece, world } from './world.mjs';
import { build } from '../tools/build-api.mjs';

const near = (a, b, by, why) => assert.ok(Math.abs(a - b) <= by, `${why ?? ''} ${a} should be ${b}, give or take ${by}`), root = new URL('../', import.meta.url);

test('distances and directions', () => {
  near(metres(47.2682, 11.3927, 47.3125, 11.3861), 4950, 60); near(bearing(0, 0, 1, 0), 0, 1e-9); near(bearing(0, 0, 0, 1), 90, 1e-9);
  const [la, lo] = go(47, 11, 37, 80e3); near(metres(47, 11, la, lo), 80e3, 1); near(bearing(47, 11, la, lo), 37, 1e-6);
  assert.equal(wrap(370), 10); assert.equal(wrap(-190), 170); near(azOf(dir(123, 40)), 123, 1e-9);
  assert.ok(pieces(47, 11, 12, 0, 3000).length >= 1); assert.ok(pieces(0, 179.99, 12, 0, 6000).every((t) => t.x >= 0 && t.x < 4096), 'also at the edge of the map');
});
test('compass table', () => { setGrid(JSON.parse(readFileSync(new URL('data/compass.json', root)))); near(declination(14.58, 120.98), -2.5, 1.2, 'Manila'); near(declination(40.7, -74), -12.6, 1.2, 'New York'); near(declination(35.68, 139.76), -8, 1.2, 'Tokyo'); });

test('reads terrain pictures', async () => {
  const rgb = Uint8Array.from([128, 0, 0, 128, 100, 128, 143, 232, 0, 120, 0, 0]), t = await heights(new Uint8Array(picture(2, 2, 3, rgb))); assert.deepEqual([...t.data], [0, 100.5, 4072, -430]);
  await assert.rejects(heights(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])));
});
test('reads map pieces', () => {
  const m = mvt(piece({ a: [{ tags: { name: 'Ü', n: 12.5, yes: true }, point: [10, 4000] }], b: [{ tags: { x: 'y' }, ring: [[0, 0], [100, 0], [100, 50], [0, 50]] }] }), ['a', 'b']);
  assert.deepEqual(m.a.list[0].tags, { name: 'Ü', n: 12.5, yes: true }); assert.deepEqual([...m.a.list[0].shape()[0]], [10, 4000]); assert.deepEqual([...m.b.list[0].shape()[0]].slice(0, 8), [0, 0, 100, 0, 100, 50, 0, 50]); assert.deepEqual(Object.keys(mvt(piece({ a: [{ tags: {}, point: [1, 1] }] }), ['b'])), []);
});
test('finds a piece in a building file, and says so when there is none', async () => {
  const f = archive([['5/6', Uint8Array.of(1, 2, 3)], ['16383/16383', Uint8Array.of(9)], ['700/9000', Uint8Array.of(7, 7)]]), a = new Archive(async (from, len) => new Uint8Array(f.subarray(from, from + len)));
  assert.deepEqual([...await a.piece(14, 5, 6)], [1, 2, 3]); assert.deepEqual([...await a.piece(14, 700, 9000)], [7, 7]); assert.deepEqual([...await a.piece(14, 16383, 16383)], [9]); assert.equal(await a.piece(14, 5, 7), null); assert.equal(await a.piece(3, 1, 1), null);
});
test('buildings: heights, guesses, names and edges', () => {
  const sq = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]], { b } = houses(piece({ building: [{ tags: { height: 41.2, names: '{"primary":"東京塔","common":{"en":"Tokyo Something"}}' }, ring: sq(100, 100, 60) }, { tags: { class: 'garage' }, ring: sq(300, 300, 20) }, { tags: { num_floors: 10 }, ring: sq(-10, 50, 40) }, { tags: { is_underground: true, height: 9 }, ring: sq(0, 0, 9) }] }));
  assert.equal(b.length, 3); assert.deepEqual(b[0].slice(0, 6), [412, 0, 0, '東京塔', 'Tokyo Something', 0]); assert.equal(b[1][0], -30, 'a guess has a minus'); assert.equal(b[2][0], 345); assert.ok(b[2].length > 6);
});
test('names on the map: a Chinese-style spelling is not used for names in Han signs', () => { const l = named(piece({ mountain_peak: [{ tags: { class: 'peak', name: '高尾山', 'name:latin': 'Gāowěi Shān', ele: 599 }, point: [5, 5] }, { tags: { class: 'peak', name: 'Эльбрус', 'name:latin': 'Elbrus', ele: 5642 }, point: [9, 9] }] }), 12, 3636, 1612); assert.deepEqual(l.map((p) => [p[1], p[2], p[5]]), [['高尾山', 0, 599], ['Эльбрус', 'Elbrus', 5642]]); });
test('heights from Wikidata in feet and metres', () => { const c = (amount, unit) => ({ P2048: [{ rank: 'normal', mainsnak: { datavalue: { value: { amount, unit: `http://www.wikidata.org/entity/${unit}` } } } }] }); assert.equal(claims(c('+984.25', 'Q3710')).h, 300); assert.equal(claims(c('+333', 'Q11573')).h, 333); assert.equal(claims({}).h, undefined); });

const ground = new Ground(); for (const t of needed(HOME.lat, HOME.lon)) { const r = await world(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${t.z}/${t.x}/${t.y}.png`); ground.put(t.z, t.x, t.y, await heights(new Uint8Array(await r.arrayBuffer())).then((h) => ({ w: h.w, data: h.data }))); }
test('the edge of the land', () => {
  const spot = { ...HOME, eye: 21.7 }, l = ground.around(spot, 1440, [5e3, 40e3, 210e3]), p = peaks[0], d = metres(HOME.lat, HOME.lon, p.lat, p.lon), az = bearing(HOME.lat, HOME.lon, p.lat, p.lon);
  near(Math.atan(l.sky[Math.round(az * 4)]) * DEG, Math.atan((p.top - 21.7 - DROP * d * d) / d) * DEG, 0.15, 'the top of the mountain'); near(l.away[Math.round(az * 4)], d, 400);
  near(Math.atan(l.sky[90 * 4]) * DEG, -0.13, 0.12, 'flat land ends just below level'); near(ground.floor(HOME.lat, HOME.lon), height(HOME.lat, HOME.lon), 0.5); const i = ground.island(...at(-7000, -9000), 10); near(i.top, 280, 25); near(i.size, 2660, 500);
});

// ---------- the whole way, in the same thread the phone uses ----------
const mail = []; let wake = null; globalThis.self = globalThis; globalThis.postMessage = (m) => { mail.push(m); wake?.(); }; let down = [], asked = [];
globalThis.pretend = (u, o) => world(u, o, down); const api = await import('../../api/land.mjs');
globalThis.fetch = async (u, o) => { u = String(u); asked.push(u); if (!u.startsWith('/')) return world(u, o, down); if (down.includes('/api/')) return new Response('', { status: 500 }); return api.GET(new Request(`http://x${u}`)); };
await import('../js/work.js'); let no = 0;
async function scene(place, off = []) { down = off; asked = []; mail.length = 0; const id = ++no; self.onmessage({ data: { do: 'go', id, latin: true, acc: 5, ...place } }); for (;;) { const m = mail.find((x) => x.id === id && ((x.is === 'scene' && x.final) || x.is === 'fail')); if (m) return m; await new Promise((ok) => { wake = ok; setTimeout(ok, 200); }); } }
const thing = (s, name) => s.things.find((t) => t.name === name);
let street;
test('from the street: what can be seen, and what is hidden behind something', async () => {
  const s = street = await scene(HOME); assert.equal(s.is, 'scene'); const t = thing(s, 'Tall Tower'); assert.ok(t.seen); near(t.az, 90, 0.4); near(t.el, Math.atan(298.3 / 983) * DEG, 0.4); near(t.d, 983, 12); assert.equal(t.tall, 300); assert.equal(t.floors, 60); assert.equal(t.wiki.y, 1999);
  assert.ok(thing(s, 'Wall House').seen); const h = thing(s, 'Hidden House'); assert.ok(!h || !h.seen, 'the house behind the big one is hidden'); assert.ok(thing(s, 'Mount Test').seen); assert.equal(thing(s, 'Mount Test').high, 2300); assert.ok(thing(s, 'Big Far Mountain').seen);
  const b = thing(s, 'Hidden Hill'); assert.equal(b.seen, false); assert.equal(b.by, 'land'); assert.equal(s.things.filter((x) => x.name === 'Mount Test').length, 1, 'the map and Wikipedia have it, it is there once'); assert.deepEqual(s.miss, { land: 0, names: false, known: false, houses: false });
  assert.ok(asked.filter((u) => u.startsWith('/api/')).every((u) => !/names=|known=/.test(u) || /=10,-140$/.test(u)), 'the server only hears where you are to about 10 km');
});
test('from high up more can be seen', async () => { const s = await scene({ ...HOME, up: 250 }); assert.ok(thing(s, 'Hidden House').seen, 'over the roof'); assert.ok(thing(s, 'Out There Island').seen); near(s.spot.eye, 270, 1); });
test('on top of the mountain it says that you are there', async () => { const s = await scene({ lat: peaks[0].lat, lon: peaks[0].lon }); assert.ok(thing(s, 'Mount Test').here); assert.ok(thing(s, 'Hidden Hill').seen, 'what was hidden is in view now'); near(s.spot.floor, 2300, 40); });
test('what is inside a building', async () => { const s = await scene(HOME), i = thing(s, 'Tall Tower').id, n = mail.length; self.onmessage({ data: { do: 'inside', i, ask: 1 } }); while (!mail.slice(n).some((m) => m.is === 'inside')) await new Promise((ok) => setTimeout(ok, 20)); assert.deepEqual(mail.find((m) => m.is === 'inside').list.map((p) => p.name).sort(), ['Corner Cafe', 'Sky Deck']); });
test('servers that do not answer', async () => {
  const own = await scene(HOME, ['/api/']); assert.ok(thing(own, 'Tall Tower').seen, 'without its own server the phone asks the big ones itself'); const noWiki = await scene(HOME, ['wikipedia']); assert.ok(thing(noWiki, 'Tall Tower').seen); assert.ok(noWiki.miss.known);
  const noHouses = await scene(HOME, ['overturemaps']); assert.ok(noHouses.miss.houses); assert.ok(thing(noHouses, 'Mount Test').seen); assert.ok(thing(noHouses, 'Tall Tower').seen, 'famous towers come from Wikipedia then'); const eu = await scene({ lat: HOME.lat + 0.2, lon: HOME.lon }, ['s3.amazonaws.com/elevation']); assert.equal(eu.miss.land, 0, 'the second address has the heights too');
  const none = await scene({ lat: -30, lon: 100 }, ['elevation', '/api/']); assert.equal(none.is, 'fail');
});

test('lines itself up with the edge of the sky, although the compass is far off', () => {
  const line = Float32Array.from({ length: COLS }, (_, i) => { let a = -9; for (let k = 0; k < 3; k++) a = Math.max(a, street.sky[Math.min(3599, Math.floor(i * 2.5) + k)]); return Math.atan(a) * DEG; }), W = 90, H = 160, f = H / 2 / Math.tan(66.5 / 2 * RAD), wall = new Wall(), north = 21.3; let seed = 5; const r = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let az = -40; az <= 110; az += 7.5) { // pretend pictures: bright above the line, dark below it. The phone thinks north is 21.3 degrees away from where it is
    const v = facing(az, 9), data = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (x - W / 2) / f, b = (H / 2 - y) / f, d = [0, 1, 2].map((k) => v.ahead[k] + v.right[k] * a + v.up[k] * b), n = Math.hypot(...d), up = Math.asin(d[2] / n) * DEG > line[Math.floor(azOf(d) / STEP) % COLS], c = (up ? 190 : 80) + r() * 24, o = (y * W + x) * 4; data[o] = data[o + 1] = c; data[o + 2] = c + (up ? 30 : 0); data[o + 3] = 255; } wall.add({ w: W, h: H, data }, facing(az - north, 9), f);
  }
  const fit = wall.fit(line, { about: 0, wide: 38, doubt: 30 }); near(fit.az, north, 0.4); near(fit.up, 0, 0.4); assert.ok(fit.lead > 1, `sure of it: ${fit.lead}`);
});

test('the function on the server', async () => {
  down = []; const ask = async (q, h) => { const r = await api.GET(new Request(`http://x/api/land?${q}`, { headers: h })); return [r.status, r.headers.get('content-type').startsWith('image') ? (await r.arrayBuffer()).byteLength : await r.json()]; };
  const [s, d] = await ask('names=10,-140'); assert.equal(s, 200); assert.ok(d.list.some((p) => p[1] === 'Mount Test')); assert.equal((await ask('find=testv'))[1].list[0].n, 'Testville'); assert.ok((await ask('land=10/113/483'))[1] > 200);
  for (const q of ['', 'names=abc', 'houses=1', 'houses=99999/1', 'inside=-1/3', 'known=']) assert.equal((await ask(q))[0], 400, q); assert.equal((await ask('names=10,-140', { 'sec-fetch-site': 'cross-site' }))[0], 403); down = ['openfreemap']; assert.equal((await ask('names=20,30'))[0], 502); down = [];
});
test('api/land.mjs and files.json belong to these files', () => {
  assert.equal(readFileSync(new URL('../../api/land.mjs', import.meta.url), 'utf8'), build(), 'run node landmarks/tools/build-api.mjs'); const { files } = JSON.parse(readFileSync(new URL('files.json', root)));
  for (const [f, want] of Object.entries(files)) assert.equal(createHash('sha256').update(readFileSync(new URL(f === '/landmarks/' ? 'index.html' : f.slice(11), root))).digest('hex').slice(0, 16), want, `${f} has changed: run node landmarks/tools/build-files.mjs`); for (const f of readdirSync(new URL('js/', root))) assert.ok(files[`/landmarks/js/${f}`], f); assert.ok(HOUSES.length > 60);
});

test('a place in a street is seen from above the roofs, and a viewpoint stays where it is', () => {
  const ring = (n, far, h) => Array.from({ length: n }, (_, i) => { const a = (i / 36) * 2 * Math.PI; return { e: Math.sin(a) * far, n: Math.cos(a) * far, near: far, h }; });
  assert.equal(over(ring(36, 20, 31)), 45); assert.equal(over([...ring(20, 20, 9), { e: 0, n: 240, near: 230, h: 120 }]), 134, 'a tower a bit farther off counts too'); assert.equal(over([...ring(20, 20, 9), { e: 0, n: 900, near: 880, h: 300 }]), 30, 'but not one far away');
  assert.equal(over([]), 0, 'a mountain top'); assert.equal(over(ring(4, 30, 12)), 0, 'a few houses on one side'); assert.equal(over(ring(36, 20, 3)), 0, 'sheds'); assert.equal(over(ring(36, 20, 800)), 260, 'never higher than this');
});

test('in a street only what you can plainly see gets a name', () => {
  // a street that runs north, 12 m wide: a row of houses on both sides, and a second row right behind each
  const land = { n: 1440, from: new Uint32Array(1441), steps: new Float32Array(0), sky: new Float32Array(1440).fill(-0.0005) }, spot = { eye: 1.7, floor: 0, lat: 35.67, lon: 139.7 }, box = (name, x0, y0, x1, y1, h) => ({ p: Float32Array.of(x0, y0, x1, y0, x1, y1, x0, y1), e: (x0 + x1) / 2, n: (y0 + y1) / 2, near: Math.hypot(Math.max(x0, -x1, 0), Math.max(y0, -y1, 0)), z: 0, h, name, en: '', cls: '', floors: 0, sure: false });
  const T = []; for (let k = -6; k < 6; k++) for (const s of [-1, 1]) { const x = (a, b) => (s > 0 ? [a, b] : [-b, -a]), [a, b] = x(6, 22), [c, d] = x(23, 40); const side = s > 0 ? 'east' : 'west', no = 'abcdefghijkl'[k + 6]; T.push(box(`front ${side} ${no}`, a, k * 12 + 2, b, k * 12 + 13.5, 18), box(`back ${side} ${no}`, c, k * 12 + 2, d, k * 12 + 13.5, 21)); }
  T.push(box('tower', 14, 190, 40, 215, 160), box('end of the street', -10, 160, 10, 175, 30));
  const list = () => gather({ spot, ground: { height: () => 0, around: () => land }, land, view: see(spot, land, T, 4), towers: T, names: [], known: [], skip: 4 }).filter((o) => o.seen).map((o) => o.name), all = list();
  assert.ok(!all.some((n) => n.startsWith('back')), `${all}`); for (const n of ['front east g', 'front west g', 'front east h', 'front west f', 'tower', 'end of the street']) assert.ok(all.includes(n), `${n} is missing: ${all}`); assert.ok(all.length <= 14, `${all.length} names`); // 12 in front, the tower and the end
});

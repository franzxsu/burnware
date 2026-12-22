// A small made-up world that answers like the real servers, in their real formats: heights as pictures, map pieces, building
// files, Wikipedia. With it everything can be tried and tested without internet.
//
//   Testville lies on flat land, 20 m above the sea. 1 km to the east stands the Tall Tower (300 m). In the north there's Mount
//   Test (2,300 m, 18 km away) with Hidden Hill behind it, and far in the northwest Big Far Mountain (3,100 m, 50 km). The coast
//   is 2.5 km to the south, and an island lies out there. A hidden house stands right behind the Wall House.
import { deflateSync } from 'node:zlib';
import { count } from '../js/files.js';
import { R, RAD, latOf, lonOf, metres, mx, my } from '../js/geo.js';

export const HOME = { lat: 10, lon: -140 };
const EAST = R * RAD * Math.cos(HOME.lat * RAD), NORTH = R * RAD;
/** A place some metres east and north of the middle of the town. */
export const at = (e, n) => [HOME.lat + n / NORTH, HOME.lon + e / EAST];
const CONES = [['Mount Test', 2000, 18000, 7000, 2300], ['Hidden Hill', 2300, 33000, 4000, 1000], ['Big Far Mountain', -30000, 40000, 9000, 3100]], ISLE = [-7000, -9000, 1500, 280];
export const peaks = CONES.map(([name, e, n, , top]) => ({ name, lat: at(e, n)[0], lon: at(e, n)[1], top }));
export function height(lat, lon) {
  const e = (lon - HOME.lon) * EAST, n = (lat - HOME.lat) * NORTH; let h = n < -2500 ? 0 : 20; const isle = Math.hypot(e - ISLE[0], n - ISLE[1]); if (isle < ISLE[2]) h = Math.max(1, ISLE[3] * (1 - isle / ISLE[2]));
  for (const [, x, y, r, top] of CONES) { const d = Math.hypot(e - x, n - y); if (d < r) h = Math.max(h, 20 + (top - 20) * (1 - d / r)); } return h;
}

// ---------- pictures ----------
const table = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (name, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(name, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
/** A PNG out of rows of colours, `n` numbers per dot. */
export function picture(w, h, n, rgb) { const raw = Buffer.alloc(h * (w * n + 1)); for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, rgb.byteOffset + y * w * n, w * n).copy(raw, y * (w * n + 1) + 1); const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = n === 4 ? 6 : 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 1 })), chunk('IEND', Buffer.alloc(0))]); }
function land(z, x, y) { const n = 2 ** z, p = new Uint8Array(256 * 256 * 3); for (let j = 0; j < 256; j++) { const la = latOf((y + (j + 0.5) / 256) / n); for (let i = 0; i < 256; i++) { const v = height(la, lonOf((x + (i + 0.5) / 256) / n)) + 32768, o = (j * 256 + i) * 3; p[o] = v >> 8; p[o + 1] = v & 255; p[o + 2] = (v % 1) * 256; } } return picture(256, 256, 3, p); }

// ---------- map pieces ----------
const varint = (v) => { const o = []; do { const b = v % 128; v = Math.floor(v / 128); o.push(v ? b + 128 : b); } while (v); return o; }, field = (n, bytes) => [...varint(n * 8 + 2), ...varint(bytes.length), ...bytes], text = (s) => [...Buffer.from(String(s))], zig = (v) => (v < 0 ? -v * 2 - 1 : v * 2);
/** Writes a map piece: { layer: [{ tags, point: [x, y] } or { tags, ring: [[x, y], ...] }] }. */
export function piece(layers, extent = 4096) {
  const out = []; for (const [name, list] of Object.entries(layers)) {
    const keys = [], values = [], body = [...field(1, text(name))], idx = (l, v) => { let i = l.findIndex((o) => o === v); if (i < 0) i = l.push(v) - 1; return i; }; let x = 0, y = 0;
    for (const f of list) {
      const tags = Object.entries(f.tags).flatMap(([k, v]) => [idx(keys, k), idx(values, v)]), geo = []; x = y = 0; const move = ([a, b]) => { geo.push(...varint(zig(Math.round(a) - x)), ...varint(zig(Math.round(b) - y))); x = Math.round(a); y = Math.round(b); };
      if (f.point) { geo.push(...varint(9)); move(f.point); } else { geo.push(...varint(9)); move(f.ring[0]); geo.push(...varint((f.ring.length - 1) * 8 + 2)); f.ring.slice(1).forEach(move); geo.push(...varint(15)); }
      body.push(...field(2, [...field(2, tags.flatMap(varint)), ...varint(3 * 8), f.point ? 1 : 3, ...field(4, geo)]));
    }
    for (const k of keys) body.push(...field(3, text(k))); for (const v of values) body.push(...field(4, typeof v === 'string' ? field(1, text(v)) : typeof v === 'boolean' ? [7 * 8, v ? 1 : 0] : [3 * 8 + 1, ...new Uint8Array(Float64Array.of(v).buffer)]));
    body.push(...varint(5 * 8), ...varint(extent), ...varint(15 * 8), 2); out.push(...field(3, body));
  } return Uint8Array.from(out);
}
const inPiece = (z, x, y, lat, lon) => [(mx(lon) * 2 ** z - x) * 4096, (my(lat) * 2 ** z - y) * 4096];
const NAMES = [...peaks.map((p) => ['mountain_peak', { class: 'peak', name: p.name, ele: p.top, rank: 1 }, p.lat, p.lon]), ['place', { class: 'island', name: 'Out There Island', rank: 3 }, ...at(ISLE[0], ISLE[1])], ['place', { class: 'town', name: 'Elsewhere', rank: 9 }, ...at(14000, 3000)]];
function map(z, x, y) { const l = {}; for (const [layer, tags, lat, lon] of NAMES) { const [a, b] = inPiece(z, x, y, lat, lon); if (a >= 0 && b >= 0 && a < 4096 && b < 4096) (l[layer] ??= []).push({ tags, point: [a, b] }); } return Object.keys(l).length ? piece(l) : null; }

// ---------- building files ----------
const box = (e, n, w, d) => [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]].map(([a, b]) => at(e + a, n + b));
export const HOUSES = [
  { ring: box(1000, 0, 34, 34), tags: { height: 300, num_floors: 60, class: 'office', '@name': 'Tall Tower', id: 'aaaaaaaa1' } },
  { ring: box(200, 300, 110, 24), tags: { height: 62, class: 'apartments', '@name': 'Wall House', id: 'aaaaaaaa2' } },
  { ring: box(280, 420, 30, 30), tags: { height: 30, '@name': 'Hidden House', id: 'aaaaaaaa3' } },
  ...Array.from({ length: 60 }, (_, i) => ({ ring: box(-120 - (i % 10) * 45, -200 + Math.floor(i / 10) * 60, 16, 14), tags: { ...(i % 3 && { height: 6 + (i % 4) }), class: 'house', id: `house${String(i).padStart(4, '0')}` } })),
];
const SHOPS = [['Corner Cafe', 'cafe', 1006, 4], ['Sky Deck', 'observation_deck', 990, -6], ['Far Bakery', 'bakery', -300, 40]];
/** A PMTiles file with pieces of level 14: the whole list of contents fits into the first directory. */
export function archive(pieces) {
  const l = [...pieces].map(([k, b]) => [count(14, ...k.split('/').map(Number)), b]).sort((a, b) => a[0] - b[0]), dir = [...varint(l.length)]; let was = 0, pos = 0; for (const [id] of l) { dir.push(...varint(id - was)); was = id; } for (const _ of l) dir.push(1); for (const [, b] of l) dir.push(...varint(b.length)); for (const [, b] of l) { dir.push(...varint(pos + 1)); pos += b.length; }
  const h = Buffer.alloc(127), big = (o, v) => h.writeBigUInt64LE(BigInt(v), o); h.write('PMTiles', 0, 'latin1'); h[7] = 3; big(8, 127); big(16, dir.length); big(24, 127 + dir.length); big(32, 0); big(40, 127 + dir.length); big(48, 0); big(56, 127 + dir.length); big(64, pos); big(72, l.length); big(80, l.length); big(88, l.length); h[96] = 1; h[97] = 1; h[98] = 1; h[99] = 1; h[100] = 14; h[101] = 14;
  return Buffer.concat([h, Buffer.from(dir), ...l.map(([, b]) => Buffer.from(b))]);
}
function sort(items, make) { const p = new Map(); for (const i of items) { const [lat, lon] = i.ring?.[0] ?? i.at, k = `${Math.floor(mx(lon) * 16384)}/${Math.floor(my(lat) * 16384)}`; p.set(k, [...(p.get(k) ?? []), i]); } return archive([...p].map(([k, l]) => [k, piece(make(l, ...k.split('/').map(Number)))])); }
const FILES = {
  buildings: sort(HOUSES, (l, x, y) => ({ building: l.map(({ ring, tags }) => ({ tags, ring: ring.map(([a, b]) => inPiece(14, x, y, a, b)) })) })),
  places: sort(SHOPS.map(([name, what, e, n]) => ({ at: at(e, n), name, what })), (l, x, y) => ({ place: l.map(({ at: [a, b], name, what }) => ({ tags: { '@name': name, confidence: 0.9, basic_category: what }, point: inPiece(14, x, y, a, b) })) })),
};

// ---------- Wikipedia ----------
const WIKI = [['Tall Tower', 'Q1', 'skyscraper in Testville', at(1000, 0), 0], ['Wall House', 'Q2', 'residential building', at(200, 300), 0], ['Mount Test', 'Q3', 'mountain', at(2000, 18000), 1]], page = ([title, q, description, [lat, lon]], i) => ({ pageid: i + 1, title, index: i + 1, description, coordinates: [{ lat, lon }], pageprops: { wikibase_item: q } });
const claim = (id, value) => ({ [id]: [{ rank: 'normal', mainsnak: { datavalue: { value } } }] }), FACTS = { Q1: { claims: { ...claim('P2048', { amount: '+984.25', unit: 'http://www.wikidata.org/entity/Q3710' }), ...claim('P1101', { amount: '+60' }), ...claim('P1619', { time: '+1999-01-01T00:00:00Z' }) } }, Q2: { claims: {} } };

/** Takes the place of `fetch`. `down` is a list of servers that don't answer. */
export async function world(url, { headers = {} } = {}, down = []) {
  const u = new URL(url), host = u.hostname, json = (d) => new Response(JSON.stringify(d), { headers: { 'content-type': 'application/json' } }), range = headers.range ?? headers.Range; if (down.some((d) => url.includes(d))) throw new TypeError('Failed to fetch');
  const t = /\/terrarium\/(\d+)\/(\d+)\/(\d+)\.png$/.exec(u.pathname); if (t) return new Response(land(...t.slice(1).map(Number)), { headers: { 'content-type': 'image/png' } });
  if (host === 'tiles.openfreemap.org') { if (u.pathname === '/planet') return json({ tiles: ['https://tiles.openfreemap.org/planet/v/{z}/{x}/{y}.pbf'] }); const b = map(...u.pathname.match(/(\d+)\/(\d+)\/(\d+)\.pbf/).slice(1).map(Number)); return b ? new Response(b) : new Response(null, { status: 204 }); }
  if (host.startsWith('overturemaps')) { if (u.searchParams.has('prefix')) return new Response('<R><Prefix>tiles/2026-09-23.0/</Prefix><Prefix>tiles/2026-12-16.0/</Prefix></R>'); const f = FILES[/(\w+)\.pmtiles$/.exec(u.pathname)?.[1]], [a, b] = /(\d+)-(\d+)/.exec(range).slice(1).map(Number); return new Response(f.subarray(a, b + 1), { status: 206 }); }
  if (host === 'en.wikipedia.org') { const [, km, la, lo] = /nearcoord:(\d+)km,([-\d.]+),([-\d.]+)/.exec(u.searchParams.get('gsrsearch')) ?? [], wild = /Infobox mountain/.test(u.searchParams.get('gsrsearch')) ? 1 : 0; return json({ query: { pages: WIKI.filter((w) => w[4] === wild && metres(+la, +lo, ...w[3]) < km * 1000).map(page) } }); }
  if (host === 'www.wikidata.org') return json({ entities: Object.fromEntries(u.searchParams.get('ids').split('|').map((q) => [q, FACTS[q] ?? { claims: {} }])) });
  if (host === 'photon.komoot.io') return json({ features: /^test/i.test(u.searchParams.get('q')) ? [{ geometry: { coordinates: [HOME.lon, HOME.lat] }, properties: { name: 'Testville', country: 'Testland', osm_value: 'city' } }] : [] });
  return new Response('nothing here', { status: 404 });
}

/* What Landmarks looks up (a Vercel Function). This file is made by landmarks/tools/build-api.mjs, change it there.
   The big public files are read here and boiled down, so a phone loads a tenth of them, and answers are shared for weeks.
     ?names=lat,lon    mountains, islands, towns and lakes around there (OpenFreeMap, data from OpenStreetMap)
     ?known=lat,lon    what Wikipedia knows around there, with heights and years from Wikidata
     ?houses=x/y       the buildings of one map piece of level 14 (Overture Maps), &min=30 for only the tall ones
     ?inside=x/y       shops and offices in that piece (Overture Maps)
     ?find=text        a place by its name (Photon, data from OpenStreetMap)
     ?land=z/x/y       heights (Terrain Tiles on AWS), only for phones that can't get them directly
   Places are rounded to about 10 km before they get here. Nothing is stored. */
// Where things are, and which way you have to look to see them. Heights are metres above the sea.
const RAD = Math.PI / 180, DEG = 180 / Math.PI, R = 6371008.8;
/** Air bends light a little, so you can see slightly over the edge of the Earth. This is the usual value for a normal day. */
const BEND = 0.13;
/** How far the ground drops away at a distance d is DROP * d * d (metres). */
const DROP = (1 - BEND) / (2 * R);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Any angle as -180 to 180. */
const wrap = (d) => ((d % 360) + 540) % 360 - 180;
/** Any angle as 0 to 360. */
const turn = (d) => ((d % 360) + 360) % 360;

/** Metres between two places. */
function metres(la1, lo1, la2, lo2) {
  const a = Math.sin((la2 - la1) * RAD / 2) ** 2 + Math.cos(la1 * RAD) * Math.cos(la2 * RAD) * Math.sin((lo2 - lo1) * RAD / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, a)));
}
/** The compass direction from one place to another. */
function bearing(la1, lo1, la2, lo2) {
  const d = (lo2 - lo1) * RAD, y = Math.sin(d) * Math.cos(la2 * RAD), x = Math.cos(la1 * RAD) * Math.sin(la2 * RAD) - Math.sin(la1 * RAD) * Math.cos(la2 * RAD) * Math.cos(d);
  return turn(Math.atan2(y, x) * DEG);
}
/** Where you get to when you go some metres in a direction. */
function go(lat, lon, az, d) {
  const s = d / R, sl = Math.sin(lat * RAD), cl = Math.cos(lat * RAD), sd = Math.sin(s), cd = Math.cos(s), a = az * RAD;
  const s2 = sl * cd + cl * sd * Math.cos(a), la = Math.asin(clamp(s2, -1, 1));
  return [la * DEG, wrap(lon + Math.atan2(Math.sin(a) * sd * cl, cd - sl * s2) * DEG)];
}
/** How many metres east and north of a place another one close by is, and the way back. */
const apart = (lat, lon, la, lo) => [wrap(lo - lon) * RAD * R * Math.cos(lat * RAD), (la - lat) * RAD * R];
const beside = (lat, lon, e, n) => [lat + n / R * DEG, wrap(lon + e / (R * Math.cos(lat * RAD)) * DEG)];
/** The slope (tangent of the angle) you look at something h metres high, d metres away, from a height of eye metres. */
const slope = (h, d, eye) => (h - eye - DROP * d * d) / d;

/** East, north and up of a direction, and back. */
const dir = (az, el) => { const c = Math.cos(el * RAD); return [Math.sin(az * RAD) * c, Math.cos(az * RAD) * c, Math.sin(el * RAD)]; };
const azOf = (v) => turn(Math.atan2(v[0], v[1]) * DEG);
const elOf = (v) => Math.asin(clamp(v[2], -1, 1)) * DEG;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---------- map tiles: the world as a square from 0 to 1, cut into 2^z by 2^z pieces ----------
const mx = (lon) => (lon + 180) / 360;
const my = (lat) => { const s = Math.sin(clamp(lat, -85.05, 85.05) * RAD); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const lonOf = (x) => x * 360 - 180;
const latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * DEG;
/** How wide a piece is on the ground, in metres. */
const wide = (lat, z) => 2 * Math.PI * R * Math.cos(lat * RAD) / 2 ** z;
/** Every piece that touches the ring between two distances (metres) around a place. */
function pieces(lat, lon, z, near, far) {
  const n = 2 ** z, w = wide(lat, z), x = mx(lon) * n, y = my(lat) * n, r = far / w, out = [];
  for (let j = Math.floor(y - r); j <= y + r; j++) {
    if (j < 0 || j >= n) continue;
    for (let i = Math.floor(x - r); i <= x + r; i++) {
      const dx = Math.max(0, i - x, x - i - 1), dy = Math.max(0, j - y, y - j - 1), d = Math.hypot(dx, dy) * w; if (d > far) continue;
      const most = Math.hypot(Math.max(Math.abs(i - x), Math.abs(i + 1 - x)), Math.max(Math.abs(j - y), Math.abs(j + 1 - y))) * w; if (most < near) continue;
      out.push({ z, x: ((i % n) + n) % n, y: j, d });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

const NAMES = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const side = (az) => NAMES[Math.round(turn(az) / 45) % 8];

// ---------- how far a compass is off from true north ----------
let grid = null;
const setGrid = (g) => { grid = g; };
/** Degrees to add to a compass reading to get true north. */
function declination(lat, lon) {
  if (!grid) return 0;
  const { lat0, step, rows, cols, decl } = grid, y = clamp((lat - lat0) / step, 0, rows - 1.001), x = turn(lon + 180) / step, r = Math.floor(y), c = Math.floor(x), fy = y - r, fx = x - c, g = (a, b) => decl[a * cols + b % cols];
  return ((g(r, c) * (1 - fx) + g(r, c + 1) * fx) * (1 - fy) + (g(r + 1, c) * (1 - fx) + g(r + 1, c + 1) * fx) * fy) / 10;
}

// Reads the two kinds of files the maps come in, without a library: terrain pictures (PNG, where the colour is a height) and
// vector map pieces (MVT). A canvas would be shorter for the pictures, but some phones change colours there by a hair, and
// here one step of red is 256 metres.

/** Unpacks compressed bytes ('deflate' or 'gzip') with what the phone has built in. */
async function unpack(bytes, how) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(how));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Opens a PNG with 8 bits per colour. Gives { w, h, n (colours per dot), data }. */
async function png(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (bytes.length < 60 || v.getUint32(0) !== 0x89504e47) throw new Error('not a PNG');
  const w = v.getUint32(16), h = v.getUint32(20), kind = bytes[25], n = { 0: 1, 2: 3, 4: 2, 6: 4 }[kind]; if (bytes[24] !== 8 || !n || bytes[28]) throw new Error('unusual PNG');
  const parts = []; let len = 0;
  for (let i = 8; i + 12 <= bytes.length;) { const l = v.getUint32(i), t = v.getUint32(i + 4); if (t === 0x49444154) { parts.push(bytes.subarray(i + 8, i + 8 + l)); len += l; } else if (t === 0x49454e44) break; i += l + 12; }
  const all = new Uint8Array(len); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  const raw = await unpack(all, 'deflate'), row = w * n, out = new Uint8Array(row * h); if (raw.length < (row + 1) * h) throw new Error('cut off PNG');
  for (let y = 0, i = 0, at = 0; y < h; y++, at += row) {
    const f = raw[i++], up = at - row;
    if (f === 0 || (f === 2 && !y)) for (let x = 0; x < row; x++) out[at + x] = raw[i++];
    else if (f === 1 || (f === 4 && !y)) for (let x = 0; x < row; x++) out[at + x] = raw[i++] + (x < n ? 0 : out[at + x - n]);
    else if (f === 2) for (let x = 0; x < row; x++) out[at + x] = raw[i++] + out[up + x];
    else if (f === 3) for (let x = 0; x < row; x++) out[at + x] = raw[i++] + (((x < n ? 0 : out[at + x - n]) + (y ? out[up + x] : 0)) >> 1);
    else for (let x = 0; x < row; x++) { const a = x < n ? 0 : out[at + x - n], b = out[up + x], c = x < n ? 0 : out[up + x - n], p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); out[at + x] = raw[i++] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
  }
  return { w, h, n, data: out };
}
/** A terrain picture as heights in metres. The floor of the sea counts as sea level. */
async function heights(bytes) {
  const { w, h, n, data } = await png(bytes); if (n < 3) throw new Error('not a terrain picture');
  const out = new Float32Array(w * h); for (let i = 0, j = 0; i < out.length; i++, j += n) out[i] = Math.max(-430, data[j] * 256 + data[j + 1] + data[j + 2] / 256 - 32768);
  return { w, h, data: out };
}

// ---------- vector map pieces ----------
const utf = new TextDecoder();
class Pen {
  constructor(b) { this.b = b; this.i = 0; }
  int() { let r = 0, m = 1, c; do { c = this.b[this.i++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; }
  part() { const n = this.int(), p = this.b.subarray(this.i, this.i + n); this.i += n; return p; }
  skip(t) { if (t === 0) this.int(); else if (t === 1) this.i += 8; else if (t === 2) { const n = this.int(); this.i += n; } else if (t === 5) this.i += 4; else throw new Error('broken map piece'); }
  each(f) { while (this.i < this.b.length) { const k = this.int(); if (f(k >> 3, k & 7) === undefined) this.skip(k & 7); } }
}
const zig = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);
function value(b) {
  let v = null; const p = new Pen(b), d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  p.each((f) => { if (f === 1) v = utf.decode(p.part()); else if (f === 2) { v = d.getFloat32(p.i, true); p.i += 4; } else if (f === 3) { v = d.getFloat64(p.i, true); p.i += 8; } else if (f === 4 || f === 5) v = p.int(); else if (f === 6) v = zig(p.int()); else if (f === 7) v = !!p.int(); else return undefined; return 1; });
  return v;
}
/** The shapes of a feature: points as [x, y] pairs in one flat list per line or ring. */
function shape(b, kind) {
  const p = new Pen(b), out = []; let x = 0, y = 0, now = null;
  while (p.i < b.length) { const c = p.int(), op = c & 7; if (op === 7) continue; for (let n = c >> 3; n > 0; n--) { x += zig(p.int()); y += zig(p.int()); if (op === 1) { if (kind === 1) { (out[0] ??= []).push(x, y); continue; } out.push(now = []); } now?.push(x, y); } }
  return out;
}
/** Opens a map piece. Only the layers asked for are read: { name: { extent, list: [{ kind, tags, shape() }] } }. */
function mvt(bytes, want) {
  const out = {}, p = new Pen(bytes);
  p.each((f) => {
    if (f !== 3) return undefined;
    const b = p.part(), q = new Pen(b), keys = [], vals = [], feats = []; let name = '', extent = 4096;
    q.each((g) => { if (g === 1) name = utf.decode(q.part()); else if (g === 2) feats.push(q.part()); else if (g === 3) keys.push(utf.decode(q.part())); else if (g === 4) vals.push(q.part()); else if (g === 5) extent = q.int(); else return undefined; return 1; });
    if (want && !want.includes(name)) return 1;
    const read = [], val = (i) => (i in read ? read[i] : (read[i] = value(vals[i])));
    out[name] = { extent, list: feats.map((fb) => { const r = new Pen(fb), tags = {}; let kind = 0, geo = null; r.each((g) => { if (g === 2) { const t = new Pen(r.part()); while (t.i < t.b.length) { const k = t.int(); tags[keys[k]] = val(t.int()); } } else if (g === 3) kind = r.int(); else if (g === 4) geo = r.part(); else return undefined; return 1; }); return { kind, tags, shape: () => (geo ? shape(geo, kind) : []) }; }) };
    return 1;
  });
  return out;
}

// ---------- one huge file on a server that holds millions of map pieces (PMTiles): only the bytes that are needed are read ----------
function list(b) {
  const p = new Pen(b), n = p.int(), out = []; let id = 0;
  for (let i = 0; i < n; i++) out.push({ id: (id += p.int()), run: 0, len: 0, at: 0 });
  for (const e of out) e.run = p.int(); for (const e of out) e.len = p.int();
  for (let i = 0; i < n; i++) { const v = p.int(); out[i].at = v ? v - 1 : out[i - 1].at + out[i - 1].len; }
  return out;
}
/** The number of a map piece: they are counted along a line that winds through the whole square, level after level. */
function count(z, x, y) {
  let n = (4 ** z - 1) / 3;
  for (let s = 2 ** (z - 1); s >= 1; s /= 2) { const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0; n += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = s - 1 - (x & (s - 1)); y = s - 1 - (y & (s - 1)); } [x, y] = [y, x]; } }
  return n;
}
class Archive {
  /** `read(from, length)` gives bytes. */
  constructor(read) { this.read = read; this.leaves = new Map(); this.head = null; }
  open() {
    return this.head ??= (async () => {
      const b = await this.read(0, 16384), v = new DataView(b.buffer, b.byteOffset, b.byteLength), big = (o) => Number(v.getBigUint64(o, true)); if (utf.decode(b.subarray(0, 7)) !== 'PMTiles' || b[7] !== 3) throw new Error('not a PMTiles file');
      const h = { root: [big(8), big(16)], leaves: big(40), data: big(56), inner: b[97], outer: b[98], min: b[100], max: b[101] };
      h.list = list(await this.plain(b.subarray(h.root[0], h.root[0] + h.root[1]), h.inner)); return h;
    })().catch((e) => { this.head = null; throw e; });
  }
  plain(b, how) { if (how === 2) return unpack(b, 'gzip'); if (how > 2) throw new Error('unknown packing'); return b; }
  /** The unpacked bytes of one map piece, or null when there is nothing there. */
  async piece(z, x, y) {
    const h = await this.open(); if (z < h.min || z > h.max) return null; const id = count(z, x, y); let dir = h.list;
    for (let deep = 0; deep < 4; deep++) {
      let a = 0, b = dir.length - 1; while (a <= b) { const m = (a + b) >> 1; if (dir[m].id <= id) a = m + 1; else b = m - 1; } const e = dir[b]; if (!e) return null;
      if (e.run) return id < e.id + e.run ? this.plain(await this.read(h.data + e.at, e.len), h.outer) : null;
      let leaf = this.leaves.get(e.at); if (!leaf) { leaf = this.read(h.leaves + e.at, e.len).then((v) => this.plain(v, h.inner)).then(list); this.leaves.set(e.at, leaf); if (this.leaves.size > 40) this.leaves.delete(this.leaves.keys().next().value); leaf.catch(() => this.leaves.delete(e.at)); }
      dir = await leaf;
    }
    return null;
  }
}

// Boils the big public map files down to the little that's needed here. One piece of Tokyo's building map is megabytes, what is
// left of it is a tenth. This normally runs on the server (api/land.mjs is made from this file), and on the phone when the server
// doesn't answer.

const MAP = 'https://tiles.openfreemap.org/planet', OVERTURE = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com', WIKI = 'https://en.wikipedia.org/w/api.php', DATA = 'https://www.wikidata.org/w/api.php', PLACES = 'https://photon.komoot.io/api/';
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(+v) ? +v : null);
const HAN = /\p{Script=Han}/u; // names in these signs are spelled out the Chinese way by the map, which is wrong in Japan, so they stay as they are
const LATIN = /^[\u0000-\u024f\u1e00-\u1eff\u2000-\u206f\u20a0-\u20cf\s]+$/;

class Maps {
  /** `get(url, { range, ms, type })` answers with a Response. `was` is the last known Overture version, in case the list can't be read. */
  constructor(get, was = '2026-12-16.0') { this.get = get; this.was = was; this.base = null; this.rel = null; this.files = new Map(); }

  // ---------- OpenFreeMap: mountains, islands, towns, lakes, airports ----------
  async map(z, x, y) {
    this.base ??= this.get(MAP).then((r) => { if (!r.ok) throw new Error(`map ${r.status}`); return r.json(); }).then((d) => d.tiles[0]); const url = await this.base.catch((e) => { this.base = null; throw e; });
    const r = await this.get(url.replace('{z}', z).replace('{x}', x).replace('{y}', y)); if (r.status === 404 || r.status === 204) return null; if (!r.ok) throw new Error(`map ${r.status}`); const b = new Uint8Array(await r.arrayBuffer()); return b.length ? b : null;
  }
  /** Everything with a name in the wide surroundings. Close by even small hills, far away only the big ones. */
  async around(lat, lon) {
    const jobs = NAMED.flatMap(([z, a, b]) => pieces(lat, lon, z, a, b).map((t) => ({ ...t, a, b }))), out = [], had = new Set(); let miss = 0;
    await each(jobs, 8, async (t) => { try { const b = await this.map(t.z, t.x, t.y); if (b) for (const p of named(b, t.z, t.x, t.y)) { const k = `${p[0]}${p[1]}${p[3].toFixed(2)}${p[4].toFixed(2)}`; if (!had.has(k)) { had.add(k); out.push(p); } } } catch { miss++; } });
    if (miss > jobs.length / 2) throw new Error('map'); return { list: out, miss };
  }

  // ---------- Overture: buildings, and what's inside them ----------
  release() {
    return this.rel ??= this.get(`${OVERTURE}/?list-type=2&delimiter=%2F&prefix=tiles%2F`).then((r) => { if (!r.ok) throw new Error(); return r.text(); }).then((t) => { const all = [...t.matchAll(/<Prefix>tiles\/(\d{4}-\d\d-\d\d\.\d+)\/<\/Prefix>/g)].map((m) => m[1]).sort((a, b) => (a.slice(0, 10) === b.slice(0, 10) ? a.slice(11) - b.slice(11) : a < b ? -1 : 1)); if (!all.length) throw new Error(); return all.at(-1); }).catch(() => { setTimeout(() => { this.rel = null; }, 60e3).unref?.(); return this.was; });
  }
  async file(theme) {
    const rel = await this.release(), key = `${rel}/${theme}`; let f = this.files.get(key);
    if (!f) { const url = `${OVERTURE}/tiles/${key}.pmtiles`; f = new Archive(async (from, len) => { const r = await this.get(url, { range: `bytes=${from}-${from + len - 1}` }); if (r.status !== 206 && r.status !== 200) throw new Error(`overture ${r.status}`); const b = new Uint8Array(await r.arrayBuffer()); return r.status === 200 ? b.slice(from, from + len) : b; }); this.files.set(key, f); if (this.files.size > 4) this.files.delete(this.files.keys().next().value); }
    return f;
  }
  /** The buildings of one piece (always level 14). `min` leaves out the ones that are lower and have no name. */
  async buildings(x, y, min = 0) { const b = await (await this.file('buildings')).piece(14, x, y); return b ? houses(b, min) : { b: [] }; }
  /** Shops, offices and restaurants of one piece. */
  async inside(x, y) { const b = await (await this.file('places')).piece(14, x, y); return b ? shops(b) : { p: [] }; }

  // ---------- Wikipedia: what's famous around here ----------
  async ask(base, q) { const r = await this.get(`${base}?${new URLSearchParams({ format: 'json', formatversion: 2, origin: '*', ...q })}`); if (!r.ok) throw new Error(`wiki ${r.status}`); const d = await r.json(); if (d.error) throw new Error(`wiki ${d.error.code}`); return d; }
  async search(lat, lon, km, kinds) {
    const d = await this.ask(WIKI, { action: 'query', generator: 'search', gsrsearch: `nearcoord:${km}km,${lat},${lon} hastemplate:"${kinds.join('|')}"`, gsrsort: 'incoming_links_desc', gsrlimit: 50, gsrnamespace: 0, prop: 'coordinates|pageprops|description|pageimages', colimit: 'max', ppprop: 'wikibase_item', piprop: 'thumbnail', pithumbsize: 400, pilimit: 50 });
    return (d.query?.pages ?? []).filter((p) => p.coordinates?.[0]).sort((a, b) => a.index - b.index);
  }
  async known(lat, lon) {
    const [near, far] = await Promise.all([this.search(lat, lon, 25, BUILT), this.search(lat, lon, 170, NATURE).catch(() => [])]), facts = {}, ids = near.map((p) => p.pageprops?.wikibase_item).filter(Boolean).slice(0, 50);
    if (ids.length) try { const d = await this.ask(DATA, { action: 'wbgetentities', ids: ids.join('|'), props: 'claims' }); for (const [q, e] of Object.entries(d.entities ?? {})) facts[q] = claims(e.claims ?? {}); } catch { /* names without heights are still worth something */ }
    const one = (p, kind, i) => { const q = p.pageprops?.wikibase_item, f = facts[q] ?? {}; return { t: p.title, k: kind(p), la: +p.coordinates[0].lat.toFixed(5), lo: +p.coordinates[0].lon.toFixed(5), d: p.description, h: f.h, f: f.f, y: f.y, i: p.thumbnail?.source, r: i }; };
    return { list: [...near.map((p, i) => one(p, (o) => kindOf(o.description, 'building'), i)), ...far.map((p, i) => one(p, (o) => kindOf(o.description, 'peak'), i))] };
  }

  // ---------- looking for a place by name ----------
  async find(text, lat, lon) {
    const r = await this.get(`${PLACES}?${new URLSearchParams({ q: text, limit: 12, lang: 'en', ...(Number.isFinite(lat) && { lat: lat.toFixed(1), lon: lon.toFixed(1), zoom: 5 }) })}`); if (!r.ok) throw new Error(`places ${r.status}`); const d = await r.json(), had = new Set();
    return { list: (d.features ?? []).filter((f) => f.geometry?.coordinates && f.properties?.name).map(({ geometry: g, properties: p }) => ({ n: p.name, w: [...new Set([p.city ?? p.county, p.state, p.country].filter((s) => s && s !== p.name))].join(', '), la: +g.coordinates[1].toFixed(5), lo: +g.coordinates[0].toFixed(5), k: p.osm_value })).filter((p) => { const k = `${p.n}|${p.w}`; return had.has(k) ? false : had.add(k); }).slice(0, 8) };
  }
}

/** Runs a job for every item, a few at a time. */
async function each(items, n, job) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await job(items[i++]); })); }

// ---------- names on the map ----------
/** Which level is read from where to where (metres). */
const NAMED = [[12, 0, 9e3], [10, 9e3, 42e3], [8, 42e3, 205e3]];
const PLACE = { city: 'city', town: 'town', village: 'town', island: 'island' };
/** [kind, name, English name or 0, lat, lon, height or size] for everything worth a label on a map piece. */
function named(bytes, z, x, y) {
  const m = mvt(bytes, ['mountain_peak', 'place', 'water_name', 'aerodrome_label']), out = [], n = 2 ** z;
  for (const [layer, { extent, list }] of Object.entries(m)) for (const f of list) {
    const t = f.tags, name = t.name; if (!name || f.kind !== 1) continue;
    const kind = layer === 'mountain_peak' ? { peak: 'peak', volcano: 'volcano' }[t.class] : layer === 'place' ? PLACE[t.class] : layer === 'aerodrome_label' ? (t.class === 'international' || t.iata ? 'airport' : null) : /^(lake|bay|strait|sea)$/.test(t.class ?? '') ? 'water' : null; if (!kind) continue;
    const [px, py] = f.shape()[0] ?? []; if (px == null || px < 0 || py < 0 || px >= extent || py >= extent) continue;
    const en = t['name:en'] ?? (t.name_en !== name ? t.name_en : null) ?? (LATIN.test(name) || HAN.test(name) ? null : t['name:latin']), size = kind === 'peak' || kind === 'volcano' ? num(t.ele) ?? 0 : num(t.rank) ?? 0;
    out.push([kind, name, en && en !== name ? en : 0, +latOf((y + py / extent) / n).toFixed(5), +lonOf((x + px / extent) / n).toFixed(5), size]);
  }
  return out;
}

// ---------- buildings ----------
/** What a building without a height is taken for, in metres. */
const GUESS = { garage: 3, garages: 3, shed: 3, carport: 3, roof: 5, hut: 3, cabin: 4, kiosk: 3, greenhouse: 4, house: 7, detached: 7, bungalow: 5, terrace: 8, semidetached_house: 7, residential: 9, apartments: 16, dormitory: 12, office: 16, hotel: 18, commercial: 12, retail: 8, supermarket: 7, industrial: 9, warehouse: 9, hospital: 16, university: 14, school: 11, church: 16, cathedral: 32, mosque: 14, temple: 11, shrine: 6, train_station: 11, stadium: 26, parking: 10 };
const inRing = (r, x, y) => { let ok = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) ok = !ok; return ok; };
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; };
/** Drops corners that change the outline by less than `tol`. */
function thin(r, tol) {
  const n = r.length / 2; if (n <= 4) return r; const keep = new Uint8Array(n); let far = 0, best = -1; for (let i = 1; i < n; i++) { const d = (r[i * 2] - r[0]) ** 2 + (r[i * 2 + 1] - r[1]) ** 2; if (d > best) { best = d; far = i; } } keep[0] = keep[far] = 1;
  const cut = (a, b) => { const ax = r[a * 2], ay = r[a * 2 + 1], bi = b % n, dx = r[bi * 2] - ax, dy = r[bi * 2 + 1] - ay, l = Math.hypot(dx, dy) || 1; let top = tol, at = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((r[i * 2] - ax) * dy - (r[i * 2 + 1] - ay) * dx) / l; if (d > top) { top = d; at = i; } } if (at > 0) { keep[at] = 1; cut(a, at); cut(at, b); } };
  cut(0, far); cut(far, n); const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(r[i * 2], r[i * 2 + 1]); return out.length >= 6 ? out : r;
}
/** Names come as a little JSON text: { primary, common: { en: ... } }. */
function names(t) { let en = 0, name = t['@name'] ?? null; try { const n = typeof t.names === 'string' ? JSON.parse(t.names) : null; name ??= n?.primary ?? null; const c = n?.common; en = (Array.isArray(c) ? c.find((p) => (p.key ?? p[0]) === 'en') : null)?.value ?? c?.en ?? 0; } catch { /* the plain name will do */ } return [name, en && en !== name ? en : 0]; }
/** Every building as [height in dm (minus = a guess), floors, class, name, English name, mark, x, y, dx, dy, ...] in 1/4096 of the piece. */
function houses(bytes, min = 0) {
  const m = mvt(bytes, ['building', 'building_part']), src = m.building, parts = []; if (!src) return { b: [] }; const k = 4096 / src.extent, out = [];
  for (const f of m.building_part?.list ?? []) { const h = num(f.tags.height) ?? (num(f.tags.num_floors) ? num(f.tags.num_floors) * 3.3 + 1.5 : null), s = h && f.kind === 3 && f.shape()[0]; if (s) { let x = 0, y = 0; for (let i = 0; i < s.length; i += 2) { x += s[i]; y += s[i + 1]; } parts.push([x / s.length * 2, y / s.length * 2, h]); } }
  for (const f of src.list) {
    const t = f.tags; if (f.kind !== 3 || t.is_underground) continue; const cls = t.class ?? t.subtype ?? 0, fl = num(t.num_floors); let h = num(t.height), rings = null;
    if (!(h > 0) && t.has_parts && parts.length) { rings = f.shape(); for (const p of parts) if (p[2] > (h ?? 0) && inRing(rings[0], p[0], p[1])) h = p[2]; }
    const sure = h > 0 || fl > 0; if (!(h > 0)) h = fl > 0 ? fl * 3.3 + 1.5 : GUESS[cls] ?? 7; const [name, en] = names(t); if (h > 900 || (h < min && !(name && (sure ? h > min * 0.6 : /tower|stadium|cathedral|temple|mosque|train_station/.test(cls))))) continue;
    for (const r of rings ?? f.shape()) {
      const a = area(r); if (a <= 0 || r.length < 6) continue; // turned the other way around: a courtyard
      const s = thin(r, (h < 15 ? 2.4 : 1.4) / k); let x = Math.round(s[0] * k), y = Math.round(s[1] * k), edge = false; const row = [Math.round(h * 10) * (sure ? 1 : -1), fl ?? 0, cls, name ?? 0, en, 0, x, y];
      for (let i = 0; i < s.length; i += 2) if (s[i] < 0 || s[i + 1] < 0 || s[i] > src.extent || s[i + 1] > src.extent) edge = true;
      for (let i = 2; i < s.length; i += 2) { const nx = Math.round(s[i] * k), ny = Math.round(s[i + 1] * k); row.push(nx - x, ny - y); x = nx; y = ny; }
      if (edge) row[5] = String(t.id ?? '').slice(0, 8) || 0; out.push(row); // it's in the next piece as well, the mark tells that it's the same one
    }
  }
  return { b: out };
}
/** Shops and offices as [name, what it is, x, y]. */
function shops(bytes) {
  const src = mvt(bytes, ['place']).place, out = []; if (!src) return { p: [] };
  for (const f of src.list) { const t = f.tags, [name, en] = names(t), sure = num(t.confidence) ?? 1; if (!name || sure < 0.55 || /closed/.test(t.operating_status ?? '')) continue; const s = f.shape()[0]; if (!s) continue; let what = t.basic_category; if (!what) try { what = JSON.parse(t.taxonomy ?? t.categories ?? '{}').primary; } catch { what = null; } out.push([en || name, what ? String(what).replaceAll('_', ' ') : 0, Math.round(s[0] * 4096 / src.extent), Math.round(s[1] * 4096 / src.extent), Math.round(sure * 100)]); }
  return { p: out.sort((a, b) => b[4] - a[4]) };
}

// ---------- Wikipedia ----------
const BUILT = ['building', 'bridge', 'venue', 'stadium', 'monument', 'religious building', 'church', 'mosque', 'Hindu temple', 'Shinto shrine', 'historic site', 'military installation', 'castle', 'attraction', 'amusement ride', 'observation wheel', 'lighthouse', 'dam', 'power station', 'shopping mall', 'hotel', 'tower', 'skyscraper', 'museum', 'hospital', 'statue', 'pyramid', 'ancient site'].map((s) => `Infobox ${s}`);
const NATURE = ['mountain', 'islands', 'island', 'volcano', 'glacier', 'mountain range', 'hill'].map((s) => `Infobox ${s}`);
const kindOf = (d, other) => { d = (d ?? '').toLowerCase(); for (const [re, k] of [[/\b(volcano|stratovolcano|caldera)\b/, 'volcano'], [/\bislands?\b(?! (of|in) the city)/, other === 'peak' ? 'island' : other], [/\bbridge\b/, 'bridge'], [/\btower\b/, 'building']]) if (re.test(d)) return k; return other; };
const FOOT = 0.3048;
/** Height in metres, floors and the year it opened, out of Wikidata's statements. */
function claims(c) {
  const good = (p) => { const l = (c[p] ?? []).filter((s) => s.rank !== 'deprecated' && s.mainsnak?.datavalue); const top = l.filter((s) => s.rank === 'preferred'); return (top.length ? top : l).map((s) => s.mainsnak.datavalue.value); };
  const tall = good('P2048').map((v) => { const n = +v.amount, u = String(v.unit).split('/').pop(); return u === 'Q11573' ? n : u === 'Q3710' ? n * FOOT : u === 'Q174728' ? n / 100 : NaN; }).filter((n) => n > 2 && n < 1100), floors = good('P1101').map((v) => +v.amount).filter((n) => n > 0 && n < 250);
  const years = [...good('P1619'), ...good('P571')].map((v) => +String(v.time).slice(0, 5) * (String(v.time)[0] === '-' ? 1 : 1)).filter((n) => Number.isFinite(n) && n !== 0);
  return { ...(tall.length && { h: Math.round(Math.max(...tall) * 10) / 10 }), ...(floors.length && { f: Math.max(...floors) }), ...(years.length && { y: years[0] }) };
}


// ---------- the server's part ----------
const UA = 'Landmarks/1.0 (personal viewpoint app; https://github.com/franzxsu/burnware)';
const LAND = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/', 'https://elevation-tiles-prod-eu.s3.eu-central-1.amazonaws.com/terrarium/'];
const get = (url, { range, ms = 9000 } = {}) => (globalThis.pretend ?? fetch)(url, { headers: { 'user-agent': UA, ...(range && { range }) }, signal: AbortSignal.timeout(ms) });
const maps = new Maps(get);
const json = (data, status = 200, days = 0) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': days ? `public, max-age=${days > 1 ? 86400 : 3600}, s-maxage=${days * 86400}, stale-while-revalidate=${days * 5 * 86400}` : 'no-store' } });
const at = (s) => { const [a, b] = String(s).split(',').map(Number); return Math.abs(a) <= 85 && Math.abs(b) <= 180 ? [+a.toFixed(1), +b.toFixed(1)] : null; };
const spot = (s, z = 14) => { const [x, y] = String(s).split('/').map(Number), n = 2 ** z; return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < n && y < n ? [x, y] : null; };

export async function GET(req) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'Only for the Landmarks app' }, 403);
  const q = new URL(req.url, 'http://x').searchParams;
  try {
    if (q.has('names')) { const p = at(q.get('names')); if (p) { const d = await maps.around(...p); return json(d, 200, d.miss ? 0.05 : 20); } }
    else if (q.has('known')) { const p = at(q.get('known')); if (p) return json(await maps.known(...p), 200, 20); }
    else if (q.has('houses')) { const p = spot(q.get('houses')); if (p) return json(await maps.buildings(...p, Math.min(200, Math.max(0, Number(q.get('min')) || 0))), 200, 30); }
    else if (q.has('inside')) { const p = spot(q.get('inside')); if (p) return json(await maps.inside(...p), 200, 20); }
    else if (q.has('find')) { const t = q.get('find').trim().slice(0, 80), p = at(q.get('near') ?? ''); if (t) return json(await maps.find(t, ...(p ?? [])), 200, 5); }
    else if (q.has('land')) {
      const [z, x, y] = q.get('land').split('/').map(Number); if (Number.isInteger(z) && z >= 5 && z <= 13 && spot(`${x}/${y}`, z)) for (const base of LAND) { const r = await get(`${base}${z}/${x}/${y}.png`).catch(() => null); if (r?.ok) return new Response(r.body, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=2592000, s-maxage=31536000, immutable' } }); }
      return json({ error: 'no heights' }, 502);
    }
    return json({ error: 'Not a question I know' }, 400);
  } catch (e) { return json({ error: String(e?.message ?? e).slice(0, 80) }, 502); }
}

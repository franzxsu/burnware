// Reads the two kinds of files the maps come in, without a library: terrain pictures (PNG, where the colour is a height) and
// vector map pieces (MVT). A canvas would be shorter for the pictures, but some phones change colours there by a hair, and
// here one step of red is 256 metres.

/** Unpacks compressed bytes ('deflate' or 'gzip') with what the phone has built in. */
export async function unpack(bytes, how) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(how));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Opens a PNG with 8 bits per colour. Gives { w, h, n (colours per dot), data }. */
export async function png(bytes) {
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
export async function heights(bytes) {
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
export function mvt(bytes, want) {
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
export function count(z, x, y) {
  let n = (4 ** z - 1) / 3;
  for (let s = 2 ** (z - 1); s >= 1; s /= 2) { const rx = x & s ? 1 : 0, ry = y & s ? 1 : 0; n += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { x = s - 1 - (x & (s - 1)); y = s - 1 - (y & (s - 1)); } [x, y] = [y, x]; } }
  return n;
}
export class Archive {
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

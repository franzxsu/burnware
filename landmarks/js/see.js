// What can really be seen from a place. The land hides what's behind a hill, and buildings hide most of a city.
//
// Around you there are 3600 thin slices, a tenth of a degree each. In every slice the buildings and hills are gone through from
// the nearest to the farthest, and whatever rises above everything before it can be seen from there on up.
import { DEG, DROP, R, RAD, bearing, clamp, dir, metres, mx, my, turn, wrap } from './geo.js';

export const SLICES = 3600;
export const BANDS = [250, 600, 1200, 2500, 5e3, 8e3, 12e3, 18e3, 27e3, 40e3, 60e3, 90e3, 135e3, 210e3];
const deg = (s) => Math.atan(s) * DEG;

/** Puts the buildings of a map piece (see boil.js) into metres east and north of a place. */
export function local(list, x, y, spot, had) {
  const m = 2 * Math.PI * R * Math.cos(spot.lat * RAD), n = 2 ** 14, X0 = mx(spot.lon), Y0 = my(spot.lat), k = m / n / 4096, ox = (x / n - X0) * m, oy = (Y0 - y / n) * m, out = [];
  for (const r of list) {
    if (r[5]) { const key = `${r[5]}${r.length}`; if (had.has(r[5])) continue; had.add(r[5]); void key; }
    const c = (r.length - 6) / 2, p = new Float32Array(c * 2); let px = 0, py = 0, near = 1e9, sx = 0, sy = 0;
    for (let i = 0; i < c; i++) { px += r[6 + i * 2]; py += r[7 + i * 2]; const e = ox + px * k, no = oy - py * k; p[i * 2] = e; p[i * 2 + 1] = no; sx += e; sy += no; near = Math.min(near, e * e + no * no); }
    out.push({ p, h: Math.abs(r[0]) / 10, sure: r[0] > 0, floors: r[1] || 0, cls: r[2] || '', name: r[3] || '', en: r[4] || '', e: sx / c, n: sy / c, near: Math.sqrt(near), raw: r });
  }
  return out;
}
/**
 * Many houses come without a height, and then the map only guesses from what they are used for. The ones around that do have one know
 * better what's usual here: those with a similar floor space count.
 */
export function guess(list) {
  const known = list.filter((b) => b.sure && b.near < 420 && b.h > 2.5 && b.h < 60); if (known.length < 8) return; const area = (b) => { let a = 0; const p = b.p; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.log(Math.max(12, Math.abs(a) / 2)); }, all = known.map((b) => [area(b), b.h]).sort((a, b) => a[0] - b[0]);
  for (const b of list) { if (b.sure || b.near > 420) continue; const a = area(b); let i = all.findIndex((k) => k[0] >= a); if (i < 0) i = all.length; const n = Math.min(all.length, 9), from = clamp(i - (n >> 1), 0, all.length - n), usual = all.slice(from, from + n).map((k) => k[1]).sort((x, y) => x - y)[n >> 1], w = b.cls ? 0.5 : 0.85; b.h = Math.exp(Math.log(b.h) * (1 - w) + Math.log(usual) * w); }
}
export const inside = (p, x, y) => { let ok = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) ok = !ok; return ok; };
/** In a street you'd only see the next wall. So a place you look up is seen from just above the roofs around it. 0 = nothing in the way. */
export function over(list) {
  const near = list.filter((b) => b.near < 260 && b.h > 5), walls = new Set(near.filter((b) => b.near < 150).map((b) => Math.floor((Math.atan2(b.e, b.n) / RAD + 360) % 360 / 10)));
  return walls.size < 6 ? 0 : Math.round(Math.min(260, Math.max(30, near.reduce((m, b) => Math.max(m, b.h), 0) + 14)));
}
/** A place some metres east and north of the spot. */
export const spotOf = (spot, e, n) => [spot.lat + n / R * DEG, wrap(spot.lon + e / (R * Math.cos(spot.lat * RAD)) * DEG)];

/** The slices and how far away a building starts in each: calls `put(slice, distance)`. Gives its angular width in slices. */
function sweep(b, put) {
  const p = b.p, c = p.length / 2, az = new Float32Array(c); for (let i = 0; i < c; i++) az[i] = Math.atan2(p[i * 2], p[i * 2 + 1]);
  // the building as one piece of the round view: angles run on from the first corner, so nothing jumps at north
  let lo = 0, hi = 0, a = 0; const run = new Float32Array(c + 1); for (let i = 1; i <= c; i++) { let d = az[i % c] - az[i - 1]; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI; a += d; run[i] = a; lo = Math.min(lo, a); hi = Math.max(hi, a); }
  const K = SLICES / (2 * Math.PI), first = Math.ceil((az[0] + lo) * K - 0.5), last = Math.floor((az[0] + hi) * K - 0.5), w = (hi - lo) * K;
  if (last < first) { put(((Math.round((az[0] + (lo + hi) / 2) * K - 0.5) % SLICES) + SLICES) % SLICES, b.near, Math.min(1, w)); return w; }
  const dist = new Float32Array(last - first + 1).fill(1e9);
  for (let i = 0; i < c; i++) {
    const j = (i + 1) % c, x = p[i * 2], y = p[i * 2 + 1], dx = p[j * 2] - x, dy = p[j * 2 + 1] - y, A = az[0] + run[i], B = az[0] + run[i + 1], s0 = Math.max(first, Math.ceil(Math.min(A, B) * K - 0.5)), s1 = Math.min(last, Math.floor(Math.max(A, B) * K - 0.5)), cr = x * dy - y * dx;
    for (let s = s0; s <= s1; s++) { const t = (s + 0.5) / K, q = Math.sin(t) * dy - Math.cos(t) * dx, d = q ? cr / q : 1e9; if (d > 0 && d < dist[s - first]) dist[s - first] = d; }
  }
  for (let s = first; s <= last; s++) if (dist[s - first] < 1e9) put(((s % SLICES) + SLICES) % SLICES, dist[s - first], 1);
  return w;
}

/**
 * Goes through all slices. `land` comes from Ground.around, `towers` from local() with `z` = the ground under each.
 * Gives the edge of the sky, and for every slice the building parts that can be seen, from near to far.
 * `clear` is the part of a building that shows for certain. The map's heights and the phone's spot are a few metres off, so what
 * only just looks over a roof close by doesn't count.
 */
export function look(spot, land, towers, skip = 5) {
  const cnt = new Uint32Array(SLICES + 1), S = [], D = [], I = [], W = [];
  towers.forEach((b, i) => { b.seen = 0; b.clear = 0; b.full = 0; b.max = 0; b.at = -1; if (b.near < skip || b.h < 2 || inside(b.p, 0, 0)) { b.here = true; return; } b.here = false; b.w = sweep(b, (s, d, w) => { S.push(s); D.push(d); I.push(i); W.push(w); cnt[s + 1]++; }); });
  for (let s = 0; s < SLICES; s++) cnt[s + 1] += cnt[s]; const put = cnt.slice(), ord = new Uint32Array(S.length); for (let i = 0; i < S.length; i++) ord[put[S[i]]++] = i;
  const sky = new Float32Array(SLICES), roof = new Float32Array(SLICES).fill(-9), from = new Uint32Array(SLICES + 1), id = [], lo = [], hi = [], far = [];
  for (let s = 0; s < SLICES; s++) {
    const a = cnt[s], b = cnt[s + 1], L = Math.round((s + 0.5) * land.n / SLICES) % land.n; let k = land.from[L], end = land.from[L + 1], cur = -9, doubt = 0; from[s] = id.length;
    const row = Array.from(ord.subarray(a, b)).sort((x, y) => D[x] - D[y]);
    for (const o of row) {
      const t = towers[I[o]], d = D[o]; while (k < end && land.steps[k * 2] < d - 40) { if (land.steps[k * 2 + 1] > cur) { cur = land.steps[k * 2 + 1]; doubt = 2 / Math.max(60, land.steps[k * 2]); } k++; }
      const up = t.z + (t.roof ?? t.h) - spot.eye - DROP * d * d, top = up / d, foot = (t.z - spot.eye - DROP * d * d) / d; t.full += (top - foot) * W[o]; if (top <= cur) continue; const base = Math.max(cur, foot);
      id.push(I[o]); lo.push(base); hi.push(top); far.push(d); const v = (top - base) * W[o]; t.seen += v; t.clear += Math.max(0, top - base - (base > foot ? doubt : 0)) * W[o]; if (top - base > t.max * 1.02) { t.max = top - base; } cur = top; doubt = (t.roof ? 1 : t.sure ? 2 : 2 + Math.min(6, t.h * 0.15)) / Math.max(4, d); roof[s] = Math.max(roof[s], top);
    }
    sky[s] = Math.max(cur, land.sky[L]);
  }
  from[SLICES] = id.length;
  return { sky, roof, from, id: Int32Array.from(id), lo: Float32Array.from(lo), hi: Float32Array.from(hi), far: Float32Array.from(far) };
}

/** What is hit when you look exactly there: the index of a building, or -1. */
export function hit(v, az, el) { const s = Math.floor(turn(az) * SLICES / 360) % SLICES, t = Math.tan(el * RAD); for (let i = v.from[s]; i < v.from[s + 1]; i++) if (t < v.hi[i]) return t >= v.lo[i] - 0.002 ? v.id[i] : -1; return -1; }

/** The steepest thing before a distance in one direction: [slope, distance, 'land' or 'house']. */
export function before(v, land, az, d) {
  const s = Math.floor(turn(az) * SLICES / 360) % SLICES, L = Math.round(turn(az) * land.n / 360) % land.n; let top = -9, at = 0, what = 'land';
  for (let k = land.from[L]; k < land.from[L + 1] && land.steps[k * 2] < d; k++) if (land.steps[k * 2 + 1] > top) { top = land.steps[k * 2 + 1]; at = land.steps[k * 2]; }
  for (let i = v.from[s]; i < v.from[s + 1] && v.far[i] < d; i++) if (v.hi[i] > top) { top = v.hi[i]; at = v.far[i]; what = 'house'; }
  return [top, at, what];
}

// ---------- putting the lists together ----------
const plain = (s) => (s ?? '').replace(/ß/g, 'ss').replace(/ø/gi, 'o').replace(/æ/gi, 'ae').replace(/ł/gi, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\(.*?\)|,.*$/g, '').replace(/\b(mount|mt|mont|monte|the|peak|hill|mountain|building|tower|island|isla|de|la|le|of)\b/g, ' ').replace(/[^\p{L}\p{N}]+/gu, '');
const like = (a, b) => { const x = plain(a), y = plain(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) > 3 && (x.includes(y) || y.includes(x)))); };
const BUILT = new Set(['building', 'bridge']), HILLS = new Set(['peak', 'volcano']);
/** Heights for well-known things that come without one, in metres. */
const TALL = { bridge: 25, building: 18 };

/**
 * One list of everything with a name: mountains, islands, towns (from the map), buildings and what Wikipedia knows.
 * `latin` prefers a name in Latin letters.
 */
export function gather({ spot, ground, land, view, towers, names, known, latin = true, skip = 5 }) {
  const out = [], pick = (n, en) => (latin && en ? en : n), floor = (la, lo) => { const h = ground.height(la, lo); return h === h ? h : 0; }, used = new Set();
  // ---- mountains, islands and towns ----
  const land1 = []; for (const [kind, n, en, la, lo, size] of names) {
    const twin = land1.find((o) => o.kind === kind && Math.abs(o.lat - la) < 0.004 && Math.abs(o.lon - lo) < 0.006 && (o.raw === n || (kind === 'peak' && metres(o.lat, o.lon, la, lo) < 60))); if (twin) { if (kind !== 'town') twin.size = Math.max(twin.size, size); continue; }
    land1.push({ kind, raw: n, name: pick(n, en), other: en && latin ? n : '', lat: la, lon: lo, size });
  }
  for (const w of known) {
    if (BUILT.has(w.k)) continue; const m = land1.find((o) => (o.kind === w.k || (['peak', 'volcano'].includes(o.kind) && ['peak', 'volcano'].includes(w.k))) && !o.wiki && Math.abs(o.lat - w.la) < 0.05 && metres(o.lat, o.lon, w.la, w.lo) < (w.k === 'island' ? 12e3 : 2500) && (like(o.raw, w.t) || like(o.name, w.t)));
    const top = m ? null : land1.find((o) => HILLS.has(o.kind) && HILLS.has(w.k) && !o.wiki && Math.abs(o.lat - w.la) < 0.01 && metres(o.lat, o.lon, w.la, w.lo) < 350);
    if (m) { m.wiki = w; if (w.k === 'volcano') m.kind = 'volcano'; } else if (top) { top.wiki = w; top.other = top.name; top.name = w.t.replace(/ \(.*\)$/, ''); } else land1.push({ kind: w.k, raw: w.t, name: w.t.replace(/ \(.*\)$/, ''), other: '', lat: w.la, lon: w.lo, size: 0, wiki: w });
  }
  for (const o of land1) {
    let { lat, lon } = o, h = floor(lat, lon), d = metres(spot.lat, spot.lon, lat, lon), top = h;
    if (o.kind === 'peak' || o.kind === 'volcano') {
      if (d < 60) { o.here = true; } // you're standing on it
      top = o.size; if (!(top > 0) || top < h - 60) top = h; if (top - h > Math.max(320, top * 0.3) && h > 0) continue; // a mountain where the land is low: wrong place or wrong number
      o.high = Math.round(top);
    } else if (o.kind === 'island') { const z = d < 30e3 ? 10 : d < 75e3 ? 9 : 8, i = ground.island(lat, lon, z); if (!i || i.size < 60) continue; if (metres(spot.lat, spot.lon, i.lat, i.lon) < i.size * 0.75) { o.here = true; } ({ lat, lon, top } = i); o.high = Math.round(top); o.wide = i.size; d = metres(spot.lat, spot.lon, lat, lon); } else if (o.kind === 'town' || o.kind === 'city') { top = h + (o.kind === 'city' ? 25 : 12); if (d < (o.kind === 'city' ? 5e3 : 1500)) o.here = true; } else if (o.kind === 'water') { top = h; if (d < 300) o.here = true; } else top = h + 15;
    out.push(place(o, spot, view, land, ground, lat, lon, top, d));
  }
  // ---- buildings: first what Wikipedia knows, then every other one with a name ----
  const m = 2 * Math.PI * R * Math.cos(spot.lat * RAD), X0 = mx(spot.lon), Y0 = my(spot.lat);
  for (const w of known) {
    if (!BUILT.has(w.k)) continue; const e = (mx(w.lo) - X0) * m, n = (Y0 - my(w.la)) * m, d = Math.hypot(e, n); if (d > 45e3) continue; let best = null, score = 0;
    if (d < 9e3) for (const b of towers) { if (used.has(b) || Math.abs(b.e - e) > 220 || Math.abs(b.n - n) > 220) continue; const near = Math.hypot(b.e - e, b.n - n), same = like(b.name, w.t) || like(b.en, w.t), s = (inside(b.p, e, n) ? 3 : near < 45 ? 1.2 : 0) + (same ? 4 : 0) + (w.h && b.sure ? 2 - Math.min(2, Math.abs(b.h - w.h) / w.h * 4) : 0) - near / 120; if (s > score && s > 1.1) { score = s; best = b; } }
    const h = w.h ?? 0;
    if (best && (!h || !best.sure || h < best.h * 1.45)) { used.add(best); best.wiki = w; if (h && (!best.sure || h > best.h)) best.tall = h; continue; }
    // a tower on top of a wide house, or something the building map doesn't have
    const z = floor(w.la, w.lo), top = z + (h || TALL[w.k]); if (!h && d > 2500) continue; const here = d < 35;
    out.push(place({ kind: w.k, name: w.t, other: '', lat: w.la, lon: w.lo, wiki: w, tall: h || 0, floors: w.f || 0, thin: true, ...(here && { here }) }, spot, view, land, ground, w.la, w.lo, top, d));
  }
  towers.forEach((b, i) => {
    if (!b.wiki && ((!b.name && !b.en) || (!(b.seen > 0) && b.near > 90 && !(b.h > 90 && b.near < 2500)))) return; const w = b.wiki, // hidden houses are only interesting when they're huge or right here
      h = b.tall || b.h, name = w ? w.t.replace(/ \(.*\)$/, '') : pick(b.name, b.en) || b.en; if (!name) return; const [la, lo] = spotOf(spot, b.e, b.n), d = Math.max(b.near, Math.hypot(b.e, b.n) * 0.9), o = { kind: 'building', name, other: w ? (b.name && !like(b.name, w.t) ? b.name : '') : b.en && latin ? b.name : '', lat: la, lon: lo, wiki: w, tall: b.sure || b.tall ? h : 0, floors: b.floors || w?.f || 0, cls: b.cls, id: i };
    if (b.here) { o.here = true; } const t = place(o, spot, view, land, ground, la, lo, b.z + (b.roof ?? h), d); t.id = i; t.area = b.seen; t.wide = b.w * 360 / SLICES;
    // the slices know better than one line to the middle whether some of it shows
    const s = peek(view, i, h, b, spot); if (s) { t.az = s.az; t.el = s.el; t.seen = s.show > 0.0021 && plainly(b, d); t.low = s.low; t.show = s.show; if (t.seen) t.by = null; } else if (!b.here) { t.seen = false; t.show = Math.min(t.show, -0.001); t.by ??= 'house'; }
    out.push(t);
  });
  const all = twins(out); for (const t of all) t.rank = rank(t); return all.sort((a, b) => b.rank - a.rank);
}
/**
 * Would you say that you see it? In a street a building has to fill a bit of the view (1.9 = about 3 by 3 degrees) and show a tenth of
 * itself. Far away, in a skyline, much less will do. Measured in made-up streets with heights 15 % and a spot 5 m off: before this
 * rule 28 % of the names belonged to something you could really see, with it 87 %.
 */
const plainly = (b, d) => { const near = clamp((1000 - d) / 700, 0, 1); return b.clear > 0.012 + 1.9 * near && b.clear > b.full * ((b.wiki ? 0.02 : 0.05) + (b.wiki ? 0.08 : 0.05) * near); }; // the tip of a famous tower counts when it's far away
/** The best slice of a building to point at: the middle of the widest part that can be seen well, so that a small mistake doesn't move the name onto the neighbour. */
function peek(view, i, h, b, spot) {
  const mid = Math.floor(turn(Math.atan2(b.e, b.n) * DEG) * SLICES / 360), half = Math.min(900, Math.ceil((b.w ?? 1) / 2) + 2), all = []; let most = 0;
  for (let q = -half; q <= half; q++) { const s = ((mid + q) % SLICES + SLICES) % SLICES; let k = view.from[s]; while (k < view.from[s + 1] && view.id[k] !== i) k++; const show = k < view.from[s + 1] ? view.hi[k] - view.lo[k] : 0; all.push([k, show]); most = Math.max(most, show); }
  if (!most) return null; const enough = Math.min(most * 0.5, 0.06); let best = null, top = -1e9; for (let a = 0; a < all.length; a++) { if (all[a][1] < enough) continue; let z = a; while (z + 1 < all.length && all[z + 1][1] >= enough) z++; const v = z - a - Math.abs((a + z) / 2 - half) * 0.1; if (v > top) { top = v; best = (a + z) >> 1; } a = z; }
  const [k, show] = all[best], s = ((mid + best - half) % SLICES + SLICES) % SLICES; return { az: (s + 0.5) * 360 / SLICES, el: deg(view.hi[k]), low: deg(view.lo[k]), show };
}
/** Direction, height in the view and whether anything stands in front. */
function place(o, spot, view, land, ground, lat, lon, top, d) {
  const az = bearing(spot.lat, spot.lon, lat, lon), D = Math.max(1, d), s = (top - spot.eye - DROP * D * D) / D, hill = o.kind === 'peak' || o.kind === 'volcano' || o.kind === 'island', gap = hill ? Math.max(160, D * 0.03) : o.kind === 'town' || o.kind === 'city' ? 250 : 45;
  let [b, at, what] = before(view, land, az, D - gap); if (hill && what === 'land' && D > 1500) { const [b2, at2] = ground.before(spot, az, D - gap); if (view.roof[Math.floor(az * SLICES / 360) % SLICES] < b2) { b = b2; at = at2; } }
  const show = s - b, need = (hill ? 0.0007 : 0.0021) + (what === 'house' ? 3 / Math.max(20, at) : 0); // how much has to stick out, and more above a roof close by
  return { ...o, lat, lon, top, d: D, az, el: deg(s), seen: !o.here && show > need, show, by: show > need ? null : what, byAt: at };
}
/** The same thing can come from two lists. The better known one stays. */
function twins(list) {
  const out = [], by = new Map(); for (const t of list.sort((a, b) => (b.wiki ? 1 : 0) - (a.wiki ? 1 : 0) || (b.seen ? 1 : 0) - (a.seen ? 1 : 0))) { const near = t.kind === 'building' ? 160 : 700, key = plain(t.name), l = by.get(key) ?? [], same = l.find((o) => (o.kind === t.kind || (BUILT.has(o.kind) && BUILT.has(t.kind))) && metres(o.lat, o.lon, t.lat, t.lon) < near); if (!same) { out.push(t); l.push(t); by.set(key, l); } else if (t.seen && !same.seen) Object.assign(same, { az: t.az, el: t.el, seen: true, show: t.show, area: t.area, id: t.id ?? same.id }); }
  return out;
}
/** How much something deserves a label: how big it looks, how high it is, and how well known. */
function rank(t) {
  const fame = t.wiki ? 26 - Math.min(20, t.wiki.r * 0.45) : 0, size = deg(Math.max(0, t.show));
  if (t.kind === 'peak' || t.kind === 'volcano') return fame + 11 * Math.log10(1 + t.high / 150) + clamp(t.el * 1.1, 0, 12) + Math.min(8, size * 5) - t.d / 16e3;
  if (t.kind === 'island') return fame + 8 + Math.min(10, t.high / 60) - t.d / 14e3; if (t.kind === 'city') return 12 - t.d / 12e3 + (12 - t.size) * 0.5; if (t.kind === 'town') return 5 - t.d / 7e3; if (t.kind === 'water') return 7 - t.d / 9e3; if (t.kind === 'airport') return 8 - t.d / 12e3;
  return fame - (t.tall ? 0 : 11) + Math.min(24, 9 * Math.log10(1 + (t.tall || 8) / 12)) + Math.min(14, 7 * Math.log10(1 + (t.area ?? size * 0.2) * 24)) - t.d / 1500 * (t.wiki ? 0.35 : 1);
}
export { clamp, dir };

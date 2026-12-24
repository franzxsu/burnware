// Reads an artifact off a picture of the game. Pure logic: the pixels come in as RGBA, the letters are read by the ocr()
// that is handed in (ocr.js), and what it saw is matched against everything the game can show, so a misread letter
// is corrected or at least noticed. Knows two places: the light card of the backpack and the character's artifact page.
import { mainShown, subShown } from './shown.js';

// ---------- where things are. All in units: pixels of the game at 1920x1080.
// 'bag': from the left edge of the card and the line where its light part starts. 'worn': from the middle of the first star.
// x..to = where the text may be, base = its baseline, cap = height of its capital letters, light = light letters on a darker ground.
const WIDE = 491, STAR = 33.6, PAGES = {
  bag: {
    name: { x: 22, to: 470, base: -244.5, cap: 24, light: 1 }, slot: { x: 24, to: 270, base: -193.5, cap: 15.6, light: 1 },
    main: { x: 24, to: 270, base: -111.5, cap: 15.7, light: 1 }, value: { x: 24, to: 250, base: -66, cap: 31, light: 1 },
    level: { x: 32.5, to: 83, base: 48.5, cap: 17.8, light: 1, top: 27.5, end: 50 },
    row: { x: 47, to: 487, left: 25, base: 99.8, step: 38.6, cap: 17.8, gap: 0 }, on: { x: 80, to: 487, base: 535.5, cap: 17.8 },
    lock: [[368, 18, 409, 59], [425, 18, 466, 59]],
  },
  worn: {
    name: { x: -18, to: 322, base: -133, cap: 24, light: 1, step: -40 }, slot: { x: -18, to: 260, base: -89, cap: 16.4, light: 1 },
    main: { x: -6, to: 200, base: -43, cap: 19, light: 1 }, value: { x: 200, to: 311, base: -42, cap: 21, light: 1 },
    level: { x: -12, to: 50, base: 50, cap: 17.8, light: 1, top: 29, end: 53 },
    row: { x: 6, to: 322, left: -18, base: 90, step: 33.8, cap: 17.8, gap: 5, light: 1 }, on: { x: 47, to: 316, base: 662, cap: 17.8, light: 1 },
    lock: [[281, -115, 317, -79]],
  },
};

// ---------- finding the card
const paperish = (d, i) => { const r = d[i], g = d[i + 1], b = d[i + 2]; return r > 200 && g > 190 && r - b > 7 && r - b < 46 && r + 3 >= g && g + 3 >= b; };
const yellow = (d, i) => d[i] > 205 && d[i + 1] > 150 && d[i + 1] < 238 && d[i + 2] < 125 && d[i] - d[i + 1] > 8 && d[i + 1] - d[i + 2] > 70;
const middle = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const BARS = { 5: [188, 105, 50], 4: [161, 86, 224], 3: [81, 127, 204], 2: [42, 143, 114], 1: [114, 119, 139] };

/** Joins neighbouring marked samples into spots with their outline, size and middle. */
function spots(mask, w, h, least) {
  const out = [], stack = new Int32Array(w * h);
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s]) continue;
    let top = 0, n = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    const go = (p) => { if (mask[p]) { mask[p] = 0; stack[top++] = p; } };
    go(s);
    while (top) {
      const p = stack[--top], y = (p / w) | 0, x = p - y * w;
      n++; sx += x; sy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x) go(p - 1); if (x < w - 1) go(p + 1); if (y) go(p - w); if (y < h - 1) go(p + w);
    }
    if (n >= least) out.push({ x0, y0, x1, y1, n, x: sx / n, y: sy / n, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  return out;
}

/** The backpack card: a big light rectangle of one colour with a coloured bar above it. */
function findBag(d, w, h) {
  const step = Math.max(1, Math.round(Math.max(w / 640, h / 400))), sw = Math.floor(w / step), sh = Math.floor(h / step), off = step >> 1;
  const count = new Map();
  for (let y = off; y < h; y += step) for (let x = off, i = (y * w + x) * 4; x < w; x += step, i += step * 4) if (paperish(d, i)) { const k = ((d[i] >> 2) << 12) | ((d[i + 1] >> 2) << 6) | (d[i + 2] >> 2); count.set(k, (count.get(k) || 0) + 1); }
  let best = null;
  for (const [k] of [...count].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
    const paper = [((k >> 12) << 2) + 2, (((k >> 6) & 63) << 2) + 2, ((k & 63) << 2) + 2], mask = new Uint8Array(sw * sh);
    for (let y = 0, m = 0; y < sh; y++) for (let x = 0, i = ((y * step + off) * w + off) * 4; x < sw; x++, m++, i += step * 4) if (Math.abs(d[i] - paper[0]) < 12 && Math.abs(d[i + 1] - paper[1]) < 12 && Math.abs(d[i + 2] - paper[2]) < 14) mask[m] = 1;
    const keep = mask.slice();
    for (const s of spots(mask, sw, sh, 300)) {
      // only columns that are light over most of the height belong to the card
      const cols = new Array(s.w).fill(0);
      for (let y = s.y0; y <= s.y1; y++) for (let x = 0; x < s.w; x++) cols[x] += keep[y * sw + s.x0 + x];
      const full = [...cols].sort((a, b) => b - a)[Math.floor(s.w * .1)];
      let a = 0, b = s.w - 1;
      while (a < b && cols[a] < full * .5) a++;
      while (b > a && cols[b] < full * .5) b--;
      if (b - a < 40 || s.h < (b - a) * .45) continue;
      const card = settle(d, w, h, [(s.x0 + a) * step + off, (s.x0 + b) * step + off, s.y0 * step + off, (s.y1 + 1) * step], step, paper);
      if (card && (!best || card.scale > best.scale)) best = card;
    }
    if (best) break;
  }
  return best;
}

/** From the rough outline to exact edges, then a look at the bar where the name should be. */
function settle(d, w, h, [x0, x1, y0, y1], step, paper) {
  const is = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return false; const i = (y * w + x) * 4; return Math.abs(d[i] - paper[0]) < 14 && Math.abs(d[i + 1] - paper[1]) < 14 && Math.abs(d[i + 2] - paper[2]) < 16; };
  const reach = step + 2, L = [], R = [], T = [];
  for (let k = 0; k <= 40; k++) {
    const y = Math.round(y0 + (y1 - y0) * (.03 + .9 * k / 40)); let x = x0 - reach;
    while (x < x0 + reach && !(is(x, y) && is(x + 2, y))) x++; if (x < x0 + reach) L.push(x);
    x = x1 + reach; while (x > x1 - reach && !(is(x, y) && is(x - 2, y))) x--; if (x > x1 - reach) R.push(x + 1);
  }
  if (L.length < 8 || R.length < 8) return null;
  const l = middle(L), scale = (middle(R) - l) / WIDE;
  for (let k = 0; k <= 40; k++) {
    const x = Math.round(l + WIDE * scale * (.02 + .96 * k / 40)); let y = y0 - reach;
    while (y < y0 + reach && !(is(x, y) && is(x, y + 2))) y++; if (y < y0 + reach) T.push(y);
  }
  if (T.length < 8) return null;
  let t = middle(T), extra = 0;
  const mean = (us, vs) => { const c = [0, 0, 0]; let n = 0; for (const u of us) for (const v of vs) { const x = Math.round(l + u * scale), y = Math.round(t + v * scale); if (x < 0 || y < 0 || x >= w || y >= h) continue; const i = (y * w + x) * 4; c[0] += d[i]; c[1] += d[i + 1]; c[2] += d[i + 2]; n++; } return n && c.map((v) => v / n); };
  // pieces made with a Sanctifying Elixir have a violet strip here that pushes the light part down
  if ([8, 18, 390, 430, 470].every((u) => { const c = mean([u], [-10, -22, -34]); return c && c[2] - c[1] > 35 && c[2] - c[0] > 15 && c[1] > 165; })) { t -= Math.round(43 * scale); extra = 38.5; }
  const bar = mean([24, 455, 460, 464], [-272, -262, -252, -242]); if (!bar) return null;
  let stars = 0, near = 150;
  for (const [s, b] of Object.entries(BARS)) { const e = Math.abs(bar[0] - b[0]) + Math.abs(bar[1] - b[1]) + Math.abs(bar[2] - b[2]); if (e < near) { near = e; stars = +s; } }
  if (!stars) return null;
  // the stars tell the same once more, and they are right even if a side of the card is cut off
  const row = []; let k = scale, x = l;
  for (let i = 0; i < 5; i++) { const m = starAt(d, w, h, l + (41.4 + i * STAR) * scale, t - 31.5 * scale, 15 * scale); if (!m) break; row.push(m); }
  if (near > 60 && row.length < 2) return null;
  if (row.length > 2) { const e = even(row); if (Math.abs(e.gap / STAR / scale - 1) > .006) k = e.gap / STAR; if (k !== scale || Math.abs(e.x - 41.4 * k - l) > 3 * k) x = e.x - 41.4 * k; }
  return { box: { x0: l, y0: Math.max(0, Math.round(t - 284 * k)), x1: Math.round(l + WIDE * scale), y1: Math.min(h, Math.round(t + 556 * k)) }, scale: k, page: 'bag', at: [x, t], stars: row.length && row.length !== stars ? { [stars]: 0, [row.length]: 0 } : stars, extra };
}

/** Middle of the yellow pixels round a place, if it looks like a star. */
function starAt(d, w, h, cx, cy, rad) {
  let n = 0, sx = 0, sy = 0;
  for (let y = Math.max(0, Math.round(cy - rad)); y <= Math.min(h - 1, cy + rad); y++) for (let x = Math.max(0, Math.round(cx - rad)); x <= Math.min(w - 1, cx + rad); x++) if (yellow(d, (y * w + x) * 4)) { n++; sx += x; sy += y; }
  return n > rad * rad * .35 ? [sx / n + .5, sy / n + .5] : null;
}
/** First place and distance of points that stand in an even row. */
function even(P) {
  const n = P.length, m = (n - 1) / 2; let a = 0, b = 0, x = 0, y = 0;
  P.forEach(([u, v], i) => { a += (i - m) * u; b += (i - m) ** 2; x += u / n; y += v / n; });
  return { gap: a / b, x: x - a / b * m, y };
}

/** The character's page has no frame round the text, but always its row of stars. */
function findWorn(d, w, h) {
  const step = Math.max(1, Math.round(Math.max(w / 960, h / 600))), sw = Math.floor(w / step), sh = Math.floor(h / step), off = step >> 1, mask = new Uint8Array(sw * sh);
  for (let y = 0, m = 0; y < sh; y++) for (let x = 0, i = ((y * step + off) * w + off) * 4; x < sw; x++, m++, i += step * 4) if (yellow(d, i)) mask[m] = 1;
  const all = spots(mask, sw, sh, 6).filter((s) => s.w < s.h * 1.7 && s.h < s.w * 1.7 && s.n > s.w * s.h * .3 && s.n < s.w * s.h * .95).sort((p, q) => p.x - q.x);
  let row = null;
  for (const s of all) for (const t of all) {
    const gap = t.x - s.x; if (gap < s.w * 1.05 || gap > s.w * 2.5 || Math.abs(t.y - s.y) > s.h * .25 || Math.abs(t.w - s.w) > 1 + s.w * .4) continue;
    const r = [s, t];
    for (let u; r.length < 6 && (u = all.find((q) => Math.abs(q.x - r[r.length - 1].x - gap) < gap * .15 && Math.abs(q.y - s.y) < s.h * .25 && Math.abs(q.w - s.w) < 1 + s.w * .4)); ) r.push(u);
    if (r.length > 2 && r.length < 6 && (!row || r.length > row.length || (r.length === row.length && s.w > row[0].w))) row = r;
  }
  if (!row) return null;
  // the exact middles, from every yellow pixel round each star
  const rad = (row[row.length - 1].x - row[0].x) / (row.length - 1) * step * .45, P = row.map((s) => starAt(d, w, h, s.x * step + off, s.y * step + off, rad)); if (P.includes(null)) return null;
  const e = even(P), scale = e.gap / STAR, sx = e.x, sy = e.y + scale; // the middle of a star's area lies a little above the middle of its points
  return { box: { x0: Math.round(sx - 14 * scale), y0: Math.round(sy - 173 * scale), x1: Math.round(sx + 318 * scale), y1: Math.min(h, Math.round(sy + 677 * scale)) }, scale, page: 'worn', at: [sx, sy], stars: row.length, extra: 0 };
}

/** Looks for an artifact card. rgba = pixels of the whole picture. Returns { box, scale } (plus page, at, stars for read()) or null. */
export function find(rgba, w, h) {
  return findBag(rgba, w, h) || findWorn(rgba, w, h);
}

// ---------- cutting out lines
const HIGH = 36, luma = (d, i) => .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2];

/** One line of text as a gray strip with dark letters on white, 36 high (what the network wants). size = height of the capitals in it. */
function cut(d, w, h, place, line, { size = 17, down = 0, base = line.base } = {}) {
  const s = place.scale, [ox, oy] = place.at, k = size * 1 / (line.cap * s); // strip pixels per picture pixel
  const X0 = ox + line.x * s, X1 = ox + line.to * s, Y1 = oy + base * s + (8.5 + down) / k, Y0 = Y1 - HIGH / k, wide = Math.round((X1 - X0) * k);
  const lo = oy + (line.top ?? -1e6) * s, hi = oy + (line.end ?? 1e6) * s;
  if (X0 < -4 * s || Y1 - 8 / k > h || Y0 + 9 / k < 0 || X0 + 20 * s > w || wide < 12) return null;
  const soft = Math.max(1, 1 / k) * 1.5, weights = (at, max, a, b) => {
    const c = at - .5, out = []; let sum = 0;
    for (let i = Math.ceil(c - soft); i <= c + soft; i++) { const f = 1 + Math.cos(Math.PI * (i - c) / soft); if (f > 0) { out.push(Math.min(max, b, Math.max(0, a, i)), f); sum += f; } }
    for (let i = 1; i < out.length; i += 2) out[i] /= sum;
    return out;
  };
  const cols = [], ya = Math.max(0, Math.floor(Y0 - soft - 1)), yb = Math.min(h - 1, Math.ceil(Y1 + soft + 1)), mid = new Float32Array(wide * (yb - ya + 1)), out = new Float32Array(wide * HIGH);
  for (let x = 0; x < wide; x++) cols.push(weights(X0 + (x + .5) / k, w - 1, -1e6, 1e6));
  for (let y = ya; y <= yb; y++) for (let x = 0; x < wide; x++) { const c = cols[x]; let v = 0; for (let i = 0; i < c.length; i += 2) v += c[i + 1] * luma(d, (y * w + c[i]) * 4); mid[(y - ya) * wide + x] = v; }
  for (let y = 0; y < HIGH; y++) { const c = weights(Y0 + (y + .5) / k, h - 1, Math.ceil(lo), Math.floor(hi) - 1); for (let i = 0; i < c.length; i += 2) { const o = (Math.min(yb, Math.max(ya, c[i])) - ya) * wide; for (let x = 0; x < wide; x++) out[y * wide + x] += c[i + 1] * mid[o + x]; } }
  if (line.light) for (let i = 0; i < out.length; i++) out[i] = 255 - out[i];
  // paper to white, ink to black
  const sorted = Float32Array.from(out).sort(), ink = sorted[Math.floor(sorted.length * .01)], paper = sorted[Math.floor(sorted.length * .7)], f = 255 / (paper - ink);
  if (paper - ink < 30) return null; // nothing written here
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, (out[i] - ink) * f));
  // keep only the text itself: from the first letter to the first really wide gap
  const from = Math.round(HIGH - 8.5 - down - size), to = Math.round(HIGH - 8.5 - down), has = [];
  for (let x = 0; x < wide; x++) { let n = 0; for (let y = from; y < to; y++) if (out[y * wide + x] < 120) n++; has.push(n > 1); }
  let a = has.indexOf(true), b = a; if (a < 0) return null;
  for (let x = a, gap = 0; x < wide && gap < size * 1.5; x++) if (has[x]) { b = x; gap = 0; } else gap++;
  a = Math.max(0, a - 3); b = Math.min(wide - 1, b + 3);
  const pad = 5, W = b - a + 1 + 2 * pad, data = new Uint8Array(W * HIGH).fill(255);
  for (let y = 0; y < HIGH; y++) for (let x = a; x <= b; x++) data[y * W + x - a + pad] = out[y * wide + x];
  return { data, w: W, h: HIGH, box: { x0: Math.round(X0 + a / k), y0: Math.round(oy + (base - line.cap * 1.25) * s), x1: Math.round(X0 + b / k), y1: Math.round(oy + (base + line.cap * .4) * s) } };
}

// ---------- matching what the network saw with what can be there
// Letters of the game's font that the network takes for others: seen -> meant and how often that happens (counted on 1700 drawn lines).
// Its 1 is the hard one: 11 and +1 often come out as H, 17 as N.
const ALIKE = {};
for (const [meant, seen] of Object.entries({
  1: { I: .18, H: .11, l: .06, n: .07, N: .04, t: .04, '|': .04, '!': .03, i: .03, 3: .02, 7: .02, W: .01 }, '+': { t: .04, H: .03, '#': .02, '*': .02, a: .01, 4: .01 },
  0: { o: .1, O: .08, Q: .02 }, 7: { N: .04, W: .02, T: .02, m: .015, '?': .02 }, 5: { S: .02 }, 8: { B: .03 }, '%': { '°': .02, X: .01 }, '.': { ',': .02, A: .005 }, ',': { '.': .03 },
  "'": { '’': .3, '‘': .1, '`': .1 }, l: { I: .03, 1: .02, '|': .03, t: .01 }, I: { l: .03, 1: .03, '|': .03 }, O: { 0: .05, D: .01 }, D: { O: .01 }, ':': { '.': .02, ';': .03 }, o: { 0: .02 },
})) for (const [s, f] of Object.entries(seen)) (ALIKE[s] ??= []).push([meant, f]);
const FLOOR = .001; // share of a letter the network did not mention at all

/** All texts as a tree of letters, so that common beginnings are worked out only once. */
function tree(texts) {
  const root = { next: new Map(), id: -1 };
  texts.forEach((t, id) => { let n = root; for (const c of t) { if (!n.next.has(c)) n.next.set(c, { next: new Map(), id: -1 }); n = n.next.get(c); } n.id = id; });
  return { root, count: texts.length };
}

/** A plain text in the form the network answers in, for tests. */
export const stepsOf = (text) => [...text].flatMap((c) => [[[c, .97], ['', .02]], [['', .98]]]);

/** For every text of the tree: how well it explains the steps (log; 0 = as well as the network's own best idea). steps[t] = [[symbol, share], ...], '' = nothing. */
function fit(steps, { root, count }) {
  const T = steps.length, out = new Float64Array(count).fill(-400), top = new Float64Array(T), seen = new Map();
  const row = (c) => { let r = seen.get(c); if (!r) seen.set(c, r = new Float64Array(T).fill(FLOOR)); return r; };
  steps.forEach((list, t) => { for (const [c, p] of list) { row(c)[t] = Math.max(row(c)[t], p); for (const [real, f] of ALIKE[c] || []) row(real)[t] += p * f; if (p > top[t]) top[t] = p; } });
  const ready = new Map(), column = (c) => { let r = ready.get(c); if (!r) { r = row(c).slice(); for (let t = 0; t < T; t++) r[t] /= top[t] || 1; ready.set(c, r); } return r; };
  const none = column(''), walk = (node, last, still, inked) => { // the usual CTC sum: still = text so far, then nothing; inked = text so far, still on its last letter
    if (node.id >= 0) out[node.id] = Math.max(-400, Math.log(still[T] + inked[T] + 1e-300));
    for (const [c, child] of node.next) {
      const y = column(c), a = new Float64Array(T + 1), b = new Float64Array(T + 1); let any = 0;
      for (let t = 1; t <= T; t++) { b[t] = (b[t - 1] + still[t - 1] + (c === last ? 0 : inked[t - 1])) * y[t - 1]; a[t] = (a[t - 1] + b[t - 1]) * none[t - 1]; if (b[t] > any) any = b[t]; }
      if (any > 1e-60) walk(child, c, a, b);
    }
  };
  const still = new Float64Array(T + 1), inked = new Float64Array(T + 1); still[0] = 1;
  for (let t = 1; t <= T; t++) still[t] = still[t - 1] * none[t - 1];
  walk(root, null, still, inked);
  return out;
}

// ---------- what the game can show at all
const SLOT = { flower: 'Flower of Life', plume: 'Plume of Death', sands: 'Sands of Eon', goblet: 'Goblet of Eonothem', circlet: 'Circlet of Logos' };
const STAT = { hp: 'HP', hp_: 'HP', atk: 'ATK', atk_: 'ATK', def: 'DEF', def_: 'DEF', eleMas: 'Elemental Mastery', enerRech_: 'Energy Recharge', critRate_: 'CRIT Rate', critDMG_: 'CRIT DMG', heal_: 'Healing Bonus', physical_dmg_: 'Physical DMG Bonus' };
const DMG = ['anemo', 'geo', 'electro', 'hydro', 'pyro', 'cryo', 'dendro'].map((e) => { STAT[`${e}_dmg_`] = `${e[0].toUpperCase()}${e.slice(1)} DMG Bonus`; return `${e}_dmg_`; });
const MAINS = { flower: ['hp'], plume: ['atk'], sands: ['hp_', 'atk_', 'def_', 'eleMas', 'enerRech_'], goblet: ['hp_', 'atk_', 'def_', 'eleMas', 'physical_dmg_', ...DMG], circlet: ['hp_', 'atk_', 'def_', 'eleMas', 'critRate_', 'critDMG_', 'heal_'] };
const SMALL = ['hp', 'hp_', 'atk', 'atk_', 'def', 'def_', 'eleMas', 'enerRech_', 'critRate_', 'critDMG_'];
const TOP = { 1: 4, 2: 4, 3: 12, 4: 16, 5: 20 }, START = { 1: [0], 2: [0, 1], 3: [1, 2], 4: [2, 3], 5: [3, 4] }; // highest level, lines at level 0
const print = (key, v) => (key.endsWith('_') ? `${v}%` : v.replace(/(\d)(\d{3})$/, '$1,$2'));

/** A list of things with their texts, ready for matching. */
const book = (items) => ({ items, tree: tree(items.map((i) => i.text)) });
const once = (make) => { const had = {}; return (k) => (had[k] ??= make(k)); };
const slotBook = once(() => book(Object.entries(SLOT).map(([slot, text]) => ({ slot, text }))));
const statBook = once(() => book([...new Set(Object.values(STAT))].map((text) => ({ text }))));
const levelBook = once(() => book(Array.from({ length: 21 }, (_, level) => ({ level, text: `+${level}` }))));
const valueBook = once((s) => book([...new Set(Object.values(MAINS).flat().flatMap((k) => mainShown(k, s).map((v) => print(k, v))))].map((text) => ({ text }))));
const smallBook = once((s) => book(SMALL.flatMap((key) => [...subShown(key, s)].map(([v, rolls]) => ({ key, value: +v, rolls, text: `${STAT[key]}+${print(key, v)}` })))));
const greyBook = once((s) => book(smallBook(s).items.filter((i) => i.rolls.includes(1)).map((i) => ({ ...i, text: `${i.text} (unactivated)` }))));

const books = new WeakMap();
/** Names of sets and pieces. The character's page adds how many he wears; a long name can run into a second line there, then its beginning has to do. */
function names(sets) {
  if (!books.has(sets)) {
    const all = Object.entries(sets), start = [];
    for (const [set, { name }] of all) { const w = name.split(' '); for (let n = 2; n < w.length; n++) { const text = w.slice(0, n).join(' '); if (text.length > 15 && !all.some(([k, o]) => k !== set && o.name.startsWith(text))) start.push({ set, text }); } }
    books.set(sets, { pieces: book(all.flatMap(([set, s]) => Object.entries(s.pieces || {}).map(([slot, text]) => ({ set, slot, text })))), sets: book([...all.flatMap(([set, s]) => ['', '(1)', '(2)', '(3)', '(4)', '(5)'].map((n) => ({ set, text: `${s.name}:${n}` }))), ...start]) });
  }
  return books.get(sets);
}
const wearers = new WeakMap();
const people = (list) => wearers.get(list) || wearers.set(list, book(Object.entries(list).filter(([k]) => !k.startsWith('Traveler')).map(([on, c]) => ({ on, text: `Equipped: ${c.name}` })))).get(list);

// ---------- understanding
const BELIEF = .8; // the network is far too sure of itself, so its logs count only this much when we weigh one reading against another

/**
 * Puts the lines together to the artifact that explains them best and is possible in the game.
 * seen = { stars, name, name2, name3 (the lines above it, if it takes more than one), slot, main, value, level, subs: [...], set, on (on2, on3: other places where it may stand) }; every line is a text (tests) or a list of readings (steps from ocr()).
 */
export function understand(seen, sets, characters) {
  sets = sets.list || sets; characters = characters?.list || characters;
  const readings = (line) => (line == null ? [] : typeof line === 'string' ? [stepsOf(line)] : line.filter((r) => r?.length));
  const joined = (...lines) => lines.every((l) => readings(l).length) && readings(lines.at(-1)).map((_, i) => lines.flatMap((l, k) => [...(k ? [[[' ', 1]]] : []), ...(readings(l)[i] || readings(l)[0])]));
  const match = (line, b) => { const r = line ? readings(line) : []; if (!r.length) return null; const all = r.map((s) => fit(s, b.tree)); return b.items.map((_, i) => all.reduce((a, f) => a + f[i], 0) / all.length); };
  const known = names(sets), by = (b, f, key) => { const m = new Map(); f?.forEach((v, i) => { const k = b.items[i][key]; if (!m.has(k) || v > m.get(k)) m.set(k, v); }); return m; };
  const slotF = by(slotBook(0), match(seen.slot, slotBook(0)), 'slot'), statF = by(statBook(0), match(seen.main, statBook(0)), 'text'), levelF = match(seen.level, levelBook(0)) || [];
  const nameF = [seen.name, joined(seen.name2, seen.name), joined(seen.name3, seen.name2, seen.name)].map((l) => match(l, known.pieces)).filter(Boolean), pieceF = nameF.length ? nameF[0].map((_, i) => Math.max(...nameF.map((f) => f[i]))) : null, setF = by(known.sets, match(seen.set, known.sets), 'set');
  const starsF = typeof seen.stars === 'object' ? seen.stars : { [seen.stars]: 0 }, heads = [], rows = seen.subs || [];

  for (const [s, starFit] of Object.entries(starsF)) {
    const values = by(valueBook(s), match(seen.value, valueBook(s)), 'text');
    for (const slot of Object.keys(MAINS)) {
      const which = new Map(); // set -> how well name and set line fit it
      for (const [set, o] of Object.entries(sets)) if (o.pieces?.[slot] && o.stars.includes(+s)) which.set(set, setF.get(set) ?? 0);
      pieceF?.forEach((f, i) => { const it = known.pieces.items[i]; if (it.slot === slot && which.has(it.set)) which.set(it.set, which.get(it.set) + f); });
      if (which.size) for (const main of MAINS[slot]) mainShown(main, s).forEach((v, level) => heads.push({ s: +s, slot, main, level, which, f: starFit + (slotF.get(slot) ?? 0) + (statF.get(STAT[main]) ?? 0) + (values.get(print(main, v)) ?? 0) + (levelF[level] ?? 0) }));
    }
  }
  if (!heads.length) return null;
  const small = once((s) => rows.map((r) => ranked(match(r, smallBook(s)), smallBook(s)))), grey = once((s) => ranked(match(rows[3], greyBook(s)), greyBook(s)));
  const teams = {};
  /** The likeliest combinations of small stats that fit stars, level and main stat. */
  const lines = ({ s, level, main }) => teams[[s, level >> 2, main]] ??= START[s].flatMap((n0) => {
    const total = n0 + (level >> 2), count = Math.min(4, total), closed = seen.set != null, out = [];
    const shapes = [[count, false]]; if (s === 5 && total === 3) shapes.push([4, true]);
    for (const [shown, pending] of shapes) {
      // when the set name was seen below the lines, their number is known for sure
      if (closed ? rows.length !== shown : rows.length > shown) continue;
      const lists = rows.map((_, i) => (pending && i === 3 ? grey(s) : small(s)[i]));
      const go = (i, f, sums, used, team) => {
        if (i === lists.length) { const left = shown - i, ok = [...sums].some((x) => (left ? x + left <= total : x === total)); if (ok) out.push({ f, team, pending: pending && rows.length === 4 }); return; }
        for (const c of lists[i]) if (!used.includes(c.key)) go(i + 1, f + c.f, pending && i === 3 ? sums : new Set([...sums].flatMap((x) => c.rolls.map((r) => x + r))), [...used, c.key], [...team, c]);
      };
      go(0, 0, new Set([0]), [main], []);
    }
    return out;
  }).sort((a, b) => b.f - a.f).slice(0, 80);

  heads.sort((a, b) => b.f - a.f);
  const limit = heads[0].f - 40, good = [];
  for (const h of heads) {
    if (h.f < limit || good.length > 60) break;
    const which = [...h.which].sort((a, b) => b[1] - a[1]).slice(0, 12), teams = lines(h); if (!teams.length) continue;
    good.push({ ...h, which, teams, all: h.f + which[0][1] + teams[0].f });
  }
  if (!good.length) return null;
  good.sort((a, b) => b.all - a.all);
  const best = good[0], share = (list, f0) => list.map((f) => Math.exp((f - f0) * BELIEF)), sum = (a) => a.reduce((x, y) => x + y, 0);
  let W = 0; const agree = { set: 0, slot: 0, stars: 0, level: 0, main: 0 }, subs = best.teams[0].team.map(() => 0), team = best.teams[0], set = best.which[0][0];
  for (const h of good) {
    const S = share(h.which.map((x) => x[1]), h.which[0][1]), C = share(h.teams.map((t) => t.f), h.teams[0].f), w = Math.exp((h.all - best.all) * BELIEF) * sum(S) * sum(C); W += w;
    if (h.slot === best.slot) agree.slot += w; if (h.s === best.s) agree.stars += w; if (h.level === best.level) agree.level += w; if (h.main === best.main) agree.main += w;
    agree.set += w * sum(S.filter((_, i) => h.which[i][0] === set)) / sum(S);
    subs.forEach((_, i) => { subs[i] += w * sum(C.filter((_, n) => { const c = h.teams[n].team[i]; return c && c.key === team.team[i].key && c.value === team.team[i].value; })) / sum(C); });
  }
  const firm = (f) => 1 / (1 + Math.exp(-(f + 9) / 2)); // a text that hardly fits the picture is not sure, even if nothing fits better
  const piece = pieceF && Math.max(...pieceF.filter((_, i) => known.pieces.items[i].set === set && known.pieces.items[i].slot === best.slot)), part = (value, p, ...fits) => ({ value, sure: p * firm(Math.max(...fits.filter((f) => f != null), -30)) });
  const parts = {
    set: part(set, agree.set / W, piece, setF.get(set)), slot: part(best.slot, agree.slot / W, slotF.get(best.slot), piece), stars: { value: best.s, sure: agree.stars / W },
    level: part(best.level, agree.level / W, levelF[best.level]), main: part(best.main, agree.main / W, statF.get(STAT[best.main])),
    subs: team.team.map((c, i) => part({ key: c.key, value: c.value }, subs[i] / W, c.f)),
  };
  const artifact = { set, slot: best.slot, stars: best.s, level: best.level, main: best.main, subs: parts.subs.map((p) => ({ ...p.value })), lock: false, on: '' };
  if (team.pending) { parts.pending = parts.subs.pop(); artifact.pending = artifact.subs.pop(); }
  if (characters && [seen.on, seen.on2, seen.on3].some(Boolean)) { const b = people(characters), list = [seen.on, seen.on2, seen.on3].map((l) => ranked(match(l, b), b)).sort((x, y) => (y[0]?.f ?? -1e3) - (x[0]?.f ?? -1e3))[0]; if (list.length) { const p = share(list.map((c) => c.f), list[0].f); parts.on = part(list[0].on, 1 / sum(p), list[0].f); if (parts.on.sure > .5) artifact.on = list[0].on; } }
  const sure = [parts.set, parts.slot, parts.stars, parts.level, parts.main, ...parts.subs].reduce((p, x) => p * x.sure, 1);
  return { artifact, sure, parts };
}

/** The best few of a book, best first. */
function ranked(fits, b) {
  if (!fits) return [];
  const order = [...fits.keys()].sort((x, y) => fits[y] - fits[x]).slice(0, 14);
  return order.filter((i) => fits[i] > Math.max(-150, fits[order[0]] - 40)).map((i) => ({ ...b.items[i], f: fits[i] }));
}

// ---------- the whole way
/** Parts below this are worth a look by the person. */
export const CHECK = .8;

/**
 * Reads the artifact card in a picture. ocr(strips) -> Promise of the network's steps for every strip (see ocr.js).
 * sets = list of data/sets.json, characters = list of data/characters.json (only needed for who wears it).
 * Gives { artifact, sure, parts } or null if there is no artifact card.
 */
export async function read(rgba, w, h, ocr, sets, characters) {
  const place = find(rgba, w, h); if (!place) return null;
  const P = PAGES[place.page], down = place.extra, line = (l, more) => ({ ...l, ...more, base: (more?.base ?? l.base) });
  const at = (u, v) => { const x = Math.round(place.at[0] + u * place.scale), y = Math.round(place.at[1] + v * place.scale); return x < 0 || y < 0 || x >= w || y >= h ? null : (y * w + x) * 4; };

  // which of the rows under the level is the set name? The green one
  const R = P.row, green = (base) => {
    const row = []; for (let v = -14; v <= -1; v++) for (let u = R.x + 4; u < R.x + 130; u += .7) { const i = at(u, base + v); if (i != null) row.push(i); }
    if (row.length < 800) return false;
    // only the pixels in the middle of the strokes have the true colour of the letters
    const light = row.map((i) => (R.light ? 1 : -1) * luma(rgba, i)), order = [...light].sort((a, b) => a - b), ground = order[Math.floor(row.length * .3)], ink = order[Math.floor(row.length * .97)]; let n = 0, g = 0, m = 0, b = 0;
    row.forEach((i, k) => { const v = rgba[i + 1] - (rgba[i] + rgba[i + 2]) / 2; if (light[k] > ground + (ink - ground) * .6) { n++; g += v; } else if (light[k] < ground + 4) { m++; b += v; } });
    return ink - ground > 40 && g / n > (R.light ? 24 : 14) && g / n > b / m + 1;
  };
  let rows = 0, setBase = null;
  for (let i = 0; i <= 4 && setBase == null; i++) { const b = R.base + down + i * R.step + R.gap; if (green(b)) { setBase = b; rows = i; } }
  if (setBase == null) while (rows < 4 && at(R.x + 20, R.base + down + rows * R.step) != null) rows++;

  const jobs = {
    name: line(P.name), slot: line(P.slot), main: line(P.main), value: line(P.value), level: line(P.level, { base: P.level.base + down, top: P.level.top + down, end: P.level.end + down }),
    set: setBase == null ? null : line(R, { x: R.left, base: setBase }), on: line(P.on),
  };
  // a name over two or three lines pushes everything down, only "Equipped" stays where it is
  if (P.name.step) for (const n of [2, 3]) { const up = (n - 1) * P.name.step; jobs[`name${n}`] = line(P.name, { base: P.name.base + up }); jobs[`on${n}`] = line(P.on, { base: P.on.base + up }); }
  for (let i = 0; i < rows; i++) jobs[`sub${i}`] = line(R, { base: R.base + down + i * R.step });

  const seen = {}, boxes = {}, look = async (keys, how) => {
    const cuts = keys.map((k) => jobs[k] && cut(rgba, w, h, place, jobs[k], how)), full = cuts.filter(Boolean), out = full.length ? await ocr(full.map(({ data, w: a, h: b }) => ({ data, w: a, h: b }))) : [];
    keys.forEach((k, i) => { if (!cuts[i]) return; const { box } = cuts[i]; boxes[k] ??= box; (seen[k] ??= []).push(out[full.indexOf(cuts[i])]); });
  };
  await look(Object.keys(jobs), {});
  const lock = P.lock.some(([x0, y0, x1, y1]) => { let red = 0, all = 0; for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) { const i = at(u, v + down); all++; if (i != null && rgba[i] > 190 && rgba[i] - rgba[i + 1] > 60 && rgba[i] - rgba[i + 2] > 60 && rgba[i + 1] < 190) red++; } return red > all * .05; });
  const think = () => understand({ ...seen, stars: place.stars, subs: Array.from({ length: rows }, (_, i) => seen[`sub${i}`]) }, sets, characters);
  let got = think(); if (!got) return null;
  // whatever is not clear yet gets a second and third look at another size
  for (const how of [{ size: 14.5 }, { size: 20, down: 1 }]) {
    const p = got.parts, weak = (x) => x && x.sure < .97, again = Object.entries({ name: p.set, set: p.set, slot: p.slot, main: p.main, value: weak(p.level) ? p.level : p.main, level: p.level, on: p.on }).filter(([, x]) => weak(x)).map(([k]) => k);
    for (let i = 0; i < rows; i++) if (weak(i < 3 || !p.pending ? p.subs[i] : p.pending)) again.push(`sub${i}`);
    if (P.name.step) again.push(...(weak(p.set) ? ['name2', 'name3'] : []), ...(weak(p.on) ? ['on2', 'on3'] : []));
    if (!again.length) break;
    await look(again, how); got = think() || got;
  }
  got.artifact.lock = lock; got.parts.lock = { value: lock, sure: 1 }; got.seen = seen; got.place = place;
  for (const [k, p] of Object.entries(got.parts)) if (k === 'subs') p.forEach((s, i) => { s.box = boxes[`sub${i}`]; }); else p.box = boxes[{ stars: 'value', pending: 'sub3' }[k] || k];
  return got;
}

/** Do two readings (or artifacts) show the same piece in the same state? One number may differ, that is a slip of the reading. */
export function same(a, b) {
  const p = a?.artifact ?? a, q = b?.artifact ?? b, lines = (x) => [...(x.subs ?? []), ...(x.pending ? [x.pending] : [])];
  if (!p || !q || ['set', 'slot', 'stars', 'level', 'main'].some((k) => p[k] !== q[k])) return false;
  const s = lines(p), t = lines(q), twin = s.map((x) => t.find((y) => y.key === x.key));
  return s.length === t.length && twin.every(Boolean) && twin.filter((y, i) => y.value !== s[i].value).length < 2;
}

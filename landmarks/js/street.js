// Finds your exact spot and direction in a street, from what the camera sees.
//
// In a street the roofs look different after every few steps, and a phone's location is some metres off. So many spots around it
// are tried. For each of them the map says where the roofs meet the sky. The pictures you take while turning are put together to
// one round picture, and the right spot is the one whose line fits it best: other colours above it than below, and an edge right
// there. How the sky looks is learned from the pictures themselves, so it works by day, at dusk, under clouds and mostly at night.
//
// The heights on the map are often guesses. So every house may turn out higher or lower, but that costs something. In the end
// everything that fits nearly as well counts against the answer. That says how sure it is, and what isn't sure isn't used.
import { DEG, RAD, azOf, clamp, wrap } from './geo.js';
import { edges } from './match.js';

export const COLS = 360, UP = 78, LOW = -6, STEP = 0.5, ROWS = (UP - LOW) / STEP; // the round picture: 1 degree wide, half a degree high
const LINE = ROWS + 1, GRID = 2.5, ARM = 0.4;                                       // metres between the spots, and how far you hold the phone away
const GROUPS = 14, CHROMA = 0.8, BAND = 18, REACH = 8, EDGE = 3, LIKE = 0.5;        // first look
const MIX = 0.6, MOST = 2, SLOPE = 0.5, MISS = 14, WORTH = 0.03, SURE = 0.1, GUESS = 0.65, WALL = 12, HORIZON = (UP - 1) / STEP, RACE = 5, FIELD = 12, TRIES = 3; // second look
const LS = 0.05, SHIFT = [0, 1, -1, 2, -2, 3, -3, 5, -5, 7, -7, 10, -10, 14, -14, 18, -18, 23, -23], FEW = [0, 2, -2, 5, -5, 10, -10, 16, -16], MID = 23; // other heights, in steps of 5 %
const PAY = [[GUESS, 3.5], [SURE, 5]].map(([sd, most]) => Float32Array.from({ length: 2 * MID + 1 }, (_, i) => -Math.min(most, (((i - MID) * LS) / sd) ** 2 / 2) / WORTH)); // the map can also be plain wrong
const ROWOF = Int16Array.from({ length: 1200 }, (_, i) => rowOf(Math.exp((i - 600) * LS)));
const SIN = Float32Array.from({ length: COLS }, (_, c) => Math.sin(c * RAD)), COS = Float32Array.from({ length: COLS }, (_, c) => Math.cos(c * RAD));
const NLN = new Float64Array(COLS * ROWS + 1); for (let i = 1; i < NLN.length; i++) NLN[i] = i * Math.log(i);
const OCT = Float32Array.from({ length: 1400 }, (_, i) => Math.log2(Math.max(1, i)) * 24);
function rowOf(s) { return clamp(Math.round((UP - Math.atan(s) * DEG) / STEP), 0, ROWS); }
const round = (c) => ((c % COLS) + COLS) % COLS;

/** By how many degrees the same things sit farther to the right in picture b than in picture a. null when that can't be said. */
function shifted(a, b) {
  const d = Math.round(wrap(b.from - a.from)), v = []; for (let k = -8; k <= 8; k++) { let n = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0; for (let i = Math.max(0, d - k); i < a.w && i - d + k < b.w; i++) { const p = i * ROWS, q = (i - d + k) * ROWS; for (let j = 0; j < ROWS; j += 2) { if (a.has[p + j] !== 1 || b.has[q + j] !== 1) continue; const g = a.pic[(p + j) * 3 + 1], h = b.pic[(q + j) * 3 + 1]; n++; x += g; y += h; xx += g * g; yy += h * h; xy += g * h; } } v.push(n > 500 ? (n * xy - x * y) / Math.sqrt(Math.max(1, (n * xx - x * x) * (n * yy - y * y))) : -1); }
  let m = 0; for (let i = 1; i < 17; i++) if (v[i] > v[m]) m = i; if (m < 1 || m > 15 || v[m] < 0.7 || v[m - 1] < 0 || v[m + 1] < 0 || v[m] - Math.min(v[Math.max(0, m - 3)], v[Math.min(16, m + 3)]) < 0.04) return null; const c = v[m - 1] - 2 * v[m] + v[m + 1]; return m - 8 + (c < 0 ? clamp((v[m - 1] - v[m + 1]) / (2 * c), -0.5, 0.5) : 0) + d - wrap(b.from - a.from);
}
/** The houses that can matter in a street, the nearest first. */
export const around = (list, eye, far = 420) => list.filter((b) => b.near < far && b.z + b.h - eye > 1).sort((a, b) => a.near - b.near);
/** Those houses in a small package: corners in metres, roofs above your eyes. `land` = the edge of the land, as slopes. */
export function pack(l, eye, land) {
  const N = l.length, from = new Uint32Array(N + 1); let c = 0; l.forEach((b, i) => { from[i] = c; c += b.p.length / 2; }); from[N] = c;
  const p = new Float32Array(c * 2), top = new Float32Array(N), mid = new Float32Array(N * 3), sure = Uint8Array.from(l, (b) => (b.sure ? 1 : 0)), base = new Float32Array(COLS).fill(-0.0005);
  l.forEach((b, i) => { p.set(b.p, from[i] * 2); top[i] = b.z + b.h - eye; let x = 0, y = 0, r = 0; const k = b.p.length / 2; for (let q = 0; q < k; q++) { x += b.p[q * 2] / k; y += b.p[q * 2 + 1] / k; } for (let q = 0; q < k; q++) r = Math.max(r, Math.hypot(b.p[q * 2] - x, b.p[q * 2 + 1] - y)); mid.set([x, y, r], i * 3); });
  if (land) for (let i = 0; i < land.length; i++) { const k = Math.floor((i + 0.5) * COLS / land.length); base[k] = Math.max(base[k], land[i]); }
  return { from, p, top, mid, sure, base };
}

export class Street {
  constructor() { this.shots = []; this.houses = null; this.lines = new Map(); this.lates = []; }
  clear() { this.shots = []; }
  set(houses) { this.houses = houses; this.lines = new Map(); }
  /** You walked on: what was seen before that moment looks different from here. */
  drop(before) { this.shots = this.shots.filter((s) => s.t >= before); }

  /** One picture. img = { w, h, data (RGBA) }, view = { right, up, ahead } as the phone feels it, f = focal length in dots, t = seconds, `turn` = how fast you turn, in degrees a second. */
  add(img, view, f, t = 0, turn = 0) {
    const { w, h, data } = img, { right: r, up: u, ahead: a } = view, half = Math.ceil(Math.atan(Math.hypot(w, h) / 2 / f) * DEG) + 1, az0 = azOf(a), c0 = Math.round(az0) - half, el0 = Math.asin(clamp(a[2], -1, 1)) * DEG; let lo = 1e9, hi = -1;
    const W = 2 * half + 1, pic = new Uint8ClampedArray(W * ROWS * 3), has = new Uint8Array(W * ROWS), mark = new Uint8Array(W * ROWS), col = new Float32Array(ROWS * 3), m = new Float32Array(ROWS);
    for (let i = 0; i < W; i++) {
      let any = 0; for (let j = 0; j < ROWS; j++) {
        const el = (UP - (j + 0.5) * STEP) * RAD, ce = Math.cos(el), se = Math.sin(el), k = j * 3; let s0 = 0, s1 = 0, s2 = 0, n = 0;
        for (let q = -0.25; q < 0.3; q += 0.5) { const az = (c0 + i + q) * RAD, x = Math.sin(az) * ce, y = Math.cos(az) * ce, z = x * a[0] + y * a[1] + se * a[2]; if (z < 0.2) continue; const X = w / 2 + (x * r[0] + y * r[1] + se * r[2]) / z * f, Y = h / 2 - (x * u[0] + y * u[1] + se * u[2]) / z * f; if (X < 0.5 || Y < 0.5 || X > w - 1.5 || Y > h - 1.5) continue; const o = (Math.round(Y) * w + Math.round(X)) * 4; s0 += data[o]; s1 += data[o + 1]; s2 += data[o + 2]; n++; }
        if (!n) { col[k] = col[k + 1] = col[k + 2] = NaN; continue; } any++; col[k] = s0 /= n; col[k + 1] = s1 /= n; col[k + 2] = s2 /= n; const o = i * ROWS + j; pic[o * 3] = s0; pic[o * 3 + 1] = s1; pic[o * 3 + 2] = s2; has[o] = s0 > 249 || s1 > 249 || s2 > 249 ? 2 : 1;
      }
      if (any < 25) { has.fill(0, i * ROWS, (i + 1) * ROWS); continue; } lo = Math.min(lo, i); hi = i; edges(col, ROWS, m, 1); for (let j = 0; j < ROWS; j++) mark[i * ROWS + j] = m[j] >= 0 ? 1 + m[j] * 254 : 0;
    }
    if (hi - lo < 8) return 0; const cut = (x, k) => x.slice(lo * ROWS * k, (hi + 1) * ROWS * k);
    // two pictures from nearly the same direction are enough, the newest ones
    let twins = 0; for (let i = this.shots.length - 1; i >= 0; i--) { const s = this.shots[i]; if (Math.abs(wrap(s.az - az0)) < 3 && Math.abs(s.el - el0) < 5 && ++twins > 1) this.shots.splice(i, 1); }
    const shot = { t, turn, az: az0, el: el0, from: c0 + lo, w: hi - lo + 1, pic: cut(pic, 3), has: cut(has, 1), mark: cut(mark, 1) }; for (const s of this.shots.slice(-24)) if (Math.abs(s.turn - turn) > 12 && Math.abs(s.el - el0) < 10 && Math.abs(wrap(s.az - az0)) < 18) { const k = shifted(s, shot); if (k != null) this.lates.push(k / (turn - s.turn)); } if (this.lates.length > 60) this.lates.splice(0, this.lates.length - 60);
    this.shots.push(shot); if (this.shots.length > 130) this.shots.shift(); return hi - lo + 1;
  }
  /** How many seconds the picture comes later than the app thinks. Then everything sits too far ahead while you turn. */
  get late() { const l = this.lates.slice().sort((a, b) => a - b), n = l.length; return n < 6 || l[Math.floor(n * 0.75)] - l[Math.floor(n * 0.25)] > 0.08 ? 0 : clamp(l[n >> 1], -0.15, 0.2); }
  /** The delay is taken into account from now on, so it starts again from nothing. */
  settled(by) { for (const s of this.shots) s.from -= s.turn * by; this.lates = []; }

  /** Puts the pictures together. The phone changes the brightness all the time, so each one is first brought to the brightness of the others. */
  join() {
    const n = this.n = new Float32Array(COLS * ROWS), col = this.col = new Float32Array(COLS * ROWS * 3), mark = this.mark = new Float32Array(COLS * ROWS), m = this.m = new Uint8Array(COLS * ROWS), H = new Uint32Array(160), late = this.late; let first = true;
    for (const s of this.shots) {
      const gain = [1, 1, 1], at = Math.round(s.from - s.turn * late); if (!first) for (let q = 0; q < 3; q++) { H.fill(0); let all = 0; for (let i = 0; i < s.w; i++) { const C = round(at + i) * ROWS; for (let j = i & 1; j < ROWS; j += 2) { const v = s.pic[(i * ROWS + j) * 3 + q], b = col[(C + j) * 3 + q]; if (s.has[i * ROWS + j] && n[C + j] > 0.5 && v > 20 && v < 240 && b > 12) { H[clamp(Math.round(OCT[v] - OCT[Math.min(1399, Math.round(b))]) + 80, 0, 159)]++; all++; } } } if (all > 60) { let c = 0, i = 0; while ((c += H[i]) < all / 2) i++; gain[q] = clamp(2 ** ((i - 80) / 24), 0.2, 5); } }
      first = false; for (let i = 0; i < s.w; i++) { const C = round(at + i) * ROWS; for (let j = 0; j < ROWS; j++) { const o = i * ROWS + j, k = C + j; if (!s.has[o]) continue; const w = s.has[o] > 1 ? 0.15 : 1, t = n[k] = Math.min(6, n[k] + w); for (let q = 0; q < 3; q++) col[k * 3 + q] += (s.pic[o * 3 + q] / gain[q] - col[k * 3 + q]) * w / t; if (s.mark[o]) { const c = m[k] = Math.min(8, m[k] + 1); mark[k] += ((s.mark[o] - 1) / 254 - mark[k]) / c; } } }
    }
    this.cols = []; this.seen = new Int16Array(COLS * 2); this.on = new Uint8Array(COLS); for (let c = 0; c < COLS; c++) { let a = 0, b = ROWS - 1; while (a < ROWS && !n[c * ROWS + a]) a++; while (b > a && !n[c * ROWS + b]) b--; if (b - a < 24) continue; this.cols.push(c); this.on[c] = 1; this.seen[c * 2] = a; this.seen[c * 2 + 1] = b; }
    return this.cols.length;
  }

  /** Sorts the colours of the round picture into a few groups and counts them down every column. `night` = 0 by day to 1 in the dark. */
  sort(night) {
    const { n, col, mark, m } = this, all = COLS * ROWS, K = GROUPS, f = new Float32Array(all * 3), ok = []; for (let i = 0; i < all; i++) if (n[i]) { const r = col[i * 3], g = col[i * 3 + 1], b = col[i * 3 + 2]; ok.push(i); f[i * 3] = 0.3 * r + 0.59 * g + 0.11 * b; f[i * 3 + 1] = (b - r) * CHROMA; f[i * 3 + 2] = (g - (r + b) / 2) * CHROMA; }
    const some = [], skip = Math.max(1, Math.floor(ok.length / 3000)); for (let i = 0; i < ok.length; i += skip) some.push(ok[i]); some.sort((a, b) => f[a * 3] - f[b * 3]); const C = new Float32Array(K * 3); for (let k = 0; k < K; k++) C.set(f.subarray(some[Math.floor((k + 0.5) / K * some.length)] * 3).subarray(0, 3), k * 3);
    const near = (i) => { let b = 0, best = 1e9; const x = f[i * 3], y = f[i * 3 + 1], z = f[i * 3 + 2]; for (let k = 0; k < K; k++) { const p = x - C[k * 3], q = y - C[k * 3 + 1], r = z - C[k * 3 + 2], d = p * p + q * q + r * r; if (d < best) { best = d; b = k; } } return b; };
    for (let r = 0; r < 7; r++) { const S = new Float32Array(K * 3), c = new Float32Array(K); for (const i of some) { const k = near(i); c[k]++; for (let q = 0; q < 3; q++) S[k * 3 + q] += f[i * 3 + q]; } for (let k = 0; k < K; k++) if (c[k]) for (let q = 0; q < 3; q++) C[k * 3 + q] = S[k * 3 + q] / c[k]; }
    const bright = Math.max(60, f[some[Math.floor(some.length * 0.97)] * 3]), P = this.P = new Uint16Array(COLS * LINE * K), Q = this.Q = new Float32Array(COLS * LINE), like = this.like = new Float32Array(all), T = this.T = new Float32Array(COLS * LINE), G = this.G = new Int8Array(all).fill(-1);
    for (const c of this.cols) {
      let t = 0, wall = 0; for (let j = 0; j < ROWS; j++) {
        const i = c * ROWS + j, a = (c * LINE + j) * K; for (let k = 0; k < K; k++) P[a + K + k] = P[a + k]; if (n[i]) {
          P[a + K + (G[i] = near(i))]++;
          // how much it looks like sky by itself: brighter or bluer than the rest, and smooth. In the dark: darker and smooth
          const Y = f[i * 3], blue = (col[i * 3 + 2] - col[i * 3]) / (Y + 20); let r = 0, k = 0; for (const o of [i - 1, i + 1, i - 2, i + 2, round(c + 1) * ROWS + j, round(c - 1) * ROWS + j]) if (o >= 0 && o < all && n[o]) { r += Math.abs(f[o * 3] - Y); k++; }
          const rough = k ? 6 * r / k / bright : 0, day = clamp(9 * (Y / bright - 0.68) + 10 * clamp(blue - 0.08, 0, 0.3) - rough, -1.5, 1.5), dark = clamp(6 * (0.3 - Y / bright) - rough, -1.5, 0.8); const v = like[i] = j < HORIZON ? day + (dark - day) * night : -1.5; if (v < 0) { wall -= v; t += v; } else t += v * Math.exp(-wall / WALL); // sky comes from above without a break: what's light under a wall is a shop or a sign
        } Q[c * LINE + j + 1] = t;
      }
      // an edge counts a bit less the farther the line is from it
      for (let j = 0; j <= ROWS; j++) { let b = 0; for (let d = -REACH; d <= REACH; d++) { const q = j + d; if (q < 0 || q >= ROWS || !m[c * ROWS + q]) continue; const v = mark[c * ROWS + q] * (1 - Math.abs(d) / (REACH + 1)); if (v > b) b = v; } T[c * LINE + j] = b; }
    }
  }

  /** Where the roofs meet the sky, seen from a spot: the row in every degree, and which house it is. null when that's inside a house. */
  outline(e, n) {
    const { from, p, top, mid, base } = this.houses, S = base.slice(), I = new Int16Array(COLS).fill(-1), K = COLS / (2 * Math.PI);
    for (let i = 0; i < top.length; i++) {
      const x = mid[i * 3] - e, y = mid[i * 3 + 1] - n, r = mid[i * 3 + 2], d = Math.sqrt(x * x + y * y), T = top[i], a = from[i], b = from[i + 1];
      if (d > r * 1.5 + 2) { // far enough away to look first whether it can stick out at all
        const s = T / (d - r - ARM), az = Math.atan2(x, y) * K, half = Math.asin(Math.min(1, r / d)) * K, c1 = Math.ceil(az + half); let hidden = true; for (let c = Math.floor(az - half); c <= c1; c++) if (S[round(c)] < s) { hidden = false; break; } if (hidden) continue;
      } else { let within = false; for (let k = a, j = b - 1; k < b; j = k++) { const xi = p[k * 2] - e, yi = p[k * 2 + 1] - n, xj = p[j * 2] - e, yj = p[j * 2 + 1] - n; if (yi > 0 !== yj > 0 && (xj - xi) * -yi / (yj - yi) + xi > 0) within = !within; } if (within) return null; }
      for (let k = a, j = b - 1; k < b; j = k++) {
        const x1 = p[j * 2] - e, y1 = p[j * 2 + 1] - n, x2 = p[k * 2] - e, y2 = p[k * 2 + 1] - n; let a1 = Math.atan2(x1, y1) * K, da = Math.atan2(x2, y2) * K - a1; if (da > COLS / 2) da -= COLS; else if (da < -COLS / 2) da += COLS; if (da < 0) { a1 += da; da = -da; }
        const dx = x2 - x1, dy = y2 - y1, cr = x1 * dy - y1 * dx, c1 = Math.floor(a1 + da); for (let c = Math.ceil(a1); c <= c1; c++) { const C = round(c), q = SIN[C] * dy - COS[C] * dx, far = q ? cr / q : 1e9; if (far > 0.2) { const s = T / Math.max(0.3, far - ARM); if (s > S[C]) { S[C] = s; I[C] = i; } } }
      }
    }
    // the slope also as a step on a scale of 5 % each, so that another height is only a shift
    const row = new Int16Array(COLS), step = new Int16Array(COLS), parts = []; let a = 0; for (let c = 0; c < COLS; c++) { row[c] = rowOf(S[c]); step[c] = S[c] > 0.002 ? Math.round(Math.log(S[c]) / LS) : -400; } for (let c = 1; c <= COLS; c++) if (c === COLS || I[c] !== I[a]) { parts.push(a, c, I[a]); a = c; }
    return { row, step, parts };
  }
  /** The outlines on a grid of spots around you are kept: they're needed again with every new picture. */
  spots(at, radius) {
    const out = [], a = Math.ceil((at[0] - radius) / GRID), b = Math.ceil((at[1] - radius) / GRID); for (let x = a; x * GRID <= at[0] + radius; x++) for (let y = b; y * GRID <= at[1] + radius; y++) { const e = x * GRID, n = y * GRID, d = Math.hypot(e - at[0], n - at[1]); if (d > radius) continue; const key = x * 4096 + y; let l = this.lines.get(key); if (l === undefined) this.lines.set(key, l = this.outline(e, n)); if (l) out.push({ e, n, d, l, even: !(x & 1 || y & 1) }); }
    if (this.lines.size > 6000) this.lines.clear(); return out;
  }

  /** First look, knowing nothing about the colours: how well does a line, turned by `s` degrees, part them? */
  parts(row, s) {
    const { P, T, Q, cols, seen } = this, K = GROUPS, up = this.a ??= new Int32Array(K), dn = this.b ??= new Int32Array(K); up.fill(0); dn.fill(0); let e = 0, m = 0, g = 0, n = 0;
    for (let i = 0; i < cols.length; i += 2) { const c = cols[i], y = row[round(c + s)], z = c * LINE, t = Math.max(0, y - BAND), d = Math.min(ROWS, y + BAND), a = (z + y) * K, a0 = (z + t) * K, a1 = (z + d) * K; n++; for (let q = 0; q < K; q++) { up[q] += P[a + q] - P[a0 + q]; dn[q] += P[a1 + q] - P[a + q]; } g += 2 * Q[z + y] - Q[z + t] - Q[z + d]; if (y > seen[c * 2] + 1 && y < seen[c * 2 + 1] - 1) { e += T[z + y]; m++; } }
    let S = 0, N = 0, v = 0; for (let q = 0; q < K; q++) { S += up[q]; N += up[q] + dn[q]; v += NLN[up[q]] + NLN[dn[q]] - NLN[up[q] + dn[q]]; } v += NLN[N] - NLN[S] - NLN[N - S]; return (v + LIKE * g) / 500 + (m > 4 ? EDGE * e / n : 0);
  }

  /** From the best guesses so far: which colours are sky here? Then what every column says about where its edge is. */
  learn(tops) {
    const { P, T, G, cols } = this, K = GROUPS, up = new Float64Array(K), dn = new Float64Array(K); for (const t of tops.slice(0, 12)) { const w = Math.exp((t.v - tops[0].v) / 0.12); for (const c of cols) { const z = c * LINE, y = clamp(t.l.row[round(c + t.s)] + t.u, 0, ROWS), a = (z + y) * K, a0 = (z + Math.max(0, y - BAND)) * K, a1 = (z + Math.min(ROWS, y + BAND)) * K; for (let q = 0; q < K; q++) { up[q] += w * (P[a + q] - P[a0 + q]); dn[q] += w * (P[a1 + q] - P[a + q]); } } }
    let U = 0, D = 0; for (let q = 0; q < K; q++) { U += up[q]; D += dn[q]; } const few = (U + D) * 0.004, sky = Float32Array.from(up, (v, q) => clamp(Math.log((v + few) / (U + few * K)) - Math.log((dn[q] + few) / (D + few * K)), -MOST, MOST)), E = this.E = new Float32Array(COLS * LINE), e = new Float32Array(LINE);
    for (const c of cols) {
      const z = c * LINE; let t = 0, wall = 0, best = -1e9; e[0] = 0; for (let j = 0; j < ROWS; j++) { const g = G[c * ROWS + j]; if (g >= 0) { const v = j < HORIZON ? MIX * sky[g] + (1 - MIX) * this.like[c * ROWS + j] : -MOST; if (v < 0) { wall -= v; t += v; } else t += v * Math.exp(-wall / WALL); } e[j + 1] = t; } for (let j = 0; j <= ROWS; j++) { e[j] = 2 * (e[j] + EDGE * T[z + j]); if (e[j] > best) best = e[j]; }
      // the map may be off by some rows, and nothing costs more than MISS: a tree or a sign in the way isn't the end
      for (let j = 1; j <= ROWS; j++) e[j] = Math.max(e[j], e[j - 1] - SLOPE); for (let j = ROWS - 1; j >= 0; j--) e[j] = Math.max(e[j], e[j + 1] - SLOPE); for (let j = 0; j <= ROWS; j++) E[z + j] = Math.max(e[j] - best, -MISS);
    }
  }

  /** Second look: what the picture says against a line. It stops as soon as that's worse than `floor`. */
  against(l, s, u, floor = -1e9, quick = false) {
    const { E, houses: { sure }, on } = this, { row, step, parts } = l, low = floor / WORTH, by = quick ? 2 : 1, H = quick ? FEW : SHIFT; let t = 0;
    for (let p = 0; p < parts.length; p += 3) {
      const a = parts[p], b = parts[p + 1], i = parts[p + 2], c0 = round(a - s);
      if (i < 0) { for (let k = a, c = c0; k < b; k += by) { if (on[c]) t += by * E[c * LINE + clamp(row[k] + u, 0, ROWS)]; c += by; if (c >= COLS) c -= COLS; } if (t < low) return -1e9; continue; }
      let best = -1e9; const pay = PAY[sure[i]]; for (const h of H) { let v = pay[h + MID]; if (v <= best || v < low - t) continue; const m = h + 600; for (let k = a, c = c0; k < b; k += by) { if (on[c]) { const y = ROWOF[step[k] + m] + u; v += by * E[c * LINE + (y < 0 ? 0 : y > ROWS ? ROWS : y)]; if (v <= best) break; } c += by; if (c >= COLS) c -= COLS; } if (v > best) best = v; }
      t += best; if (t < low) return -1e9;
    }
    return t * WORTH;
  }

  /** Every house around a spot: how steep you look up to its roof in every degree. Those that couldn't be seen even if they were twice as high are left out. null inside a house. */
  rays(e, n) {
    const R = this.kept ??= { c: new Int16Array(60000), l: new Int16Array(60000), f: new Float32Array(60000), next: new Int32Array(60000), head: new Int32Array(COLS), row: new Int16Array(60000), rest: new Int16Array(COLS), near: new Float32Array(COLS), floor: new Int16Array(COLS) }; if (R.houses === this.houses && R.e === e && R.n === n) return R.list && R;
    const { from, p, top, mid, base } = this.houses, { c: eC, f: eF, l: eL, next, head, near, floor } = R, K = COLS / (2 * Math.PI), S = new Float32Array(base), all = []; Object.assign(R, { houses: this.houses, e, n, list: null }); let N = 0;
    for (let i = 0; i < top.length; i++) {
      const r = mid[i * 3 + 2], mx = mid[i * 3] - e, my = mid[i * 3 + 1] - n, d0 = Math.sqrt(mx * mx + my * my), a = from[i], b = from[i + 1]; if (d0 - r > 170 && top[i] < 25) continue;
      if (d0 < r) { let within = false; for (let k = a, j = b - 1; k < b; j = k++) { const xi = p[k * 2] - e, yi = p[k * 2 + 1] - n, xj = p[j * 2] - e, yj = p[j * 2 + 1] - n; if (yi > 0 !== yj > 0 && (xj - xi) * -yi / (yj - yi) + xi > 0) within = !within; } if (within) return null; }
      const start = N; if (d0 > r + 6) { // could it be seen at all?
        const s = 2 * top[i] / (d0 - r - ARM), az = Math.atan2(mx, my) * K, half = Math.asin(Math.min(1, r / d0)) * K, c1 = Math.ceil(az + half); let hidden = true; for (let c = Math.floor(az - half); c <= c1; c++) if (S[round(c)] * 0.75 < s) { hidden = false; break; } if (hidden) continue; }
      let a1 = Math.atan2(p[(b - 1) * 2] - e, p[(b - 1) * 2 + 1] - n) * K; for (let k = a, j = b - 1; k < b; j = k++) {
        const x1 = p[j * 2] - e, y1 = p[j * 2 + 1] - n, x2 = p[k * 2] - e, y2 = p[k * 2 + 1] - n, a2 = Math.atan2(x2, y2) * K; let lo = a1, da = a2 - a1; a1 = a2; if (da > COLS / 2) da -= COLS; else if (da < -COLS / 2) da += COLS; if (da < 0) { lo += da; da = -da; }
        const dx = x2 - x1, dy = y2 - y1, cr = x1 * dy - y1 * dx, c1 = Math.floor(lo + da); for (let c = Math.ceil(lo); c <= c1; c++) { const C = round(c), q = SIN[C] * dy - COS[C] * dx, d = q ? cr / q : 1e9; if (d < 0.2 || d > 5e3) continue; let o = N; while (o > start && eC[o - 1] !== C) o--; if (o > start) { if (d < near[C]) { near[C] = d; eF[o - 1] = top[i] / Math.max(0.3, d - ARM); } } else if (N < 59990) { near[C] = d; eC[N] = C; eF[N++] = top[i] / Math.max(0.3, d - ARM); } }
      }
      if (N > start) { all.push([i, start, N]); for (let k = start; k < N; k++) if (eF[k] > S[eC[k]]) S[eC[k]] = eF[k]; }
    }
    head.fill(-1); R.list = []; for (const [i, a, b] of all) { let out = true; for (let k = a; k < b; k++) if (eF[k] * 2 > S[eC[k]] * 0.75) { out = false; break; } if (out) continue; R.list.push({ i, a, b, h: 0, gain: 0 }); for (let k = a; k < b; k++) { const c = eC[k]; eL[k] = Math.round(Math.log(eF[k]) / LS) + 600; next[k] = head[c]; head[c] = k; } }
    for (let c = 0; c < COLS; c++) floor[c] = rowOf(base[c]); return R;
  }
  /**
   * All houses around a spot together have to make the edge of the sky, and each may be higher or lower than the map says, also one
   * that's hidden behind another. One after the other tries other heights, twice over. Gives how well that fits, or the heights it
   * needed: [house, height of its roof above your eyes] for those the picture says something about.
   */
  joint(e, n, s, u, heights = false) {
    const R = this.rays(e, n); if (!R) return heights ? [] : -1e9; const { E, on, seen, houses: { top, sure } } = this, { c: eC, l: eL, next, head, row, rest, floor, list } = R; let paid = 0;
    for (const o of list) for (let k = o.a; k < o.b; k++) row[k] = ROWOF[eL[k]];
    for (let turn = 0; turn < 2; turn++) for (const o of list) {
      for (let k = o.a; k < o.b; k++) { const c = eC[k]; let m = floor[c]; for (let q = head[c]; q >= 0; q = next[q]) if (q !== k && row[q] < m) m = row[q]; rest[c] = m; }
      const pay = PAY[sure[o.i]]; let best = -1e9, h1 = 0, v0 = 0; for (const h of SHIFT) { let v = pay[h + MID]; if (v <= best) continue; for (let k = o.a; k < o.b; k++) { const c = eC[k], z = round(c - s); if (!on[z]) continue; const y0 = ROWOF[eL[k] + h], y = (y0 < rest[c] ? y0 : rest[c]) + u; v += E[z * LINE + (y < 0 ? 0 : y > ROWS ? ROWS : y)]; if (v <= best) break; } if (h === 0) v0 = v; if (v > best) { best = v; h1 = h; } }
      o.h = h1; o.gain = best - v0; if (turn) paid += pay[h1 + MID]; for (let k = o.a; k < o.b; k++) row[k] = ROWOF[eL[k] + h1];
    }
    if (!heights) { let t = paid; for (const z of this.cols) { const c = round(z + s); let m = floor[c]; for (let q = head[c]; q >= 0; q = next[q]) if (row[q] < m) m = row[q]; m += u; t += E[z * LINE + (m < 0 ? 0 : m > ROWS ? ROWS : m)]; } return t * WORTH; }
    // a height only counts when the roof itself is in view, or when another one clearly fits better
    return list.filter((o) => { let n1 = 0; for (let k = o.a; k < o.b; k++) { const c = eC[k], z = round(c - s), y = row[k] + u; if (!on[z] || y <= seen[z * 2] + 2 || y >= seen[z * 2 + 1] - 2 || E[z * LINE + y] <= -3) continue; let first = true; for (let q = head[c]; q >= 0; q = next[q]) if (q !== k && row[q] < row[k]) { first = false; break; } if (first) n1++; } return n1 > 2 || o.gain > 6; }).map((o) => [o.i, +(top[o.i] * Math.exp(o.h * LS)).toFixed(1)]);
  }

  /**
   * Looks for the best spot. `about` = north as the compass has it and `doubt` how far off that can be, `at` = where you should be in
   * metres from the middle of the map and `far` how far off that can be. Gives { e, n, north, up, sure, spot }: `sure` is how
   * likely the direction is right, and `spot` that the spot is right too.
   */
  solve({ about = 0, doubt = 30, at = [0, 0], far = 12, night = 0, heat = null } = {}) {
    if (!this.houses || this.shots.length < 3 || this.join() < 25) return null; this.sort(night); const wide = Math.min(180, Math.round(doubt * 1.5)), a0 = Math.round(about), spots = this.spots(at, Math.max(4, far * 1.7)); if (!spots.length) return null;
    const pay = (d, s, u) => 0.5 * (d / far) ** 2 + 0.5 * (s / doubt) ** 2 + 1.2 * (u * STEP) ** 2, share = this.cols.length / COLS, few = spots.filter((p) => p.even); let top = [];
    for (const p of few.length > 8 ? few : spots) { let v = -1e9, s = 0; for (let q = -wide; q <= wide; q += 2) { const x = this.parts(p.l.row, a0 + q) - share * pay(p.d, q, 0); if (x > v) { v = x; s = q; } } top.push({ ...p, v, s: a0 + s, u: 0 }); } top.sort((a, b) => b.v - a.v);
    let order = spots, all = [], found = [];
    for (const last of [false, true]) {
      this.learn(top); all = []; found = []; let lead = -1e9; // the good ones first, then the rest is soon out of the race
      for (const p of order) { let v = -1e9, s = 0; for (let q = -wide; q <= wide; q += 2) { const c = pay(p.d, q, 0), x = this.against(p.l, a0 + q, 0, (last ? Math.max(v - RACE, lead - FIELD) : Math.max(v, lead - 1.5)) + c, true) - c; if (x < -1e8) continue; if (last) all.push([x, q, p]); if (x > v) { v = x; s = q; } } if (v > lead) lead = v; if (v > -1e8) found.push({ ...p, p, v, s }); }
      found.sort((a, b) => b.v - a.v); const had = new Set(found.map((p) => p.l)); order = [...found.map((p) => p.p), ...spots.filter((p) => !had.has(p.l))]; if (last) break; lead = -1e9;
      top = found.slice(0, 30).map((p) => { let v = -1e9, s = 0; for (let q = p.s - 2; q <= p.s + 2; q++) { const c = pay(p.d, q, 0), x = this.against(p.l, a0 + q, 0, Math.max(v, lead - RACE) + c) - c; if (x > v) { v = x; s = q; } } if (v > lead) lead = v; return { ...p, v, s: a0 + s, u: 0 }; }).sort((a, b) => b.v - a.v);
    }
    // the final word: how well does each spot fit when all houses around it may change their height?
    const fits = (e, n, d, s, u) => this.joint(e, n, s, u) - pay(d, s - a0, u), good = found.map((p) => { let v = -1e9, s = 0; for (const q of [0, -1, 1]) { const x = fits(p.e, p.n, p.d, a0 + p.s + q, 0); if (x > v) { v = x; s = a0 + p.s + q; } } p.p.more = v - p.v; return { e: p.e, n: p.n, d: p.d, v, s, u: 0 }; }).sort((a, b) => b.v - a.v);
    // between the spots of the grid, around the best few
    const first = []; for (const g of good) if (first.length < TRIES && first.every((o) => Math.hypot(o.e - g.e, o.n - g.n) > 4)) first.push(g);
    let best = null; for (let g of first) { for (const d of [1.25, 0.6]) for (let go = true, k = 0; go && k < 4; k++) { go = false; const { e, n } = g; for (const [x, y] of [[d, 0], [-d, 0], [0, d], [0, -d]]) { const D = Math.hypot(e + x - at[0], n + y - at[1]); for (let s = g.s - 1; s <= g.s + 1; s++) { const v = fits(e + x, n + y, D, s, 0); if (v > g.v) { g = { e: e + x, n: n + y, d: D, v, s, u: 0 }; go = true; } } } } if (!best || g.v > best.v) best = g; }
    for (const u of [-2, -1, 1, 2]) { const v = fits(best.e, best.n, best.d, best.s, u); if (v > best.v) best = { ...best, v, u }; }
    const [l, c, r] = [-1, 0, 1].map((q) => fits(best.e, best.n, best.d, best.s + q, best.u)), k = l - 2 * c + r, part = k < 0 ? clamp((l - r) / (2 * k), -0.5, 0.5) : 0; best.l = this.outline(best.e, best.n); for (const x of all) x[0] += x[2].more ?? -9;
    let sum = 0, same = 0, here = 0, sees = 0, knows = 0; for (let p = 0; p < best.l.parts.length; p += 3) for (let k = best.l.parts[p]; k < best.l.parts[p + 1]; k++) if (this.on[round(k - best.s)] && best.l.parts[p + 2] >= 0) { sees++; knows += this.houses.sure[best.l.parts[p + 2]]; } const known = sees ? knows / sees : 1; heat ??= 0.8 + 0.4 * known; const most = all.reduce((m, x) => Math.max(m, x[0]), -1e9); for (const [v, q, p] of all) { const w = Math.exp((v - most) * heat); sum += w; if (Math.abs(a0 + q - best.s) <= 4) { same += w; if (Math.hypot(p.e - best.e, p.n - best.n) <= 5) here += w; } }
    const roofs = this.joint(best.e, best.n, best.s, best.u, true), cols = this.cols.length;
    return { roofs, e: best.e, n: best.n, north: wrap(best.s + part), up: best.u * STEP, sure: same / sum, spot: here / sum, known, cols, tried: spots.length };
  }
}

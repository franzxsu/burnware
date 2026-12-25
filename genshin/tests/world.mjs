// A made-up land for the tests, so no picture of the real game is needed: coloured fields, lakes, paths and houses, always the same.
const rand = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const W = 1536, H = 1280; // pixels of 4 units each
const lattice = (seed) => { const r = rand(seed), g = Float32Array.from({ length: 65536 }, r); return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), f = x - xi, h = y - yi, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), at = (a, b) => g[((b & 255) << 8) | (a & 255)]; return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v; }; };
export const INFO = { id: 1, pad: [128, 128], size: [W * 4 - 256, H * 4 - 256] };
let land = null;
export function make() {
  if (land) return land; const n = lattice(5), m = lattice(9), k = lattice(21), px = new Uint8Array(W * H * 3), kinds = [[112, 140, 62], [150, 168, 88], [92, 112, 60], [176, 150, 96], [140, 136, 130], [204, 196, 172]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = n(x / 46, y / 46) * .6 + n(x / 19, y / 19) * .28 + n(x / 7, y / 7) * .12, b = m(x / 60, y / 60) * .7 + m(x / 13, y / 13) * .3, path = Math.abs(k(x / 55, y / 55) - .5) < .012 + .006 * m(x / 9, y / 9); let c;
    if (a < .36) c = [38, 118 - (.36 - a) * 150, 134]; else if (a < .375) c = [214, 200, 150]; else { c = kinds[Math.min(5, Math.floor(b * 9) % 6)]; const e = Math.floor(b * 9) !== Math.floor((m((x + 1) / 60, (y + 1) / 60) * .7 + m((x + 1) / 13, (y + 1) / 13) * .3) * 9); if (e) c = [70, 72, 48]; }
    if (path && a > .375) c = [216, 200, 150]; const s = (n(x / 3, y / 3) - .5) * 22, i = 3 * (y * W + x); for (let q = 0; q < 3; q++) px[i + q] = Math.max(0, Math.min(255, c[q] + s));
  }
  const r = rand(77); for (let h = 0; h < 700; h++) { const x = Math.floor(40 + r() * (W - 80)), y = Math.floor(40 + r() * (H - 80)), w = 2 + Math.floor(r() * 4), t = 2 + Math.floor(r() * 4), c = [[168, 74, 60], [220, 216, 204], [92, 86, 110]][Math.floor(r() * 3)]; for (let j = 0; j < t; j++) for (let i = 0; i < w; i++) { const o = 3 * ((y + j) * W + x + i); px.set(c, o); } }
  return (land = px);
}
/** Colours of the land at a place in units, smooth. */
export function colour(x, y, out) { const px = make(), u = Math.max(0, Math.min(W - 1.01, x / 4 - .5)), v = Math.max(0, Math.min(H - 1.01, y / 4 - .5)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, o = 3 * (j * W + i); for (let q = 0; q < 3; q++) out[q] = (px[o + q] * (1 - f) + px[o + 3 + q] * f) * (1 - g) + (px[o + 3 * W + q] * (1 - f) + px[o + 3 * W + 3 + q] * f) * g; return out; }
/** What atlas.js asks for: the map at 1/4 (k = 2) or 1/8 size. */
export function pixels(m, k, x, y, w, h) {
  const px = make(), o = new Uint8Array(4 * w * h), z = k === 3 ? 2 : 1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const t = 4 * (j * w + i); for (let q = 0; q < 3; q++) { let s = 0; for (let b = 0; b < z; b++) for (let a = 0; a < z; a++) { const X = (x + i) * z + a, Y = (y + j) * z + b; s += X < 0 || Y < 0 || X >= W || Y >= H ? 0 : px[3 * (Y * W + X) + q]; } o[t + q] = s / (z * z); } o[t + 3] = 255; }
  return o;
}
/** A camera picture of a screen with the round map in it. at: place in units, cx, cy, r: where the round map is, S: how it is slanted. */
export function picture({ x, y, units = 348, size = 260, cx = 130, cy = 130, r = 62, S = [1, 0, 0, 1], seed = 1, noise = 9, gain = 1.1, haze = 12, hidden = false, arrow = true }) {
  const o = new Uint8Array(4 * size * size), n = rand(seed * 7919), c = [0, 0, 0], det = S[0] * S[3] - S[1] * S[2];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const X = (i - cx) / r, Y = (j - cy) / r, u = (S[3] * X - S[1] * Y) / det, v = (S[0] * Y - S[2] * X) / det, d = Math.hypot(u, v), t = 4 * (j * size + i), scene = [96 + 40 * Math.sin(i / 23 + seed), 110 + 30 * Math.cos(j / 31), 128 + 26 * Math.sin((i + j) / 41)];
    if (d < 1 && !hidden) { colour(x + u * units / 2, y + v * units / 2, c); const a = Math.min(1, (1 - d) / .08); if (arrow && v > -.145 && v < .075 && Math.abs(u) < (v + .145) * .47) { c[0] = 5; c[1] = 212; c[2] = 255; } for (let q = 0; q < 3; q++) c[q] = c[q] * a + scene[q] * (1 - a); } else { c[0] = scene[0]; c[1] = scene[1]; c[2] = scene[2]; }
    for (let q = 0; q < 3; q++) o[t + q] = Math.max(0, Math.min(255, c[q] * gain + haze + (n() + n() - 1) * noise)); o[t + 3] = 255;
  }
  return { data: o, w: size, h: size, ox: 0, oy: 0, k: 1 };
}

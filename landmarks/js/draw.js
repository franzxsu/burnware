// Everything you see on the view: the drawn scenery (when there's no camera picture), the line of the land, and the names.
import { DEG, DROP, RAD, azOf, clamp, dir, wrap } from './geo.js';

const FONT = '"Red Hat Display", system-ui, sans-serif', INK = '#2a2140';
export const frame = { w: 0, h: 0, f: 1, cx: 0, cy: 0, v: null, top: 0 };
let g = null, dpr = 1;

export function setup(canvas, w, h) {
  dpr = Math.min(devicePixelRatio || 1, 3); if (w * h * dpr * dpr > 5.2e6) dpr = Math.sqrt(5.2e6 / w / h);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  g = canvas.getContext('2d'); Object.assign(frame, { w, h, cx: w / 2, cy: h / 2 });
}
/** Where a direction lands on the screen, or null when it's behind you. It doesn't have to have length 1. */
export function spot(v, o = frame) {
  const a = o.v.ahead, d = v[0] * a[0] + v[1] * a[1] + v[2] * a[2]; if (d < 0.05) return null;
  const r = o.v.right, u = o.v.up, k = o.f / d; return [o.cx + k * (v[0] * r[0] + v[1] * r[1] + v[2] * r[2]), o.cy - k * (v[0] * u[0] + v[1] * u[1] + v[2] * u[2])];
}
/** The direction under a point on the screen. */
export function under(x, y) {
  const a = (x - frame.cx) / frame.f, b = (frame.cy - y) / frame.f, { right: r, up: u, ahead: f } = frame.v, v = [0, 1, 2].map((i) => f[i] + r[i] * a + u[i] * b), n = Math.hypot(...v); return v.map((c) => c / n);
}
export function clear(camera) { g.setTransform(dpr, 0, 0, dpr, 0, 0); if (camera) g.clearRect(0, 0, frame.w, frame.h); }
/** How many degrees to both sides can be on the screen. */
const reach = () => (Math.abs(frame.v.ahead[2]) > 0.85 ? 180 : Math.min(180, Math.atan(Math.hypot(frame.w, frame.h) / 2 / frame.f) * DEG / Math.max(0.35, Math.hypot(frame.v.ahead[0], frame.v.ahead[1])) + 3));

// ---------- colours ----------
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), css = (c, a = 1) => (a < 1 ? `rgba(${c.map(Math.round).join()},${a})` : `rgb(${c.map(Math.round).join()})`);
/** One set for full day, one for a low sun, one for night: sky from the horizon up, land from far to near, water, houses far and near, windows, trees. */
const SETS = [
  [14, { sky: [[-2, '#eef3ee'], [5, '#d3e8f3'], [18, '#9fcdec'], [45, '#5ba6dc'], [90, '#3d86c6']], land: ['#b7cfe6', '#94afd6', '#7f92c6', '#6a7ab0', '#577a92', '#4a8276', '#37745a', '#2a6249'], town: ['#8f9bc6', '#6b72a8', '#4d5188'], water: ['#bcd9ea', '#7fb2d2', '#4f8db6'], light: null, tree: ['#2f7a5c', '#256a4f', '#3a8a68'], snow: '#ffffff', wall: ['#a9b0d2', '#5a5e97'] }],
  [2, { sky: [[-2, '#ffe6cd'], [4, '#ffd3b4'], [14, '#ffb294'], [32, '#ff9a80'], [90, '#e27a7c']], land: ['#c9bbdc', '#a9a6d8', '#8d9bd0', '#7580bd', '#5e619f', '#3f6a78', '#27695b', '#1f5a50'], town: ['#8a86bf', '#5a5490', '#3a3468'], water: ['#ffd9bd', '#d8a3ad', '#8d7ba8'], light: '#ffd9a0', tree: ['#1f5a50', '#174a43', '#27695b'], snow: '#fff6ee', wall: ['#a49bcc', '#4c4682'] }],
  [-9, { sky: [[-2, '#5b4a86'], [5, '#43377a'], [16, '#2e2762'], [40, '#1d1a49'], [90, '#13123a']], land: ['#4a4585', '#3f3c79', '#35346c', '#2b2b5c', '#23254f', '#1b2a46', '#15283c', '#101f30'], town: ['#35316a', '#262350', '#19173a'], water: ['#4b4080', '#2f2b62', '#1e1d49'], light: '#ffd58a', tree: ['#12283a', '#0d1f30', '#173246'], snow: '#b9b8dc', wall: ['#403b78', '#1f1d47'] }],
];
let tone = null, toned = null;
/** The colours for a height of the Sun. */
function colours(sun) {
  const key = Math.round(sun * 2); if (toned === key) return tone; let i = 0; while (i < SETS.length - 2 && sun < SETS[i + 1][0]) i++;
  const [a, A] = SETS[i], [b, B] = SETS[i + 1], k = clamp((a - sun) / (a - b), 0, 1), m = (x, y) => mix(hex(x), hex(y), k), list = (n) => A[n].map((c, j) => m(c, B[n][j]));
  toned = key; return tone = { sky: A.sky.map(([e, c], j) => [e, m(c, B.sky[j][1])]), land: list('land'), town: list('town'), water: list('water'), tree: list('tree'), wall: list('wall'), snow: m(A.snow, B.snow), light: A.light || B.light ? hex(B.light ?? A.light) : null, glow: clamp((6 - sun) / 9, 0, 1), k };
}
const along = (list, t) => { const x = clamp(t, 0, 1) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(x)); return mix(list[i], list[i + 1], x - i); };
const skyAt = (el) => { const s = tone.sky; let i = 0; while (i < s.length - 2 && el > s[i + 1][0]) i++; return mix(s[i][1], s[i + 1][1], clamp((el - s[i][0]) / (s[i + 1][0] - s[i][0]), 0, 1)); };
/** 1 right in front of you, 0 as far as you can see. */
const close = (d) => 1 - clamp(Math.log(d / 150) / Math.log(140e3 / 150), 0, 1);

// ---------- the drawn scenery ----------
let sines = null; const wheel = (n) => (sines?.n === n ? sines : (sines = { n, s: Float32Array.from({ length: n }, (_, i) => Math.sin(i / n * 2 * Math.PI)), c: Float32Array.from({ length: n }, (_, i) => Math.cos(i / n * 2 * Math.PI)) }));
const rough = (i, a) => { const x = Math.sin(i * 12.9898 + a * 78.233) * 43758.5453; return x - Math.floor(x); };
/** Above which height snow lies: low in winter and far from the equator. */
export function snowline(lat, when = Date.now()) { const y = (when / 864e5 % 365.25) / 365.25, cold = (Math.cos((y - 0.06) * 2 * Math.PI) * (lat < 0 ? -1 : 1) + 1) / 2, a = Math.abs(lat); return Math.max(150, (5200 - 82 * a) * cold + (5400 - 46 * a) * (1 - cold)); }

/** How far down the snow reaches in the slices a to b, evened out so that the edge doesn't jump where the distance does. */
function snow(land, L, a, b, d, line) {
  const n = b - a + 1, raw = new Float32Array(n), out = new Float32Array(n); for (let i = 0; i < n; i++) { const m = (((a + i) % land.n) + land.n) % land.n, D = land.sky[m] === L[m] ? land.away[m] : d; raw[i] = Math.max(0, L[m] - (line - DROP * D * D) / D); }
  const R = 7; let sum = 0, c = 0; for (let i = -R; i < n; i++) { if (i + R < n) { sum += raw[i + R]; c++; } if (i - R - 1 >= 0) { sum -= raw[i - R - 1]; c--; } if (i >= 0) out[i] = Math.min(sum / c, raw[i] * 1.6 + 0.002); } return out;
}
function heaven(sun) {
  const { w, h, f, v, cx, cy } = frame, n = Math.hypot(v.right[2], v.up[2]) || 1, L = Math.hypot(w, h) / 2, dx = v.right[2] / n, dy = -v.up[2] / n, q = g.createLinearGradient(cx - dx * L, cy - dy * L, cx + dx * L, cy + dy * L);
  for (let i = 0; i <= 16; i++) { const s = (i / 8 - 1) * L, c = v.ahead[2] + n * s / f; q.addColorStop(i / 16, css(skyAt(Math.max(-2, Math.asin(clamp(c / Math.hypot(1, s / f), -1, 1)) * DEG)))); } g.fillStyle = q; g.fillRect(0, 0, w, h);
  const p = sun.el > -5 && spot(dir(sun.az, sun.el)); if (!p) return; const low = clamp((14 - sun.el) / 14, 0, 1), r = f * (0.3 + 0.35 * low), a = 0.75 - 0.2 * low, b = g.createRadialGradient(...p, 0, ...p, r);
  b.addColorStop(0, `rgba(255,248,225,${a})`); b.addColorStop(0.3, `rgba(255,${Math.round(240 - 40 * low)},${Math.round(205 - 60 * low)},${a * 0.36})`); b.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = b; g.fillRect(0, 0, w, h); g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(...p, Math.max(9, f * 0.0125), 0, 7); g.fill();
}
/** A strip of land in the slices a to b: along the top `up(i)`, and closed far below. */
function strip(W, a, b, up, down) {
  let any = false; g.beginPath(); const n = W.n, put = (i, s) => { const k = ((i % n) + n) % n, p = spot([W.s[k], W.c[k], s]); if (p) { if (any) g.lineTo(...p); else g.moveTo(...p); any = true; } };
  for (let i = a; i <= b; i++) put(i, up(((i % n) + n) % n)); if (down) for (let i = b; i >= a; i--) put(i, down(((i % n) + n) % n, i)); else { put(b, -2.5); put(Math.round((a + b) / 2), -2.5); put(a, -2.5); } g.closePath(); return any;
}
/** Draws the whole world as it looks from the scene's spot. */
export function scenery(S, sun, nature) {
  const { land } = S, W = wheel(land.n), mid = Math.round(azOf(frame.v.ahead) * land.n / 360), half = Math.min(land.n / 2, Math.ceil(reach() * land.n / 360)), a = mid - half, b = mid + half, eye = S.spot.eye, white = snowline(S.spot.lat);
  colours(sun.el); heaven(sun);
  const houses = S.drawn ??= S.houses.slice().sort((x, y) => y.near - x.near); let q = 0; const town = houses.length > 60, base = town ? tone.town : null;
  const seaside = land.sky.some((s, i) => s < 0.0004 && land.away[i] > 2500); // open water at the edge of the world is flat and lighter
  for (let k = land.bands.length - 1; k >= 0; k--) {
    const L = land.layers[k], T = land.tops[k], far = land.bands[k], near = k ? land.bands[k - 1] : 60, d = Math.sqrt(far * near), t = close(d), ground = base && d < 9e3 ? mix(along(base, clamp(t * 1.15 - 0.2, 0, 1)), along(tone.land, t), 0.25) : along(tone.land, t);
    if (strip(W, a, b, (i) => L[i])) { g.fillStyle = css(seaside || T[((mid % land.n) + land.n) % land.n] <= 0.6 ? along(tone.water, t) : ground); g.fill(); }
    // land stands on the water
    for (let i = a; i <= b; i++) { const on = (j) => T[((j % land.n) + land.n) % land.n] > 0.6 && L[((j % land.n) + land.n) % land.n] > -8; if (!on(i)) continue; let j = i; while (j < b && on(j + 1)) j++; if (strip(W, i - 0, j + 0, (m) => L[m])) { g.fillStyle = css(ground); g.fill(); } i = j; }
    // snow on what is high enough, with ragged edges running down the slopes
    if (far > 1800) for (let i = a; i <= b; i++) { const on = (j) => { const m = ((j % land.n) + land.n) % land.n; return T[m] > white + 30 && L[m] > -8; }; if (!on(i)) continue; let j = i; while (j < b && on(j + 1)) j++; if (j - i > 1) { const deep = snow(land, L, i, j, d, white - eye); strip(W, i, j, (m) => L[m], (m, r) => { const c = deep[r - i], q = r / 2.6, a = Math.floor(q), f = q - a, tip = (n) => (n % 2 ? 1 : -1) * (0.35 + 0.65 * rough(n, k)); return L[m] - c * 0.8 - Math.min(c * 0.2, 0.0075) * (tip(a) * (1 - f) + tip(a + 1) * f); }); g.fillStyle = css(mix(tone.snow, along(tone.land, t), 0.12 + 0.28 * (1 - t)), 0.95); g.fill(); } i = j; }
    while (q < houses.length && houses[q].near > near) house(houses[q++], eye);
  }
  while (q < houses.length) house(houses[q++], eye);
  if (nature && S.spot.up < 6 && !town) trees(W);
}
/** Bushes at your feet, so there is something close by. They stand still while you turn, and cover the ground when you look down. */
function trees() {
  const mid = azOf(frame.v.ahead), half = reach();
  ROWS.forEach(([s0, step, big], row) => { const n = Math.round(360 / step); for (let i = Math.floor((mid - half - step) / step); i <= (mid + half + step) / step; i++) { const m = ((i % n) + n) % n, az = (i + (row % 2) / 2) * step * RAD, p = spot([Math.sin(az), Math.cos(az), s0 - 0.03 * rough(m, row)]); if (!p) continue; const r = frame.f * big * (0.85 + 0.35 * rough(m, row + 5)); if (p[1] - r > frame.h + 4 || p[0] + r * 1.2 < 0 || p[0] - r * 1.2 > frame.w) continue; g.fillStyle = css(tone.tree[(m * 2 + row) % 3]); g.beginPath(); g.ellipse(p[0], p[1], r * 1.15, r, 0, 0, 7); g.fill(); } });
}
const ROWS = [[-0.2, 5, 0.07], [-0.27, 6, 0.085], [-0.37, 7.5, 0.11], [-0.52, 9, 0.15], [-0.74, 12, 0.21], [-1.1, 18, 0.33], [-1.8, 30, 0.6]];
const LIGHT = [0.62, -0.78]; // the light comes from the lower left
/** One building: its walls that face you, its roof if you're above it, and lit windows when it's close enough. */
function house(b, eye) {
  const n = b.p.length / 2, zb = b.z - eye, zt = b.z + b.h - eye, r = frame.v.right, ah = frame.v.ahead; if (b.e * ah[0] + b.n * ah[1] < -b.near * 0.2 && b.near > 60) return;
  const mx = Math.hypot(b.e, b.n) || 1, dropB = DROP * mx * mx, x = [], yb = [], yt = []; let lo = 1e9, hi = -1e9, bad = false;
  for (let i = 0; i < n; i++) { const e = b.p[i * 2], no = b.p[i * 2 + 1], B = spot([e, no, zb - dropB]), T = spot([e, no, zt - dropB]); if (!B || !T || e * ah[0] + no * ah[1] < 1) { bad = true; break; } x.push(T[0]); yt.push(T[1]); yb.push([B[0], B[1]]); lo = Math.min(lo, T[0], B[0]); hi = Math.max(hi, T[0], B[0]); }
  if (bad || hi < -4 || lo > frame.w + 4) return; const t = close(b.near), tint = rough(b.i, 3), col = mix(along(tone.town, clamp(t * 1.25 - 0.28 + (tint - 0.5) * 0.3, 0, 1)), along(tone.land, t * 0.6), 0.12 * (1 - t));
  if (hi - lo < 5) { g.fillStyle = css(col); g.fillRect(lo, Math.min(...yt), Math.max(0.7, hi - lo), Math.max(0, Math.max(...yb.map((p) => p[1])) - Math.min(...yt))); return; }
  b.turn ??= (() => { let a = 0; for (let i = 0, j = n - 1; i < n; j = i++) a += b.p[j * 2] * b.p[i * 2 + 1] - b.p[i * 2] * b.p[j * 2 + 1]; return a > 0 ? 1 : -1; })();
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, e0 = b.p[i * 2], n0 = b.p[i * 2 + 1], e1 = b.p[j * 2], n1 = b.p[j * 2 + 1], ox = (n1 - n0) * b.turn, oy = -(e1 - e0) * b.turn; if (ox * e0 + oy * n0 >= 0) continue; // that wall looks away from you
    const l = Math.hypot(ox, oy) || 1, side = (ox * r[0] + oy * r[1]) / l, light = clamp(0.5 - side * LIGHT[0] * 0.8, 0, 1), c = mix(mix(col, tone.wall[1], 0.42), mix(col, tone.wall[0], 0.38), light);
    g.fillStyle = css(c); g.beginPath(); g.moveTo(x[i], yt[i]); g.lineTo(x[j], yt[j]); g.lineTo(...yb[j]); g.lineTo(...yb[i]); g.closePath(); g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 0.7; g.stroke();
    const wide = Math.abs(x[j] - x[i]), tall = (yb[i][1] - yt[i] + yb[j][1] - yt[j]) / 2; if (tone.light && tone.glow > 0.05 && wide > 9 && tall > 16) windows(b, i, x[i], yt[i], yb[i][1], x[j], yt[j], yb[j][1], wide, tall); else if (wide > 12 && tall > 20) windows(b, i, x[i], yt[i], yb[i][1], x[j], yt[j], yb[j][1], wide, tall, c);
  }
  if (zt < 0) { g.fillStyle = css(mix(col, tone.wall[0], 0.5)); g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(x[i], yt[i]); g.closePath(); g.fill(); }
}
function windows(b, k, x0, t0, b0, x1, t1, b1, wide, tall, day) {
  let rows = Math.max(2, Math.round(b.floors || b.h / 3.7)); while (tall / rows < 8.5) rows = Math.ceil(rows / 2); if (rows > 60) rows = 60; const gap = tall / rows, len = Math.max(2, Math.min(7, wide / 7)); if (rows < 2) return;
  g.strokeStyle = day ? css(mix(day, [255, 255, 255], 0.16)) : css(tone.light, 0.28 + 0.5 * tone.glow); g.lineWidth = clamp(gap * 0.3, 1.2, 5); g.setLineDash([len, len * 0.8]);
  g.beginPath(); for (let i = 0; i < rows; i++) { const q = (i + 0.55) / rows; if (!day && rough(b.i * 7 + k, i) > 0.55 + 0.35 * tone.glow) continue; const ya = t0 + (b0 - t0) * q, yc = t1 + (b1 - t1) * q; if (Math.max(ya, yc) < 0 || Math.min(ya, yc) > frame.h) continue; const i0 = 0.09; g.moveTo(x0 + (x1 - x0) * i0, ya + (yc - ya) * i0); g.lineTo(x1 - (x1 - x0) * i0, yc - (yc - ya) * i0); } g.stroke(); g.setLineDash([]);
}

/** The edge of the sky as a line, to lay on the real one. */
export function outline(sky, alpha = 1) {
  const n = sky.length, mid = Math.round(azOf(frame.v.ahead) * n / 360), half = Math.min(n / 2, Math.ceil(reach() * n / 360)), W = wheel(n); let on = false; g.beginPath();
  for (let i = mid - half; i <= mid + half; i++) { const k = ((i % n) + n) % n, p = sky[k] > -8 && spot([W.s[k], W.c[k], sky[k]]); if (!p) { on = false; continue; } if (on) g.lineTo(...p); else g.moveTo(...p); on = true; }
  g.lineJoin = 'round'; g.globalAlpha = alpha; g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2.6; g.stroke(); g.globalAlpha = 1;
}
/** The outline of one building, so it's clear which one is meant. */
export function around(b, eye, alpha = 1) {
  const n = b.p.length / 2, zt = b.z + b.h - eye, zb = b.z - eye, T = [], B = []; for (let i = 0; i < n; i++) { const e = b.p[i * 2], no = b.p[i * 2 + 1], d = DROP * (e * e + no * no), t = spot([e, no, zt - d]), u = spot([e, no, zb - d]); if (!t || !u) return; T.push(t); B.push(u); }
  const all = [...T, ...B].sort((p, q) => p[0] - q[0] || p[1] - q[1]), half = (l) => { const h = []; for (const p of l) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = [...half(all), ...half(all.reverse())]; if (hull.length < 3) return; g.beginPath(); for (const p of hull) g.lineTo(...p); g.closePath(); g.lineJoin = 'round'; g.globalAlpha = alpha; g.fillStyle = 'rgba(255,255,255,.12)'; g.fill(); g.strokeStyle = INK; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.stroke(); g.globalAlpha = 1;
}

// ---------- names ----------
const widths = new Map(); const width = (s, font) => { const k = font + s; let v = widths.get(k); if (v === undefined) { g.font = font; v = g.measureText(s).width; if (widths.size > 900) widths.clear(); widths.set(k, v); } return v; };
export const forget = () => widths.clear(); // after the typeface has loaded
const BIG = `900 17.5px ${FONT}`, SUB = `500 14.5px ${FONT}`, SMALL = `700 14.5px ${FONT}`;
const cut = (s, font, most) => { if (width(s, font) <= most) return s; let a = 1, b = s.length; while (a < b - 1) { const m = (a + b) >> 1; if (width(`${s.slice(0, m)}…`, font) <= most) a = m; else b = m; } return `${s.slice(0, a).trimEnd()}…`; };
const GAPS = [22, 40, 60, 84, 112, 144, 180, 220, 264, 312, 364];
const over1 = (r, t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1], hits = (r, list) => list.some((t) => over1(r, t));
/** Whether a name fits there: -1 if not, or else how many dots of less important things it covers. */
const room = (r, i, list) => { let n = 0; for (const t of list) { if (t[4] === i || t[4]?.under || !over1(r, t)) continue; if (!t[4] || t[4].n < i.n) return -1; n++; } return n; };

/**
 * Finds a free place for every name. items: { p: the point meant, name, sub, big, sel, ghost, key }, the most important first.
 * `taken` are parts of the screen that are used already. A name may cover the dots of less important things, which then disappear.
 * Names keep their place while there's room, so nothing jumps.
 */
const places = new Map();
export function settle(items, taken, now) {
  const { w } = frame, top = frame.top, pills = []; items.forEach((i, n) => { i.n = n; i.under = false; taken.push([i.p[0] - 8, i.p[1] - 8, i.p[0] + 8, i.p[1] + 8, i]); });
  for (const i of items) { if (!i.under && fit(i)) continue; if (!i.under && i.big) { i.big = false; if (fit(i)) continue; } i.free = false; places.delete(i.key); } // no room for two lines, but maybe for one
  function fit(i) {
    const most = Math.min(w - 24, 270); i.t1 = cut(i.name, i.big ? BIG : SMALL, most - 28); i.t2 = i.big && i.sub ? cut(i.sub, SUB, most - 28) : ''; const W = i.W = Math.ceil(Math.max(width(i.t1, i.big ? BIG : SMALL), i.t2 ? width(i.t2, SUB) : 0)) + (i.big ? 28 : 22), H = i.H = i.t2 ? 51 : i.big ? 36 : 30, old = places.get(i.key), [px, py] = i.p; let best = null, cost = 1e9;
    for (let k = 0; k < GAPS.length; k++) {
      let y = py - GAPS[k] - H; if (y < top) { if (k) break; y = py - top > H + 14 ? top : py + 20; } // right at the top there's only room below the dot
      for (const s of [0, -0.26, 0.26, -0.42, 0.42]) { const x = clamp(px + s * W, 12 + W / 2, w - 12 - W / 2); if (Math.abs(px - x) > W / 2 - 13) continue; const through = hits([px - 3, y + H, px + 3, py - 9], pills); if (through && i.ghost) continue; const c = GAPS[k] + Math.abs(px - x) * 0.35 + (through ? 55 : 0) - (old && old.k === k && old.s === s ? 34 : 0); if (c >= cost) continue; const over = room([x - W / 2 - 5, y - 5, x + W / 2 + 5, y + H + 5], i, taken); if (over < 0 || c + over * 26 >= cost) continue; best = [x, y, k, s]; cost = c + over * 26; }
      if (best && GAPS[k + 1] - 34 > cost) break;
    }
    if (!best) return false;
    i.free = true; const [x, y, k, s] = best, box = [x - W / 2 - 5, y - 5, x + W / 2 + 5, y + H + 5]; for (const t of taken) if (t[4] && t[4] !== i && t[4].n > i.n && over1(box, t)) t[4].under = true; taken.push([x - W / 2 - 4, y - 4, x + W / 2 + 4, y + H + 4]); pills.push(taken.at(-1)); if (H + 40 < py - y) taken.push([px - 3, y + H, px + 3, py]);
    // glide to a new place instead of jumping there
    const dx = x - px, dy = y - py, q = old && now - old.t < 400 ? 1 - Math.exp(-(now - old.t) / 85) : 1, X = old && q < 1 ? old.dx + (dx - old.dx) * q : dx, Y = old && q < 1 ? old.dy + (dy - old.dy) * q : dy; places.set(i.key, { k, s, dx: X, dy: Y, t: now }); i.x = px + X; i.y = py + Y; i.show = Math.min(1, (old?.show ?? 0) + (old ? (now - old.t) / 160 : 0.25)); places.get(i.key).show = i.show; return true;
  }
  if (places.size > 160) for (const [k, v] of places) if (now - v.t > 4000) places.delete(k);
}
const pill = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
/** Draws all names, the important ones last. The stems go first, so they run behind the names they pass. */
export function tags(items) { const l = items.filter((i) => !i.under).reverse(); for (const i of l) stem(i); for (const i of l) tag(i); }
function stem(i) {
  const [px, py] = i.p, on = i.sel, below = i.y > py, y0 = below ? i.y : i.y + i.H; if (!i.free || (below ? y0 - py : py - y0) <= 3) return; g.globalAlpha = (i.show ?? 1) * (i.ghost && !on ? 0.92 : 1);
  g.lineCap = 'round'; g.setLineDash(i.ghost ? [1, 6] : []); g.strokeStyle = on ? 'rgba(42,33,64,.55)' : 'rgba(255,255,255,.75)'; g.lineWidth = i.ghost ? 5 : 4.6; g.beginPath(); g.moveTo(px, y0); g.lineTo(px, below ? py + 5 : py - 5); g.stroke(); g.strokeStyle = on ? '#fff' : INK; g.lineWidth = 2.6; g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
}
function tag(i) {
  const [px, py] = i.p, on = i.sel, bg = on ? '#fff' : i.ghost ? 'rgba(42,33,64,.62)' : INK, fg = on ? INK : '#fff', soft = on ? '#6a5f86' : '#cfc6e4', edge = on ? INK : '#fff';
  g.globalAlpha = (i.show ?? 1) * (i.ghost && !on ? 0.92 : 1);
  const r = i.big || on ? 6 : 4.6; g.fillStyle = on ? '#fff' : i.ghost ? 'rgba(42,33,64,.62)' : INK; g.strokeStyle = edge; g.lineWidth = 2.4; g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); g.stroke();
  if (i.free) {
    const x = i.x - i.W / 2; g.fillStyle = bg; pill(x, i.y, i.W, i.H, i.big ? 13 : 10); g.fill(); if (!on && !i.ghost) { g.strokeStyle = 'rgba(255,255,255,.24)'; g.lineWidth = 1; g.stroke(); } if (i.ghost && !on) { g.setLineDash([4, 4]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.4; g.stroke(); g.setLineDash([]); }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = fg; if (i.big) { g.font = BIG; g.fillText(i.t1, x + 14, i.y + (i.t2 ? 22 : 24)); if (i.t2) { g.font = SUB; g.fillStyle = soft; g.fillText(i.t2, x + 14, i.y + 41); } } else { g.font = SMALL; g.fillText(i.t1, x + 11, i.y + 20); }
  }
  g.globalAlpha = 1;
}
/** The small ring in the middle: this is what you're pointing at. */
export function ring(on) { const { cx, cy } = frame; g.beginPath(); g.arc(cx, cy, 15, 0, 7); g.strokeStyle = 'rgba(42,33,64,.55)'; g.lineWidth = 4.4; g.stroke(); g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.stroke(); }
/** An arrow at the edge of the screen, pointing to something outside of it. */
export function pointer(az, el, room) {
  const { v, w } = frame, d = dir(az, el), x = d[0] * v.right[0] + d[1] * v.right[1] + d[2] * v.right[2], y = d[0] * v.up[0] + d[1] * v.up[1] + d[2] * v.up[2], a = Math.atan2(-y, x), cx = w / 2, cy = (frame.top + room) / 2, R = Math.min((w / 2 - 34) / Math.max(0.01, Math.abs(Math.cos(a))), ((room - frame.top) / 2 - 30) / Math.max(0.01, Math.abs(Math.sin(a))));
  g.save(); g.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.rotate(a); g.beginPath(); g.moveTo(19, 0); g.lineTo(-9, -15); g.lineTo(-3, 0); g.lineTo(-9, 15); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
}
/** Which name or dot was tapped. */
export const touched = (items, x, y) => items.filter((i) => !i.under).map((i) => [i, Math.min(Math.hypot(i.p[0] - x, i.p[1] - y) - 6, i.free ? Math.hypot(clamp(x, i.x - i.W / 2, i.x + i.W / 2) - x, clamp(y, i.y, i.y + i.H) - y) : 99)]).sort((a, b) => a[1] - b[1])[0];
export { wrap };

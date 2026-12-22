// Everything drawn over the camera picture (or over a drawn sky when the camera is off).
import { DEG, clamp, dir, dot, turn, wrap } from './geo.js';
import { heaven, tint } from './stars.js';

const FONT = 'B612, system-ui, sans-serif', SUN = '#ffd23c', INK = 'rgba(4,16,30,.72)';
export const frame = { w: 0, h: 0, f: 1, cx: 0, cy: 0, v: null, top: 0, spots: [] };
let g = null, dpr = 1;

export function setup(canvas, w, h) {
  dpr = Math.min(devicePixelRatio || 1, 3);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  g ??= canvas.getContext('2d'); Object.assign(frame, { w, h, cx: w / 2, cy: h / 2 });
}
/** Where a direction lands on the screen, or null when it's behind you. */
export function spot(v, o = frame) {
  const a = o.v.ahead, d = v[0] * a[0] + v[1] * a[1] + v[2] * a[2]; if (d < 0.05) return null;
  const r = o.v.right, u = o.v.up, k = o.f / d;
  return [o.cx + k * (v[0] * r[0] + v[1] * r[1] + v[2] * r[2]), o.cy - k * (v[0] * u[0] + v[1] * u[1] + v[2] * u[2])];
}
/** The direction under a point on the screen. */
export function under(x, y) {
  const a = (x - frame.cx) / frame.f, b = (frame.cy - y) / frame.f, { right: r, up: u, ahead: f } = frame.v, v = [0, 1, 2].map((i) => f[i] + r[i] * a + u[i] * b), n = Math.hypot(...v);
  return v.map((c) => c / n);
}
const inside = (p, m = 0) => p && p[0] > -m && p[1] > -m && p[0] < frame.w + m && p[1] < frame.h + m;

function text(s, x, y, { size = 14, bold = false, color = '#fff', align = 'left', edge = INK } = {}) {
  g.font = `${bold ? 700 : 400} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'alphabetic';
  if (edge) { g.strokeStyle = edge; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeText(s, x, y); }
  g.fillStyle = color; g.fillText(s, x, y);
}
export const width = (s, size, bold) => { g.font = `${bold ? 700 : 400} ${size}px ${FONT}`; return g.measureText(s).width; };

// ---------- the drawn sky ----------
// height above the horizon -> colour, for full day, sunset and night
const SKIES = [
  [8, [[-1, '#c3dcec'], [6, '#9fcaea'], [25, '#5a9ddb'], [60, '#2c72bd'], [90, '#1f5fa9']]],
  [0, [[-1, '#f6b87a'], [5, '#e59a7c'], [18, '#8f86a8'], [45, '#3f5f97'], [90, '#1d3f7a']]],
  [-7, [[-1, '#7b5a63'], [6, '#4c4a6b'], [20, '#273660'], [50, '#111f45'], [90, '#0a1633']]],
  [-15, [[-1, '#1c2747'], [8, '#121c3a'], [30, '#0a1229'], [90, '#050a1a']]],
];
// towers in the haze, houses, roofs close by
const LAND = [[8, '#6d93ab', '#466a80', '#274456'], [0, '#7a6a80', '#4b4660', '#2a2b44'], [-7, '#2a3152', '#1c223d', '#11162b'], [-15, '#111a30', '#0c1324', '#070c19']];
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, k) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join()})`; };
const toHex = (c) => `#${c.match(/\d+/g).map((v) => (+v).toString(16).padStart(2, '0')).join('')}`;
const shade = (stops, el) => { let i = 0; while (i < stops.length - 2 && el > stops[i + 1][0]) i++; const [a, c] = stops[i], [b, d] = stops[i + 1]; return mix(c, d, clamp((el - a) / (b - a), 0, 1)); };
function level(sun) { let i = 0; while (i < SKIES.length - 2 && sun < SKIES[i + 1][0]) i++; return [i, clamp((SKIES[i][0] - sun) / (SKIES[i][0] - SKIES[i + 1][0]), 0, 1)]; }
const skyAt = (el, sun) => { const [i, k] = level(sun); return mix(toHex(shade(SKIES[i][1], el)), toHex(shade(SKIES[i + 1][1], el)), k); };

// a made-up town around you, so level ground is easy to recognise: hazy towers, houses, and dark roofs close by
const TOWN = [[1.2, 3.6, 1.8, 8.5, 3], [1.6, 4.6, 0.8, 3.4, 1.6], [3, 7.5, 0.1, 1.7, 1]].map(([w0, w1, h0, h1, pow], row) => {
  let s = [5, 77, 913][row]; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, out = [];
  for (let a = 0; a < 360;) {
    const w = Math.min(360 - a, w0 + r() * (w1 - w0)), h = h0 + r() ** pow * (h1 - h0), k = r();
    if (row === 2 && k < 0.45) out.push([a, h * 0.6], [a + w / 2, h * 0.6 + 1.1], [a + w, h * 0.6]); // a pitched roof
    else if (row === 0 && k < 0.16) out.push([a, h], [a + w * 0.45, h], [a + w * 0.47, h + 1.7], [a + w * 0.53, h + 1.7], [a + w * 0.55, h], [a + w, h]); // an antenna
    else if (row === 1 && k < 0.3) out.push([a, h], [a + w * 0.5, h], [a + w * 0.5, h + 0.55], [a + w * 0.78, h + 0.55], [a + w * 0.78, h], [a + w, h]); // a water tank
    else out.push([a, h], [a + w, h]);
    a += w;
  }
  return out;
});
function town(row, color) {
  const mid = turn(Math.atan2(frame.v.ahead[0], frame.v.ahead[1]) * DEG), half = Math.abs(frame.v.ahead[2]) > 0.8 ? 180 : Math.hypot(frame.w, frame.h) / frame.f * DEG * 0.75 + 8;
  const seen = TOWN[row].map(([a, h], i) => [wrap(a - mid), a, h, i]).filter(([d]) => Math.abs(d) <= half).sort((a, b) => a[0] - b[0] || a[3] - b[3]);
  const line = [...seen.map(([, a, h]) => spot(dir(a, h))), ...seen.reverse().map(([, a]) => spot(dir(a, -1.2)))].filter(Boolean);
  if (line.length < 3) return;
  g.fillStyle = color; g.beginPath(); line.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill();
}
function drawnSky() {
  const { w, h, f, v, cx, cy } = frame, sun = heaven.sun, ux = v.right[2], uy = v.up[2], n = Math.hypot(ux, uy) || 1, L = Math.hypot(w, h) / 2, dx = ux / n, dy = -uy / n;
  const grad = g.createLinearGradient(cx - dx * L, cy - dy * L, cx + dx * L, cy + dy * L), el = (s) => { const c = v.ahead[2] + n * s / f; return Math.asin(clamp(c / Math.hypot(1, s / f), -1, 1)) * DEG; };
  for (let i = 0; i <= 14; i++) grad.addColorStop(i / 14, skyAt(Math.max(-1, el((i / 7 - 1) * L)), sun));
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  // glow around the Sun
  const s = heaven.bodies[0], p = s && s.el > -12 && spot(s.v);
  if (p) { const r = f * (sun > 5 ? 0.35 : 0.8), q = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r), a = sun > 5 ? 0.75 : 0.55; q.addColorStop(0, `rgba(255,${sun > 5 ? 246 : 190},${sun > 5 ? 214 : 120},${a})`); q.addColorStop(0.25, `rgba(255,${sun > 5 ? 240 : 160},${sun > 5 ? 200 : 100},${a * 0.35})`); q.addColorStop(1, 'rgba(255,200,140,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
}
function land(names) {
  const [i, k] = level(heaven.sun), [far, houses, near] = [1, 2, 3].map((c) => mix(LAND[i][c], LAND[i + 1][c], k)), { w, h, v, f, cx, cy } = frame, n = Math.hypot(v.right[2], v.up[2]) || 1e-6;
  town(0, far); town(1, houses);
  // everything below the horizon, as a half plane on the screen
  const s = -v.ahead[2] / n * f, dx = v.right[2] / n, dy = -v.up[2] / n, L = Math.hypot(w, h) * 2, x = cx + dx * s, y = cy + dy * s;
  g.fillStyle = near; g.beginPath(); g.moveTo(x - dy * L, y + dx * L); g.lineTo(x + dy * L, y - dx * L); g.lineTo(x + dy * L - dx * L, y - dx * L - dy * L); g.lineTo(x - dy * L - dx * L, y + dx * L - dy * L); g.fill();
  town(2, near);
  if (names) for (let a = 0; a < 360; a += 45) { const p = spot(dir(a, -2.6)); if (inside(p, 20)) text(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][a / 45], p[0], p[1] + 5, { size: a % 90 ? 13 : 17, bold: true, align: 'center', color: a % 90 ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.9)', edge: null }); }
}

// ---------- stars, planets, Sun and Moon ----------
// `hide` leaves only the Sun and the Moon, which help to line up the compass
export function starry(o) {
  const dark = Math.max(o.all ? 0.6 : 0, clamp((-heaven.sun - 3) / 9, 0, 1)), found = []; // on the Stars list they show in daylight too, so you know where they are
  if (dark > 0.05 && o.lines && !o.hide) {
    const lit = o.all && heaven.sun > -4; g.strokeStyle = lit ? 'rgba(255,255,255,.5)' : `rgba(150,190,255,${0.34 * dark})`; g.lineWidth = 1; g.beginPath();
    for (const l of heaven.lines) for (const s of l.segs) { let on = false; for (const q of s) { const p = q.v[2] > -0.02 && spot(q.v); if (!p) { on = false; continue; } if (on) g.lineTo(...p); else g.moveTo(...p); on = true; } }
    g.stroke();
    for (const l of heaven.lines) { if (l.rank > 2 || l.v[2] < 0.03) continue; const p = spot(l.v); if (inside(p)) text(l.name, p[0], p[1], { size: 12, align: 'center', color: lit ? '#fff' : `rgba(170,200,255,${0.62 * dark})`, edge: lit ? INK : null }); }
  }
  if (dark > 0.05 && !o.hide) for (const s of heaven.stars) {
    if (s.v[2] < -0.01) continue; const p = spot(s.v); if (!inside(p, 4)) continue;
    const r = clamp(2.9 - s.mag * 0.46, 0.55, 3.6); g.globalAlpha = dark * clamp(1.15 - s.mag * 0.14, 0.35, 1); g.fillStyle = tint(s.bv); g.beginPath(); g.arc(p[0], p[1], r, 0, 7); if (o.all && heaven.sun > -4 && s.mag < 2.6) { g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); } g.fill(); g.globalAlpha = 1;
    if (s.name && s.mag < 2.1) found.push({ kind: 'star', o: s, p, name: s.name, rank: 60 + s.mag * 10 });
  }
  for (const b of heaven.bodies) {
    if (b.el < -1.5) continue; const p = spot(b.v); if (!inside(p, 60)) continue;
    if (b.kind === 'sun') { const r = Math.max(9, frame.f * 0.0047 * 1.8); g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); g.strokeStyle = SUN; g.lineWidth = 2; g.stroke(); found.push({ kind: 'sun', o: b, p, name: 'Sun', rank: 30 }); continue; }
    if (b.kind === 'moon') { moon(b, p); found.push({ kind: 'moon', o: b, p, name: 'Moon', rank: 20 }); continue; }
    if (o.hide || b.mag > 2.5 || (!o.all && heaven.sun > -3 && !(b.name === 'Venus' && heaven.sun < 3))) continue;
    g.fillStyle = b.name === 'Mars' ? '#ffb48a' : '#fff3d0'; g.beginPath(); g.arc(p[0], p[1], clamp(4.6 - b.mag * 0.5, 3, 6.5), 0, 7); g.fill(); found.push({ kind: 'planet', o: b, p, name: b.name, rank: 25 });
  }
  return found;
}
function moon(b, p) {
  const r = Math.max(11, frame.f * 0.0045 * 2), s = heaven.bodies[0], q = spot(s.v);
  // the lit edge faces the Sun; when the Sun is behind you its direction is still known
  const u = frame.v, a = q ? Math.atan2(q[1] - p[1], q[0] - p[0]) : Math.atan2(-dot(s.v, u.up), dot(s.v, u.right));
  g.save(); g.translate(...p); g.rotate(a); g.fillStyle = 'rgba(60,72,96,.92)'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  const k = 1 - 2 * b.part; g.fillStyle = '#f7f1de'; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); g.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0); g.fill(); g.restore();
}

// ---------- planes and satellites ----------
export const PLANE = 'M0-12c1.100 0 1.700 1.300 1.700 3v4.600l9.600 6v2.300l-9.600-2.700v5l3 2.400v1.700L0 8.200l-4.700 1.100V7.600l3-2.400v-5l-9.600 2.700V.6l9.600-6V-9c0-1.700.6-3 1.700-3z';
const JET = new Path2D(PLANE), COPTER = new Path2D('M-1-11h2v5.200c1.600.5 2.400 1.700 2.400 3.700 0 2.600-1 4-2.200 4.500L1 9h3v1.600h-8V9h3l-.2-6.600C-2.400 1.900-3.400.5-3.400-2.100c0-2 .8-3.200 2.400-3.700zM-11-3.400 11-1.200v1.600L-11-1.800z');
export function plane(it, o) {
  const { p, ang, far, sel, name, sub, q } = it, big = q.size === 'w' ? 1.15 : q.size === 'l' ? 0.8 : 1, s = clamp(1.35 - far / 90, 0.62, 1.15) * big * (it.low && !sel ? 0.8 : 1), dim = it.low && !sel ? 0.6 : clamp(1.25 - far / 130, 0.75, 1);
  g.globalAlpha = dim;
  if (it.tail?.length > 1) { // where it has been
    const a = it.tail[0], b = it.tail.at(-1), gr = g.createLinearGradient(a[0], a[1], b[0], b[1]); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.75)');
    g.strokeStyle = gr; g.lineWidth = 2; g.beginPath(); it.tail.forEach((t, i) => (i ? g.lineTo(...t) : g.moveTo(...t))); g.stroke();
  }
  if (!it.framed || !o.camera) { g.save(); g.translate(...p); g.rotate(ang); g.scale(s, s); const shape = q.size === 'h' ? COPTER : JET; g.strokeStyle = INK; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(shape); g.fillStyle = sel ? SUN : '#fff'; g.fill(shape); g.restore(); }
  g.globalAlpha = 1;
  if (it.label) { text(name, it.label[0], it.label[1], { size: 14, bold: true, align: 'center', color: sel ? SUN : '#fff' }); if (sub) text(sub, it.label[0], it.label[1] + 16, { size: 12.5, align: 'center', color: 'rgba(255,255,255,.95)' }); }
}
export function satellite(it) {
  const { p, sel, lit } = it, c = sel ? SUN : lit ? '#a9e2ff' : 'rgba(150,185,215,.7)';
  g.save(); g.translate(...p); g.fillStyle = c; g.strokeStyle = INK; g.lineWidth = 2.5; const r = it.star ? 1.35 : 1;
  for (const pass of [0, 1]) { g.beginPath(); g.rect(-2.2 * r, -2.2 * r, 4.400 * r, 4.400 * r); g.rect(-9 * r, -1.700 * r, 5.200 * r, 3.400 * r); g.rect(3.800 * r, -1.700 * r, 5.200 * r, 3.400 * r); if (pass) g.fill(); else g.stroke(); }
  g.restore();
  if (it.label) text(it.name, it.label[0], it.label[1], { size: 12.5, align: 'center', color: c });
}
export function starName(it) { if (it.label) text(it.name, it.label[0], it.label[1], { size: it.kind === 'star' ? 12 : 14, bold: it.kind !== 'star', align: 'center', color: it.sel ? SUN : it.kind === 'star' ? 'rgba(225,235,255,.8)' : '#fff6dc' }); }

/** The path of a coming pass, with the time along it. */
export function arc(path, clock, now) {
  let on = false; g.strokeStyle = SUN; g.lineWidth = 2; g.setLineDash([7, 6]); g.beginPath();
  for (const [, ...v] of path) { const p = spot(v); if (!p) { on = false; continue; } if (on) g.lineTo(...p); else g.moveTo(...p); on = true; }
  g.stroke(); g.setLineDash([]);
  const ends = [clock(path[0][0]), clock(path.at(-1)[0])]; let last = null;
  path.forEach(([t, ...v], i) => {
    const p = spot(v), end = i === 0 || i === path.length - 1; if (!inside(p, 10)) return;
    if (!end && (t % 60e3 > 19e3 || ends.includes(clock(t)) || (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 90))) return;
    last = p; g.fillStyle = SUN; g.globalAlpha = t < now ? 0.5 : 1; g.beginPath(); g.arc(p[0], p[1], end ? 5 : 3.5, 0, 7); g.fill(); g.globalAlpha = 1;
    text(clock(t), p[0] + 10, p[1] - 8, { size: 13, bold: end, color: SUN });
  });
}

/** Corners around whatever you're pointing at. */
export function corners(x, y, r, color, k = 1) {
  const c = Math.min(18, r * 0.45); g.lineCap = 'butt'; g.globalAlpha = k;
  for (const [col, wd] of [[INK, 6], [color, 3]]) { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(x + a * r, y + b * (r - c)); g.lineTo(x + a * r, y + b * r); g.lineTo(x + a * (r - c), y + b * r); } g.stroke(); }
  g.globalAlpha = 1;
}
/** Where the second cross goes, to measure how wide this camera sees. */
export const HIGH = 0.3;
export function cross(second) { const { cx: x, cy } = frame, y = second ? cy - frame.h * HIGH : cy; for (const [col, wd] of [[INK, 5], [SUN, 2]]) { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.moveTo(x - 26, y); g.lineTo(x - 5, y); g.moveTo(x + 5, y); g.lineTo(x + 26, y); g.moveTo(x, y - 26); g.lineTo(x, y - 5); g.moveTo(x, y + 5); g.lineTo(x, y + 26); g.stroke(); } }
/** Points to something that isn't on the screen. */
export function pointer(v) {
  const { right: r, up: u } = frame.v, x = v[0] * r[0] + v[1] * r[1] + v[2] * r[2], y = -(v[0] * u[0] + v[1] * u[1] + v[2] * u[2]), a = Math.atan2(y, x), R = Math.min(frame.w, frame.h) * 0.33;
  g.save(); g.translate(frame.cx + Math.cos(a) * R, frame.cy + Math.sin(a) * R); g.rotate(a); g.beginPath(); g.moveTo(24, 0); g.lineTo(-8, -20); g.lineTo(-1, 0); g.lineTo(-8, 20); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 6; g.stroke(); g.fillStyle = SUN; g.fill(); g.restore();
}
/** The strip along the top: where you're facing, and where the planes are. */
export function tape(az, marks) {
  const { w, top } = frame, y = top + 12, k = w / 122; g.lineCap = 'butt';
  for (let d = Math.ceil((az - 64) / 10) * 10; d <= az + 64; d += 10) {
    const x = w / 2 + (d - az) * k, a = turn(d), main = a % 30 === 0, edge = clamp((62 - Math.abs(d - az)) / 14, 0, 1); if (!edge) continue;
    g.globalAlpha = edge; for (const [c, l] of [[INK, 5], ['#fff', main ? 2.2 : 1.6]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + (main ? 13 : 7)); g.stroke(); }
    if (main) text({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] ?? String(a), x, y + 30, { size: 13.5, bold: a % 90 === 0, align: 'center' });
    g.globalAlpha = 1;
  }
  for (const m of marks) { const d = wrap(m.az - az); if (Math.abs(d) > 60) continue; g.fillStyle = m.sel ? SUN : 'rgba(255,255,255,.92)'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(w / 2 + d * k, y - 7, m.sel ? 4 : 2.6, 0, 7); g.stroke(); g.fill(); }
  g.fillStyle = SUN; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, y + 37); g.lineTo(w / 2 - 7, y + 49); g.lineTo(w / 2 + 7, y + 49); g.closePath(); g.stroke(); g.fill();
}

export function clear(camera) { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; if (camera) g.clearRect(0, 0, frame.w, frame.h); else drawnSky(); }
export const ground = land;
/** Gives each name a free place under (or over) its mark, the most important first. Names that don't fit are left out. */
export function settle(items, keepOut, low) {
  const used = [...keepOut, ...items.filter((i) => i.kind === 'plane').map((i) => [i.p[0] - 11, i.p[1] - 11, i.p[0] + 11, i.p[1] + 11])]; // names don't cover other planes either
  for (const it of items.sort((a, b) => a.rank - b.rank)) {
    if (it.quiet) { it.label = null; continue; }
    const size = it.kind === 'plane' ? 14 : 12.5, w = Math.max(width(it.name, size, it.kind === 'plane'), it.sub ? width(it.sub, 12.5) : 0) + 8, h = it.sub ? 34 : 17, gap = it.framed ? it.framed + 8 : it.kind === 'moon' || it.kind === 'sun' ? 18 : 14;
    it.label = null;
    for (const y of [it.p[1] + gap, it.p[1] - gap - h]) {
      const x = clamp(it.p[0], w / 2 + 6, frame.w - w / 2 - 6), b = [x - w / 2, y, x + w / 2, y + h];
      if (b[1] < frame.top + 66 || b[3] > low - 4 || Math.abs(x - it.p[0]) > w / 2) continue;
      if (used.some((u) => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1])) continue;
      used.push(b); it.label = [x, y + 13]; break;
    }
  }
  return items;
}
export const canvas = () => g.canvas;
export { inside };

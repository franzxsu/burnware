// Draws the plan from above. The same painter is used for the screen, the small previews, the picture and the PDF.
import { add, area, box, dist, inside, mulp, rot, sub, toWall, unit } from './math.js';
import { WALL, bounds, corners, flat, gaps, outline, overlap, span, swing, trouble, walls } from './shape.js';
import { KINDS, nameOf } from './things.js';

export const LIGHT = { paper: '#ffffff', grid: '#e8edf3', ink: '#14263d', floor: '#ffffff', soft: '#55677d', red: '#d92636', glass: '#8fd0f0', pick: '#1668d9', pickbg: '#e3effd', fit: '#0f7d56', fitbg: '#bfe6d6', bad: '#d92636', badbg: '#ffd5d8', badink: '#a3121f', fitink: '#0a5c3f', line: '#14263d', sleep: '#ffe1a6', sit: '#ffcfc4', top: '#cfe3f7', wood: '#e8d3b8', cold: '#dde6ee', wet: '#c9ebec', leaf: '#bfe3c0', rug: '#f6e4d6', box: '#e9edf2', white: '#ffffff' };
export const DARK = { paper: '#0f1f33', grid: '#1b2f49', ink: '#e9f0f8', floor: '#172b45', soft: '#a3b4c8', red: '#ff7a84', glass: '#5fb4e0', pick: '#6db1ff', pickbg: '#1d3b60', fit: '#6fd9ad', fitbg: '#1d5a48', bad: '#ff7a84', badbg: '#6a2a35', badink: '#ffc2c7', fitink: '#b4f3da', line: '#c9d6e4', sleep: '#6d5a2e', sit: '#6e4440', top: '#31537a', wood: '#5f4d38', cold: '#40536a', wet: '#2b5c62', leaf: '#35603f', rug: '#4a3d39', box: '#3a4c62', white: '#e9f0f8' };
export const FONT = '"Wix Madefor Display", system-ui, sans-serif';

// ---------- numbers ----------
export const units = { feet: false };
const FT = 0.3048;
export function size(m, short = false) {
  if (!units.feet) return short && m < 0.995 ? `${Math.round(m * 100)}\u00a0cm` : `${(Math.round(m * 100) / 100).toFixed(2)}\u00a0m`;
  let inch = Math.round(m / FT * 12); const ft = Math.floor(inch / 12); inch -= ft * 12; return ft ? `${ft}'\u00a0${inch}"` : `${inch}"`;
}
export const surface = (a) => (units.feet ? `${Math.round(a / FT / FT)}\u00a0sq\u00a0ft` : `${a < 100 ? (Math.round(a * 10) / 10).toFixed(1) : Math.round(a)}\u00a0m²`);

/** Puts a plan in the middle of a box of w by h pixels. */
export function fit(plan, w, h, pad = 60, most = 130) { const [x0, y0, x1, y1] = bounds(plan), s = Math.min(most, (w - 2 * pad) / Math.max(0.5, x1 - x0), (h - 2 * pad) / Math.max(0.5, y1 - y0)); return { s, x: w / 2 - (x0 + x1) / 2 * s, y: h / 2 + (y0 + y1) / 2 * s, w, h }; }
export const toScreen = (v, p) => [v.x + p[0] * v.s, v.y - p[1] * v.s], toPlan = (v, p) => [(p[0] - v.x) / v.s, (v.y - p[1]) / v.s];

/**
 * opts: colors, dims (sizes along the walls), names, grid, pick ({ type, id, i }), gapsOf (a piece), clean (nothing selected, for exports), k (scale of text and lines)
 */
export function paint(c, plan, v, { colors: C = LIGHT, dims = true, names = true, grid = true, pick = null, k = 1, checks = true, handles = false } = {}) {
  const S = (p) => toScreen(v, p), trace = (pts, close = true) => { c.beginPath(); pts.forEach((p, i) => { const q = S(p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); if (close) c.closePath(); };
  const ww = Math.max(4 * k, WALL * v.s); c.lineCap = 'round'; c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const words = (t, x, y, px, weight, color, halo, turn = 0) => { c.save(); c.translate(x, y); if (turn) c.rotate(turn); c.font = `${weight} ${px * k}px ${FONT}`; if (halo) { c.lineJoin = 'round'; c.strokeStyle = halo; c.lineWidth = 6 * k; c.strokeText(t, 0, px * k * 0.35); } c.fillStyle = color; c.fillText(t, 0, px * k * 0.35); c.restore(); };
  if (grid) {
    let step = 0.5 * v.s; while (step < 16 * k) step *= 2; c.strokeStyle = C.grid; c.lineWidth = 1 * k; c.beginPath();
    for (let x = ((v.x % step) + step) % step; x < v.w; x += step) { c.moveTo(x, 0); c.lineTo(x, v.h); } for (let y = ((v.y % step) + step) % step; y < v.h; y += step) { c.moveTo(0, y); c.lineTo(v.w, y); } c.stroke();
  }
  // walls first, floors on top of them: what is left is a wall around every room
  c.lineJoin = 'miter'; c.miterLimit = 3;
  for (const r of plan.rooms) { trace(outline(r)); c.strokeStyle = C.ink; c.lineWidth = 2 * ww; c.stroke(); }
  for (const r of plan.rooms) { trace(outline(r)); c.fillStyle = pick?.type === 'room' && pick.id === r.id ? C.pickbg : C.floor; c.fill(); }
  c.lineJoin = 'round';
  for (const t of plan.things) if (flat(t)) piece(c, v, t, C, pick?.type === 'thing' && pick.id === t.id ? 'pick' : '', k);
  for (const r of plan.rooms) {
    for (const h of r.holes) hole(c, v, r, h, C, ww, k, pick?.type === 'hole' && pick.id === h.id);
    if (pick?.type === 'wall' && pick.id === r.id) { const w = walls(r)[pick.i]; if (w) { const o = mulp(w.out, ww / v.s / 2); trace([add(w.a, o), add(w.b, o)], false); c.strokeStyle = C.pick; c.lineWidth = ww + 2 * k; c.lineCap = 'butt'; c.stroke(); c.lineCap = 'round'; } }
  }
  const mineLast = [...plan.things].sort((a, b) => (pick?.id === a.id) - (pick?.id === b.id)); for (const t of mineLast) if (!flat(t)) { const bad = checks && trouble(plan, t), mine = pick?.type === 'thing' && pick.id === t.id; piece(c, v, t, C, bad ? 'bad' : mine ? 'fit' : '', k); }
  const sizes = dims ? layout(plan, v, k, ww, pick) : [];
  if (names) for (const r of plan.rooms) {
    const pts = outline(r), block = [...plan.things.filter((t) => !flat(t)).flatMap(corners), ...plan.rooms.flatMap((o) => o.holes.map((h) => swing(o, h))).filter(Boolean), ...sizes.filter((d) => d.inner).map((d) => [[d.box[0], d.box[3]], [d.box[2], d.box[3]], [d.box[2], d.box[1]], [d.box[0], d.box[1]]].map((q) => toPlan(v, q)))]; c.font = `600 ${15 * k}px ${FONT}`; const half = c.measureText(r.name).width / 2 + 5 * k;
    let q = roomFor(pts, half / v.s, 21 * k / v.s, block); if (q) { q = S(q); words(r.name, q[0], q[1] - 9 * k, 15, 600, C.ink, C.floor); words(surface(area(r.pts)), q[0], q[1] + 10 * k, 14, 400, C.soft, C.floor); continue; }
    q = roomFor(pts, half / v.s, 11 * k / v.s, block); if (q) { q = S(q); words(r.name, q[0], q[1], 15, 600, C.ink, C.floor); }
  }
  for (const d of sizes) {
    const col = d.on ? C.pick : C.red; if (!d.inner) { const { a, b, m, u } = d, n = [-u[1] * 5 * k, u[0] * 5 * k], g = d.wide / 2 + 4 * k; c.strokeStyle = col; c.lineWidth = 2 * k; c.lineCap = 'butt'; c.beginPath(); if (d.px > d.wide + 34 * k) { c.moveTo(...a); c.lineTo(m[0] - u[0] * g, m[1] - u[1] * g); c.moveTo(m[0] + u[0] * g, m[1] + u[1] * g); c.lineTo(...b); } for (const q of [a, b]) { c.moveTo(q[0] - n[0], q[1] - n[1]); c.lineTo(q[0] + n[0], q[1] + n[1]); } c.stroke(); c.lineCap = 'round'; }
    words(d.text, d.m[0], d.m[1], 16, 800, col, d.inner ? C.floor : C.paper, d.turn);
  }
  const t = pick?.type === 'thing' && plan.things.find((o) => o.id === pick.id);
  if (t) {
    if (!flat(t)) for (const g of gaps(plan, t)) { const a = S(g.from), b = S(g.to), px = dist(a, b); c.strokeStyle = C.red; c.lineWidth = 1.800 * k; c.setLineDash([4 * k, 5 * k]); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); c.setLineDash([]); if (px > 16 * k) words(size(g.d, true), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 14, 800, C.red, C.floor); }
    if (handles) { const h = S(turner(t, v)); c.fillStyle = C.pick; c.beginPath(); c.arc(h[0], h[1], 13 * k, 0, 7); c.fill(); c.strokeStyle = C.paper; c.lineWidth = 2.400 * k; c.beginPath(); c.arc(h[0], h[1], 5.500 * k, -2.400, 1.600); c.stroke(); const e = [h[0] + 5.500 * k * Math.cos(1.6), h[1] + 5.500 * k * Math.sin(1.6)]; c.beginPath(); c.moveTo(e[0] + 3.500 * k, e[1] - 3 * k); c.lineTo(e[0], e[1]); c.lineTo(e[0] + 3.500 * k, e[1] + 3.500 * k); c.stroke(); }
  }
  if (pick?.type === 'corners') { const r = plan.rooms.find((o) => o.id === pick.id); if (r) { const pts = outline(r); pts.forEach((p, i) => { const q = S(p), b = S(pts[(i + 1) % pts.length]), m = [(q[0] + b[0]) / 2, (q[1] + b[1]) / 2]; c.fillStyle = C.paper; c.strokeStyle = C.pick; if (dist(q, b) > 74 * k) { c.lineWidth = 2 * k; c.beginPath(); c.arc(m[0], m[1], 9 * k, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.moveTo(m[0] - 4 * k, m[1]); c.lineTo(m[0] + 4 * k, m[1]); c.moveTo(m[0], m[1] - 4 * k); c.lineTo(m[0], m[1] + 4 * k); c.stroke(); } c.fillStyle = C.pick; c.strokeStyle = C.paper; c.lineWidth = 3 * k; c.beginPath(); c.arc(q[0], q[1], 11 * k, 0, 7); c.fill(); c.stroke(); }); } }
}
/** Where the handle for turning a piece sits. */
export const turner = (t, v) => add([t.x, t.y], rot([t.w / 2 + 17 / v.s, -t.d / 2 - 17 / v.s], t.turn));

/** The calmest place in a room for a label of a certain size, clear of walls and furniture, or null. */
function roomFor(pts, w, h, block) {
  const [x0, y0, x1, y1] = box(pts), n = 18; let best = null; if (x1 - x0 < 2 * w || y1 - y0 < 2 * h) return null;
  const near = block.map((b) => ({ b, q: box(b) })).filter(({ q }) => q[0] < x1 && q[2] > x0 && q[1] < y1 && q[3] > y0);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const p = [x0 + w + (x1 - x0 - 2 * w) * i / n, y0 + h + (y1 - y0 - 2 * h) * j / n], r = [[p[0] - w, p[1] - h], [p[0] + w, p[1] - h], [p[0] + w, p[1] + h], [p[0] - w, p[1] + h]]; if (!r.every((q) => inside(q, pts)) || pts.some((q) => inside(q, r))) continue;
    let d = 9; pts.forEach((a, k) => { const b = pts[(k + 1) % pts.length]; for (const q of [...r, p]) d = Math.min(d, toWall(q, a, b).d); }); d -= 0.05 * dist(p, [(x0 + x1) / 2, (y0 + y1) / 2]); if (best && d <= best.d) continue;
    if (near.some(({ b, q }) => q[0] < p[0] + w && q[2] > p[0] - w && q[1] < p[1] + h && q[3] > p[1] - h && overlap(r, b) > 0)) continue; best = { d, p };
  }
  return best?.p ?? null;
}
/** Finds a spot for every wall's size: outside if there is room, inside if not, and never on top of another one. */
function layout(plan, v, k, ww, pick) {
  const S = (p) => toScreen(v, p), done = [], out = [], hits = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), solid = plan.things.filter((t) => !flat(t)).flatMap(corners).map((c) => { const q = c.map(S), x = q.map((p) => p[0]), y = q.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; });
  const all = plan.rooms.flatMap((r) => walls(r).map((w) => ({ r, w, on: pick?.type === 'wall' && pick.id === r.id && pick.i === w.i }))).sort((p, q) => q.on - p.on || q.w.len - p.w.len);
  for (const { r, w, on } of all) {
    const px = w.len * v.s, text = size(w.len), wide = text.length * 9.300 * k; if (px < 34 * k && !on) continue;
    const crowded = plan.rooms.some((o) => o !== r && inside(add(mulp(add(w.a, w.b), 0.5), mulp(w.out, WALL + 0.3)), outline(o))); let turn = Math.atan2(-w.dir[1], w.dir[0]); if (turn > Math.PI / 2 - 0.02) turn -= Math.PI; if (turn < -Math.PI / 2 - 0.02) turn += Math.PI;
    const tries = [...(crowded ? [] : [[false, 0.5]]), ...[0.5, 0.36, 0.64, 0.24, 0.76].map((t) => [true, t])], c = Math.abs(Math.cos(turn)), n = Math.abs(Math.sin(turn)), W = (wide * c + 18 * k * n) / 2 + 1, H = (wide * n + 18 * k * c) / 2 + 1; let best = null;
    for (const [inner, t] of tries) {
      if (inner && (wide > px * 0.92 || (t !== 0.5 && wide > px * 0.5))) continue; const off = (inner ? -14 * k : ww + 19 * k) / v.s, A = S(add(w.a, mulp(w.out, off))), B = S(add(w.b, mulp(w.out, off))), m = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], box = [m[0] - W, m[1] - H, m[0] + W, m[1] + H], line = inner ? null : [Math.min(A[0], B[0]) - 1, Math.min(A[1], B[1]) - 1, Math.max(A[0], B[0]) + 1, Math.max(A[1], B[1]) + 1];
      let bad = inner ? 6 + Math.abs(t - 0.5) * 10 : px < wide ? 30 : 0; for (const d of done) { if (hits(box, d.box)) bad += d.text ? 500 : 90; if (line && d.text && hits(line, d.box)) bad += 90; } if (inner) for (const q of solid) bad += Math.min(60, hits(box, q) / (W * H * 4) * 80);
      if (!best || bad < best.bad) best = { bad, inner, m, a: A, b: B, box, line, turn, text, wide, px, on, u: unit(sub(B, A)) }; if (!bad) break;
    }
    if (!best || (best.bad >= 80 && !on)) continue; done.push({ box: best.box, text: true }); if (best.line) done.push({ box: best.line }); out.push(best);
  }
  return out;
}

function hole(c, v, r, h, C, ww, k, on) {
  const s = span(r, h); if (!s) return; const S = (p) => toScreen(v, p), o = mulp(s.out, ww / v.s), a = S(s.a), b = S(s.b), a2 = S(add(s.a, o)), b2 = S(add(s.b, o)), e = [(a2[0] - a[0]) * 0.12, (a2[1] - a[1]) * 0.12];
  c.beginPath(); c.moveTo(a[0] - e[0] * 2, a[1] - e[1] * 2); c.lineTo(b[0] - e[0] * 2, b[1] - e[1] * 2); c.lineTo(b2[0] + e[0], b2[1] + e[1]); c.lineTo(a2[0] + e[0], a2[1] + e[1]); c.closePath();
  if (h.kind === 'window') {
    c.fillStyle = on ? C.pick : C.glass; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...b2); c.lineTo(...a2); c.closePath(); c.fill(); c.strokeStyle = C.paper; c.lineWidth = 2 * k; c.beginPath(); c.moveTo((a[0] + a2[0]) / 2, (a[1] + a2[1]) / 2); c.lineTo((b[0] + b2[0]) / 2, (b[1] + b2[1]) / 2); c.stroke(); return;
  }
  c.fillStyle = C.floor; c.fill(); if (h.kind === 'gap') { if (on) { c.strokeStyle = C.pick; c.lineWidth = 3 * k; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); } return; }
  c.strokeStyle = on ? C.pick : C.line;
  if (h.style === 'slide') { const m = S(mulp(add(s.a, s.b), 0.5)), q = [(a2[0] - a[0]) * 0.33, (a2[1] - a[1]) * 0.33], f = 0.06; c.lineWidth = Math.max(2 * k, ww * 0.28); c.lineCap = 'butt'; c.beginPath(); c.moveTo(a[0] + q[0], a[1] + q[1]); c.lineTo(m[0] + (b[0] - a[0]) * f + q[0], m[1] + (b[1] - a[1]) * f + q[1]); c.moveTo(m[0] - (b[0] - a[0]) * f + 2 * q[0], m[1] - (b[1] - a[1]) * f + 2 * q[1]); c.lineTo(b[0] + 2 * q[0], b[1] + 2 * q[1]); c.stroke(); c.lineCap = 'round'; return; }
  const w = swing(r, h).map(S); c.lineWidth = 2.200 * k; c.beginPath(); c.moveTo(...w[0]); c.lineTo(...w.at(-1)); c.stroke(); c.lineWidth = 1.300 * k; c.beginPath(); w.slice(1).forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke();
}

/** One piece of furniture. `how` is 'fit' (chosen, and it fits), 'bad' (something is in the way), 'pick' or nothing. */
export function piece(c, v, t, C, how, k) {
  const K = KINDS[t.kind] ?? KINDS.box, s = v.s, w = t.w * s, d = t.d * s, [x, y] = toScreen(v, [t.x, t.y]), line = how === 'fit' ? C.fit : how === 'bad' ? C.bad : how === 'pick' ? C.pick : C.line, fill = how === 'fit' ? C.fitbg : how === 'bad' ? C.badbg : C[K.tint], thin = Math.max(1, Math.min(2, s / 34)) * k;
  c.save(); c.translate(x, y); c.rotate(-t.turn); c.lineWidth = how ? 2.600 * k : thin * 1.150; c.strokeStyle = line; c.fillStyle = fill;
  // from here on the back of the piece is up, and everything is in pixels from its middle
  const R = (x0, y0, a, b, r = 0.03) => { c.beginPath(); c.roundRect(x0, y0, a, b, Math.min(r * s, Math.abs(a) / 2, Math.abs(b) / 2)); }, L = (...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 4) { c.moveTo(p[i], p[i + 1]); c.lineTo(p[i + 2], p[i + 3]); } c.stroke(); }, O = (cx, cy, a, b = a) => { c.beginPath(); c.ellipse(cx, cy, a, b, 0, 0, 7); }, l = -w / 2, u = -d / 2, m = (q) => q * s, inner = () => { c.lineWidth = thin; }, white = () => { c.fillStyle = how ? fill : C.floor; }, both = () => { c.fill(); c.stroke(); };
  if (K.look === 'round' || K.look === 'office') { O(0, 0, w / 2, d / 2); both(); if (K.look === 'office') { inner(); c.beginPath(); c.ellipse(0, 0, w * 0.36, d * 0.36, 0, Math.PI * 1.15, Math.PI * 1.85); c.lineWidth = Math.max(2 * k, m(0.06)); c.stroke(); } }
  else if (K.look === 'plant') { for (let i = 0; i < 7; i++) { c.save(); c.rotate(i * Math.PI * 2 / 7); O(0, -d * 0.3, w * 0.13, d * 0.21); c.fill(); inner(); c.stroke(); c.restore(); } O(0, 0, w * 0.13); both(); }
  else if (K.look === 'corner') {
    const a = Math.min(K.corner, t.d * 0.7) * s, b = Math.min(K.corner, t.w * 0.7) * s, f = t.flip ? -1 : 1, path = [[l, u], [-l, u], [-l, u + a], [l + b, u + a], [l + b, -u], [l, -u]].map(([p, q]) => [p * f, q]); c.beginPath(); path.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); both(); inner(); const g = m(0.2);
    L(f * (l + g), u + g, f * -l, u + g, f * (l + g), u + g, f * (l + g), -u, f * (l + b), u + a, f * (l + g), u + a, f * (l + b), u + a, f * (l + b), u + g);
  } else {
    const soft = { sofa: 0.09, chair: 0.07, basin: 0.1, bath: 0.06, box: 0.02 }[K.look] ?? 0.03;
    if (K.look === 'toilet') { const g = d * 0.27; R(l, u, w, g); both(); O(0, u + g + (d - g) / 2, w * 0.46, (d - g) / 2); both(); inner(); O(0, u + g + (d - g) / 2, w * 0.28, (d - g) * 0.32); c.stroke(); }
    else {
      R(l, u, w, d, soft); both(); inner();
      if (K.look === 'bed') { const n = K.pillows, g = m(0.07), pw = (w - g * (n + 1)) / n, ph = Math.min(m(0.42), d * 0.24); white(); for (let i = 0; i < n; i++) { R(l + g + i * (pw + g), u + g, pw, ph, 0.07); both(); } const f = u + g * 2 + ph; L(l, f, -l, f); if (t.kind === 'bunk') L(l + g * 0.7, f, l + g * 0.7, -u, -l - g * 0.7, f, -l - g * 0.7, -u); }
      else if (K.look === 'cot') { R(l + m(0.06), u + m(0.06), w - m(0.12), d - m(0.12)); white(); both(); white(); R(l + m(0.13), u + m(0.13), w - m(0.26), m(0.22), 0.05); c.stroke(); }
      else if (K.look === 'sofa') { const g = m(0.2), a = K.seats > 1 ? m(0.16) : m(0.13), n = K.seats, sw = (w - 2 * a) / n; L(l + a, u + g, -l - a, u + g, l + a, u + g, l + a, -u, -l - a, u + g, -l - a, -u); for (let i = 1; i < n; i++) L(l + a + i * sw, u + g, l + a + i * sw, -u); }
      else if (K.look === 'chair') { c.lineWidth = Math.max(2 * k, m(0.05)); L(l + m(0.06), u + m(0.06), -l - m(0.06), u + m(0.06)); }
      else if (K.look === 'wardrobe') { L(l + m(0.05), 0, -l - m(0.05), 0); const n = Math.max(4, Math.round(t.w / 0.16)); for (let i = 1; i < n; i++) { const q = l + w * i / n; L(q - m(0.02), -d * 0.26, q + m(0.02), d * 0.26); } }
      else if (K.look === 'front') { L(l, -u - m(0.05), -l, -u - m(0.05)); if (t.kind === 'fridge') L(l + m(0.08), -u, l + m(0.08), -u - m(0.05)); }
      else if (K.look === 'shelf') { const n = Math.max(3, Math.round(t.w / 0.12)); for (let i = 1; i < n; i++) L(l + w * i / n, u + d * 0.2, l + w * i / n, -u - d * 0.2); }
      else if (K.look === 'tv') { c.fillStyle = how ? line : C.ink; R(l + w * 0.1, -m(0.03), w * 0.8, Math.max(3 * k, m(0.07)), 0.01); c.fill(); }
      else if (K.look === 'stove') for (const [p, q, r] of [[-1, -1, 0.17], [1, -1, 0.13], [-1, 1, 0.13], [1, 1, 0.17]]) { O(p * w * 0.23, q * d * 0.22, w * r); c.stroke(); }
      else if (K.look === 'sink') { white(); R(l + w * 0.12, u + d * 0.24, w * 0.76, d * 0.62, 0.05); both(); O(0, u + d * 0.12, Math.max(1.500, m(0.03))); c.stroke(); O(0, u + d * 0.56, Math.max(1.500, m(0.035))); c.stroke(); }
      else if (K.look === 'washer') { white(); O(0, d * 0.05, w * 0.32); both(); L(l, u + d * 0.14, -l, u + d * 0.14); }
      else if (K.look === 'basin') { white(); O(0, d * 0.07, w * 0.36, d * 0.31); both(); O(0, u + d * 0.13, Math.max(1.500, m(0.025))); c.stroke(); }
      else if (K.look === 'shower') { L(l, u, -l, -u, l, -u, -l, u); white(); O(0, 0, Math.max(2, m(0.05))); both(); }
      else if (K.look === 'bath') { white(); R(l + m(0.07), u + m(0.07), w - m(0.14), d - m(0.14), 0.28); both(); O(l + m(0.26), 0, Math.max(1.500, m(0.03))); c.stroke(); }
      else if (K.look === 'rug') { const g = m(0.12); R(l + g, u + g, w - 2 * g, d - 2 * g, 0.01); c.stroke(); }
    }
  }
  c.restore();
  // the name stays level, and only shows when it has room
  const deep = Math.abs(Math.cos(t.turn)) > 0.7 ? [w, d] : [d, w], label = how === 'fit' ? `${nameOf(t)} fits` : nameOf(t); c.font = `${how ? 800 : 600} ${13.500 * k}px ${FONT}`;
  if (K.look !== 'plant' && deep[1] > 27 * k) { const tw = c.measureText(label).width, use = tw < deep[0] - 8 * k ? label : how === 'fit' && c.measureText('Fits').width < deep[0] - 8 * k ? 'Fits' : null, low = K.look === 'bed' ? m(0.24) : 0, q = rot([0, -low / s], t.turn); if (use) { const p = toScreen(v, add([t.x, t.y], q)); c.textAlign = 'center'; c.strokeStyle = fill; c.lineWidth = 5 * k; c.lineJoin = 'round'; c.strokeText(use, p[0], p[1] + 4.700 * k); c.fillStyle = how === 'fit' ? C.fitink : how === 'bad' ? C.badink : how ? line : C.ink; c.fillText(use, p[0], p[1] + 4.700 * k); } }
}

/** A plan as a picture of its own, for previews and exports. */
export function picture(plan, w, h, dpr, opts = {}) {
  const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const x = c.getContext('2d'); x.scale(dpr, dpr); const C = opts.colors ?? LIGHT; x.fillStyle = C.paper; x.fillRect(0, 0, w, h); paint(x, plan, opts.view ?? fit(plan, w, h, opts.pad ?? 14, opts.most ?? 130), { dims: false, names: false, grid: true, checks: false, ...opts }); return c;
}

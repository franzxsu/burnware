// The plan as shapes: rooms, holes in walls, furniture, and whether things fit. Everything here is plain geometry in metres,
// seen from above with y pointing up. A room's corners go around counter-clockwise, so "outside" is always on the right.
import { add, area, box, clamp, dist, dotp, inside, len, meet, mulp, rot, sub, toWall, unit } from './math.js';
import { KINDS } from './things.js';

export const WALL = 0.12; // how thick a wall is drawn, and the gap between two rooms next to each other
export const newId = () => Math.random().toString(36).slice(2, 9);
const round = (v) => Math.round(v * 1e4) / 1e4;

// ---------- rooms ----------
export const put = (r, p) => add(rot(p, r.turn), [r.x, r.y]), back = (r, p) => rot(sub(p, [r.x, r.y]), -r.turn);
export const outline = (r) => r.pts.map((p) => put(r, p));
export function walls(r) {
  const pts = outline(r); return pts.map((a, i) => { const b = pts[(i + 1) % pts.length], l = dist(a, b), dir = unit(sub(b, a)); return { i, a, b, len: l, dir, out: [dir[1], -dir[0]] }; });
}
/** A new room from corners in any position: turned so that its walls run straight, and taller than wide, like the screen. */
export function makeRoom(pts, more = {}) {
  let c = 0, s = 0; pts.forEach((p, i) => { const w = sub(pts[(i + 1) % pts.length], p), l = len(w), a = 4 * Math.atan2(w[1], w[0]); c += l * Math.cos(a); s += l * Math.sin(a); });
  let p = pts.map((q) => rot(q, -Math.atan2(s, c) / 4)), b = box(p); if (b[2] - b[0] > (b[3] - b[1]) * 1.05) { p = p.map((q) => rot(q, Math.PI / 2)); b = box(p); }
  return { id: newId(), name: 'Room', pts: p.map(([x, y]) => [round(x - (b[0] + b[2]) / 2), round(y - (b[1] + b[3]) / 2)]), x: 0, y: 0, turn: 0, roof: null, holes: [], ...more };
}
/** Gives one wall another length by moving the walls after it, until a wall in the same direction can take up the difference. */
export function resize(pts, i, l, fixed = []) {
  const n = pts.length, a = pts[i], b = pts[(i + 1) % n], u = unit(sub(b, a)), d = mulp(u, l - dist(a, b)), out = pts.map((p) => [...p]);
  const along = (j) => { const w = sub(pts[(j + 1) % n], pts[j]); return Math.abs(dotp(unit(w), u)) > 0.985; };
  let stop = null; for (const skip of [true, false]) { for (let k = 1; k < n - 1 && stop == null; k++) { const j = (i + k) % n; if (along(j) && !(skip && fixed.includes(j))) stop = k; } }
  for (let k = 1; k <= (stop ?? 1); k++) out[(i + k) % n] = add(pts[(i + k) % n], d);
  return out.map(([x, y]) => [round(x), round(y)]);
}
export const roomAt = (plan, p) => plan.rooms.findLast((r) => inside(back(r, p), r.pts)) ?? null;
export const roof = (r) => r?.roof ?? 2.6;
export function bounds(plan, pad = 0) { const all = [...plan.rooms.flatMap(outline), ...plan.things.flatMap((t) => corners(t).flat())]; const b = all.length ? box(all) : [-2, -2, 2, 2]; return [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]; }
export const total = (plan) => plan.rooms.reduce((s, r) => s + area(r.pts), 0);

// ---------- doors and windows ----------
/** Where a hole starts and ends along the inside of its wall. */
export function span(r, h) { const w = walls(r)[h.wall]; if (!w) return null; const at = clamp(h.at, 0, Math.max(0, w.len - h.w)), a = add(w.a, mulp(w.dir, at)), b = add(w.a, mulp(w.dir, Math.min(w.len, at + h.w))); return { ...w, a, b, at, wall: w }; }
/** The quarter circle a door needs, as a list of points, with the hinge first. */
export function swing(r, h) {
  const s = span(r, h); if (!s || h.kind !== 'door' || h.style === 'slide') return null;
  const hinge = h.flip ? s.b : s.a, free = h.flip ? s.a : s.b, side = mulp(s.out, h.away ? 1 : -1), v = sub(free, hinge), R = len(v), base = h.away ? add(hinge, mulp(s.out, WALL)) : hinge, u = unit(v), pts = [base];
  for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI / 2; pts.push(add(base, add(mulp(u, R * Math.cos(t)), mulp(side, R * Math.sin(t))))); }
  return pts;
}
/** Keeps every hole on its wall after the room changed. */
export function settleHoles(r) { const w = walls(r); r.holes = r.holes.filter((h) => w[h.wall] && w[h.wall].len > 0.25); for (const h of r.holes) { h.w = round(Math.min(h.w, w[h.wall].len)); h.at = round(clamp(h.at, 0, w[h.wall].len - h.w)); } return r; }
/** The nearest free place for a hole on its wall, so two doors never overlap. */
export function freeAt(r, h, want) {
  const w = walls(r)[h.wall], others = r.holes.filter((o) => o.id !== h.id && o.wall === h.wall).map((o) => [o.at - h.w, o.at + o.w]), ok = (x) => x > -1e-6 && x < w.len - h.w + 1e-6 && !others.some(([a, b]) => x > a + 1e-6 && x < b - 1e-6);
  const c = clamp(want, 0, Math.max(0, w.len - h.w)); if (ok(c)) return c;
  const all = others.flat().filter(ok); return all.length ? all.reduce((b, x) => (Math.abs(x - c) < Math.abs(b - c) ? x : b)) : null;
}

// ---------- furniture ----------
const RECT = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
/** The space a piece takes up, as one or two simple shapes. Its back is at the top (+y) when it isn't turned. */
export function corners(t) {
  const k = KINDS[t.kind] ?? {}, { w, d } = t; let parts = [RECT(w, d)];
  if (k.round) parts = [Array.from({ length: 20 }, (_, i) => [w / 2 * Math.cos(i * Math.PI / 10), d / 2 * Math.sin(i * Math.PI / 10)])];
  if (k.corner) { const s = Math.min(k.corner, d * 0.7), l = Math.min(k.corner, w * 0.7); parts = [[[-w / 2, d / 2 - s], [w / 2, d / 2 - s], [w / 2, d / 2], [-w / 2, d / 2]], t.flip ? [[w / 2 - l, -d / 2], [w / 2, -d / 2], [w / 2, d / 2 - s], [w / 2 - l, d / 2 - s]] : [[-w / 2, -d / 2], [-w / 2 + l, -d / 2], [-w / 2 + l, d / 2 - s], [-w / 2, d / 2 - s]]]; }
  return parts.map((p) => p.map((q) => add(rot(q, t.turn), [t.x, t.y])));
}
export const flat = (t) => !!KINDS[t.kind]?.flat;
const tucks = (a, b) => { const x = KINDS[a.kind], y = KINDS[b.kind]; return (x?.tucks && y?.over) || (y?.tucks && x?.over); };
/** How deep two simple shapes are into each other (0 when they are apart). */
export function overlap(A, B) {
  let least = Infinity;
  for (const [P, Q] of [[A, B], [B, A]]) for (let i = 0; i < P.length; i++) { const e = unit(sub(P[(i + 1) % P.length], P[i])), n = [e[1], -e[0]]; let pm = -Infinity, qm = Infinity; for (const p of P) pm = Math.max(pm, dotp(p, n)); for (const q of Q) qm = Math.min(qm, dotp(q, n)); if (pm - qm <= 0) return 0; least = Math.min(least, pm - qm); }
  return least;
}
/**
 * Whether a piece fits where it is: null, or what is in the way and by how much.
 * Furniture that a headset saw standing there (`real`) obviously fits, even when the scan is a few centimetres off.
 */
export function trouble(plan, t) {
  if (t.real) return null;
  const parts = corners(t), all = parts.flat(), home = plan.rooms.length ? roomAt(plan, [t.x, t.y]) ?? plan.rooms.find((r) => all.some((p) => inside(p, outline(r)))) : null;
  if (plan.rooms.length && !home) return { why: 'outside' };
  if (home) {
    const pts = outline(home), n = pts.length; let deep = 0;
    for (const p of all) if (!inside(p, pts)) deep = Math.max(deep, Math.min(...pts.map((a, i) => toWall(p, a, pts[(i + 1) % n]).d)));
    for (const part of parts) for (const c of pts) if (inside(c, part)) deep = Math.max(deep, Math.min(...part.map((a, i) => toWall(c, a, part[(i + 1) % part.length]).d)));
    if (deep > 0.006) return { why: 'wall', by: deep };
    if (!flat(t) && t.h > roof(home) + 0.005) return { why: 'roof', by: t.h - roof(home) };
  }
  if (flat(t)) return null;
  let worst = null; const size = Math.hypot(t.w, t.d);
  for (const o of plan.things) { if (o.id === t.id || dist([o.x, o.y], [t.x, t.y]) > (size + Math.hypot(o.w, o.d)) / 2 || flat(o) || tucks(o, t)) continue; for (const a of parts) for (const b of corners(o)) { const d = overlap(a, b); if (d > 0.006 && d > (worst?.by ?? 0)) worst = { why: 'thing', by: d, what: o }; } }
  if (worst) return worst;
  for (const r of plan.rooms) for (const h of r.holes) { const s = swing(r, h); if (!s) continue; for (const a of parts) if (overlap(a, s) > 0.02) return { why: 'door', what: h }; }
  return null;
}
/** Free space from each side of a piece to the next wall or piece: [{ d, from, to }], nothing for sides that touch. */
export function gaps(plan, t) {
  const u = rot([1, 0], t.turn), v = rot([0, 1], t.turn), c = [t.x, t.y], out = [], segs = [];
  for (const r of plan.rooms) { const p = outline(r); p.forEach((a, i) => segs.push([a, p[(i + 1) % p.length]])); }
  for (const o of plan.things) if (o.id !== t.id && !flat(o) && !tucks(o, t)) for (const p of corners(o)) p.forEach((a, i) => segs.push([a, p[(i + 1) % p.length]]));
  for (const [n, half, side, reach] of [[u, t.w / 2, v, t.d / 2], [mulp(u, -1), t.w / 2, v, t.d / 2], [v, t.d / 2, u, t.w / 2], [mulp(v, -1), t.d / 2, u, t.w / 2]]) {
    let best = null; for (const k of [0, -0.96, 0.96, -0.5, 0.5]) { const from = add(add(c, mulp(n, half)), mulp(side, k * reach)), far = add(from, mulp(n, 12)); for (const [a, b] of segs) { const m = meet(add(from, mulp(n, -0.004)), far, a, b); if (m && m[0] >= 0 && m[0] <= 1 && m[1] >= -1e-6 && m[1] <= 1 + 1e-6) { const d = Math.max(0, m[0] * 12.004 - 0.004); if (!best || d < best.d - 0.005) best = { d, from, to: add(from, mulp(n, d)) }; } } }
    if (best && best.d > 0.01) out.push(best);
  }
  return out;
}
const lines = (plan, skip) => { const L = []; for (const r of plan.rooms) if (r.id !== skip) for (const w of walls(r)) L.push({ a: w.a, b: w.b, n: mulp(w.out, -1) }); for (const o of plan.things) if (o.id !== skip && !flat(o)) for (const p of corners(o)) if (p.length < 12) p.forEach((a, i) => { const b = p[(i + 1) % p.length], e = unit(sub(b, a)); L.push({ a, b, n: [e[1], -e[0]], soft: true }); }); return L; };
/** What each side of a piece faces, nearest first: walls and other pieces up to `tol` metres away, or that far into it. */
function faces(plan, t, tol) {
  const u = rot([1, 0], t.turn), v = rot([0, 1], t.turn), L = lines(plan, t.id), out = [];
  for (const [axis, half, side, reach] of [[u, t.w / 2, v, t.d / 2], [v, t.d / 2, u, t.w / 2]]) for (const s of [1, -1]) {
    const n = mulp(axis, s), face = add([t.x, t.y], mulp(n, half));
    for (const l of L) { if (dotp(l.n, n) > -0.998) continue; const d = dotp(sub(l.a, face), n), p0 = dotp(sub(l.a, face), side), p1 = dotp(sub(l.b, face), side); if (Math.max(p0, p1) < -reach + 0.02 || Math.min(p0, p1) > reach - 0.02) continue; if (Math.abs(d) < tol * (l.soft ? 0.7 : 1)) out.push({ d, n, axis }); }
  }
  return out.sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
}
/** Lets a piece click into place against walls and other pieces. Returns how far to move it. */
export function snap(plan, t, tol) { const f = faces(plan, t, tol), move = [0, 0]; for (const best of [f[0], f.find((o) => o.axis !== f[0].axis)]) if (best) { move[0] += best.n[0] * best.d; move[1] += best.n[1] * best.d; } return move; }
/** Changes a piece, for example turns it, and keeps the sides that stood against something where they were. */
export function hold(plan, t, change) {
  const half = (n) => Math.abs(dotp(n, rot([1, 0], t.turn))) * t.w / 2 + Math.abs(dotp(n, rot([0, 1], t.turn))) * t.d / 2, f = faces(plan, t, 0.012), kept = [f[0], f.find((o) => o.axis !== f[0].axis)].filter(Boolean).map(({ n }) => ({ n, was: half(n) })); Object.assign(t, change);
  for (const { n, was } of kept) { const k = was - half(n); t.x += n[0] * k; t.y += n[1] * k; } return t;
}
/** The same for a whole room next to the others: wall to wall, then door to door or corner to corner. */
export function snapRoom(plan, r, tol, slide = tol) {
  const mine = walls(r); let best = null;
  for (const o of plan.rooms) if (o.id !== r.id) for (const w of walls(o)) for (const m of mine) {
    if (dotp(w.out, m.out) > -0.999) continue; const d = dotp(sub(add(w.a, mulp(w.out, WALL)), m.a), w.out), a0 = dotp(w.a, w.dir), a1 = dotp(w.b, w.dir), b0 = dotp(m.b, w.dir), b1 = dotp(m.a, w.dir);
    if (Math.abs(d) > tol || Math.min(a1, b1) - Math.max(a0, b0) < 0.15) continue;
    const slides = [a0 - b0, a1 - b1]; for (const h of o.holes) if (h.wall === w.i) for (const k of r.holes) if (k.wall === m.i) { const s = span(o, h), q = span(r, k); slides.unshift(dotp(sub(mulp(add(s.a, s.b), 0.5), mulp(add(q.a, q.b), 0.5)), w.dir) * 1); }
    const s = slides.reduce((x, y) => (Math.abs(y) < Math.abs(x) - 0.02 ? y : x)), along = Math.abs(s) < slide ? s : 0, score = Math.abs(d) + Math.abs(along) * 0.3;
    if (!best || score < best.score) best = { score, move: add(mulp(w.out, d), mulp(w.dir, along)) };
  }
  return best?.move ?? [0, 0];
}
/** A free place for a new room: to the right of everything. */
export function beside(plan, r) { if (!plan.rooms.length) return r; const b = bounds({ rooms: plan.rooms, things: [] }), c = box(outline(r)); r.x += b[2] + WALL - c[0]; r.y += b[3] - c[3]; return r; }
export const thingsIn = (plan, r) => plan.things.filter((t) => inside([t.x, t.y], outline(r)));
/** Moves a room and everything standing in it. While dragging, `things` are the ones that were in it at the start. */
export function moveRoom(plan, r, d, { turn = 0, mid = [r.x, r.y], things = thingsIn(plan, r) } = {}) {
  for (const t of things) { const p = add(add(rot(sub([t.x, t.y], mid), turn), mid), d); t.x = round(p[0]); t.y = round(p[1]); t.turn += turn; }
  const p = add(add(rot(sub([r.x, r.y], mid), turn), mid), d); r.x = round(p[0]); r.y = round(p[1]); r.turn += turn;
}
const shared = (w, m) => dotp(w.out, m.out) < -0.999 && Math.abs(dotp(sub(m.a, w.a), w.out) - WALL) < 0.02 && Math.min(dotp(w.b, w.dir), dotp(m.a, w.dir)) - Math.max(dotp(w.a, w.dir), dotp(m.b, w.dir)) > 0.05;
/** Which rooms stand wall to wall with this one, and at which of its walls. */
export const nextTo = (plan, r) => plan.rooms.flatMap((o) => { const w = o !== r && walls(r).find((x) => walls(o).some((m) => shared(x, m))); return w ? [{ o, i: w.i }] : []; });
/** Changes the size of a room. Furniture against a wall that moves goes with it, and so do the rooms on the other side. */
export function reshape(plan, r, change) {
  const old = walls(r), far = (t, n) => Math.max(...corners(t).flat().map((p) => dotp(p, n))), seen = new Set([r]), sides = nextTo(plan, r).map(({ o, i }) => { seen.add(o); return { i, rooms: [o] }; });
  for (const s of sides) for (const a of s.rooms) for (const { o } of nextTo(plan, a)) if (!seen.has(o)) { seen.add(o); s.rooms.push(o); }
  const theirs = new Map(sides.flatMap((s) => s.rooms.map((o) => [o, thingsIn(plan, o)]))), held = thingsIn(plan, r).map((t) => ({ t, at: old.filter((w) => Math.abs(dotp(w.a, w.out) - far(t, w.out)) < 0.015 && toWall([t.x, t.y], w.a, w.b).d < Math.max(t.w, t.d) / 2 + 0.05).map((w) => w.i) }));
  change(); const now = walls(r); if (now.length !== old.length) return;
  const moved = (i) => { const n = old[i].out; return mulp(n, dotp(sub(mulp(add(now[i].a, now[i].b), 0.5), mulp(add(old[i].a, old[i].b), 0.5)), n)); };
  for (const { t, at } of held) { const used = []; for (const i of at) { if (used.some((n) => Math.abs(dotp(n, old[i].out)) > 0.5)) continue; used.push(old[i].out); const m = moved(i); t.x = round(t.x + m[0]); t.y = round(t.y + m[1]); } }
  for (const s of sides) { const m = moved(s.i); if (len(m) > 1e-4) for (const o of s.rooms) moveRoom(plan, o, m, { things: theirs.get(o) }); }
}

// Small maths that several parts share: angles, turns in space, and flat shapes on the floor. All lengths are metres.
export const RAD = Math.PI / 180, DEG = 180 / Math.PI;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Any angle (radians) as -pi to pi. */
export const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

// ---------- how the phone is held ----------
/** Attitude from the three angles a browser reports (degrees), as w, x, y, z. */
export function quat(a, b, g) {
  const z = a * RAD / 2, x = b * RAD / 2, y = g * RAD / 2, cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  return [cx * cy * cz - sx * sy * sz, sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz + sx * sy * cz];
}
const qdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
/** Radians between two attitudes. */
export const between = (a, b) => 2 * Math.acos(clamp(Math.abs(qdot(a, b)), 0, 1));
/** The middle of several attitudes that are close together. */
export function middle(qs) { const s = [0, 0, 0, 0]; for (const q of qs) { const k = qdot(q, qs[0]) < 0 ? -1 : 1; for (let i = 0; i < 4; i++) s[i] += k * q[i]; } const n = Math.hypot(...s); return s.map((v) => v / n); }
export function slerp(a, b, t) {
  let d = qdot(a, b), s = 1; if (d < 0) { d = -d; s = -1; }
  let k0 = 1 - t, k1 = t * s; if (d < 0.9995) { const o = Math.acos(d), so = Math.sin(o); k0 = Math.sin((1 - t) * o) / so; k1 = Math.sin(t * o) / so * s; }
  const q = a.map((v, i) => v * k0 + b[i] * k1), n = Math.hypot(...q); return q.map((v) => v / n);
}
/** The phone's own three axes (right edge, top edge, out of the screen) in the room: x and y along the floor, z up. */
export function axes([w, x, y, z]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ];
}
/** Where the back camera looks: the turn around the room and the angle above (+) or below (-) level, in radians. */
export function aimOf(q) { const f = axes(q)[2]; return { az: Math.atan2(-f[1], -f[0]), el: Math.asin(clamp(-f[2], -1, 1)) }; }

// ---------- shapes on the floor: lists of [x, y] ----------
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mulp = (a, k) => [a[0] * k, a[1] * k], dotp = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], len = (a) => Math.hypot(a[0], a[1]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const unit = (a) => { const n = len(a) || 1; return [a[0] / n, a[1] / n]; };
export const rot = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; };
/** Area with a sign: positive when the corners go around counter-clockwise. */
export const area2 = (pts) => pts.reduce((s, p, i) => s + cross(p, pts[(i + 1) % pts.length]), 0) / 2;
export const area = (pts) => Math.abs(area2(pts));
export const box = (pts) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
export function inside(p, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if (a[1] > p[1] !== b[1] > p[1] && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
/** Distance from a point to a stretch of wall, and how far along it (0 to 1) the nearest spot is. */
export function toWall(p, a, b) { const d = sub(b, a), n = dotp(d, d), t = n ? clamp(dotp(sub(p, a), d) / n, 0, 1) : 0; return { d: dist(p, [a[0] + d[0] * t, a[1] + d[1] * t]), t }; }
/** Where two stretches cross, as the share of each (0 to 1), or null when they run side by side. */
export function meet(a, b, c, d) { const r = sub(b, a), s = sub(d, c), k = cross(r, s); if (Math.abs(k) < 1e-12) return null; const q = sub(c, a); return [cross(q, s) / k, cross(q, r) / k]; }
/** True when no wall crosses another one. */
export function simple(pts) { const n = pts.length; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { if (j === i + 1 || (i === 0 && j === n - 1)) continue; const m = meet(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]); if (m && m[0] > 0 && m[0] < 1 && m[1] > 0 && m[1] < 1) return false; } return n > 2; }

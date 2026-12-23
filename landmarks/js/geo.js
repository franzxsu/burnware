// Where things are, and which way you have to look to see them. Heights are metres above the sea.
export const RAD = Math.PI / 180, DEG = 180 / Math.PI, R = 6371008.8;
/** Air bends light a little, so you can see slightly over the edge of the Earth. This is the usual value for a normal day. */
export const BEND = 0.13;
/** How far the ground drops away at a distance d is DROP * d * d (metres). */
export const DROP = (1 - BEND) / (2 * R);

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Any angle as -180 to 180. */
export const wrap = (d) => ((d % 360) + 540) % 360 - 180;
/** Any angle as 0 to 360. */
export const turn = (d) => ((d % 360) + 360) % 360;

/** Metres between two places. */
export function metres(la1, lo1, la2, lo2) {
  const a = Math.sin((la2 - la1) * RAD / 2) ** 2 + Math.cos(la1 * RAD) * Math.cos(la2 * RAD) * Math.sin((lo2 - lo1) * RAD / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, a)));
}
/** The compass direction from one place to another. */
export function bearing(la1, lo1, la2, lo2) {
  const d = (lo2 - lo1) * RAD, y = Math.sin(d) * Math.cos(la2 * RAD), x = Math.cos(la1 * RAD) * Math.sin(la2 * RAD) - Math.sin(la1 * RAD) * Math.cos(la2 * RAD) * Math.cos(d);
  return turn(Math.atan2(y, x) * DEG);
}
/** Where you get to when you go some metres in a direction. */
export function go(lat, lon, az, d) {
  const s = d / R, sl = Math.sin(lat * RAD), cl = Math.cos(lat * RAD), sd = Math.sin(s), cd = Math.cos(s), a = az * RAD;
  const s2 = sl * cd + cl * sd * Math.cos(a), la = Math.asin(clamp(s2, -1, 1));
  return [la * DEG, wrap(lon + Math.atan2(Math.sin(a) * sd * cl, cd - sl * s2) * DEG)];
}
/** How many metres east and north of a place another one close by is, and the way back. */
export const apart = (lat, lon, la, lo) => [wrap(lo - lon) * RAD * R * Math.cos(lat * RAD), (la - lat) * RAD * R];
export const beside = (lat, lon, e, n) => [lat + n / R * DEG, wrap(lon + e / (R * Math.cos(lat * RAD)) * DEG)];
/** The slope (tangent of the angle) you look at something h metres high, d metres away, from a height of eye metres. */
export const slope = (h, d, eye) => (h - eye - DROP * d * d) / d;

/** East, north and up of a direction, and back. */
export const dir = (az, el) => { const c = Math.cos(el * RAD); return [Math.sin(az * RAD) * c, Math.cos(az * RAD) * c, Math.sin(el * RAD)]; };
export const azOf = (v) => turn(Math.atan2(v[0], v[1]) * DEG);
export const elOf = (v) => Math.asin(clamp(v[2], -1, 1)) * DEG;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---------- map tiles: the world as a square from 0 to 1, cut into 2^z by 2^z pieces ----------
export const mx = (lon) => (lon + 180) / 360;
export const my = (lat) => { const s = Math.sin(clamp(lat, -85.05, 85.05) * RAD); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
export const lonOf = (x) => x * 360 - 180;
export const latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * DEG;
/** How wide a piece is on the ground, in metres. */
export const wide = (lat, z) => 2 * Math.PI * R * Math.cos(lat * RAD) / 2 ** z;
/** Every piece that touches the ring between two distances (metres) around a place. */
export function pieces(lat, lon, z, near, far) {
  const n = 2 ** z, w = wide(lat, z), x = mx(lon) * n, y = my(lat) * n, r = far / w, out = [];
  for (let j = Math.floor(y - r); j <= y + r; j++) {
    if (j < 0 || j >= n) continue;
    for (let i = Math.floor(x - r); i <= x + r; i++) {
      const dx = Math.max(0, i - x, x - i - 1), dy = Math.max(0, j - y, y - j - 1), d = Math.hypot(dx, dy) * w; if (d > far) continue;
      const most = Math.hypot(Math.max(Math.abs(i - x), Math.abs(i + 1 - x)), Math.max(Math.abs(j - y), Math.abs(j + 1 - y))) * w; if (most < near) continue;
      out.push({ z, x: ((i % n) + n) % n, y: j, d });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

const NAMES = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
export const side = (az) => NAMES[Math.round(turn(az) / 45) % 8];

// ---------- how far a compass is off from true north ----------
let grid = null;
export const setGrid = (g) => { grid = g; };
/** Degrees to add to a compass reading to get true north. */
export function declination(lat, lon) {
  if (!grid) return 0;
  const { lat0, step, rows, cols, decl } = grid, y = clamp((lat - lat0) / step, 0, rows - 1.001), x = turn(lon + 180) / step, r = Math.floor(y), c = Math.floor(x), fy = y - r, fx = x - c, g = (a, b) => decl[a * cols + b % cols];
  return ((g(r, c) * (1 - fx) + g(r, c + 1) * fx) * (1 - fy) + (g(r + 1, c) * (1 - fx) + g(r + 1, c + 1) * fx) * fy) / 10;
}

// Where things are: positions on Earth, and the direction you have to look to see them.
export const RAD = Math.PI / 180, DEG = 180 / Math.PI;
export const FT = 0.3048, KT = 0.514444; // metres in a foot, metres per second in a knot
const A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F), R = 6371008.8;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Any angle as -180 to 180. */
export const wrap = (d) => ((d % 360) + 540) % 360 - 180;
/** Any angle as 0 to 360. */
export const turn = (d) => ((d % 360) + 360) % 360;

/** Position in metres from the middle of the Earth. Height is above the GPS ellipsoid. */
export function ecef(lat, lon, h) {
  const sl = Math.sin(lat * RAD), cl = Math.cos(lat * RAD), n = A / Math.sqrt(1 - E2 * sl * sl);
  return [(n + h) * cl * Math.cos(lon * RAD), (n + h) * cl * Math.sin(lon * RAD), (n * (1 - E2) + h) * sl];
}

/** East, north and up as seen from one spot. */
export function place(lat, lon, h = 0) {
  const o = ecef(lat, lon, h), sl = Math.sin(lat * RAD), cl = Math.cos(lat * RAD), so = Math.sin(lon * RAD), co = Math.cos(lon * RAD);
  const turnTo = (x, y, z) => [-so * x + co * y, -sl * co * x - sl * so * y + cl * z, cl * co * x + cl * so * y + sl * z];
  return {
    lat, lon, h,
    /** The direction (length 1) and distance in metres of a point given in metres from the middle of the Earth. */
    look(p) {
      const v = turnTo(p[0] - o[0], p[1] - o[1], p[2] - o[2]), d = Math.hypot(...v);
      return { v: [v[0] / d, v[1] / d, v[2] / d], d };
    },
    see(la, lo, hh) { return this.look(ecef(la, lo, hh)); },
  };
}

export const azOf = (v) => turn(Math.atan2(v[0], v[1]) * DEG);
export const elOf = (v) => Math.asin(clamp(v[2], -1, 1)) * DEG;
export const dir = (az, el) => { const c = Math.cos(el * RAD); return [Math.sin(az * RAD) * c, Math.cos(az * RAD) * c, Math.sin(el * RAD)]; };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Degrees between two directions. */
export const apart = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)) * DEG;

/** Kilometres between two places. */
export function km(la1, lo1, la2, lo2) {
  const a = Math.sin((la2 - la1) * RAD / 2) ** 2 + Math.cos(la1 * RAD) * Math.cos(la2 * RAD) * Math.sin((lo2 - lo1) * RAD / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, a))) / 1000;
}
/** The compass direction from one place to another. */
export function bearing(la1, lo1, la2, lo2) {
  const d = (lo2 - lo1) * RAD, y = Math.sin(d) * Math.cos(la2 * RAD), x = Math.cos(la1 * RAD) * Math.sin(la2 * RAD) - Math.sin(la1 * RAD) * Math.cos(la2 * RAD) * Math.cos(d);
  return turn(Math.atan2(y, x) * DEG);
}
/** Where you end up after flying some metres north and east. Fine for the short hops between two updates. */
export const shift = (lat, lon, north, east) => [lat + north / R * DEG, wrap(lon + east / (R * Math.cos(lat * RAD)) * DEG)];

const NAMES = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
export const side = (az) => NAMES[Math.round(turn(az) / 45) % 8];
/** "High in the west". */
export const whereabouts = (az, el) => el > 80 ? 'Straight up' : el < 0 ? `Below the horizon, ${side(az)}` : `${el < 15 ? 'Low' : el < 45 ? 'Halfway up' : 'High'} in the ${side(az)}`;

// ---------- small tables: how far a compass is off from true north, and how far sea level is from the GPS ellipsoid ----------
let grid = null;
export const setGrid = (g) => { grid = g; };
function at(list, lat, lon) {
  if (!grid) return 0;
  const { lat0, step, rows, cols } = grid, y = clamp((lat - lat0) / step, 0, rows - 1.001), x = turn(lon + 180) / step, r = Math.floor(y), c = Math.floor(x), fy = y - r, fx = x - c;
  const g = (a, b) => list[a * cols + b % cols];
  return (g(r, c) * (1 - fx) + g(r, c + 1) * fx) * (1 - fy) + (g(r + 1, c) * (1 - fx) + g(r + 1, c + 1) * fx) * fy;
}
/** Degrees to add to a compass reading to get true north. */
export const declination = (lat, lon) => at(grid?.decl ?? [], lat, lon) / 10 || 0;
/** Metres to add to a height above sea level to get a GPS height. */
export const seaLevel = (lat, lon) => at(grid?.geoid ?? [], lat, lon) || 0;

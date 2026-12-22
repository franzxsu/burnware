// Satellite sums, shared by the page and the helper that looks for the next visible passes.
import { gstime, sgp4, twoline2satrec } from '../lib/orbit.js';
import { DEG, RAD } from './geo.js';

const DAY = 86400e3, J2000 = Date.UTC(2000, 0, 1, 12), EARTH = 6371;
export const jd = (ms) => ms / DAY + 2440587.5;

/** Reads three-line text into { id, name, year, epoch, rec }. */
export function read(text) {
  const l = text.split(/\r?\n/), out = [];
  for (let i = 0; i + 2 < l.length; i++) {
    if (l[i + 1]?.[0] !== '1' || l[i + 2]?.[0] !== '2' || l[i + 1].length < 69) continue;
    const a = l[i + 1], b = l[i + 2], yy = +a.slice(9, 11), y = +a.slice(18, 20), rec = twoline2satrec(a, b);
    if (!rec || rec.error) continue;
    out.push({ id: +a.slice(2, 7), raw: l[i].trim(), year: yy ? (yy < 57 ? 2000 : 1900) + yy : null, epoch: Date.UTC((y < 57 ? 2000 : 1900) + y, 0, 1) + (+a.slice(20, 32) - 1) * DAY, rec });
    i += 2;
  }
  return out;
}

/** Position in kilometres from the middle of the (turning) Earth, or null when the orbit can't be worked out. */
export function track(rec, ms) {
  const r = sgp4(rec, (jd(ms) - rec.jdsatepoch - (rec.jdsatepochF ?? 0)) * 1440), p = r && r.position;
  if (!p || !Number.isFinite(p.x)) return null;
  const g = gstime(jd(ms)), c = Math.cos(g), s = Math.sin(g);
  return [p.x * c + p.y * s, p.y * c - p.x * s, p.z];
}

/** Direction of the Sun, turning with the Earth like the positions above. Good to about a hundredth of a degree. */
export function sun(ms) {
  const n = (ms - J2000) / DAY, L = 280.46 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * RAD, l = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 4e-7 * n) * RAD;
  const lon = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) - (280.46061837 + 360.98564736629 * n) * RAD, dec = Math.asin(Math.sin(e) * Math.sin(l));
  return [Math.cos(dec) * Math.cos(lon), Math.cos(dec) * Math.sin(lon), Math.sin(dec)];
}

/** Is it in sunlight, or in the Earth's shadow? */
export function lit(p, s) {
  const d = p[0] * s[0] + p[1] * s[1] + p[2] * s[2];
  return d > 0 || Math.hypot(p[0] - d * s[0], p[1] - d * s[1], p[2] - d * s[2]) > EARTH;
}
/** How bright it looks (smaller is brighter), from its usual brightness, its distance and how much of the lit side we see. */
export function magnitude(std, p, from, s) {
  const v = [from[0] - p[0], from[1] - p[1], from[2] - p[2]], d = Math.hypot(...v), cos = (v[0] * s[0] + v[1] * s[1] + v[2] * s[2]) / d;
  return std - 15.75 + 2.5 * Math.log10(d * d / Math.max(0.02, (1 + cos) / 2));
}
/** How high the Sun is at a place (its straight-up direction), in degrees. */
export const sunHeight = (up, ms) => { const s = sun(ms); return Math.asin(up[0] * s[0] + up[1] * s[1] + up[2] * s[2]) * DEG; };
export const upAt = (lat, lon) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];

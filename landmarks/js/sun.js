// Where the Sun is, good to a tenth of a degree. It sets the colours of the drawn view.
import { DEG, RAD, turn } from './geo.js';
export function sunAt(lat, lon, when = Date.now()) {
  const d = when / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d, L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), st = (280.46061837 + 360.98564736629 * d + lon) * RAD, H = st - ra, la = lat * RAD;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return { az: turn(az * DEG), el: el * DEG };
}

// The shape of the land around you: which hills stand in front of which, and where the sky begins.
//
// Heights come in squares. Close by they are fine (a dot every 30 m), far away they are coarse, because one degree is a lot
// of metres there. From where you stand a line goes out in every direction. Along it the slope to each bit of land is worked
// out, with the Earth curving away and the air bending light back a little. Whatever has a smaller slope than something before
// it can't be seen.
import { DROP, R, RAD, go, latOf, lonOf, metres, mx, my, pieces, wide } from './geo.js';

/** Which heights are used from where to where (metres). */
export const RINGS = [[12, 0, 6e3], [11, 6e3, 14e3], [10, 14e3, 32e3], [9, 32e3, 75e3], [8, 75e3, 210e3]];
export const FAR = RINGS.at(-1)[2];
/** The squares needed around a place, the nearest first. */
export const needed = (lat, lon, far = FAR) => RINGS.filter((r) => r[1] < far).flatMap(([z, a, b]) => pieces(lat, lon, z, a * 0.98, Math.min(b, far) * 1.02)).sort((a, b) => a.d - b.d);

const KEY = (z, x, y) => (z * 4096 + x) * 4096 + y; // fine up to z 12
export class Ground {
  constructor() { this.tiles = new Map(); this.last = [null, null, null, null, null, null, null, null, null, null, null, null, null]; }
  /** tile = { w, data } or null for one that isn't there. */
  put(z, x, y, tile) { this.tiles.set(KEY(z, x, y), tile); this.last.fill(null); }
  has(z, x, y) { return this.tiles.has(KEY(z, x, y)); }
  /** Height at a spot of the square world, from the squares of level z or the next coarser ones. NaN if nothing is known. */
  at(X, Y, z) {
    for (; z >= 5; z--) {
      const n = 2 ** z, fx = X * n, fy = Y * n, tx = Math.floor(fx), ty = Math.floor(fy); let c = this.last[z];
      if (!c || c.x !== tx || c.y !== ty) { const t = this.tiles.get(KEY(z, ((tx % n) + n) % n, ty)); c = this.last[z] = { x: tx, y: ty, t }; }
      const t = c.t; if (!t) continue;
      const w = t.w, px = (fx - tx) * w - 0.5, py = (fy - ty) * w - 0.5, i = px < 0 ? 0 : px > w - 1.001 ? w - 2 : Math.floor(px), j = py < 0 ? 0 : py > w - 1.001 ? w - 2 : Math.floor(py), a = px < 0 ? 0 : px > w - 1 ? 1 : px - i, b = py < 0 ? 0 : py > w - 1 ? 1 : py - j, d = t.data, o = j * w + i;
      return (d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + w] * (1 - a) + d[o + w + 1] * a) * b;
    }
    return NaN;
  }
  /** Height at a place, as fine as it's known. */
  height(lat, lon, z = 12) { return this.at(mx(lon), my(lat), z); }

  /** Follows one line from a place. `see(d, slope, height)` is called for every step and can return true to stop. */
  line(spot, az, far, see) {
    const { lat, lon, eye } = spot, a = az * RAD, near = 1600;
    // the line bends on a flat map, so it is laid out in short straight parts
    let d0 = 0, [la, lo] = [lat, lon], X0 = mx(lon), Y0 = my(lat), ring = 0, z = RINGS[0][0], step = this.step(lat, z);
    for (let d = 25, d1 = 0, X1 = X0, Y1 = Y0, kx = 0, ky = 0; d <= far; d += step) {
      if (d > d1) { if (d1) { d0 = d1; X0 = X1; Y0 = Y1; } d1 = Math.min(d0 + Math.max(2000, d0 * 0.12), far + step); [la, lo] = go(lat, lon, az, d1); X1 = mx(lo); if (X1 - X0 > 0.5) X1 -= 1; else if (X0 - X1 > 0.5) X1 += 1; Y1 = my(la); kx = (X1 - X0) / (d1 - d0); ky = (Y1 - Y0) / (d1 - d0); }
      if (ring < RINGS.length - 1 && d > RINGS[ring][2]) { z = RINGS[++ring][0]; step = this.step(lat, z); }
      const h = this.at(X0 + kx * (d - d0), Y0 + ky * (d - d0), z); if (h !== h) continue;
      // right around you the heights aren't good enough to say that a bump of a few metres hides a mountain
      const s = (h - (d < near ? 7 * (1 - d / near) : 0) - eye - DROP * d * d) / d;
      if (see(d, s, h)) return;
    }
  }
  step(lat, z) { return wide(lat, z) / 256 * 0.8; }

  /**
   * Everything about the land as seen from a place, in `n` directions:
   *   layers  the steepest slope in each of the distance `bands`, and `tops` how high the land is there (for drawing)
   *   sky     the steepest slope of all, and `away` how far that is
   *   steps   along every line, each place where the land rises above everything before it: [distance, slope] pairs,
   *           from `from[i]` to `from[i + 1]`. With these it's quick to say what is hidden behind the land.
   */
  around(spot, n, bands) {
    const k = bands.length, layers = Array.from({ length: k }, () => new Float32Array(n).fill(-9)), tops = Array.from({ length: k }, () => new Float32Array(n)), sky = new Float32Array(n).fill(-9), away = new Float32Array(n), from = new Uint32Array(n + 1); let steps = new Float32Array(n * 60), m = 0;
    for (let i = 0; i < n; i++) {
      let b = 0, top = -9, at = 0; from[i] = m / 2;
      this.line(spot, i * 360 / n, bands[k - 1], (d, s, h) => {
        while (d > bands[b]) b++; const l = layers[b]; if (s > l[i]) { l[i] = s; tops[b][i] = h; }
        if (s > top) { if (m + 2 > steps.length) { const o = steps; steps = new Float32Array(o.length * 2); steps.set(o); } if (m > from[i] * 2 && d < steps[m - 2] * 1.012) steps[m - 1] = s; else { steps[m++] = d; steps[m++] = s; } top = s; at = d; }
      });
      sky[i] = top; away[i] = at;
    }
    from[n] = m / 2; return { n, bands, layers, tops, sky, away, from, steps: steps.slice(0, m) };
  }
  /** The steepest slope of the land before a distance: what something there has to rise above. Gives [slope, how far away that is]. */
  before(spot, az, d) { let top = -9, at = 0; this.line(spot, az, d, (e, s) => { if (s > top) { top = s; at = e; } }); return [top, at]; }

  /** The height of the ground itself. In a `town` the heights from space include some of the roofs, so the low ones around a spot count there. */
  floor(lat, lon, town = true) {
    if (!town) return this.at(mx(lon), my(lat), 12);
    const px = 30 / wide(lat, 0), X = mx(lon), Y = my(lat), all = []; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const h = this.at(X + i * px, Y + j * px, 12); if (h === h) all.push(h); }
    if (!all.length) return NaN; all.sort((a, b) => a - b); const mid = this.at(X, Y, 12), low = all[Math.floor(all.length * 0.25)]; return all.at(-1) - all[0] > 45 ? mid : Math.min(mid, low + 3); // on a steep slope the spot itself is right
  }

  /** An island: its highest point and how far it reaches, found by spreading out from a spot on it until there is sea. */
  island(lat, lon, z, most = 40e3) {
    const n = 2 ** z * 256, cx = Math.round(mx(lon) * n), cy = Math.round(my(lat) * n), px = wide(lat, z) / 256, lim = Math.min(160, Math.ceil(most / px)), w = 2 * lim + 1, seen = new Uint8Array(w * w), todo = [lim * w + lim]; let top = -1, best = null, count = 0;
    seen[todo[0]] = 1;
    while (todo.length) {
      const o = todo.pop(), i = o % w, j = (o - i) / w, X = (cx + i - lim + 0.5) / n, Y = (cy + j - lim + 0.5) / n, h = this.at(X, Y, z); if (!(h > 0.5) && o !== lim * w + lim) continue; count++; if (h > top) { top = h; best = [latOf(Y), lonOf(X)]; }
      if (i === 0 || j === 0 || i === w - 1 || j === w - 1) return null; // too big to be one thing on the horizon
      for (const q of [o - 1, o + 1, o - w, o + w]) if (!seen[q]) { seen[q] = 1; todo.push(q); }
    }
    return best && { lat: best[0], lon: best[1], top, size: Math.sqrt(count) * px };
  }
}
/** The slope to something at a place, and its direction. */
export function towards(spot, lat, lon, h) { const d = Math.max(1, metres(spot.lat, spot.lon, lat, lon)); return { d, s: (h - spot.eye - DROP * d * d) / d }; }
export { R };

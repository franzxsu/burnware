// Lines the names up with the picture without anyone's help.
//
// The compass in a phone can be 20 degrees off, but the line where the land meets the sky is known exactly from the heights
// around you. So the pictures are searched for that line. Every picture is laid out on a round wall around you (degrees to the
// side, degrees up), and on it every spot gets a mark for how much it looks like an edge with only sky above it. While you turn
// the phone the wall fills up. Then the known line is slid along the wall until it runs over the most marks.
import { DEG, RAD, azOf, clamp } from './geo.js';

export const STEP = 0.25;            // degrees per dot on the wall
export const COLS = 360 / STEP;      // all the way around
export const LOW = -12, HIGH = 48;   // degrees up that are kept
export const ROWS = (HIGH - LOW) / STEP;

/** How much every dot of a column looks like the edge of the sky. `c` holds 3 colours per dot from the top down, NaN outside the picture. */
export function edges(c, rows, out, k = 3) {
  let rough = 0, first = -1; const noise = 7;
  for (let j = 0; j < rows; j++) out[j] = -1;
  for (let j = 0; j < rows; j++) if (c[j * 3] === c[j * 3]) { first = j; break; }
  if (first < 0) return;
  const past = [];
  for (let j = first + k; j < rows - k; j++) {
    let d = 0, ok = true;
    for (let q = 0; q < 3; q++) { let a = 0, b = 0; for (let i = 1; i <= k; i++) { a += c[(j - i) * 3 + q]; b += c[(j + i - 1) * 3 + q]; } const e = (a - b) / k; if (e !== e) { ok = false; break; } d += e * e; }
    if (!ok) break;
    d = Math.sqrt(d); const old = past.length >= k + 1 ? past.shift() : 0; rough = Math.max(rough * 0.995, 0) + Math.max(0, old - noise) * 0.35; past.push(d);
    out[j] = d / (d + rough + noise * 2.2);
  }
}

export class Wall {
  constructor() { this.clear(); }
  clear() { this.sum = new Float32Array(COLS * ROWS); this.n = new Uint16Array(COLS * ROWS); this.seen = 0; }

  /** Adds a picture. img = { w, h, data (RGBA) }, view = { right, up, ahead } as the phone feels it (its own north), f = focal length in dots. */
  add(img, view, f) {
    const { w, h, data } = img, { right: r, up: u, ahead: a } = view, mid = azOf(a), half = Math.ceil((Math.atan(Math.hypot(w, h) / 2 / f) * DEG + 1) / STEP), c0 = Math.round(mid / STEP), col = new Float32Array(ROWS * 3), mark = new Float32Array(ROWS); let used = 0;
    for (let i = -half; i <= half; i++) {
      const az = (c0 + i) * STEP * RAD, sa = Math.sin(az), ca = Math.cos(az), x0 = sa * r[0] + ca * r[1], y0 = sa * u[0] + ca * u[1], z0 = sa * a[0] + ca * a[1]; let any = 0;
      for (let j = 0; j < ROWS; j++) {
        const el = (HIGH - (j + 0.5) * STEP) * RAD, ce = Math.cos(el), se = Math.sin(el), z = z0 * ce + se * a[2]; let o = -1;
        if (z > 0.2) { const x = w / 2 + (x0 * ce + se * r[2]) / z * f, y = h / 2 - (y0 * ce + se * u[2]) / z * f; if (x >= 0.5 && y >= 0.5 && x < w - 1.5 && y < h - 1.5) o = (Math.round(y) * w + Math.round(x)) * 4; }
        if (o < 0) { col[j * 3] = NaN; continue; } any++; col[j * 3] = data[o]; col[j * 3 + 1] = data[o + 1]; col[j * 3 + 2] = data[o + 2];
      }
      if (any < 24) continue; edges(col, ROWS, mark); const C = ((c0 + i) % COLS + COLS) % COLS; used++;
      for (let j = 0; j < ROWS; j++) if (mark[j] >= 0) { const o = C * ROWS + j; if (this.n[o] < 12) { this.n[o]++; this.sum[o] += (mark[j] - this.sum[o]) / this.n[o]; } else this.sum[o] += (mark[j] - this.sum[o]) / 12; }
    }
    this.seen++; return used;
  }

  /**
   * Slides the known line along the wall. `line` = degrees up for COLS directions. It looks `wide` degrees to both sides of
   * `about` and `tall` up and down. The compass (`about`) and the feeling for level count a little: `doubt` is how far off the
   * compass may well be. `lead` says how much better the best place is than any other: from about 1 on it can be trusted.
   */
  fit(line, { about = 0, wide = 180, tall = 3, up = 0, doubt = 30 } = {}) {
    const cols = []; for (let i = 0; i < COLS; i++) { let k = 0; for (let j = 0; j < ROWS; j += 8) k += this.n[i * ROWS + j] > 0; if (k > 3) cols.push(i); }
    if (cols.length < 60) return null;
    const A = Math.round(Math.min(180, wide) / STEP), B = Math.round(tall / STEP), M = 2 * B + 1, a0 = Math.round(about / STEP), b0 = Math.round(up / STEP), S = new Float32Array((2 * A + 1) * M), row = new Int16Array(COLS), far = Math.max(10, doubt / 2); for (let i = 0; i < COLS; i++) row[i] = Math.round((HIGH - line[i]) / STEP - 0.5) - b0;
    const { sum, n } = this, dots = cols.length;
    for (let s = -A; s <= A; s++) { const side = 0.01 * (s * STEP / far) ** 2; for (let b = -B; b <= B; b++) {
      let t = 0, m = 0; for (let c = 0; c < dots; c++) { const i = cols[c]; let k = i + a0 + s; k %= COLS; if (k < 0) k += COLS; const j = row[k] - b; if (j < 1 || j >= ROWS - 1) continue; const o = i * ROWS + j; if (!n[o]) continue; m++; const v = sum[o], x = 0.8 * sum[o - 1], y = 0.8 * sum[o + 1]; t += v > x ? (v > y ? v : y) : x > y ? x : y; }
      S[(s + A) * M + b + B] = m > dots * 0.45 ? t / m - side - 0.008 * (b * STEP) ** 2 : 0;
    } }
    let best = 0; for (let i = 1; i < S.length; i++) if (S[i] > S[best]) best = i;
    const bs = Math.floor(best / M) - A, bb = best % M - B; let next = 0, mean = 0, m2 = 0, m = 0;
    for (let s = -A; s <= A; s++) { if (Math.abs(s - bs) <= 2.5 / STEP) continue; let top = 0; for (let b = 0; b < M; b++) top = Math.max(top, S[(s + A) * M + b]); next = Math.max(next, top); mean += top; m2 += top * top; m++; }
    mean /= m || 1; const dev = Math.sqrt(Math.max(1e-9, m2 / (m || 1) - mean * mean)), v = S[best];
    // between the dots: a parabola through the neighbours
    const at = (s, b) => (Math.abs(s) <= A && Math.abs(b) <= B ? S[(s + A) * M + b + B] : 0), peak = (l, c, r) => { const q = l - 2 * c + r; return q < 0 ? clamp((l - r) / (2 * q), -0.5, 0.5) : 0; };
    return { az: (a0 + bs + peak(at(bs - 1, bb), v, at(bs + 1, bb))) * STEP, up: (b0 + bb + peak(at(bs, bb - 1), v, at(bs, bb + 1))) * STEP, score: v, gap: v - next, lead: (v - next) / dev, cols: dots };
  }
}

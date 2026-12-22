// How wide the camera sees, and how late its picture is. Phones don't say, and lines drawn on the picture only stay on the walls
// when both are right. (The measuring itself doesn't need them: it only uses the exact middle of the picture.)
//
// After a tap there is a corner in the middle. The same spot is looked up in the pictures from just before and just after,
// while the phone was turning towards it or away from it. How far the spot moved in the picture, together with how far the phone
// turned, gives the angle. A late picture shows the spot too far out on the way in and too near on the way out, so the pictures
// from before and after together tell the two apart.
import { RAD, axes, between, clamp, slerp } from './math.js';

const WIDE = 180, N = 8, GAP = 1.6, LATE = 0.06, SPAN = 0.03; // the small picture, the patch that is compared, and seconds
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** How the phone was held at a moment in the last second. */
function held(feel, t) { const p = feel.past; let i = p.length - 1; if (i < 1 || t < p[0].t || t > p[i].t + 0.05) return null; while (i > 1 && p[i - 1].t > t) i--; const a = p[i - 1], b = p[i]; return slerp(a.q, b.q, clamp((t - a.t) / (b.t - a.t || 1), 0, 1)); }

export class Lens {
  constructor(fov, late) { this.first = this.fov = fov || 69; this.late = late ?? LATE; this.sure = false; this.frames = []; this.todo = []; this.pairs = []; this.tap = null; this.taps = 0; this.last = 0; }

  /** A small grey copy of the picture, with how the phone was held when it was taken. */
  keep(video, feel, now) {
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw) return null; const t = now - LATE, q = held(feel, t), was = held(feel, t - SPAN), will = held(feel, t + SPAN); if (!q || !was || !will) return null;
    const k = WIDE / Math.min(vw, vh), w = Math.round(vw * k), h = Math.round(vh * k); this.c ??= document.createElement('canvas'); if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; this.x = this.c.getContext('2d', { willReadFrequently: true }); this.frames = []; this.todo = []; this.pairs = []; this.tap = null; }
    this.x.drawImage(video, 0, 0, w, h); const d = this.x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 151 + d[i * 4 + 2] * 28) >> 8;
    const f = { g, w, h, q, was, will, now }; this.frames.push(f); if (this.frames.length > 36) this.frames.shift(); return f;
  }

  /** A corner was tapped: it is in the middle of the picture from that moment. */
  start(aim) {
    this.tap = null; this.todo = []; let f = null; for (const o of this.frames) if (!f || between(o.q, aim.q) < between(f.q, aim.q)) f = o; if (!f || between(f.q, aim.q) > 0.7 * RAD) return;
    const at = []; for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) at.push([i * GAP, j * GAP]); const v = this.look(f, at.map(([x, y]) => [x, y]), 0, 0); if (!v || v.dev < 5) return;
    this.tap = { f, at, v: v.v, n: ++this.taps, until: f.now + 3.2 }; this.todo = this.frames.filter((o) => o !== f);
  }

  /** Call for every picture. `where` gives the camera's place in the room for a way of holding it. Returns true when it knows better. */
  step(video, feel, where) {
    if ((screen.orientation?.angle ?? window.orientation ?? 0) % 360) return false; // held sideways, the picture is turned
    const now = performance.now() / 1000; if (now - this.last > 0.04 && feel.past.length > 2) { this.last = now; const f = this.keep(video, feel, now); if (f && this.tap && now < this.tap.until) this.todo.push(f); }
    let better = false; for (let i = 0; i < 2 && this.todo.length; i++) better = this.match(this.todo.pop(), where) || better; return better && this.fit();
  }

  /** The brightness at a list of spots, seen from the middle (y up), moved by (sx, sy) and evened out so it can be compared. */
  look(f, spots, sx, sy) {
    const { g, w, h } = f, n = spots.length, v = this.buf?.length === n ? this.buf : (this.buf = new Float32Array(n)); let sum = 0;
    for (let k = 0; k < n; k++) { const x = w / 2 - 0.5 + spots[k][0] + sx, y = h / 2 - 0.5 - spots[k][1] - sy, i = Math.floor(x), j = Math.floor(y); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return null; const a = x - i, b = y - j, o = j * w + i; sum += v[k] = (g[o] * (1 - a) + g[o + 1] * a) * (1 - b) + (g[o + w] * (1 - a) + g[o + w + 1] * a) * b; }
    const mean = sum / n; let e = 0; for (let k = 0; k < n; k++) { v[k] -= mean; e += v[k] * v[k]; } const r = Math.sqrt(e) || 1, out = new Float32Array(n); for (let k = 0; k < n; k++) out[k] = v[k] / r; return { v: out, dev: r / Math.sqrt(n) };
  }

  /** Finds the tapped spot in another picture. */
  match(f, where) {
    const T = this.tap; if (!T || f.w !== T.f.w) return false; const L = Math.max(f.w, f.h) / 2, F = L / Math.tan(this.fov * RAD / 2);
    const pose = (q) => { const [X, Y, Z] = axes(q), D = Z.map((v) => -v); return { X, Y, D, C: where({ az: Math.atan2(D[1], D[0]), el: Math.asin(clamp(D[2], -1, 1)) }) }; }, A = pose(T.f.q), far = clamp(A.C[2] / Math.max(0.1, -A.D[2]), 0.5, 12);
    const spot = (x, y) => A.D.map((v, i) => A.C[i] + far * (v + A.X[i] * x / F + A.Y[i] * y / F)), see = (p, B) => { const v = p.map((o, i) => o - B.C[i]), z = dot(v, B.D); return z > 0.05 ? [dot(v, B.X) / z, dot(v, B.Y) / z] : null; };
    const mid = spot(0, 0), B = pose(f.q), c = see(mid, B), c0 = see(mid, pose(f.was)), c1 = see(mid, pose(f.will)); if (!c || !c0 || !c1) return false;
    const want = Math.hypot(...c); if (want < 0.075 || want > 0.42) return false; const u = [c[0] / want, c[1] / want], rate = ((c1[0] - c0[0]) * u[0] + (c1[1] - c0[1]) * u[1]) / (2 * SPAN); if (Math.abs(rate) > 1.1) return false;
    const spots = T.at.map(([x, y]) => { const s = see(spot(x, y), B); return s && [s[0] * F, s[1] * F]; }); if (spots.some((s) => !s)) return false;
    const wide = Math.ceil(F * (want * 0.26 + Math.abs(rate) * 0.06)), score = (a, b) => { const v = this.look(f, spots, u[0] * a - u[1] * b, u[1] * a + u[0] * b); if (!v || v.dev < 3) return -1; let s = 0; for (let k = 0; k < v.v.length; k++) s += v.v[k] * T.v[k]; return s; };
    let best = [-1, 0, 0]; for (let a = -wide; a <= wide; a += 2) for (let b = -4; b <= 4; b += 2) { const s = score(a, b); if (s > best[0]) best = [s, a, b]; } if (best[0] < 0.6) return false;
    for (const d of [1, 0.5]) { const [, a0, b0] = best; for (const a of [-d, 0, d]) for (const b of [-d, 0, d]) if (a || b) { const s = score(a0 + a, b0 + b); if (s > best[0]) best = [s, a0 + a, b0 + b]; } }
    // it has to be the one clear match: a plain wall or a long straight edge looks the same a little further along
    if (best[0] < 0.8 || Math.abs(best[1]) > wide - 1 || Math.max(score(best[1] - 5, best[2]), score(best[1] + 5, best[2])) > best[0] - 0.05) return false;
    this.pairs.push({ want, rate, got: (F * want + best[1]) / L, n: T.n }); if (this.pairs.length > 200) this.pairs.shift(); return true;
  }

  /** got = f * (want - late * rate), for all of them at once. Odd ones count less and less. */
  fit() {
    const P = this.pairs, f0 = 1 / Math.tan(this.first * RAD / 2); let f = f0, b = 0, s = 0; if (P.length < 6) return false;
    for (let round = 0; round < 8; round++) { let aa = 1 / (f0 * 0.09) ** 2, ab = 0, bb = 1 / (f0 * 0.035) ** 2, ay = f0 * aa, by = 0; for (const p of P) { const e = (p.got - f * p.want + b * p.rate) / 0.012, w = 1 / (1 + e * e) / 0.012 ** 2 / 3; aa += w * p.want ** 2; ab -= w * p.want * p.rate; bb += w * p.rate ** 2; ay += w * p.want * p.got; by -= w * p.rate * p.got; } const D = aa * bb - ab * ab; f = (ay * bb - by * ab) / D; b = (by * aa - ay * ab) / D; s = Math.sqrt(bb / D) / f; }
    if (s > 0.03) return false; this.fov = clamp(2 * Math.atan(1 / f) / RAD, 45, 95); this.late = clamp(LATE + b / f, 0, 0.2); this.sure = s < 0.02 && new Set(P.map((p) => p.n)).size > 2; return true;
  }
}

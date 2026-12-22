// Turns a handful of taps into a room.
//
// Every tap gives one direction: from the phone, wherever it was, to a corner. Two things make that harder than it sounds.
// The phone is held in front of you, so when you turn around it swings along a circle, and it goes down a little when you
// look down. And hands, sensors and people are never exact. So instead of drawing straight lines once, this looks for the
// room, the phone's positions and the way you hold it that together fit everything known best: the directions, how the phone
// moved between two taps, how high you hold it, that most rooms have square corners, and any wall you measured yourself.
import { RAD, clamp, cross, dist, wrap } from './math.js';

/** What is assumed before the first tap: [value, how sure (one standard deviation)]. */
export const KNOWN = {
  reach: [0.41, 0.07],            // metres from the middle of your body to the phone
  dip: [0.17, 0.10],              // metres the phone goes down (and in) with the angle you look down
  tilt: [0, 0.32 * RAD],          // how crooked the camera or the sensor is
  drift: [0, 0.008 * RAD],        // how fast the phone loses its sense of direction, per second
  aimUp: 0.38 * RAD, aimSide: 0.45 * RAD,
  sway: [0.055, 0.055, 0.022],    // how far you wander while you turn on the spot
  square: 0.008, typed: 0.002,
};
const LEVEL = -30 * RAD;

/** Solves (A + mu·diag) x = b for a symmetric matrix. */
function cholesky(A, b, n, mu) {
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i * n + j]; if (i === j) s += mu * (A[i * n + i] + 1e-9);
    for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
    if (i === j) { if (s <= 0) return null; L[i * n + i] = Math.sqrt(s); } else L[i * n + j] = s / L[j * n + j];
  }
  const back = (v) => { const y = Float64Array.from(v); for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) y[i] -= L[i * n + k] * y[k]; y[i] /= L[i * n + i]; } for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) y[i] -= L[k * n + i] * y[k]; y[i] /= L[i * n + i]; } return y; };
  return { x: back(b), back };
}

/** The phone's position for a direction, given how it is held. */
export const stand = (g, az, el) => { const r = g.reach + g.dip * (Math.cos(el) - Math.cos(g.level)); return [r * Math.cos(az), r * Math.sin(az), g.height + g.dip * (Math.sin(el) - Math.sin(g.level))]; };

/**
 * taps:    [{ c, top, az, el, t, move }]  c is the corner's number, top is true for the ceiling, t in seconds,
 *          move is how the phone moved since the tap before: [x, y, z, sureness across, sureness up] or null
 * corners: how many corners the room has
 * height:  [metres above the floor, how sure, the angle it was held at]
 * square:  true (all), false (none) or 'auto' (the walls that nearly are)
 * lengths: { wall number: metres } for walls that were measured with a tape
 */
export function solve({ taps, corners: n, height, ceiling = null, square = 'auto', lengths = {} }) {
  const K = KNOWN, m = taps.length, level = height[2] ?? LEVEL, t0 = taps[0]?.t ?? 0, tops = taps.some((t) => t.top);
  // ---------- a first guess, straight from the directions ----------
  const g0 = { reach: K.reach[0], dip: K.dip[0], height: height[0], level };
  let roof = ceiling?.[0] ?? 2.5; const at = Array.from({ length: n }, () => null), far = (h, el) => h / Math.tan(clamp(Math.abs(el), 2.5 * RAD, 89 * RAD));
  for (const t of taps) if (!t.top && !at[t.c]) { const p = stand(g0, t.az, t.el), d = far(p[2], t.el); at[t.c] = [p[0] + d * Math.cos(t.az), p[1] + d * Math.sin(t.az)]; }
  if (!ceiling) { const both = taps.filter((t) => t.top && at[t.c]).map((t) => { const p = stand(g0, t.az, t.el); return p[2] + dist(at[t.c], p) * Math.tan(t.el); }); if (both.length) roof = both.reduce((a, b) => a + b) / both.length; }
  for (const t of taps) if (t.top && !at[t.c]) { const p = stand(g0, t.az, t.el), d = far(Math.max(0.3, roof - p[2]), t.el); at[t.c] = [p[0] + d * Math.cos(t.az), p[1] + d * Math.sin(t.az)]; }
  // a corner nobody pointed at: the missing one of a rectangle
  for (let i = 0; i < n; i++) if (!at[i]) { const a = at[(i + n - 1) % n], b = at[(i + 1) % n], o = at[(i + 2) % n]; if (a && b && o) at[i] = [a[0] + b[0] - o[0], a[1] + b[1] - o[1]]; }
  if (at.some((p) => !p)) return null;

  // ---------- the unknowns, in one long row ----------
  const P = 7, D = P + 2 * n, N = D + 3 * m, x = new Float64Array(N);
  x[0] = K.reach[0]; x[1] = K.dip[0]; x[2] = height[0]; x[3] = 0; x[4] = 0; x[5] = roof;
  at.forEach((p, i) => { x[P + 2 * i] = p[0]; x[P + 2 * i + 1] = p[1]; });
  const wall = (v, i) => { const j = (i + 1) % n; return [v[P + 2 * j] - v[P + 2 * i], v[P + 2 * j + 1] - v[P + 2 * i + 1]]; };
  const spot = (v, k) => { const t = taps[k], r = v[0] + v[1] * (Math.cos(t.el) - Math.cos(level)); return [r * Math.cos(t.az) + v[D + 3 * k], r * Math.sin(t.az) + v[D + 3 * k + 1], v[2] + v[1] * (Math.sin(t.el) - Math.sin(level)) + v[D + 3 * k + 2]]; };

  // Which way is "straight" in this room, and which walls follow it. Longer walls say more.
  let facing = [];
  const findSquare = (v, limit) => {
    let c = 0, s = 0; for (let i = 0; i < n; i++) { const w = wall(v, i), l = Math.hypot(...w), a = 4 * Math.atan2(w[1], w[0]); c += l * Math.cos(a); s += l * Math.sin(a); }
    v[6] = Math.atan2(s, c) / 4;
    facing = Array.from({ length: n }, (_, i) => { const w = wall(v, i), a = Math.atan2(w[1], w[0]) - v[6], q = Math.round(a / (Math.PI / 2)); return Math.abs(wrap(a - q * Math.PI / 2)) < limit ? q : null; });
  };

  const residuals = (v, withSquare) => {
    const r = [(v[0] - K.reach[0]) / K.reach[1], (v[1] - K.dip[0]) / K.dip[1], (v[2] - height[0]) / height[1], v[3] / K.tilt[1], v[4] / K.drift[1], ceiling ? (v[5] - ceiling[0]) / ceiling[1] : tops ? (v[5] - 2.55) / 0.5 : v[5] - roof];
    let was = null;
    for (let k = 0; k < m; k++) {
      const t = taps[k], c = spot(v, k), dx = v[P + 2 * t.c] - c[0], dy = v[P + 2 * t.c + 1] - c[1], dz = (t.top ? v[5] : 0) - c[2], h = Math.hypot(dx, dy);
      r.push(wrap(t.az + v[4] * (t.t - t0) - Math.atan2(dy, dx)) * Math.cos(t.el) / K.aimSide, (t.el + v[3] - Math.atan2(dz, h)) / K.aimUp);
      r.push(v[D + 3 * k] / K.sway[0], v[D + 3 * k + 1] / K.sway[1], v[D + 3 * k + 2] / K.sway[2]);
      if (was && t.move) r.push((c[0] - was[0] - t.move[0]) / t.move[3], (c[1] - was[1] - t.move[1]) / t.move[3], (c[2] - was[2] - t.move[2]) / t.move[4]);
      was = c;
    }
    r.push(withSquare ? 0 : v[6] * 1e-3);
    if (withSquare) for (let i = 0; i < n; i++) if (facing[i] != null) { const w = wall(v, i), a = v[6] + facing[i] * Math.PI / 2; r.push((-Math.sin(a) * w[0] + Math.cos(a) * w[1]) / K.square); }
    for (const [i, l] of Object.entries(lengths)) if (+i < n) r.push((Math.hypot(...wall(v, +i)) - l) / K.typed);
    return r;
  };

  let last = null;
  const fit = (withSquare) => {
    let r = residuals(x, withSquare), cost = r.reduce((s, a) => s + a * a, 0), mu = 1e-3;
    for (let round = 0; round < 40; round++) {
      const M = r.length, J = new Float64Array(M * N);
      for (let j = 0; j < N; j++) { const o = x[j], e = 1e-6; x[j] = o + e; const q = residuals(x, withSquare); x[j] = o; for (let i = 0; i < M; i++) J[i * N + j] = (q[i] - r[i]) / e; }
      const A = new Float64Array(N * N), b = new Float64Array(N);
      for (let i = 0; i < M; i++) for (let a = 0; a < N; a++) { const ja = J[i * N + a]; if (!ja) continue; b[a] -= ja * r[i]; for (let c = 0; c <= a; c++) A[a * N + c] += ja * J[i * N + c]; }
      for (let a = 0; a < N; a++) for (let c = 0; c < a; c++) A[c * N + a] = A[a * N + c];
      last = { A };
      let better = false;
      for (let tries = 0; tries < 8 && !better; tries++) {
        const s = cholesky(A, b, N, mu); if (!s) { mu *= 10; continue; }
        const y = x.map((v, i) => v + s.x[i]), q = residuals(y, withSquare), c = q.reduce((p, a) => p + a * a, 0);
        if (c < cost) { const gain = cost - c; x.set(y); r = q; cost = c; mu = Math.max(mu / 6, 1e-9); better = true; if (gain < 1e-7 * (1 + cost)) return cost; } else mu *= 8;
      }
      if (!better) break;
    }
    return cost;
  };

  fit(false);
  if (square) { findSquare(x, square === true ? Math.PI : 11 * RAD); if (facing.some((f) => f != null)) fit(true); }
  let pts = at.map((_, i) => [x[P + 2 * i], x[P + 2 * i + 1]]);
  if (square) pts = straight(pts, x[6], facing);
  // how far off each wall could be, from how much room the measurements leave
  const inv = cholesky(last.A, new Float64Array(N), N, 0), off = pts.map((_, i) => {
    if (!inv) return NaN; const w = wall(x, i), l = Math.hypot(...w) || 1, g = new Float64Array(N), j = (i + 1) % n;
    g[P + 2 * i] = -w[0] / l; g[P + 2 * i + 1] = -w[1] / l; g[P + 2 * j] = w[0] / l; g[P + 2 * j + 1] = w[1] / l;
    return Math.sqrt(Math.max(0, inv.back(g).reduce((s, v, k) => s + v * g[k], 0)));
  });
  return { pts, off, square: facing.map((f) => f != null), roof: tops || ceiling ? x[5] : null, grip: { reach: x[0], dip: x[1], height: x[2], level, tilt: x[3], drift: x[4], t0 }, last: m ? [x[D + 3 * m - 3], x[D + 3 * m - 2], x[D + 3 * m - 1]] : [0, 0, 0] };
}

/** Makes walls that follow the room's direction follow it exactly. */
function straight(pts, a, facing) {
  const n = pts.length, c = Math.cos(a), s = Math.sin(a), q = pts.map(([x, y]) => [x * c + y * s, y * c - x * s]);
  for (const [axis, even] of [[1, 0], [0, 1]]) { // walls along the first direction share one y, the others share one x
    const seen = new Set(); for (let i = 0; i < n; i++) { if (seen.has(i)) continue; const g = [i], ok = (w) => facing[w] != null && Math.abs(facing[w]) % 2 === even; for (let k = i, t = 0; t < n && ok(k); t++) { k = (k + 1) % n; if (g.includes(k)) break; g.push(k); } for (let k = i, t = 0; t < n && ok((k + n - 1) % n); t++) { k = (k + n - 1) % n; if (g.includes(k)) break; g.push(k); } const m = g.reduce((v, k) => v + q[k][axis], 0) / g.length; for (const k of g) { q[k][axis] = m; seen.add(k); } }
  }
  return q.map(([x, y]) => [x * c - y * s, x * s + y * c]);
}

/** The spot on the floor (or ceiling) that a direction points at, before anything is solved. For the line that follows your aim. */
export function quick(g, az, el, roof = null, extra = [0, 0, 0]) {
  const e = el + (g.tilt ?? 0), p = stand(g, az, el), h = roof == null ? p[2] + extra[2] : roof - p[2] - extra[2], down = roof == null ? -e : e;
  if (down < 3 * RAD) return null;
  const d = h / Math.tan(down); return [p[0] + extra[0] + d * Math.cos(az), p[1] + extra[1] + d * Math.sin(az)];
}
/** Solves a finished room. Corners tapped the other way around are renumbered, so the result always goes counter-clockwise. */
export function finish(input) {
  const r = solve(input); if (!r) return null; if (r.pts.reduce((s, p, i) => s + cross(p, r.pts[(i + 1) % r.pts.length]), 0) >= 0) return { ...r, input };
  const n = input.corners, turned = { ...input, taps: input.taps.map((t) => ({ ...t, c: (n - t.c) % n })) }; return { ...solve(turned), input: turned };
}

/**
 * Finds out where someone stands in a room that is already known, from two or more of its corners.
 * taps: [{ p: [x, y] of the corner, az, el }]. Returns where the middle of the body is, how far the phone's own sense of direction is turned, and the height.
 */
export function locate(taps, height = [1.4, 0.14]) {
  const g = { reach: KNOWN.reach[0], dip: KNOWN.dip[0], level: LEVEL, tilt: 0 }; let best = null;
  const cost = ([ax, ay, turn, h]) => { const r = [(h - height[0]) / height[1]]; for (const t of taps) { const s = stand({ ...g, height: h }, t.az + turn, t.el), dx = t.p[0] - ax - s[0], dy = t.p[1] - ay - s[1]; r.push(wrap(Math.atan2(dy, dx) - t.az - turn) * Math.cos(t.el) / 0.02, (Math.atan2(-s[2], Math.hypot(dx, dy)) - t.el) / 0.015); } return r; };
  for (let start = 0; start < 8; start++) {
    const t = taps[0], turn = start * Math.PI / 4, d = height[0] / Math.tan(clamp(-t.el, 0.05, 1.5)) + g.reach; let x = [t.p[0] - d * Math.cos(t.az + turn), t.p[1] - d * Math.sin(t.az + turn), turn, height[0]], r = cost(x), c = r.reduce((s, v) => s + v * v, 0), mu = 0.01;
    for (let k = 0; k < 60; k++) {
      const J = x.map((v, i) => { const y = [...x]; y[i] += 1e-6; const q = cost(y); return q.map((w, j) => (w - r[j]) / 1e-6); }), A = new Float64Array(16), b = new Float64Array(4); for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) A[i * 4 + j] = J[i].reduce((s, v, n) => s + v * J[j][n], 0); b[i] = -J[i].reduce((s, v, n) => s + v * r[n], 0); }
      const s = cholesky(A, b, 4, mu); if (!s) { mu *= 10; continue; } const y = x.map((v, i) => v + s.x[i]), q = cost(y), e = q.reduce((p, v) => p + v * v, 0); if (e < c) { const small = c - e < 1e-9; x = y; r = q; c = e; mu = Math.max(mu / 5, 1e-9); if (small) break; } else { mu *= 6; if (mu > 1e9) break; }
    }
    if (!best || c < best.c) best = { c, x };
  }
  const [ax, ay, turn, h] = best.x; return { at: [ax, ay], turn: wrap(turn), grip: { ...g, height: h }, off: Math.sqrt(best.c / taps.length) };
}

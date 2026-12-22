// A pretend person with a pretend phone: real-looking movement, and sensors with the faults real ones have.
// The tests use it to measure rooms whose true size is known.
import { RAD, clamp, wrap } from '../js/math.js';
import { stand } from '../js/solve.js';
let seed = 3; export const reseed = (s) => { seed = s; }; export const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, nor = (s = 1) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()) * s, uni = (a, b) => a + (b - a) * rnd();
const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])), T = (A) => [0, 1, 2].map((i) => A.map((r) => r[i])), app = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const small = ([x, y, z]) => [[1, -z, y], [z, 1, -x], [-y, x, 1]];
/** Rotation (phone to room) for a camera direction and a roll. Columns are the phone's right, top and out-of-screen axes. */
export function hold(az, el, roll = 0) {
  const f = [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)], r0 = [Math.sin(az), -Math.cos(az), 0], u0 = [r0[1] * f[2] - r0[2] * f[1], r0[2] * f[0] - r0[0] * f[2], r0[0] * f[1] - r0[1] * f[0]], c = Math.cos(roll), s = Math.sin(roll);
  const r = r0.map((v, i) => v * c + u0[i] * s), u = u0.map((v, i) => v * c - r0[i] * s); return [0, 1, 2].map((i) => [r[i], u[i], -f[i]]);
}
export function angles(R) { // back to the three numbers a browser gives
  let b = Math.asin(clamp(R[2][1], -1, 1)), a, g; a = Math.atan2(-R[0][1], R[1][1]); g = Math.atan2(-R[2][0], R[2][2]);
  if (Math.cos(b) < 1e-6) { g = 0; a = Math.atan2(R[1][0], R[0][0]); }
  // the browser's gamma stays within 90 degrees, and beta makes up for it
  if (Math.abs(g) > Math.PI / 2) { g -= Math.PI * Math.sign(g); b = Math.PI * Math.sign(b || 1) - b; a += Math.PI; }
  return [((a / RAD) % 360 + 360) % 360, b / RAD, g / RAD];
}
const jerk = (x) => { x = clamp(x, 0, 1); return x * x * x * (10 - 15 * x + 6 * x * x); };
export class Body {
  constructor(o = {}) {
    this.dt = 1 / 60; this.t = 10; this.ios = o.ios ?? true; this.bias = [nor(.03), nor(.03), nor(.03)]; this.scale = 1 + nor(.003); this.e = [this.bias[1] / 9.81 * 0, 0, 0]; this.err = [0, 0, 0]; this.drift = nor(.008) * RAD; this.ph = [uni(0, 6), uni(0, 6), uni(0, 6), uni(0, 6), uni(0, 6), uni(0, 6)];
    this.pose = { p: [0, 0, .01], az: uni(-3, 3), el: -89 * RAD, roll: 0 }; this.log = []; this.shake = 1; this.hist = []; this.lying = true;
  }
  true(pose, t) { // small movements of a living hand on top
    const s = this.shake * (this.lying ? 0 : 1), w = this.ph; return { p: [pose.p[0] + s * (.004 * Math.sin(1.9 * t + w[0]) + .00012 * Math.sin(57 * t + w[1])), pose.p[1] + s * (.004 * Math.sin(1.6 * t + w[2]) + .00012 * Math.sin(53 * t + w[3])), pose.p[2] + s * (.0025 * Math.sin(2.3 * t + w[4]) + .00012 * Math.sin(61 * t + w[5]))], az: pose.az + s * RAD * (.16 * Math.sin(2.7 * t + w[1]) + .05 * Math.sin(41 * t + w[2])), el: pose.el + s * RAD * (.14 * Math.sin(2.2 * t + w[3]) + .05 * Math.sin(47 * t + w[4])), roll: pose.roll + s * RAD * .3 * Math.sin(1.7 * t + w[5]) };
  }
  /** Moves to a new pose in `d` seconds; calls out(event) for every pair of readings. `along(az, el, share)` can give the way there. */
  go(to, d, out, bump = 0) {
    const a = this.pose, n = Math.max(1, Math.round(d / this.dt)), t0 = this.t, freq = uni(1.6, 2.2), ph = uni(0, 6), full = { p: to.p ?? a.p, az: to.az ?? a.az, el: to.el ?? a.el, roll: to.roll ?? a.roll }, way = to.along, skew = way && way(a.az, a.el, 0).map((v, i) => a.p[i] - v); if (way) full.p = way(full.az, full.el, 1);
    const at = (t) => { const x = d ? (t - t0) / d : 1, j = jerk(x), env = Math.sin(Math.PI * clamp(x, 0, 1)) ** 2, mid = way ? way(a.az + (full.az - a.az) * j, a.el + (full.el - a.el) * j, j).map((v, i) => v + skew[i] * (1 - j)) : a.p.map((v, i) => v + (full.p[i] - v) * j); return this.true({ p: mid.map((v, i) => v + env * bump * (i === 2 ? .010 : .006) * Math.sin(2 * Math.PI * freq * (i === 2 ? 1 : .5) * (t - t0) + ph + i)), az: a.az + (full.az - a.az) * j, el: a.el + (full.el - a.el) * j, roll: a.roll + (full.roll - a.roll) * j }, t); };
    if (full.p[2] > .05 || a.p[2] > .05) this.lying = false; if (full.p[2] <= .05 && d === 0) this.lying = true;
    for (let i = 1; i <= n; i++) {
      const t = t0 + i * this.dt, h = .004, A = at(t - h), B = at(t), C = at(t + h), acc = B.p.map((v, k) => (A.p[k] - 2 * v + C.p[k]) / (h * h)), R = hold(B.az, B.el, B.roll);
      // accelerometer in the phone's own axes, with its faults
      const f = app(T(R), [acc[0], acc[1], acc[2] + 9.81]).map((v, k) => v * this.scale + this.bias[k] + nor(.008));
      // the phone's own idea of level follows what it feels, slowly
      const w = app(R, f), want = [w[1] / 9.81, -w[0] / 9.81]; this.err[0] += (want[0] - this.err[0]) * this.dt / 8 + nor(.00004); this.err[1] += (want[1] - this.err[1]) * this.dt / 8 + nor(.00004); this.err[2] += this.drift * this.dt;
      const Re = mul(small(this.err), R), gb = app(T(Re), [0, 0, 9.81]), u = f.map((v, k) => v - gb[k]), s = this.ios ? -1 : 1, [al, be, ga] = angles(Re);
      this.now = { t, pose: B };
      out({ t, o: { alpha: al, beta: be, gamma: ga }, m: { acceleration: { x: s * u[0], y: s * u[1], z: s * u[2] }, accelerationIncludingGravity: { x: s * f[0], y: s * f[1], z: s * f[2] } } });
    }
    this.pose = full; this.t = t0 + n * this.dt;
  }
}

/** Someone standing in a room, holding the phone the way people do: it swings around them, and dips when they look down. */
export class Person {
  constructor(room, o = {}) {
    this.room = room; this.o = o; this.b = new Body({ ios: o.ios ?? true }); const L = Math.max(0.2, nor(0.05) + 0.35); this.grip = { reach: nor(0.03) + 0.11 + L * Math.cos(30 * RAD), dip: uni(0, 1) * L, height: o.height ?? uni(1.25, 1.55), level: -30 * RAD };
    this.lens = (o.crooked ?? nor(0.3)) * RAD; this.at = [...room.stand0]; this.base = [...room.stand0]; this.bz = 0; const a = this.toward(room.pts[0]); this.b.pose.az = a + uni(-0.3, 0.3); this.b.pose.p = [this.at[0] + 0.5 * Math.cos(a), this.at[1] + 0.5 * Math.sin(a), 0.01];
  }
  toward(c) { return Math.atan2(c[1] - this.at[1], c[0] - this.at[0]); }
  spot(az, el) { const s = stand(this.grip, az, el); return [this.at[0] + s[0], this.at[1] + s[1], s[2] + this.bz]; }
  lie(out, d = 1.2) { this.b.go({}, d, out); }
  lift(out) { const a = this.toward(this.room.pts[0]); this.b.go({ p: this.spot(a, -30 * RAD), az: a, el: -30 * RAD }, uni(1.1, 2), out, 1); this.b.go({}, uni(1, 1.5), out); }
  /** Turns to a point in the room and aims at it, about as well as a person can. */
  aim(c, out, wait = uni(0.7, 1.4)) {
    const from = [...this.at], z0 = this.bz; this.at = this.at.map((v, i) => this.base[i] + (v - this.base[i]) * 0.7 + nor(0.05)); this.bz = nor(0.02); let az = this.toward(c), el = -0.4, p;
    for (let k = 0; k < 30; k++) { p = this.spot(az, el); az = Math.atan2(c[1] - p[1], c[0] - p[0]); el = Math.atan2((c[2] ?? 0) - p[2], Math.hypot(c[0] - p[0], c[1] - p[1])); }
    const to = this.b.pose.az + wrap(az - this.b.pose.az), way = Math.abs(to - this.b.pose.az) + Math.abs(el - this.b.pose.el);
    // the phone swings around the body on the way, while the feet and knees shift a little
    const along = (a, e, k) => { const s = stand(this.grip, a, e - this.lens); return [from[0] + (this.at[0] - from[0]) * k + s[0], from[1] + (this.at[1] - from[1]) * k + s[1], s[2] + z0 + (this.bz - z0) * k]; };
    this.b.go({ along, az: to + nor(0.18) * RAD, el: el + this.lens + nor(0.18) * RAD, roll: nor(2) * RAD }, 0.8 + way * uni(0.5, 0.9), out, 1); this.b.go({}, wait, out);
  }
}

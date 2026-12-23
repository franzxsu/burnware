// Which way the phone is pointing.
//
// An iPhone gives two things: a smooth attitude whose "north" is wherever the phone happened to face at the start, and a
// compass that knows north but is slow and noisy, and that turns itself around once the camera looks more than 45° up.
// So the attitude does all the moving, and the compass only answers one question: how far is that made-up north off?
import { DEG, RAD, clamp, wrap } from './geo.js';

/** Attitude from the three angles a browser reports (degrees), as w, x, y, z. */
export function quat(a, b, g) {
  const z = a * RAD / 2, x = b * RAD / 2, y = g * RAD / 2, cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  return [cx * cy * cz - sx * sy * sz, sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz + sx * sy * cz];
}
export const mul = (p, q) => [p[0] * q[0] - p[1] * q[1] - p[2] * q[2] - p[3] * q[3], p[0] * q[1] + p[1] * q[0] + p[2] * q[3] - p[3] * q[2], p[0] * q[2] - p[1] * q[3] + p[2] * q[0] + p[3] * q[1], p[0] * q[3] + p[1] * q[2] - p[2] * q[1] + p[3] * q[0]];
const spin = (deg) => [Math.cos(deg * RAD / 2), 0, 0, Math.sin(deg * RAD / 2)]; // a turn around straight up
/** How far an attitude is turned around straight up, once its tilt is taken away. This is what the iPhone's compass measures. */
export const twist = (q) => 2 * Math.atan2(q[3], q[0]) * DEG;
export function slerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
  if (d < 0) { d = -d; s = -1; }
  let k0 = 1 - t, k1 = t * s;
  if (d < 0.9995) { const o = Math.acos(d), so = Math.sin(o); k0 = Math.sin((1 - t) * o) / so; k1 = Math.sin(t * o) / so * s; }
  const q = a.map((v, i) => v * k0 + b[i] * k1), n = Math.hypot(...q);
  return q.map((v) => v / n);
}
const between = (a, b) => 2 * Math.acos(clamp(Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]), 0, 1)) * DEG;
/** The phone's own three axes (right edge, top edge, out of the screen) as east, north, up. */
export function axes([w, x, y, z]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ];
}

export class Look {
  constructor() {
    this.trimUp = 0;      // the person's own correction, up and down (degrees)
    this.decl = 0;        // compass to true north
    this.reset();
  }
  reset() {
    this.q = null;        // latest attitude
    this.past = [];       // the last moments, so the labels can wait for the slower camera picture
    this.shown = null;
    this.off = null;      // the made-up north, in degrees
    this.heard = null;    // the same as the compass alone would have it, whatever was lined up
    this.bias = 0;        // how wrong the compass was when the person lined things up
    this.sure = false;    // north was read in a pose where the compass can be trusted
    this.based = false;   // the made-up north came from the compass, and isn't only a guess or the person's own correction
    this.acc = null;      // what the phone says about its compass (degrees, -1 = no idea)
    this.kind = null;     // 'iphone' or 'absolute'
    this.held = false;    // lined up, and the phone hasn't lost its place since
    this.lost = false;    // it was lined up, but then the app was away for a while
    this.speed = 0; this.t = 0; this.t0 = 0; this.far = 0; this.good = 0;
  }

  /** After a pause the phone starts from a new made-up north. */
  restart() { this.t = 0; }

  /** One reading from the phone. `t` is in milliseconds. */
  feed(e, t) {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    const iphone = typeof e.webkitCompassHeading === 'number';
    if (!iphone && !e.absolute) return; // a turn from an unknown start is no use on its own
    if (this.kind === 'absolute' && iphone) this.reset();
    this.kind = iphone ? 'iphone' : 'absolute';
    const q = quat(e.alpha, e.beta, e.gamma), dt = clamp((t - this.t) / 1000, 0.001, 1);
    if (!this.t || t - this.t > 3000) { this.t0 = t; this.speed = 0; this.q = null; this.past = []; this.shown = null; this.lost ||= this.held; this.held = false; if (iphone) { this.off = null; this.heard = null; this.sure = false; this.based = false; this.good = 0; } }
    if (this.q) this.speed += (between(this.q, q) / dt - this.speed) * Math.min(1, dt / 0.15);
    this.q = q; this.t = t;
    this.past.push([t, q]); while (this.past.length > 2 && this.past[0][0] < t - 400) this.past.shift();
    if (iphone) this.compass(e.webkitCompassHeading, e.webkitCompassAccuracy ?? 0, dt);
    else { this.off = this.bias; this.heard = 0; this.sure = true; this.acc = 0; }
  }

  /** Uses one compass reading to correct the made-up north. */
  compass(heading, acc, dt) {
    this.acc = acc;
    if (acc < 0 || !Number.isFinite(heading)) return;
    const up = -axes(this.q)[2][2]; // how far up the camera looks, as a sine
    const back = up > Math.SQRT1_2;
    // past 45° the phone reports the compass as if it were turned around
    const seen = -heading - (back ? twist(mul(this.q, [0, 0, 1, 0])) : twist(this.q));
    const trust = up < 0.6 && up > -0.94; // well away from that switch, and not flat on its face
    if (trust) this.heard = this.heard == null ? wrap(seen) : wrap(this.heard + wrap(seen - this.heard) * (1 - Math.exp(-dt / (1 + (this.speed / 8) ** 2) / 5)));
    // lined up by hand before the compass had anything to say: from now on only its changes count
    if (this.sure && !this.based) { this.bias = wrap(this.off - seen); this.based = true; return; }
    this.based = true;
    if (this.off == null) { this.off = wrap(seen + this.bias); this.sure = trust; this.good = 0; return; }
    if (!trust) { if (!this.sure) this.off = wrap(seen + this.bias); return; }
    const err = wrap(seen + this.bias - this.off);
    // Lined up by hand: near steel a compass is wrong by a different amount in every direction, while the phone's own sense
    // of turning only drifts a little. So from then on the compass may nudge north by no more than 0.3 degrees a minute.
    if (this.held) { this.off = wrap(this.off + clamp(err / 60, -0.005, 0.005) * dt); return; }
    if (!this.sure) { this.off = wrap(this.off + err); this.sure = true; this.good = 0; return; }
    // a moving phone's compass lags behind, so it counts for less then
    const calm = 1 / (1 + (this.speed / 8) ** 2);
    this.good += dt * calm;
    this.far = Math.abs(err) > 25 ? this.far + dt * calm : 0;
    const slow = this.far > 1.5 ? 0.4 : this.good < 1.5 ? 0.35 : this.good < 6 ? 2 : 12;
    this.off = wrap(this.off + err * (1 - Math.exp(-dt * calm / slow)));
  }

  /** How the phone was held at a moment in the last half second. */
  at(want) {
    const p = this.past; if (p.length < 2) return this.q; let i = p.length - 1; while (i > 0 && p[i - 1][0] > want) i--;
    const b = p[i], a = p[Math.max(0, i - 1)]; return want >= b[0] || a === b ? b[1] : slerp(a[1], b[1], clamp((want - a[0]) / (b[0] - a[0]), 0, 1));
  }

  /** What the screen shows right now: right, up and forward as east, north, up. `lag` is how late the camera picture is. */
  view(t, angle = 0, lag = 0) {
    if (!this.q) return null;
    // no word from the compass: follow the phone anyway, only north is a guess until the person lines it up
    if (this.off == null) { if (t - this.t0 < 1500) return null; this.off = 0; }
    const q = lag ? this.at(t - lag) : this.q;
    // steady hands: smooth a lot when the phone is nearly still, hardly at all when it moves
    const dt = clamp((t - (this.seen ?? t)) / 1000, 0, 0.2); this.seen = t;
    const tau = 0.012 + 0.1 / (1 + (this.speed / 4) ** 2);
    this.shown = this.shown && dt < 0.2 ? slerp(this.shown, q, 1 - Math.exp(-dt / tau)) : q;
    const [x, y, z] = axes(mul(spin(this.off - this.decl), this.shown)), c = Math.cos(angle * RAD), s = Math.sin(angle * RAD);
    const right = x.map((v, i) => v * c - y[i] * s), top = x.map((v, i) => v * s + y[i] * c), ahead = z.map((v) => -v);
    return tilt({ right, up: top, ahead }, this.trimUp);
  }

  /** Turns everything by some degrees (clockwise) and tips it up. From now on the compass has hardly any say. */
  shift(by, up = 0) { this.off = wrap((this.off ?? 0) - by); this.bias = wrap(this.bias - by); this.trimUp = clamp(this.trimUp + up, -12, 12); this.sure = true; this.held = true; this.lost = false; this.good = 99; this.far = 0; }

  /** How the phone itself feels it is held, without a north and without corrections. The skyline is matched in this. */
  raw(t, angle = 0, lag = 0) {
    if (!this.q) return null; const [x, y, z] = axes(this.at(t - lag)), c = Math.cos(angle * RAD), s = Math.sin(angle * RAD);
    return { right: x.map((v, i) => v * c - y[i] * s), up: x.map((v, i) => v * s + y[i] * c), ahead: z.map((v) => -v) };
  }
  /** How fast the camera swings to the side at that moment, in degrees a second (clockwise). */
  swing(t, lag = 0) { if (this.past.length < 4) return 0; const az = (when) => { const z = axes(this.at(when))[2]; return Math.atan2(-z[0], -z[1]) * DEG; }, d = Math.min(45, lag); return wrap(az(t - lag + d) - az(t - lag - 45)) / (d + 45) * 1000; }
  /** What to add to a direction in raw() to get the true one, and how sure that is, in degrees. */
  get north() { return this.off == null ? null : wrap(this.decl - this.off); }
  set north(d) { this.off = wrap(this.decl - d); }
  /** The compass on its own, for a search that shouldn't lean on what was found before: [north, how far off it can be]. */
  get compassOnly() { return this.heard == null ? [this.north ?? 0, 180] : [wrap(this.decl - this.heard), this.acc > 0 ? clamp(this.acc * 1.6, 25, 60) : 32]; }
  get doubt() { return this.held ? 5 : this.off == null || !this.based ? 180 : this.acc > 0 ? clamp(this.acc * 1.6, 18, 60) : 32; }
}

/** Tips a view up by some degrees. */
export function tilt(v, deg) {
  if (!deg) return v;
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  return { right: v.right, up: v.up.map((a, i) => a * c - v.ahead[i] * s), ahead: v.ahead.map((a, i) => a * c + v.up[i] * s) };
}
/** The view when you look by dragging with a finger instead. */
export function facing(az, el, roll = 0) {
  const sa = Math.sin(az * RAD), ca = Math.cos(az * RAD), se = Math.sin(el * RAD), ce = Math.cos(el * RAD);
  const right = [ca, -sa, 0], ahead = [sa * ce, ca * ce, se], up = [-sa * se, -ca * se, ce];
  if (!roll) return { right, up, ahead };
  const c = Math.cos(roll * RAD), s = Math.sin(roll * RAD);
  return { right: right.map((v, i) => v * c - up[i] * s), up: right.map((v, i) => v * s + up[i] * c), ahead };
}

// What the phone feels: which way it is held, and how it moves.
//
// The turning is good on its own. Moving is harder: a phone only feels pushes, and turning pushes into centimetres makes tiny
// errors grow quickly. The trick is that a hand comes to rest again and again, always just before you tap. At rest the speed
// must be zero, so whatever speed is left over is the error, and it can be taken out of the whole movement before it.
import { DEG, RAD, aimOf, axes, between, clamp, middle, quat } from './math.js';

const CALM_TURN = 6 * RAD, CALM_PUSH = 0.22; // per second, and metres per second squared

export class Feel {
  constructor() { this.reset(); }
  reset() { this.q = null; this.t = 0; this.past = []; this.speed = 0; this.push = [0, 0, 0]; this.moves = false; this.clear(); }
  clear() { this.v = [0, 0, 0]; this.p = [0, 0, 0]; this.run = 0; this.done = [0, 0, 0]; this.vague = [0, 0]; this.rest = 0; this.tm = 0; this.gap = false; this.resting = false; this.buf = []; }

  /** One reading of how the phone is held. `t` in seconds. */
  turn(e, t) {
    if (e.alpha == null || e.beta == null || e.gamma == null) return false;
    const q = quat(e.alpha, e.beta, e.gamma), dt = clamp(t - this.t, 0.004, 1);
    if (t - this.t > 1.5) { this.past = []; this.q = null; this.clear(); this.gap = true; }
    if (this.q) this.speed += (between(this.q, q) / dt - this.speed) * Math.min(1, dt / 0.1);
    this.q = q; this.t = t; this.past.push({ t, q, s: this.speed }); while (this.past[0].t < t - 1.2) this.past.shift();
    return true;
  }

  /** One reading of the pushes on the phone. Some phones report them the other way around, which their own sense of down gives away. */
  move(e, t) {
    const a = e.acceleration, g = e.accelerationIncludingGravity; if (!this.q || a?.x == null || g?.x == null) return;
    const X = axes(this.q), down = [g.x - a.x, g.y - a.y, g.z - a.z], flip = down[0] * X[0][2] + down[1] * X[1][2] + down[2] * X[2][2] < 0 ? -1 : 1;
    const w = [0, 1, 2].map((i) => flip * (a.x * X[0][i] + a.y * X[1][i] + a.z * X[2][i])), dt = t - this.tm; this.tm = t; this.moves = true;
    if (!(dt > 0 && dt < 0.12)) { if (dt >= 0.12) this.gap = true; return; }
    const k = Math.min(1, dt / 0.12); for (let i = 0; i < 3; i++) this.push[i] += (w[i] - this.push[i]) * k;
    this.buf.push([dt, w]); for (let n = 0, i = this.buf.length - 1; i >= 0; i--) { n += this.buf[i][0]; if (n > 0.32) { this.buf.splice(0, i); break; } }
    const calm = this.speed < CALM_TURN && Math.hypot(...this.push) < CALM_PUSH; this.rest = calm ? this.rest + dt : 0;
    if (!this.resting) { this.sum(dt, w); if (this.rest > 0.16) { this.settle(); this.resting = true; } }
    // a movement starts softly, before anyone would call it one, so its first third of a second is added afterwards
    else if (!calm) { this.resting = false; for (const [d, x] of this.buf) this.sum(d, x); }
  }
  sum(dt, w) { this.run += dt; for (let i = 0; i < 3; i++) { this.p[i] += this.v[i] * dt + w[i] * dt * dt / 2; this.v[i] += w[i] * dt; } }
  /** At rest: takes the leftover speed out of the movement so far, and starts again from standing still. */
  settle() {
    const T = this.run; if (!T) return;
    for (let i = 0; i < 3; i++) this.done[i] += this.p[i] - this.v[i] * T / 2;
    this.vague[0] += (0.014 + 0.005 * T * T) ** 2; this.vague[1] += (0.006 + 0.002 * T * T) ** 2; this.v = [0, 0, 0]; this.p = [0, 0, 0]; this.run = 0;
  }
  /** How far the phone moved since the last time this was asked: x, y, z and how unsure that is, or null if it lost track. */
  since() {
    this.settle(); const ok = this.moves && !this.gap, r = [...this.done, Math.max(0.02, Math.sqrt(this.vague[0])), Math.max(0.01, Math.sqrt(this.vague[1]))]; this.forget();
    return ok && r[3] < 0.35 ? r : null;
  }
  /** Starts counting from here, without losing the feel for whether the phone is at rest. */
  forget() { const { rest, resting, buf, tm } = this; this.clear(); Object.assign(this, { rest, resting, buf, tm }); }
  /** The movement so far, without asking for rest. For showing a number while it changes. */
  soFar() { const T = this.run; return this.done.map((d, i) => d + this.p[i] - this.v[i] * T / 2); }

  /** Where the camera was aimed just before a tap. The finger itself makes the phone jump, so the calmest moment before it counts. */
  aim(t = this.t) {
    const all = this.past.filter((r) => r.t > t - 0.75 && r.t < t - 0.05), W = 0.2; if (!all.length) return this.q ? { ...aimOf(this.q), q: this.q, speed: this.speed } : null;
    let best = null; for (const a of all) { const part = all.filter((r) => r.t >= a.t && r.t <= a.t + W); if (part.length < 3 && all.length > 6) continue; if (all.at(-1).t - a.t < W * 0.8 && best) break; const s = part.reduce((n, r) => n + r.s, 0) / part.length + (t - a.t) * 1.5 * RAD; if (!best || s < best.s) best = { s, part }; }
    const q = middle(best.part.map((r) => r.q)), speed = best.part.reduce((n, r) => n + r.s, 0) / best.part.length; return { ...aimOf(q), q, speed };
  }
  now() { return this.q ? { ...aimOf(this.q), q: this.q, speed: this.speed } : null; }
}

/** Measures how high you hold the phone: it lies on the floor, you pick it up, and it adds up the way. */
export class Lift {
  constructor(feel) { this.f = feel; this.state = 'lay'; this.flat = 0; this.t = 0; this.height = null; this.still = 0; this.el = 0; }
  /** Call after every reading. Returns true when something changed that should be shown. */
  step(t) {
    const f = this.f, dt = clamp(t - (this.t || t), 0, 0.2), was = this.state; this.t = t; if (!f.q || !f.moves) return false;
    const up = axes(f.q)[2][2], calm = f.rest > 0.1 || (f.speed < 3 * RAD && Math.hypot(...f.push) < 0.15);
    if (this.state === 'lay') { this.flat = up > 0.95 && calm ? this.flat + dt : 0; if (this.flat > 0.7) { this.state = 'ready'; f.forget(); } }
    else if (this.state === 'ready') { if (f.resting || !f.run) f.forget(); else { this.state = 'going'; this.from = t; } }
    else if (this.state === 'going') {
      const z = f.soFar()[2] + 0.01, { el } = aimOf(f.q); this.live = z;
      if (up > 0.95 && calm && z < 0.25) { this.state = 'lay'; this.flat = 0; }
      else if (t - this.from > 9) { this.state = 'lost'; }
      else { this.still = f.rest > 0.1 && z > 0.55 && Math.abs(el) < 80 * RAD ? this.still + dt : 0; if (this.still > 0.55) { f.settle(); this.height = f.done[2] + 0.01; this.el = clamp(el, -60 * RAD, 20 * RAD); this.off = Math.max(0.025, Math.sqrt(f.vague[1])); this.state = this.height > 0.6 && this.height < 2.2 && !f.gap ? 'done' : 'lost'; } }
    }
    return was !== this.state;
  }
  again() { this.state = 'lay'; this.flat = 0; this.height = null; this.still = 0; }
}
export { DEG };

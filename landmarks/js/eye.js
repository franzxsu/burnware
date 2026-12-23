// Watches the small camera pictures in its own thread and says when it knows which way the phone is really facing.
import { STEP, COLS, Wall } from './match.js';
import { Street } from './street.js';
import { RAD, apart, azOf, wrap } from './geo.js';

export class Eye {
  constructor() { this.line = null; this.clear(); }
  clear() { this.wall = new Wall(); this.shots = []; this.past = []; this.lock = null; this.count = 0; this.measured = 0; this.nextLens = 0; this.compass = [0, 180]; }
  /** The user moved the names by hand: from now on only look close to that. */
  near(north, up) { this.lock = { north, up, hand: true, sure: true }; this.past = []; }

  /**
   * One picture. img = { w, h, data }, view = how the phone feels it's held (its own north), fov = angle of the long side.
   * `about` is the north the compass gives and `doubt` how far off that can be. Answers { north, up, first, sure } when it knows.
   */
  see(img, view, fov, about, doubt) {
    const long = Math.max(img.w, img.h) / 2; this.wall.add(img, view, long / Math.tan(fov * RAD / 2)); this.shots.push({ img, view }); if (this.shots.length > 24) this.shots.shift(); if (!this.lock) this.compass = [about, doubt]; if (!this.line || ++this.count % 2 || this.count < 4) return null;
    const L = this.lock, [c, d] = this.compass, r = this.wall.fit(this.line, L?.sure ? { about: L.north, wide: L.hand ? 5 : 8, doubt: 12, tall: 2.5, up: L.up } : { about: c, wide: d < 60 ? 38 : 180, doubt: d < 60 ? 30 : 180 }); if (!r) return null; this.last = r;
    if (L?.sure) { // lined up: only fine corrections, and only when the edge is clear
      if (r.lead < 1.2 || r.gap < 0.02 || r.score < 0.12) return null; const by = wrap(r.az - L.north), dy = r.up - L.up; if (L.hand && (Math.abs(by) > 3.5 || Math.abs(dy) > 2)) return null; const k = 0.35; L.north = wrap(L.north + by * k); L.up += dy * k; return { north: L.north, up: L.up };
    }
    const past = this.past, same = (o, w) => Math.abs(wrap(o.az - r.az)) < w && Math.abs(o.up - r.up) < 1, good = (o) => o.lead > 1 && o.gap > 0.02 && o.score > 0.12; past.push(r); if (past.length > 5) past.shift();
    // sure when nothing else comes close: at once if it's very clear, otherwise when the next look says the same
    if (good(r) && (r.lead > 3 || (past.length > 1 && good(past.at(-2)) && same(past.at(-2), 1.1)))) { const first = !L || Math.abs(wrap(L.north - r.az)) > 1.5; this.lock = { north: wrap(r.az), up: r.up, sure: true }; return { north: this.lock.north, up: r.up, first, sure: true }; }
    // probably: the answer stays the same while more and more of the view comes in. It's used, but the search goes on
    if (past.length === 5 && r.lead > 0.6 && r.gap > 0.012 && r.score > 0.12 && past.every((o) => same(o, 0.9)) && (L || r.cols - past[0].cols >= 25)) { const first = !L || Math.abs(wrap(L.north - r.az)) > 1.5; this.lock = { north: wrap(r.az), up: r.up }; return { north: this.lock.north, up: r.up, first }; }
    return null;
  }

  /** Enough pictures from different directions to measure the lens with? */
  ripe() { if (!this.lock?.sure || this.lock.hand || this.measured > 1 || this.shots.length < 14 || this.count < this.nextLens) return false; let lo = 1e9, hi = -1e9; const a0 = Math.atan2(this.shots[0].view.ahead[0], this.shots[0].view.ahead[1]); for (const { view: { ahead: a } } of this.shots) { const d = wrap((Math.atan2(a[0], a[1]) - a0) / RAD); lo = Math.min(lo, d); hi = Math.max(hi, d); } return hi - lo > 12; }
  /** After lining up: the same pictures tell how wide the lens sees, because the edge only fits everywhere with the right angle. */
  angle(fov) {
    this.nextLens = this.count + 30; if (!this.lock || !this.line) return null; const { north, up } = this.lock, out = [];
    for (const k of [-6, -4, -2, 0, 2, 4, 6]) { const w = new Wall(), f = fov + k; for (const s of this.shots) w.add(s.img, s.view, Math.max(s.img.w, s.img.h) / 2 / Math.tan(f * RAD / 2)); const r = w.fit(this.line, { about: north, wide: 1.5, doubt: 1e3, tall: 1.5, up }); if (!r) return null; out.push([f, r.score]); }
    let i = 0; for (let k = 1; k < out.length; k++) if (out[k][1] > out[i][1]) i = k; if (i === 0 || i === out.length - 1) return null; const [l, c, r] = [out[i - 1][1], out[i][1], out[i + 1][1]], q = l - 2 * c + r, sharp = c - Math.min(out[0][1], out.at(-1)[1]); if (sharp < 0.025 || q >= 0) return null; this.measured++; return +(out[i][0] + (l - r) / (2 * q) * 2).toFixed(1);
  }
}

/** The same in a street, where the exact spot has to be found as well (see street.js). */
export class Walk {
  constructor() { this.street = new Street(); this.clear(); }
  clear() { this.street.clear(); this.lock = null; this.past = null; this.hand = false; this.next = 0; this.last = null; }
  /** The houses around a place. When the middle of the map moves, the spot that was found moves along. */
  set(houses, lat, lon, no) { const o = this.from; this.from = { lat, lon }; this.no = no; this.street.set(houses); if (o) { const [e, n] = apart(o.lat, o.lon, lat, lon); for (const s of [this.lock, this.past]) if (s) { s.e -= e; s.n -= n; } if (Math.hypot(e, n) > 15) this.street.drop((this.street.shots.at(-1)?.t ?? 0) - 3); } }

  /**
   * One picture. m = { t (seconds), compass ([north, how far off]), held (north after lining up), gps, at ([metres east, north, how far
   * off]: where the phone says you are, and where you should be after what was found before), moving, night }. Answers { e, n, north, first }.
   */
  see(img, view, fov, m) {
    const { street } = this, L = this.lock; street.drop(m.moving ? m.t - 3 : m.t - 60); street.add(img, view, Math.max(img.w, img.h) / 2 / Math.tan(fov * RAD / 2), m.t, m.turn); if (this.hand || !street.houses || m.t < this.next || street.shots.length < 4) return null;
    const az = azOf(view.ahead); if (L && Math.abs(wrap(az - this.az)) < 12 && m.t < this.rest) return null; this.az = az; this.rest = m.t + 7; // nothing new in view
    // with a good part of the surroundings in view, the answer doesn't lean on the one before. So a wrong one doesn't stay
    const held = L?.north ?? m.held, wide = held == null || (this.last?.cols ?? 0) > 150, t0 = performance.now(), r = street.solve({ night: m.night, ...(wide ? { about: m.compass[0], doubt: m.compass[1], at: m.gps, far: m.gps[2] } : { about: held, doubt: L ? 8 : 12, at: m.at, far: m.at[2] }) }), ms = performance.now() - t0; this.next = m.t + Math.max(L ? 2 : 0.9, ms / 250); this.last = r && { ...r, ms }; if (!r) return null;
    const late = street.lates.length > 6 && Math.abs(street.late) > 0.012 ? street.late : 0; if (late) { street.settled(late); this.late = late; } // the app takes it into account from the next picture on
    const near = (o) => o && Math.abs(wrap(o.north - r.north)) < 3 && Math.hypot(o.e - r.e, o.n - r.n) < 5, old = this.past; this.past = r; if (r.sure < 0.95) return null;
    // sure at once when a lot is in view, otherwise when the next look says the same
    if (L ? !near(L) && !near(old) : !(r.sure > 0.999 && r.cols > 140) && !near(old)) return null; if (L && !wide && r.spot < 0.8) return null;
    const first = !L || Math.abs(wrap(L.north - r.north)) > 2; this.lock = { e: r.e, n: r.n, north: r.north }; return { e: r.e, n: r.n, north: r.north, roofs: r.roofs, no: this.no, from: this.from, first };
  }
}
export { STEP, COLS };

// ---------- as a thread ----------
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const eye = new Eye(), walk = new Walk(); let street = false;
  self.onmessage = ({ data: m }) => {
    if (m.do === 'clear') { eye.clear(); walk.clear(); } else if (m.do === 'line') { eye.line = m.line; street = false; } else if (m.do === 'houses') { street = true; walk.set(m.houses, m.lat, m.lon, m.no); } else if (m.do === 'near') { eye.near(m.north, -m.up); walk.hand = true; }
    else if (m.do === 'see' && street) { const t = performance.now(), n = walk.next, r = walk.see(m.img, m.view, m.fov, m), l = walk.next !== n ? walk.last : null; postMessage({ is: 'stand', ok: r, late: walk.late, last: l && { sure: +l.sure.toFixed(3), spot: +l.spot.toFixed(2), e: +l.e.toFixed(1), n: +l.n.toFixed(1), north: +l.north.toFixed(1), up: l.up, cols: l.cols, tried: l.tried }, ms: Math.round(performance.now() - t) }); walk.late = 0; }
    else if (m.do === 'see') { const t = performance.now(), r = eye.see(m.img, m.view, m.fov, m.about, m.doubt), l = eye.last; postMessage({ is: 'seen', ok: r && { ...r, up: -r.up }, last: l && { lead: +l.lead.toFixed(2), gap: +l.gap.toFixed(3), score: +l.score.toFixed(2), cols: l.cols }, ms: Math.round(performance.now() - t) }); if (eye.ripe()) { const f = eye.angle(m.fov); if (f) postMessage({ is: 'lens', fov: f }); } }
  };
}

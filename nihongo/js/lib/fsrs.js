/* FSRS (Free Spaced Repetition Scheduler), version 6: a line-for-line port of py-fsrs 6.3.4's Scheduler
   (github.com/open-spaced-repetition/py-fsrs, MIT). tests/fsrs.test.mjs checks it against the Python library.
   A card: { state: 1 learning | 2 review | 3 relearning, step, s (stability, days), d (difficulty 1–10), due, last } (times in ms).
   Ratings: 1 Again, 2 Hard, 3 Good, 4 Easy. */
export const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
export const LEARNING = 1, REVIEW = 2, RELEARNING = 3;
export const AGAIN = 1, HARD = 2, GOOD = 3, EASY = 4;
const MIN = 60e3, DAY = 864e5, S_MIN = 0.001;
const FUZZ = [[2.5, 7, 0.15], [7, 20, 0.1], [20, Infinity, 0.05]];

export function scheduler({ w = W, retention = 0.9, learning = [1 * MIN, 10 * MIN], relearning = [10 * MIN], maxIvl = 36500, fuzz = true, random = Math.random } = {}) {
  const DECAY = -w[20], FACTOR = 0.9 ** (1 / DECAY) - 1;
  const clampD = (d) => Math.min(Math.max(d, 1), 10), clampS = (s) => Math.max(s, S_MIN);
  const initS = (g) => clampS(w[g - 1]);
  const initD = (g, clamp) => { const d = w[4] - Math.exp(w[5] * (g - 1)) + 1; return clamp ? clampD(d) : d; };
  const interval = (s) => Math.min(Math.max(Math.round((s / FACTOR) * (retention ** (1 / DECAY) - 1)), 1), maxIvl);   /* whole days */
  const shortS = (s, g) => { let inc = Math.exp(w[17] * (g - 3 + w[18])) * s ** -w[19]; if (g >= HARD) inc = Math.max(inc, 1); return clampS(s * inc); };
  const nextD = (d, g) => { const delta = -(w[6] * (g - 3)); const d2 = d + (10 - d) * delta / 9; return clampD(w[7] * initD(EASY, false) + (1 - w[7]) * d2); };
  const forgetS = (d, s, r) => Math.min(w[11] * d ** -w[12] * ((s + 1) ** w[13] - 1) * Math.exp((1 - r) * w[14]), s / Math.exp(w[17] * w[18]));
  const recallS = (d, s, r, g) => s * (1 + Math.exp(w[8]) * (11 - d) * s ** -w[9] * (Math.exp((1 - r) * w[10]) - 1) * (g === HARD ? w[15] : 1) * (g === EASY ? w[16] : 1));
  const nextS = (d, s, r, g) => clampS(g === AGAIN ? forgetS(d, s, r) : recallS(d, s, r, g));
  const elapsed = (c, now) => Math.max(0, Math.floor((now - c.last) / DAY));
  const retrievability = (c, now = Date.now()) => (c.last == null || c.s == null) ? 0 : (1 + FACTOR * elapsed(c, now) / c.s) ** DECAY;
  function fuzzed(days) {
    if (days < 2.5) return days;
    let delta = 1;
    for (const [a, b, f] of FUZZ) delta += f * Math.max(Math.min(days, b) - a, 0);
    let lo = Math.round(days - delta), hi = Math.round(days + delta);
    lo = Math.max(2, lo); hi = Math.min(hi, maxIvl); lo = Math.min(lo, hi);
    return Math.min(Math.floor(random() * (hi - lo + 1) + lo), maxIvl);
  }
  /* the learning/relearning steps, shared by both states */
  function stepNext(c, g, steps) {
    if (steps.length === 0 || (c.step >= steps.length && g >= HARD)) { c.state = REVIEW; c.step = null; return interval(c.s) * DAY; }
    if (g === AGAIN) { c.step = 0; return steps[0]; }
    if (g === HARD) return c.step === 0 && steps.length === 1 ? steps[0] * 1.5 : c.step === 0 && steps.length >= 2 ? (steps[0] + steps[1]) / 2 : steps[c.step];
    if (g === GOOD) { if (c.step + 1 === steps.length) { c.state = REVIEW; c.step = null; return interval(c.s) * DAY; } c.step += 1; return steps[c.step]; }
    c.state = REVIEW; c.step = null; return interval(c.s) * DAY;   /* Easy */
  }
  function review(card, g, now = Date.now()) {
    const c = { ...card };
    const days = c.last != null ? Math.floor((now - c.last) / DAY) : null;
    let next;
    if (c.state === LEARNING) {
      if (c.s == null || c.d == null) { c.s = initS(g); c.d = initD(g, true); }
      else if (days != null && days < 1) { c.s = shortS(c.s, g); c.d = nextD(c.d, g); }
      else { c.s = nextS(c.d, c.s, retrievability(c, now), g); c.d = nextD(c.d, g); }
      next = stepNext(c, g, learning);
    } else if (c.state === REVIEW) {
      c.s = days != null && days < 1 ? shortS(c.s, g) : nextS(c.d, c.s, retrievability(c, now), g);
      c.d = nextD(c.d, g);
      if (g === AGAIN && relearning.length) { c.state = RELEARNING; c.step = 0; next = relearning[0]; }
      else next = interval(c.s) * DAY;
    } else {
      if (days != null && days < 1) { c.s = shortS(c.s, g); c.d = nextD(c.d, g); }
      else { c.s = nextS(c.d, c.s, retrievability(c, now), g); c.d = nextD(c.d, g); }
      next = stepNext(c, g, relearning);
    }
    if (fuzz && c.state === REVIEW) next = fuzzed(Math.floor(next / DAY)) * DAY;
    c.due = now + next; c.last = now;
    return c;
  }
  return { review, retrievability, interval };
}
export const newCard = (now = Date.now()) => ({ state: LEARNING, step: 0, s: null, d: null, due: now, last: null });

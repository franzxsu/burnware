// Finds the game's small map on the big one, then follows it. Knows nothing about cameras or screens:
// it gets pictures and says where the player is. Places are map units (metres in the game) from the corner of the first tile.
import { blurOf } from './atlas.js';

/** How much ground the small map shows: outside, in towns, in caves (there it differs). */
export const OUTSIDE = 348, TOWN = 116, CAVE = 174;
const GOOD = 0.3, LEAD = 0.08, hypot = Math.hypot, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const px = (units) => Math.round(units / 4);
// How a circle that was found by its arrow is searched, look by look: [sizes, is it a town?]. Its size is nearly right, so one size does it most of the time.
const PLAN = [[[1], false], [[1], true], [[0.92, 1.09], false], [[1], false], [[0.84, 1.18], false], [[0.92, 1.09], true]];

/** maps: a list from atlas.rough(), it may grow while this runs. */
export function finder(eye, atlas, maps) {
  let pose = null; // the small map in the camera picture: its middle x,y and S, the half width across and down (4 numbers)
  let at = null; // where the player is: { m, x, y, units, vx, vy }
  let before = null; // the last place that was sure, also after he was lost
  let first = 1; // size of the ring the person drew
  let anchor = null; const trail = eye.floats(64 * 64), once = eye.floats(64 * 64); // where the arrow's average picture sits, that picture, and one for a single look
  let ideas = [], tries = 0, good = 0, miss = 0, last = 0, seen = 0, turn = 0, steady = 0, blind = 0, peek = 0, loose = false, exact = false, arrows = 0, quiet = 0; // loose: nobody drew the circle, it is a guess. exact: its size is known. arrows: how often the arrow was seen in its middle since this place was found. quiet: pictures without any result

  const put = (f, s = 1) => ({ x: (pose.x - f.ox) / f.k, y: (pose.y - f.oy) / f.k, S: pose.S.map((v) => v / f.k / s) });
  /** Compares the small map with the piece of map around x,y. dx,dy: pretend it sits elsewhere in the picture (parts of its half width). */
  function compare(img, f, win, x, y, units, reach, dx = 0, dy = 0, more = 2) {
    const p = put(f), d = px(units), c = eye.cut(img, p.x + p.S[0] * dx + p.S[1] * dy, p.y + p.S[2] * dx + p.S[3] * dy, p.S, d), q = eye.feats(c, blurOf(units)), X = (x - win.x0) / 4 - d / 2, Y = (y - win.y0) / 4 - d / 2, r = reach / 4;
    const o = eye.search(win, q, [Math.floor(X - r), Math.floor(Y - r), Math.ceil(X + r), Math.ceil(Y + r)], 6, more);
    return o.length ? { s: o[0][0], lead: o[0][0] - (o[1]?.[0] ?? 0), x: win.x0 + 4 * (o[0][1] + d / 2), y: win.y0 + 4 * (o[0][2] + d / 2), cx: o[0][1], cy: o[0][2], q, units, dx, dy } : null;
  }
  const all = (w, b) => { const c = eye.slices(w, b.cx, b.cy, b.q); return !!c && (c.good >= 5 || (c.good >= 3 && 8 - c.good - c.plain <= 1 && b.s > 0.45)); }; // like the map all around, not only in one spot
  const fine = (b, easy = 0) => b && b.s > GOOD - easy && b.lead > LEAD - easy / 2;

  /** Takes over a place that was found, and makes both the place and the outline of the small map more exact. */
  function settle(img, f, win, b, dt) {
    if (b.dx || b.dy) { const { S } = pose; pose.x += S[0] * b.dx + S[1] * b.dy; pose.y += S[2] * b.dx + S[3] * b.dy; steady = 0; anchor = null; }
    let x = b.x, y = b.y; const half = b.units / 2, a = eye.align(win, b.cx, b.cy, b.q, 0.02);
    if (a && a.s > 0.25) {
      const [p, q, tx, r, s, ty] = a.w, det = p * s - q * r;
      if (det > 0.6 && det < 1.6 && hypot(tx, ty) < 0.3) {
        x += -(s * tx - q * ty) / det * half; y += -(p * ty - r * tx) / det * half;
        // the outline changes slowly: the phone stands still, only the first few looks correct a lot
        const S = pose.S, N = [S[0] * p + S[1] * r, S[0] * q + S[1] * s, S[2] * p + S[3] * r, S[2] * q + S[3] * s], k = clamp(a.s - 0.2, 0, 0.5) * (steady < 8 ? 1 : 0.2), M = S.map((v, i) => v + (N[i] - v) * k), size = Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2]));
        if (size > first * 0.7 && size < first * 1.4 && hypot(M[0], M[2]) / hypot(M[1], M[3]) < 1.5 && hypot(M[0], M[2]) / hypot(M[1], M[3]) > 0.66) pose.S = M;
      }
    }
    // the arrow is always exactly in the middle of the small map
    if (at && at.m === win.m && good > 1 && hypot(x - at.x - at.vx * dt, y - at.y - at.vy * dt) > 14 + 40 * dt) { steady = 0; anchor = null; } // nobody runs that fast: the phone was moved
    if (!anchor || hypot(pose.x - anchor.x, pose.y - anchor.y) > first * 0.25) { anchor = { x: pose.x, y: pose.y, S: [...pose.S], n: 0 }; }
    const g = { x: (anchor.x - f.ox) / f.k, y: (anchor.y - f.oy) / f.k, S: anchor.S.map((v) => v / f.k * 0.5) }, det = anchor.S[0] * anchor.S[3] - anchor.S[1] * anchor.S[2], ox = pose.x - anchor.x, oy = pose.y - anchor.y;
    const hint = { x: 2 * (anchor.S[3] * ox - anchor.S[1] * oy) / det, y: 2 * (anchor.S[0] * oy - anchor.S[2] * ox) / det }, w = eye.arrow(eye.cut(img, g.x, g.y, g.S, 64), trail, anchor.n ? Math.min(0.8, anchor.n / (anchor.n + 1)) : 0, hint, steady < 6 ? 0.6 : 0.3); anchor.n++;
    if (!w || w.spread > 0.24 || w.area > 0.07) { if (++blind > 3) { blind = steady = 0; anchor = null; } } else {
      blind = 0;
      const { S } = anchor, wx = anchor.x + (S[0] * w.x + S[1] * w.y) / 2, wy = anchor.y + (S[2] * w.x + S[3] * w.y) / 2, k = steady < 3 ? 0.7 : 0.3, gx = (wx - pose.x) * k, gy = (wy - pose.y) * k, P = pose.S, D = P[0] * P[3] - P[1] * P[2];
      pose.x += gx; pose.y += gy; x += (P[3] * gx - P[1] * gy) / D * half; y += (P[0] * gy - P[2] * gx) / D * half; steady++; if (w.clear > 0.32) arrows++;
    }
    if (at && at.m === win.m && dt > 0 && dt < 1.5 && good > 1) { const k = 0.35; at.vx += ((x - at.x) / dt - at.vx) * k; at.vy += ((y - at.y) / dt - at.vy) * k; const v = hypot(at.vx, at.vy); if (v > 60) { at.vx *= 60 / v; at.vy *= 60 / v; } } else if (at) { at.vx = at.vy = 0; }
    at = { m: win.m, floor: win.floor, x, y, units: b.units, vx: at?.vx ?? 0, vy: at?.vy ?? 0, s: b.s, lead: b.lead };
  }
  /** Is there a bright arrow in the middle of the circle? This costs almost nothing, a search on the whole map does. */
  const marked = (f) => eye.job(() => { const p = put(f, 2), w = eye.arrow(eye.cut(eye.picture(f.data, f.w, f.h), p.x, p.y, p.S, 64), once, 0, { x: 0, y: 0 }, 0.6); return !!w && w.spread < 0.24 && w.area < 0.07 && w.clear > 0.16; });
  const inside = (m, x, y, more) => m.floors.filter((f) => x > f.box[0] - more && y > f.box[1] - more && x < f.box[2] + more && y < f.box[3] + more);

  /** The player was here a moment ago: look around there. */
  async function follow(f, dt) {
    const go = Math.min(dt, 0.6), x = at.x + at.vx * go, y = at.y + at.vy * go, reach = 26 + 26 * Math.min(dt, 2.5), k = at.m.scale;
    /** One comparison. better: how much more it must look alike than usual. */
    const look = async (floor, u, better = 0) => {
      const win = await atlas.close(at.m, x, y, u, reach + 8, floor);
      return eye.job(() => {
        const im = eye.picture(f.data, f.w, f.h), b = compare(im, f, win, x, y, u, reach), same = u === at.units && floor === at.floor;
        if (!fine(b, same && good > 5 ? 0.04 : 0) || (!same && b.s < 0.4 + better) || ((good < 3 || !same) && !all(win, b))) return false;
        settle(im, f, win, b, dt); return true;
      });
    };
    peek++;
    if (await look(at.floor, at.units)) {
      // near a cave entrance the map outside can still look right: now and then see if one of the caves fits better
      if (peek % 8 === 0) { const c = inside(at.m, at.x, at.y, 0).filter((o) => o !== at.floor); if (c.length) await look(c[(peek / 8) % c.length], at.floor ? at.units : CAVE * k, Math.max(0, at.s - 0.32)); }
      return true;
    }
    if (!miss) return false;
    for (const u of at.floor ? [OUTSIDE, CAVE, TOWN, 232] : [OUTSIDE, TOWN, CAVE]) if (u * k !== at.units && await look(at.floor, u * k)) return true;
    if (at.floor) for (const u of [OUTSIDE, TOWN]) if (await look(null, u * k)) return true;
    // into a cave, or to another floor of it. Two floors per picture, because every one has to be loaded and compared.
    const c = inside(at.m, x, y, 60).filter((o) => o !== at.floor);
    for (let i = 0; i < Math.min(2, c.length); i++) { const o = c[(miss * 2 + i) % c.length]; for (const u of [CAVE, OUTSIDE, TOWN, 232]) if (await look(o, u * k)) return true; }
    if (good < 2) return false;
    // maybe the phone was touched and the small map now sits somewhere else in the picture
    const u = at.units, win = await atlas.close(at.m, x, y, u, 90, at.floor);
    return eye.job(() => {
      let best = null; const im = eye.picture(f.data, f.w, f.h), step = 0.3, n = miss < 3 ? 3 : 5;
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { if (hypot(i, j) > n + 0.5) continue; const o = eye.job(() => { const b = compare(im, f, win, x, y, u, 24, i * step, j * step); return b && { ...b, q: null }; }); if (o && (!best || o.s > best.s)) best = o; }
      if (!best || best.s < 0.3) return false;
      const b = compare(im, f, win, best.x, best.y, u, 28, best.dx, best.dy); if (!fine(b, -0.06)) return false; settle(im, f, win, b, 0); return true;
    });
  }

  /** The player can be anywhere. A rough look at everything, then a closer one at the best places. */
  function everywhere(f, sizes, town) {
    const list = [];
    for (const m of maps) for (const s of sizes) eye.job(() => {
      const im = eye.picture(f.data, f.w, f.h), p = put(f), S = p.S, u = (town ? TOWN : OUTSIDE) * m.scale, d1 = Math.round(u * s / (town ? 8 : 16)), from = town ? m.p8 : m.p16, k1 = town ? 8 : 16;
      const q1 = eye.feats(eye.cut(im, p.x, p.y, S, d1), town ? 4 : 2), top = eye.search(from, q1, null, town ? 4 : 3, town ? 30 : 40);
      if (town) { for (const [v, x, y] of top) list.push({ m, s: v, x: m.x0 + (x + d1 / 2) * k1, y: m.y0 + (y + d1 / 2) * k1, size: s, units: u }); return; }
      const d2 = Math.round(u * s / 8), q2 = eye.feats(eye.cut(im, p.x, p.y, S, d2), 4);
      for (const [, x, y] of top) { const X = (x + d1 / 2) * 2 - d2 / 2, Y = (y + d1 / 2) * 2 - d2 / 2, o = eye.search(m.p8, q2, [Math.floor(X - 3), Math.floor(Y - 3), Math.ceil(X + 3), Math.ceil(Y + 3)], 3, 1)[0]; if (o) list.push({ m, s: o[0], x: m.x0 + (o[1] + d2 / 2) * 8, y: m.y0 + (o[2] + d2 / 2) * 8, size: s, units: u }); }
    });
    list.sort((a, b) => b.s - a.s); const out = [];
    for (const a of list) if (!out.some((b) => b.m === a.m && hypot(a.x - b.x, a.y - b.y) < 64)) { out.push(a); if (out.length === 12) break; }
    return out;
  }
  /** Collects what several pictures say, until one place is clearly ahead. */
  function weigh(list, dt) {
    const low = list.at(-1)?.s ?? 0.2;
    for (const a of ideas) { // how do the older ideas do in this picture?
      const same = list.find((b) => b.m === a.m && b.units === a.units && hypot(a.x - b.x, a.y - b.y) < 40 + 25 * dt);
      if (same) { a.sum += same.s; a.x = same.x; a.y = same.y; a.size = same.size; same.used = true; } else a.sum += Math.min(low, 0.25);
      a.n++;
    }
    for (const b of list) if (!b.used) ideas.push({ ...b, sum: b.s + tries * Math.min(low, 0.25), n: tries + 1 });
    tries++; ideas.sort((a, b) => b.sum / b.n - a.sum / a.n); ideas.length = Math.min(ideas.length, 24);
    const [a, b] = ideas; if (!a) return null; const mean = a.sum / a.n, lead = mean - (b ? b.sum / b.n : 0);
    return { ...a, mean, lead, sure: mean > 0.26 && lead > Math.max(0.045, LEAD / Math.sqrt(tries)) };
  }

  return {
    /** A ring around the small map: middle and half width, in pixels of the whole picture. rough: its size is only a guess. */
    ring(x, y, r, rough = false) { pose = { x, y, S: [r, 0, 0, r] }; first = r; loose = rough; exact = false; at = anchor = null; ideas = []; tries = good = miss = steady = arrows = quiet = 0; },
    get pose() { return pose && { ...pose, S: [...pose.S] }; },
    set pose(p) { if (p) { loose = !!p.rough; exact = !!p.exact; arrows = quiet = tries = 0; ideas = []; pose = { x: p.x, y: p.y, S: [...p.S] }; first = Math.sqrt(Math.abs(p.S[0] * p.S[3] - p.S[1] * p.S[2])); steady = 0; anchor = null; } },
    /** Tells it where the player probably is, for example where he was yesterday. */
    guess(m, x, y, units = OUTSIDE, floor = null) { at = before = { m, floor, x, y, units, vx: 0, vy: 0 }; good = 0; miss = 0; seen = 0; arrows = 0; },
    /** One picture: f = { data (rgba), w, h, ox, oy, k (where the piece lies in the whole picture), t (ms) }.
        Gives { state: 'found' | 'hold' | 'look', x, y, map, ... }. */
    async look(f) {
      const dt = last ? clamp((f.t - last) / 1000, 0.01, 5) : 0.2; last = f.t; if (!pose) return { state: 'none' };
      if (at) {
        if (await follow(f, seen ? (f.t - seen) / 1000 : 0.2)) {
          good++; miss = quiet = 0; seen = f.t; ideas = []; tries = 0;
          // Nobody drew this circle, so it may lie on anything, and a piece of scenery can look like some place. Only with the arrow in its middle it is the small map.
          if (loose && (arrows < 2 || at.s < 0.5)) { if (good < 7) return { state: 'look', near: true, s: at.s }; at = null; good = 0; return { state: 'look', best: 0, lead: 0, tries: 13 }; }
          if (good < 3) return { state: 'look', near: true, s: at.s }; before = at; return { state: 'found', ...this.place }; }
        miss++; if (good < 3 && miss > 2) { at = null; good = 0; }
        if (at && (f.t - seen) / 1000 < 2.5) return { state: good < 3 ? 'look' : 'hold', ...(good >= 3 ? this.place : {}) };
      }
      if (loose) { // a menu, a film, or not the small map at all: then nothing has to be searched
        if (!marked(f)) { quiet = tries = 0; ideas = []; return { state: 'look', none: true, best: 0, lead: 0, tries: 13 }; }
        if (++quiet === 1 && before) { at = { ...before, vx: 0, vy: 0 }; good = 0; if (await follow(f, 0.2)) { good = 1; seen = f.t; return { state: 'look', near: true, s: at.s }; } at = null; } // probably still there
        if (quiet > 20 && quiet % (quiet > 100 ? 12 : 5)) return { state: 'look', best: 0, lead: 0, tries: 0 }; // a domain is not on the map, so it searches only now and then
      }
      turn++; const known = steady > 6 || exact, [sizes, town] = loose ? PLAN[(quiet - 1) % (known ? 2 : PLAN.length)] : [known ? [1] : [0.92, 1, 1.09], turn % 3 === 0], w = weigh(everywhere(f, sizes, town), dt);
      if (w?.sure) { arrows = 0; if (!known) pose.S = pose.S.map((v) => v / w.size); at = { m: w.m, floor: null, x: w.x, y: w.y, units: w.units, vx: 0, vy: 0 }; good = 0; miss = 0; seen = f.t; ideas = []; tries = 0; }
      else if (tries > 12) { ideas = []; tries = 0; }
      return { state: 'look', best: w?.mean, lead: w?.lead, tries };
    },
    /** Forgets where he is, but not where the small map sits. */
    rest() { at = null; good = miss = tries = 0; ideas = []; },
    get place() { return at && { map: at.m.id, floor: at.floor?.id ?? null, x: at.x, y: at.y, units: at.units, vx: at.vx, vy: at.vy, s: at.s, lead: at.lead }; },
  };
}

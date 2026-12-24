// Which artifact is good for whom, and which five are the best set. Pure functions: no screen, no network.
// The app hands over the data files once with setData(); after that everything works from its arguments.
//
// How a set is measured (score): damage grows with the stat a character uses (ATK, HP, DEF or mastery), times
// CRIT (rate counted up to 100 %), times damage bonus, times mastery for reactions. Too little Energy Recharge
// costs as much as is missing. For supports, healers and shields the own numbers count less and a set that helps
// the team counts more. 4-piece effects count in full, but only when a guide names the set for that character.
// Not in the number: weapon passives, talent passives, buffs from the team.
import { SLOTS, ELEMENTS, TOP_LEVEL, ROLL, ROLL_SIZE, MEAN_ROLL, SUB_ODDS, MAIN_ODDS, MAIN_WORTH, SET_BONUS, NAMES, mainValue, levelShare, upShare, weaponShare } from './stats.js';

const D = { characters: {}, weapons: {}, sets: {}, builds: {} };
/** Give it { characters, weapons, sets, builds } as read from data/*.json. Parts can come later. */
export function setData(data) { for (const k of Object.keys(data)) D[k] = data[k].list || data[k]; }
export const buildOf = (key, n = 0) => (D.builds[key] || [])[n] || null;
const nameOf = key => D.characters[key]?.name || key;
const setName = key => D.sets[key]?.name || key.replace(/([a-z])([A-Z])/g, '$1 $2');
/** What the slots are called where he can read it. */
export const SLOT_WORD = { flower: 'flower', plume: 'feather', sands: 'sands', goblet: 'goblet', circlet: 'circlet' };
const statWord = k => (NAMES[k] || k).replace(' %', '%');
const HAS_CHOICE = { sands: 1, goblet: 1, circlet: 1 };

// ---- 1. one piece for one character ---------------------------------------------------------------------------

/** 0..1: how well this main stat fits the slot of this build. */
function mainFit(a, build) {
  if (!HAS_CHOICE[a.slot]) return 1;
  const i = (build.main[a.slot] || []).indexOf(a.main);
  return i === 0 ? 1 : i > 0 ? .9 : (build.subs[a.main] || 0) / 2;
}
const rollsIn = (key, value, stars) => Math.max(1, Math.min(6, Math.round(value / (ROLL[key] * (ROLL_SIZE[stars] || 1) * MEAN_ROLL))));
/** The fourth line that is shown but not active yet (GOOD format: unactivatedSubstats). */
const waiting = a => a.pending || (a.unactivatedSubstats || [])[0] || null;

/** Lines and rolls still to come up to the highest level. */
function toCome(a) {
  const top = TOP_LEVEL[a.stars] || 20, left = Math.max(0, Math.floor(top / 4) - Math.floor(a.level / 4)), fresh = Math.min(left, Math.max(0, 4 - a.subs.length));
  return { left, fresh, upgrades: left - fresh };
}
/** Average amount each stat still gains (in rolls of a 5-star piece) when the piece goes to its highest level. */
function growth(a) {
  const { fresh, upgrades } = toCome(a), size = ROLL_SIZE[a.stars] || 1, out = {}, mean = MEAN_ROLL * size, wait = waiting(a);
  const open = Object.keys(SUB_ODDS).filter(k => k !== a.main && !a.subs.some(s => s.key === k));
  let lines = a.subs.map(s => [s.key, 1]);
  if (fresh && wait) { out[wait.key] = wait.value / ROLL[wait.key]; lines.push([wait.key, 1]); }
  else if (fresh) { // a new line: each open stat with its own chance (two new lines on 4-star pieces: near enough)
    const sum = open.reduce((n, k) => n + SUB_ODDS[k], 0);
    for (const k of open) { const p = fresh * SUB_ODDS[k] / sum; out[k] = p * mean; lines.push([k, p]); }
  }
  for (const [k, p] of lines) out[k] = (out[k] || 0) + upgrades * p / 4 * mean;
  return out;
}

/**
 * How good a piece is for a build, 0..100. Everything is counted in small-stat rolls: a fitting main stat at
 * level 20 is worth 8 (that is its real size), each small stat its rolls times its weight. 100 = fitting main stat,
 * the four best small stats, all rolls of average size. Flower and plume have no choice, so only small stats count.
 */
export function rate(a, build) {
  const w = build.subs, weight = k => w[k] || 0, choice = HAS_CHOICE[a.slot], fit = mainFit(a, build), top = TOP_LEVEL[a.stars] || 20;
  const best = Object.keys(ROLL).filter(k => k !== a.main).map(weight).sort((x, y) => y - x).slice(0, 4), sum4 = best.reduce((x, y) => x + y, 0);
  const dream = MEAN_ROLL * (sum4 + 5 * sum4 / 4), full = (choice ? MAIN_WORTH : 0) + dream;
  const mainAt = level => choice ? MAIN_WORTH * fit * mainValue(a.main, a.stars, level) / mainValue(a.main, 5, 20) : 0;
  const subs = a.subs.map(s => { const n = rollsIn(s.key, s.value, a.stars), x = weight(s.key); return { key: s.key, value: s.value, rolls: n, weight: x, use: x >= .4 ? 'useful' : x > 0 ? 'little' : 'wasted' }; });
  const worth = a.subs.reduce((n, s) => n + weight(s.key) * s.value / ROLL[s.key], 0);
  const plus = growth(a), more = Object.keys(plus).reduce((n, k) => n + weight(k) * plus[k], 0);
  // best case: a new line is the best open stat, every upgrade hits the best line at full size
  const { fresh, upgrades } = toCome(a), size = ROLL_SIZE[a.stars] || 1, wait = waiting(a);
  const open = wait ? [weight(wait.key)] : Object.keys(SUB_ODDS).filter(k => k !== a.main && !a.subs.some(s => s.key === k)).map(weight).sort((x, y) => y - x);
  const added = open.slice(0, fresh), line = Math.max(0, ...a.subs.map(s => weight(s.key)), ...added);
  const lucky = (wait && fresh ? weight(wait.key) * wait.value / ROLL[wait.key] : added.reduce((x, y) => x + y, 0) * size) + upgrades * line * size;
  const score = v => full ? Math.round(Math.max(0, Math.min(100, 100 * v / full))) : 0;
  return {
    score: score(mainAt(a.level) + worth), later: { expected: score(mainAt(top) + worth + more), best: score(mainAt(top) + worth + lucky) },
    main: { key: a.main, fit, use: !choice || fit >= .9 ? 'fits' : fit >= .3 ? 'works' : 'does not fit' }, subs,
    useful: subs.filter(s => s.use === 'useful').reduce((n, s) => n + s.rolls, 0), wasted: subs.filter(s => s.use === 'wasted').reduce((n, s) => n + s.rolls, 0),
    upgradesLeft: toCome(a).left,
  };
}

// ---- 2. a whole set for one character -------------------------------------------------------------------------
// Seven numbers describe everything that counts: [stat, CRIT Rate, CRIT DMG, damage bonus, healing, mastery, energy].
const S = 0, CR = 1, CD = 2, DMG = 3, HEAL = 4, EM = 5, ER = 6, N = 7;
const zero = () => new Float64Array(N);
const HITS = ['normal', 'charged', 'plunge', 'skill', 'burst'];

const frames = new WeakMap();
/** The frame of one of his characters with the normal build, made only once. */
function frameOf(c) { const b = buildOf(c.key); let f = frames.get(c); if (!f || f.build !== b) frames.set(c, f = frame(c.key, b, c)); return f; }
/** Everything about character, weapon and build that stays the same while artifacts change. */
function frame(key, build, character = {}) {
  const c = D.characters[key] || { base: { hp: 12000, atk: 250, def: 700 }, stars: 5 }, gun = character.weapon, w = gun && D.weapons[gun.key], share = levelShare(c.stars, character.level ?? 90, character.ascension), gunShare = weaponShare(gun?.level ?? 90);
  const base = { hp: c.base.hp * share, atk: c.base.atk * share + (w ? w.atk * gunShare.atk : 510), def: c.base.def * share }; // 510: a plain 4-star weapon at level 90
  const by = build.by || { atk: 1 }, hit = build.hit, damage = build.kind === 'damage', physical = (build.main.goblet || [])[0] === 'physical_dmg_';
  const map = { critRate_: [[CR, .01]], critDMG_: [[CD, .01]], enerRech_: [[ER, .01]], heal_: [[HEAL, .01]], eleMas: [[EM, 1]] };
  for (const k of ['hp', 'atk', 'def']) if (by[k]) { map[k] = [[S, by[k]]]; map[k + '_'] = [[S, by[k] * base[k] / 100]]; }
  if (by.eleMas && hit !== 'react') map.eleMas.push([S, by.eleMas]);
  const bonus = k => { map[k] = [[DMG, .01]]; };
  if (HITS.includes(hit)) { bonus('dmg_'); bonus(hit + '_dmg_'); bonus(physical ? 'physical_dmg_' : c.element + '_dmg_'); }
  if (hit === 'special' || hit === 'react') bonus(hit + '_dmg_');
  if (c.region === 'Natlan' && map.dmg_) bonus('nightsoul_dmg_');
  const start = zero(); start[CR] = .05; start[CD] = .5; start[ER] = 1;
  for (const k of ['hp', 'atk', 'def']) start[S] += (by[k] || 0) * base[k];
  if (!start[S]) start[S] = 100; // grows with mastery alone: the flat part of the talent keeps it above zero
  const f = { key, c, build, base, map, hit, damage, start, side: /side|support/i.test(build.role || ''), critWeight: damage ? 1 : build.subs.critRate_ || 0, power: damage ? 1 : build.kind === 'support' ? .35 : .4, heals: build.kind === 'heal', mastery: Math.min(1, build.subs.eleMas || 0) };
  if (hit === 'react') f.critWeight = 0;
  if (build.energy) { f.low = build.energy[0] / 100; f.good = Math.max(build.energy[1] / 100, f.low * 1.06); }
  if (c.up) add(f, start, c.up, c.base.up * upShare(character.level ?? 90, character.ascension));
  if (w?.sub) add(f, start, w.sub.key, w.sub.value * gunShare.sub);
  return f;
}
function add(f, v, key, amount) { for (const [d, x] of f.map[key] || []) v[d] += x * amount; }

/** Vector of one piece, now or (grown) as it will be on average at its highest level. */
function vector(f, a, grown) {
  const v = zero(); add(f, v, a.main, mainValue(a.main, a.stars, grown ? TOP_LEVEL[a.stars] || 20 : a.level));
  for (const s of a.subs) add(f, v, s.key, s.value);
  if (grown) { const g = growth(a); for (const k in g) add(f, v, k, g[k] * ROLL[k]); }
  return v;
}

/** What 2 or 4 pieces of a set do for this character: { v, team, emblem }, or null when nothing counts. */
function setEffect(f, key, four) {
  const t = SET_BONUS[key], v = zero(); if (!t) return null;
  let team = 0, emblem = 0, own = 0;
  const take = part => { for (const [k, x] of Object.entries(part)) add(f, v, k, x); };
  take(t.two);
  if (four && f.build.sets.some(s => s[0] === key && s[1] === 4)) {
    const p = t.four; take(p);
    if (p.witchCrit && f.build.witch) add(f, v, 'critRate_', p.witchCrit);
    if (p.skillFromSide && f.side) add(f, v, 'skill_dmg_', p.skillFromSide);
    if (p.ownElement) add(f, v, f.c.element + '_dmg_', p.ownElement);
    if (p.burstByEnergy && f.hit === 'burst') emblem = 1;
    if (!f.damage) team = (f.c.region === 'Natlan' && p.natlanTeam || p.team || 0) / 100;
    if (p.dendroRes && f.damage && f.c.element === 'dendro') own = .222;
  }
  return v.some(x => x) || team || emblem || own ? { v, team: Math.log(1 + team + own), emblem } : null;
}

/** ln of the score; everything below works with logarithms because then the parts just add up. */
function lnScore(f, v, team, emblem) {
  let own;
  if (f.hit === 'react') own = Math.log(1 + 16 * v[EM] / (v[EM] + 2000) + v[DMG]);
  else if (f.hit === 'special') own = Math.log(v[S]) + Math.log(1 + 6 * v[EM] / (v[EM] + 2000) + v[DMG]);
  else own = Math.log(v[S]) + Math.log(1 + v[DMG] + (emblem ? Math.min(.75, .25 * v[ER]) : 0)) + (f.mastery ? f.mastery * Math.log(1 + 25 / 9 * v[EM] / (v[EM] + 1400)) : 0);
  if (f.critWeight) own += f.critWeight * Math.log(1 + Math.min(1, v[CR]) * v[CD]);
  if (f.heals) own += Math.log(1 + v[HEAL]);
  return f.power * own + team + energyLn(f, v[ER]);
}
/** Below the need: as much is lost as is missing. Inside the wanted range: the last 5 %. Above: nothing more. */
function energyLn(f, er) { return !f.low ? 0 : Math.log(er >= f.good ? 1 : er >= f.low ? .95 + .05 * (er - f.low) / (f.good - f.low) : .95 * er / f.low); }

/**
 * A straight line that is never below ln(score): { g, c } with ln(score) <= c + g*v for every v >= floor.
 * All parts are concave, so the tangent at x does it. Only CRIT Rate x CRIT DMG is not; there the product is
 * first replaced by the square of the mean (never smaller) and then by its concave hull.
 */
function lineAbove(f, x, floor, team, emblem, kink) {
  const g = zero(); let c = team, p = f.power;
  const tangent = (value, parts) => { c += value; for (const [d, slope] of parts) { g[d] += slope; c -= slope * x[d]; } };
  if (f.hit === 'react' || f.hit === 'special') {
    const k = f.hit === 'react' ? 16 : 6, y = 1 + k * x[EM] / (x[EM] + 2000) + x[DMG];
    tangent(p * Math.log(y), [[DMG, p / y], [EM, p / y * k * 2000 / (x[EM] + 2000) ** 2]]);
  } else {
    const byEr = emblem && x[ER] < 3, y = 1 + x[DMG] + (emblem ? Math.min(.75, .25 * x[ER]) : 0);
    tangent(p * Math.log(y), byEr ? [[DMG, p / y], [ER, .25 * p / y]] : [[DMG, p / y]]);
    if (f.mastery) { const m = 1 + 25 / 9 * x[EM] / (x[EM] + 1400); tangent(p * f.mastery * Math.log(m), [[EM, p * f.mastery / m * 25 / 9 * 1400 / (x[EM] + 1400) ** 2]]); }
  }
  if (f.hit !== 'react') tangent(p * Math.log(x[S]), [[S, p / x[S]]]);
  if (f.heals) tangent(p * Math.log(1 + x[HEAL]), [[HEAL, p / (1 + x[HEAL])]]);
  if (f.critWeight) {
    const q = p * f.critWeight;
    if (x[CR] >= 1) tangent(q * Math.log(1 + x[CD]), [[CD, q / (1 + x[CD])]]);
    else {
      const l = Math.sqrt(x[CD] / x[CR]), h = u => Math.log(1 + u * u / 4), dh = u => u / 2 / (1 + u * u / 4), u0 = l * x[CR] + x[CD] / l, u1 = l * floor[CR] + floor[CD] / l;
      let slope = dh(u0), at = h(u0);
      if (u1 < 2) { // left part bends the other way: find where the hull leaves the straight piece
        let a = 2, b = 60; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (dh(m) * (m - u1) > h(m) - h(u1)) a = m; else b = m; }
        if (u0 < b) { slope = dh(a); at = h(b) + slope * (u0 - b); at = Math.max(at, h(u1) + slope * (u0 - u1)); }
      }
      tangent(q * at, [[CR, q * slope * l], [CD, q * slope / l]]);
    }
  }
  if (f.low && kink) { const at = energyLn(f, kink.er); c += at - kink.slope * kink.er; g[ER] += kink.slope; }
  else if (f.low) { const e = Math.exp(energyLn(f, x[ER])), slope = x[ER] >= f.good ? 0 : (x[ER] >= f.low ? .05 / (f.good - f.low) : .95 / f.low) / e; tangent(Math.log(e), [[ER, slope]]); }
  return { g, c };
}
const dot = (g, v) => g[0] * v[0] + g[1] * v[1] + g[2] * v[2] + g[3] * v[3] + g[4] * v[4] + g[5] * v[5] + g[6] * v[6];

const PAIRS = []; for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) PAIRS.push([i, j]);

/** The five best pieces. pool[slot] = [{ a, v, set }]. Exact: a combination is only skipped when it provably cannot win. */
function search(f, pool, limit = 6e5) {
  const lists = pool.map(p => p.length ? p : [{ a: null, v: zero(), set: '' }]), bySet = lists.map(p => { const m = {}; for (const x of p) (m[x.set] ||= []).push(x); return m; });
  const plans = [{ need: [], v: zero(), team: 0, emblem: 0 }], names = [...new Set(lists.flatMap(p => p.map(x => x.set)))].filter(Boolean);
  const has = (s, i) => bySet[i][s], twos = [];
  for (const s of names) {
    const two = setEffect(f, s, false), four = setEffect(f, s, true), slots = [0, 1, 2, 3, 4].filter(i => has(s, i));
    if (two) { const at = PAIRS.filter(([i, j]) => has(s, i) && has(s, j)); if (at.length) twos.push({ s, two, at }); }
    if (four && slots.length >= 4) for (let off = 0; off < 5; off++) if (slots.filter(i => i !== off).length === 4) plans.push({ need: [0, 1, 2, 3, 4].map(i => i === off ? '' : s), ...four });
  }
  let top = -Infinity, win = null, count = 0; const probe = zero();
  const listOf = (plan, i) => plan.need[i] ? bySet[i][plan.need[i]] : lists[i];
  /** Walk towards the best mix of a plan; gives the tightest line above, and tries every real set on the way. */
  const walk = (plan, x, steps) => {
    const floor = f.start.map((q, d) => q + plan.v[d]); let line;
    for (let k = 0; k <= steps; k++) {
      line = lineAbove(f, x, floor, plan.team, plan.emblem); if (k === steps) break;
      const sum = floor.slice(), pick = [];
      for (let i = 0; i < 5; i++) { let m = -Infinity, b = null; for (const p of listOf(plan, i)) { const u = dot(line.g, p.v); if (u > m) { m = u; b = p; } } pick.push(b); for (let d = 0; d < N; d++) sum[d] += b.v[d]; }
      const s = lnScore(f, sum, plan.team, plan.emblem); if (s > top) { top = s; win = pick; }
      let a = 0, b = 1; const from = x, at = t => { for (let d = 0; d < N; d++) probe[d] = from[d] + t * (sum[d] - from[d]); return lnScore(f, probe, plan.team, plan.emblem); };
      for (let i = 0; i < 9; i++) { const l = a + (b - a) / 3, r = b - (b - a) / 3; if (at(l) < at(r)) a = l; else b = r; }
      const step = Math.max((a + b) / 2, k ? .02 : .5); x = from.map((q, d) => q + step * (sum[d] - q));
    }
    return { line, floor, x };
  };
  const limitOf = (plan, line, floor) => { let u = line.c + dot(line.g, floor); for (let i = 0; i < 5; i++) { let m = -Infinity; for (const p of listOf(plan, i)) { const q = dot(line.g, p.v); if (q > m) m = q; } u += m; } return u; };

  /** The energy curve has two kinks (need, goal). Near them any slope in between is allowed: take the tightest. */
  const tighten = (plan, x, line, floor) => {
    let best = limitOf(plan, line, floor); if (!f.low) return { line, limit: best };
    const mid = .05 / (f.good - f.low); 
    for (const [er, lo, hi] of [[f.low, mid / .95, 1 / f.low], [f.good, 0, mid]]) {
      let a = Math.min(lo, hi), b = Math.max(lo, hi); const at = slope => { const l = lineAbove(f, x, floor, plan.team, plan.emblem, { er, slope }), u = limitOf(plan, l, floor); if (u < best) { best = u; line = l; } return u; };
      for (let i = 0; i < 7; i++) { const l = a + (b - a) / 3, r = b - (b - a) / 3; if (at(l) < at(r)) b = r; else a = l; }
    }
    return { line, limit: best };
  };

  const first = walk(plans[0], f.start.map((q, d) => q + [0, .3, .6, .4, 0, 50, .2][d]), 12), ref = first.x;
  const seen = [ref]; let mark = top;
  for (const plan of plans) if (plan.need.filter(Boolean).length === 4 && new Set(plan.need.filter(Boolean)).size === 1) { const { x } = walk(plan, ref, 4); if (top > mark) { mark = top; seen[1] = x; } }
  // A few lines above everything give each plan a quick "cannot be better than" in five look-ups; best hopes first.
  const none = plans[0], lines = seen.flatMap(x => { const l = lineAbove(f, x, f.start, 0, 0); return [l, tighten(none, x, l, f.start).line]; });
  const most = lines.map(l => bySet.map((m, i) => { const o = { '': -Infinity }; for (const p of lists[i]) { const u = dot(l.g, p.v); if (!(u <= o[p.set])) o[p.set] = u; if (u > o['']) o[''] = u; } return o; }));
  const base = lines.map(l => l.c + dot(l.g, f.start)), hope = (need, extra) => { let h = Infinity; for (let n = 0; n < lines.length; n++) { let u = base[n] + extra[n]; for (let i = 0; i < 5; i++) u += most[n][i][need[i]]; if (u < h) h = u; } return h; };
  for (const p of plans) p.hope = p.emblem ? Infinity : hope(p.need.length ? p.need : ['', '', '', '', ''], lines.map(l => p.team + dot(l.g, p.v))); // the Emblem rule bends the curve: always look closer
  // 2 pieces, and 2 + 2: thousands of ways, so a plan is only written down when it still has hope
  for (const x of twos) x.gain = lines.map(l => dot(l.g, x.two.v));
  twos.forEach((x, n) => x.at.forEach(([i, j]) => {
    const need = ['', '', '', '', '']; need[i] = need[j] = x.s; const h = hope(need, x.gain); if (h > top) plans.push({ need: need.slice(), v: x.two.v, team: 0, emblem: 0, hope: h });
    for (let m = n + 1; m < twos.length; m++) { const y = twos[m], both = x.gain.map((q, k) => q + y.gain[k]);
      for (const [k, l] of y.at) if (k !== i && k !== j && l !== i && l !== j) { need[k] = need[l] = y.s; const h2 = hope(need, both); if (h2 > top) plans.push({ need: need.slice(), v: x.two.v.map((q, d) => q + y.two.v[d]), team: 0, emblem: 0, hope: h2 }); need[k] = need[l] = ''; } }
  }));
  plans.sort((a, b) => b.hope - a.hope);

  const EPS = 1e-10;
  for (const plan of plans) {
    if (plan.hope <= top + EPS) break;
    let { line, floor, x } = walk(plan, ref, 5), limitNow; if (limitOf(plan, line, floor) <= top + EPS) continue;
    ({ line, limit: limitNow } = tighten(plan, x, line, floor)); if (limitNow <= top + EPS) continue;
    ({ line, floor, x } = walk(plan, x, 10)); ({ line, limit: limitNow } = tighten(plan, x, line, floor)); if (limitNow <= top + EPS) continue;
    const rest = []; let all = line.c + dot(line.g, floor);
    for (let i = 0; i < 5; i++) { const l = listOf(plan, i).map(p => ({ p, u: dot(line.g, p.v) })).sort((a, b) => b.u - a.u); rest.push(l); all += l[0].u; }
    if (all <= top + EPS) continue;
    const order = rest.map(l => l.filter(e => all - l[0].u + e.u > top + EPS)).map((l, i) => ({ l, i })).sort((a, b) => a.l.length - b.l.length); if (!order[0].l.length) continue;
    const tail = [0, 0, 0, 0, 0, 0]; for (let i = 4; i >= 0; i--) tail[i] = tail[i + 1] + order[i].l[0].u;
    const pick = [], sums = [floor, zero(), zero(), zero(), zero(), zero()];
    const go = (n, u) => {
      for (const e of order[n].l) {
        if (u + e.u + tail[n + 1] <= top + EPS || count > limit) return;
        const from = sums[n], to = sums[n + 1]; for (let d = 0; d < N; d++) to[d] = from[d] + e.p.v[d];
        pick[order[n].i] = e.p;
        if (n < 4) go(n + 1, u + e.u); else { count++; const s = lnScore(f, to, plan.team, plan.emblem); if (s > top) { top = s; win = pick.slice(); } }
      }
    };
    go(0, line.c + dot(line.g, floor));
  }
  return { ln: top, pieces: win.map(p => p.a), exact: count <= limit, count };
}

const countSets = pieces => { const n = {}; for (const a of pieces) if (a) n[a.set] = (n[a.set] || 0) + 1; return n; };
/** Sum of start, pieces and real set bonuses. */
function total(f, pieces, grown) {
  const v = f.start.slice(); let team = 0, emblem = 0;
  for (const a of pieces) if (a) { const x = vector(f, a, grown === true || (grown && grown.has(a))); for (let d = 0; d < N; d++) v[d] += x[d]; }
  for (const [s, n] of Object.entries(countSets(pieces))) if (n >= 2) { const e = setEffect(f, s, n >= 4); if (e) { for (let d = 0; d < N; d++) v[d] += e.v[d]; team += e.team; emblem ||= e.emblem; } }
  return { v, team, emblem };
}
/** ln(score) of given pieces with their real set bonuses. grown: ids that count as levelled to the top (true = all). */
function measure(f, pieces, grown) { const t = total(f, pieces, grown); return lnScore(f, t.v, t.team, t.emblem); }
const percent = (a, b) => Math.round((Math.exp(a - b) - 1) * 1000) / 10;
/** A decent find: level 20 and 60 % of dream small stats; energy = one of its four lines is Energy Recharge. */
function decent(build, slot, main, set, energy) {
  const keys = Object.entries(build.subs).filter(([k]) => k !== main && ROLL[k]).sort((p, q) => q[1] - p[1]).map(x => x[0]).slice(0, 4);
  if (energy && main !== 'enerRech_' && !keys.includes('enerRech_')) keys[Math.min(3, keys.length)] = 'enerRech_';
  return { id: '', on: '', set, slot, stars: 5, level: 20, main, subs: keys.map(k => ({ key: k, value: ROLL[k] * MEAN_ROLL * 2.25 * .6 })) };
}
const mainsOf = (build, slot) => HAS_CHOICE[slot] ? build.main[slot] || [] : [slot === 'flower' ? 'hp' : 'atk'];
/** A good finished set to measure against: five decent finds of the first set the guides name, the best mix of them. */
function goal(f) {
  let top = -Infinity; const set = (f.build.sets[0] || ['GladiatorsFinale'])[0], e = setEffect(f, set, true) || { v: zero(), team: 0, emblem: 0 };
  const of = (slot, energy) => mainsOf(f.build, slot).slice(0, 3).map(m => vector(f, decent(f.build, slot, m, set, energy))), parts = [0, 1].map(n => SLOTS.map(s => of(s, n))), v = zero();
  for (let n = 0; n <= 5; n++) { const l = SLOTS.map((s, i) => parts[i < n ? 1 : 0][i]); // n pieces with an Energy Recharge line
    for (const a of l[2]) for (const b of l[3]) for (const c of l[4]) { for (let d = 0; d < N; d++) v[d] = f.start[d] + e.v[d] + l[0][0][d] + l[1][0][d] + a[d] + b[d] + c[d]; top = Math.max(top, lnScore(f, v, e.team, e.emblem)); } }
  return top;
}
const show = (ln, full) => Math.round(100 * Math.exp(ln - full));

/** The numbers of the game's character screen: base, weapon, artifacts and 2-piece bonuses. Without "in a fight" effects. */
export function statsOf(key, pieces, character = {}) {
  const f = frame(key, buildOf(key) || { main: {}, subs: {}, sets: [] }, character), list = pieces.filter(Boolean), sum = { critRate_: 5, critDMG_: 50, enerRech_: 100, eleMas: 0, heal_: 0 };
  const plus = (k, x) => { sum[k] = (sum[k] || 0) + x; };
  const w = character.weapon && D.weapons[character.weapon.key];
  if (f.c.up) plus(f.c.up, f.c.base.up * upShare(character.level ?? 90, character.ascension));
  if (w?.sub) plus(w.sub.key, w.sub.value * weaponShare(character.weapon.level ?? 90).sub);
  for (const a of list) { plus(a.main, mainValue(a.main, a.stars, a.level)); for (const s of a.subs) plus(s.key, s.value); }
  for (const [s, n] of Object.entries(countSets(list))) if (n >= 2 && SET_BONUS[s]) for (const [k, x] of Object.entries(SET_BONUS[s].two)) if (NAMES[k]) plus(k, x);
  const out = {}; for (const k of ['hp', 'atk', 'def']) out[k] = Math.round(f.base[k] * (1 + (sum[k + '_'] || 0) / 100) + (sum[k] || 0));
  for (const k of ['eleMas', 'critRate_', 'critDMG_', 'enerRech_', 'heal_', 'physical_dmg_', ...ELEMENTS.map(e => e + '_dmg_')]) if (sum[k]) out[k] = Math.round(sum[k] * 10) / 10;
  return out;
}

const EFFECT = { hp_: 'HP', atk_: 'ATK', def_: 'DEF', normal_dmg_: 'Normal Attacks', charged_dmg_: 'Charged Attacks', plunge_dmg_: 'plunging attacks', skill_dmg_: 'Elemental Skill damage', burst_dmg_: 'Elemental Burst damage', dmg_: 'damage', nightsoul_dmg_: "damage in Nightsoul's Blessing", special_dmg_: 'Lunar and Stellar reactions', react_dmg_: 'reaction damage' };
/** "Elemental Skill damage +70 %" for the part of a set that counts here. */
function effectText(f, set, four) {
  const sum = {}, t = SET_BONUS[set]; if (!t) return '';
  const plus = part => { for (const [k, x] of Object.entries(part)) if (f.map[k]) sum[k] = (sum[k] || 0) + x; };
  plus(t.two); const counts = four && f.build.sets.some(s => s[0] === set && s[1] === 4);
  if (counts) { plus(t.four); if (t.four.skillFromSide && f.side && f.map.skill_dmg_) sum.skill_dmg_ += t.four.skillFromSide; if (t.four.burstByEnergy && f.hit === 'burst') sum.burst_dmg_ = 'more with Energy Recharge'; }
  const say = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, x]) => `${EFFECT[k] || statWord(k)} ${typeof x === 'number' ? '+' + Math.round(x) + (k === 'eleMas' ? '' : '%') : x}`);
  if (counts && !f.damage && (t.four.team || t.four.natlanTeam)) say.unshift('makes the whole team stronger');
  return say.slice(0, 2).join(', ');
}

/** Up to three plain sentences: the set, the CRIT, the energy (or what is weak). */
function reasons(f, pieces, stats) {
  const fight = total(f, pieces).v;
  const out = [], n = countSets(pieces), four = Object.keys(n).find(s => n[s] >= 4), twos = Object.keys(n).filter(s => n[s] >= 2 && n[s] < 4 && setEffect(f, s, false));
  if (four && setEffect(f, four, true)) out.push(`4 pieces ${setName(four)}: ${effectText(f, four, true)}.`);
  else if (twos.length) out.push(`2 pieces ${twos.map(s => `${setName(s)} (${effectText(f, s, false)})`).join(' and ')}.`);
  else out.push('Loose pieces are stronger than any full set you own.');
  if (f.damage && f.critWeight) {
    // counted as in a fight: with what the 4-piece set adds
    const r = Math.round(100 * fight[CR]), d = Math.round(100 * fight[CD]);
    out.push(r > 102 ? 'CRIT Rate is over 100% in a fight, the rest is wasted.' : r < 40 ? `CRIT Rate is low (${r}%): look for more of it.` : d < r ? `CRIT Rate ${r}%, CRIT DMG ${d}%: now CRIT DMG helps most.` : `CRIT Rate ${r}%, CRIT DMG ${d}%: a good mix.`);
  } else if (f.heals && stats.heal_) out.push(`Healing Bonus ${Math.round(stats.heal_)}%.`);
  if (f.low) { const e = Math.round(stats.enerRech_), low = Math.round(f.low * 100); out.push(e >= low ? `Energy Recharge ${e}% is enough.` : `Energy Recharge ${e}%: ${low - e} short of ${low}%.`); }
  return out.slice(0, 3);
}

/**
 * The best five pieces for one character.
 * artifacts: the whole collection. options: build, character (level, weapon), allowTaken (may use pieces that others
 * wear), others (keys that keep their pieces even then), without (Set of artifact ids that are out of the question),
 * levelled (count every piece as it will be on average at its highest level).
 * score: 100 = a good finished set on the same character and weapon. gain: per cent better than what is worn now.
 */
export function bestSet(artifacts, key, { build, character, allowTaken = false, others = [], without, levelled = false } = {}) {
  build ||= buildOf(key); if (!build) return null;
  const f = frame(key, build, character), free = a => (!a.on || a.on === key || (allowTaken && !others.includes(a.on))) && !(without && without.has(a.id));
  const pool = SLOTS.map(() => []);
  for (const a of artifacts) if (free(a)) pool[SLOTS.indexOf(a.slot)]?.push({ a, v: vector(f, a, levelled), set: a.set });
  if (!pool.some(p => p.length)) return null;
  const r = search(f, pool), worn = SLOTS.map(s => artifacts.find(a => a.on === key && a.slot === s) || null), wearsAny = worn.some(Boolean), now = wearsAny ? measure(f, worn, levelled) : null, full = goal(f);
  const stats = statsOf(key, r.pieces, character);
  return {
    key, pieces: Object.fromEntries(SLOTS.map((s, i) => [s, r.pieces[i]])), sets: Object.entries(countSets(r.pieces)).filter(x => x[1] >= 2).sort((a, b) => b[1] - a[1]), stats, score: show(r.ln, full),
    now: wearsAny ? show(now, full) : 0, gain: wearsAny ? Math.max(0, percent(r.ln, now)) : null, changes: SLOTS.filter((s, i) => r.pieces[i] && r.pieces[i] !== worn[i]), why: reasons(f, r.pieces, stats), exact: r.exact,
  };
}

/** Hands out pieces to several characters, the first in the list chooses first. Nobody gets a piece twice. */
export function share(artifacts, roster, order = byLevel(roster).map(c => c.key)) {
  const out = {}, used = new Set();
  for (const key of order) {
    const r = bestSet(artifacts, key, { character: roster.find(c => c.key === key), allowTaken: true, without: used }); if (!r) continue;
    out[key] = r; for (const a of Object.values(r.pieces)) if (a) used.add(a.id);
  }
  return out;
}

// ---- 3. what to do with a piece --------------------------------------------------------------------------------
const byLevel = roster => [...roster].sort((a, b) => b.level - a.level);
/** Characters worth spending on: level 60 and up, or the four highest. */
const played = roster => { const r = byLevel(roster).filter(c => buildOf(c.key)), hi = r.filter(c => c.level >= 60); return hi.length ? hi : r.slice(0, 4); };

/** Best users among his characters: [{ key, name, score, expected, best, set: 4 | 2 | 0 }], best first. */
export function whoWants(a, roster) {
  return roster.filter(c => buildOf(c.key)).map(c => {
    const build = buildOf(c.key), r = rate(a, build), four = build.sets.some(s => s[0] === a.set), two = !four && !!setEffect(frameOf(c), a.set, false), set = four ? 4 : two ? 2 : 0;
    return { key: c.key, name: nameOf(c.key), score: r.score, expected: r.later.expected, best: r.later.best, set, order: r.later.expected * (four ? 1 : two ? .85 : .7) * (c.level >= 60 ? 1 : .9) };
  }).sort((x, y) => y.order - x.order).map(({ order, ...x }) => x);
}

/** Pieces that are hard to find again: never call them food. */
function rare(a) {
  if (a.stars < 5) return false;
  const has = k => a.subs.some(s => s.key === k) || waiting(a)?.key === k, crit = has('critRate_') || has('critDMG_');
  if (has('critRate_') && has('critDMG_')) return true;
  if (a.slot === 'circlet' && /^crit/.test(a.main)) return crit || has('atk_') || has('hp_') || has('def_') || has('eleMas') || has('enerRech_');
  if (a.slot === 'goblet' && /_dmg_$/.test(a.main) && a.main !== 'physical_dmg_') return crit;
  return HAS_CHOICE[a.slot] && (a.main === 'eleMas' || a.main === 'enerRech_') && (crit || has('eleMas') || has('enerRech_'));
}

/**
 * What to do with a piece: { verdict: 'wear' | 'level' | 'keep' | 'feed', who, gain, reason }.
 * 'wear' = better right now, 'level' = likely better once levelled, 'feed' only when nobody he plays has use for it.
 */
export function verdict(a, roster, collection = []) {
  const say = (verdict, reason, who = '', gain = 0) => ({ verdict, who, gain, reason }), top = TOP_LEVEL[a.stars] || 20;
  let best = null;
  if (!a.on) for (const c of played(roster)) {
    const f = frameOf(c), worn = SLOTS.map(s => collection.find(x => x.on === c.key && x.slot === s) || null), i = SLOTS.indexOf(a.slot), next = worn.slice(); next[i] = a;
    if (!worn[i] && worn.some(Boolean)) { if (mainFit(a, f.build) >= .3 && !(best && best.empty)) best = { c, empty: true, now: 1, later: 1 }; continue; }
    if (!worn[i]) continue;
    const now = percent(measure(f, next), measure(f, worn)), later = percent(measure(f, next, new Set([a])), measure(f, worn, new Set([worn[i]]))); // both levelled: a fair comparison
    if (!best || (!best.empty && Math.max(now, later) > Math.max(best.now, best.later))) best = { c, now, later };
  }
  const slot = SLOT_WORD[a.slot], name = best && nameOf(best.c.key);
  if (best?.empty) return say('wear', `${name} has no ${slot} yet.`, best.c.key);
  if (best && best.now >= 1 && best.later >= 0) return say('wear', `Better than the ${slot} ${name} wears now.`, best.c.key, best.now);
  if (best && best.later >= 4 && a.level < top) return say('level', `Likely better than ${name}'s ${slot} at level ${top}.`, best.c.key, best.later);
  if (a.on) { const r = buildOf(a.on) && rate(a, buildOf(a.on)); return a.level < top && r && r.later.expected >= 55 ? say('level', `${nameOf(a.on)} wears it. More levels make it better.`, a.on) : say('keep', `${nameOf(a.on)} wears it.`, a.on); }
  if (a.lock) return say('keep', 'You locked it.');
  const fans = whoWants(a, roster), main = played(roster).map(c => c.key), first = fans.find(x => main.includes(x.key)), any = fans[0];
  if (first && first.set === 4 && first.expected >= 55) return say('keep', `Right set for ${first.name}. Keep it as a spare.`, first.key);
  if (first && first.expected >= 72) return say('keep', `Good stats for ${first.name}, wrong set.`, first.key);
  if (rare(a)) return say('keep', a.slot === 'circlet' ? 'CRIT circlets are rare. Keep it for later.' : 'Good stats are rare. Keep it for later.', any?.key);
  if (any && any.set === 4 && any.expected >= 60) return say('keep', `Good for ${any.name} later.`, any.key);
  return say('feed', a.stars < 5 ? 'Weaker than a 5-star piece. Fine as food.' : 'Weak for everyone you play.', (first || any)?.key);
}

// ---- 4. what next ----------------------------------------------------------------------------------------------
const list2 = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1];
/** What gives the most for the least resin: [{ kind: 'swap' | 'level' | 'farm', who, slot, gain, resin, set, domain, text }]. */
export function nextUp(roster, artifacts, { count = 5, order } = {}) {
  const out = [], team = order ? order.map(k => roster.find(c => c.key === k)).filter(Boolean) : played(roster).slice(0, 6);
  for (const c of team) {
    const build = buildOf(c.key), f = build && frame(c.key, build, c), worn = SLOTS.map(s => artifacts.find(a => a.on === c.key && a.slot === s) || null), name = nameOf(c.key); if (!f) continue;
    const b = bestSet(artifacts, c.key, { character: c }), swap = b && b.changes.length && (b.gain === null || b.gain >= 3), wears = swap ? SLOTS.map(s => b.pieces[s]) : worn; // later steps build on the set he should wear
    if (swap) out.push({ kind: 'swap', who: c.key, gain: b.gain, resin: 0, slots: b.changes, text: b.gain === null ? `Put artifacts on ${name}. You own good ones.` : `${name}: change ${b.changes.length === 5 ? 'all five pieces' : list2(b.changes.map(x => SLOT_WORD[x])).replace(' or ', ' and ')}. No resin needed.` });
    if (!wears.some(Boolean)) continue;
    const now = measure(f, wears), n = countSets(wears), aim = Object.keys(n).find(s => n[s] >= 4) || (build.sets[0] || [])[0], farm = [];
    SLOTS.forEach((slot, i) => {
      const a = wears[i], top = a && (TOP_LEVEL[a.stars] || 20);
      if (a && a.level < top) { const gain = percent(measure(f, wears, new Set([a])), now); if (gain >= 1.5 && mainFit(a, build) >= .3) out.push({ kind: 'level', who: c.key, slot, gain, resin: 0, text: `Level ${name}'s ${SLOT_WORD[slot]} from ${a.level} to ${top}.` }); }
      // a decent find: fitting main stat, 60 % of a dream piece in small stats
      const wanted = mainsOf(build, slot), onSet = !a || a.set === aim || n[aim] !== 4;
      const tries = wanted.map(main => ({ main, x: decent(build, slot, main, onSet ? aim : a.set) }));
      const best = tries.map(t => { const next = wears.slice(); next[i] = t.x; return { ...t, gain: percent(measure(f, next), now) }; }).sort((p, q) => q.gain - p.gain)[0];
      if (!best || best.gain < 3) return;
      const chance = wanted.reduce((s, m) => s + (MAIN_ODDS[slot][m] || 0), 0) / 5 * (onSet ? .5 : 1) * .3, resin = Math.round(20 / 1.065 / chance / 10) * 10; // 1.065 five-star pieces per run; about 3 in 10 have such small stats
      farm.push({ kind: 'farm', who: c.key, slot, gain: best.gain, resin, set: aim, domain: D.sets[aim]?.domain || '', wanted });
    });
    farm.sort((p, q) => q.gain / q.resin - p.gain / p.resin);
    for (const x of farm.slice(0, 2)) { const where = x.domain ? ` in ${x.domain}` : ` from ${setName(x.set)}`; out.push({ ...x, text: HAS_CHOICE[x.slot] ? `${name}'s ${SLOT_WORD[x.slot]} is weak: look for ${list2(x.wanted.slice(0, 2).map(statWord))}${where}.` : `${name}'s ${SLOT_WORD[x.slot]} is weak: look for one with CRIT${where}.`.replace('CRIT', f.critWeight >= 1 ? 'CRIT' : statWord(Object.keys(build.subs).sort((p, q) => build.subs[q] - build.subs[p])[0])) }); }
  }
  const bare = x => x.kind === 'swap' && x.gain === null ? 1e6 : x.gain, free = out.filter(x => !x.resin).sort((a, b) => bare(b) - bare(a)), farm = out.filter(x => x.resin).sort((a, b) => b.gain / b.resin - a.gain / a.resin);
  return [...free.slice(0, Math.max(count - 2, count - farm.length)), ...farm].slice(0, count); // free steps first, but keep room for the two best farms
}

/** Only for tests: the exact score of any five pieces. */
export const _score = (key, build, character, pieces) => Math.exp(measure(frame(key, build, character), pieces));

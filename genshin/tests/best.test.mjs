// node --test genshin/tests/best.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as B from '../js/artifacts/best.js';
import { SLOTS, ROLL, TIERS, SUB_ODDS, MAIN_ODDS, SET_BONUS, TOP_LEVEL, ROLL_SIZE, mainValue, levelShare, weaponShare } from '../js/artifacts/stats.js';

const read = n => { try { return JSON.parse(fs.readFileSync(new URL('../data/' + n + '.json', import.meta.url))); } catch { return null; } };
const builds = read('builds'), real = { characters: read('characters'), weapons: read('weapons'), sets: read('sets') };
// real numbers of his main team, so that the tests do not depend on other data files
const characters = {
  Varesa: { name: 'Varesa', element: 'electro', weapon: 'catalyst', stars: 5, region: 'Natlan', up: 'critRate_', base: { hp: 12699, atk: 356.4, def: 781.6, up: 19.2 } },
  Furina: { name: 'Furina', element: 'hydro', weapon: 'sword', stars: 5, region: 'Fontaine', up: 'critRate_', base: { hp: 15307.4, atk: 244, def: 695.5, up: 19.2 } },
  Fischl: { name: 'Fischl', element: 'electro', weapon: 'bow', stars: 4, region: 'Mondstadt', up: 'atk_', base: { hp: 9189.3, atk: 244.3, def: 593.8, up: 24 } },
  Charlotte: { name: 'Charlotte', element: 'cryo', weapon: 'catalyst', stars: 4, region: 'Fontaine', up: 'atk_', base: { hp: 10766.2, atk: 173.1, def: 546, up: 24 } },
  // round numbers for sums that can be checked by hand
  Plain: { name: 'Plain', element: 'electro', weapon: 'catalyst', stars: 5, region: '', up: null, base: { hp: 10000, atk: 300, def: 500, up: 0 } },
};
const weapons = { Fleuve: { name: 'Fleuve Cendre Ferryman', type: 'sword', stars: 4, atk: 510, sub: { key: 'enerRech_', value: 45.9 } }, Hundred: { name: 'Hundred', type: 'catalyst', stars: 5, atk: 700, sub: null } };
const plain = { role: 'Main damage', kind: 'damage', by: { atk: 1 }, hit: 'plunge', sets: [['LongNightsOath', 4]], main: { sands: ['atk_'], goblet: ['electro_dmg_', 'atk_'], circlet: ['critRate_', 'critDMG_'] }, subs: { critRate_: 1, critDMG_: 1, atk_: .75, enerRech_: .5 }, energy: null };
const setData = () => B.setData({ characters: { list: characters }, weapons, sets: {}, builds: { list: { ...builds.list, Plain: [plain] } } });
setData();

const five = { key: 'Plain', level: 90, weapon: { key: 'Hundred', level: 90 } };
const piece = (slot, main, subs = {}, more = {}) => ({ id: slot + main + Object.values(subs), set: 'LongNightsOath', slot, stars: 5, level: 20, main, subs: Object.entries(subs).map(([key, value]) => ({ key, value })), lock: false, on: '', ...more });
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a / b - 1) < e, `${a} is not ${b}`);

test('main stats and level tables give the values of the game', () => {
  assert.equal(mainValue('hp', 5, 20), 4780); near(mainValue('critDMG_', 5, 20), 62.2); near(mainValue('hp_', 4, 16), 34.86); near(mainValue('hp', 5, 0), 717);
  assert.equal(levelShare(5, 90), 1); near(levelShare(5, 80, 6), .93); near(levelShare(4, 70, 4), .772); near(levelShare(5, 30, 1), (.269 + .402) / 2);
  near(weaponShare(90).atk, 1); near(weaponShare(80).sub, .912); near(weaponShare(75).atk, .87);
  for (const s of Object.values(MAIN_ODDS)) near(Object.values(s).reduce((a, b) => a + b), 1);
});

test('rate: hand-worked numbers', () => {
  // four best weights 1 + 1 + .75 + .5 = 3.25; dream = .85 * (3.25 + 5 * 3.25 / 4) = 6.215625 rolls
  const flower = B.rate(piece('flower', 'hp', { critRate_: 7.78, critDMG_: 7.77, atk_: 5.83, def: 23.15 }), plain);
  assert.equal(flower.score, 60); // (2 + 1 + .75) / 6.215625
  assert.deepEqual([flower.useful, flower.wasted, flower.main.use, flower.upgradesLeft], [4, 1, 'fits', 0]);
  assert.deepEqual(flower.later, { expected: 60, best: 60 });
  // CRIT Rate circlet: dream without CRIT Rate = .85 * 2.25 * 2.25 = 4.303; (8 + 2) / (8 + 4.303) = 81 %
  assert.equal(B.rate(piece('circlet', 'critRate_', { critDMG_: 15.54, atk: 19.45, def_: 7.29, hp: 298.75 }), plain).score, 81);
  // wrong main stat: only the two CRIT DMG rolls count, 2 / (8 + 6.2156) = 14 %
  const wrong = B.rate(piece('circlet', 'heal_', { critDMG_: 15.54, atk: 19.45, def_: 7.29, hp: 298.75 }), plain);
  assert.equal(wrong.score, 14); assert.equal(wrong.main.use, 'does not fit');
});

test('rate: what a piece can still become', () => {
  // four lines, five upgrades: every line gains 5/4 * .85 = 1.0625 rolls on average. 2.75 * 2.0625 / 6.215625 = 91 %
  const four = B.rate(piece('flower', 'hp', { critRate_: 3.89, critDMG_: 7.77, atk_: 5.83, def: 23.15 }, { level: 0 }), plain);
  assert.deepEqual([four.score, four.later.expected, four.later.best, four.upgradesLeft], [44, 91, 100, 5]);
  // three lines: the new one is Energy Recharge with 4 of 28 -> 2.75 + 2.3375 + (.0714 * .85) * 2 = 5.2089 -> 84 %
  assert.equal(B.rate(piece('flower', 'hp', { critRate_: 3.89, critDMG_: 7.77, atk_: 5.83 }, { level: 0 }), plain).later.expected, 84);
  // the game already shows the fourth line: no guessing. 2.75 + 2.3375 + .5 + .425 = 6.0125 -> 97 %
  assert.equal(B.rate(piece('flower', 'hp', { critRate_: 3.89, critDMG_: 7.77, atk_: 5.83 }, { level: 0, pending: { key: 'enerRech_', value: 6.48 } }), plain).later.expected, 97);
});

test('score: hand-worked set', () => {
  // ATK 1000 base; 46.6 % sands + 311 plume = 1777. Damage bonus 46.6 % goblet + 100 % (4 Long Night's Oath). CRIT 36.1 % / 50 %
  const set = [piece('flower', 'hp'), piece('plume', 'atk'), piece('sands', 'atk_'), piece('goblet', 'electro_dmg_'), piece('circlet', 'critRate_')];
  near(B._score('Plain', plain, five, set), (1000 * 1.466 + 311) * (1 + .466 + 1) * (1 + .361 * .5));
  // only three of the set: the 2-piece bonus (25 %) stays
  near(B._score('Plain', plain, five, set.map((a, i) => i < 2 ? { ...a, set: 'GladiatorsFinale' } : a)), (1000 * (1.466 + .18) + 311) * (1 + .466 + .25) * (1 + .361 * .5));
  // a set that no guide names for him: its 4-piece effect does not count
  near(B._score('Plain', { ...plain, sets: [] }, five, set), (1000 * 1.466 + 311) * (1 + .466 + .25) * (1 + .361 * .5));
  // Energy Recharge 100 % of 125 % needed: .95 * 100 / 125
  near(B._score('Plain', { ...plain, energy: [125, 150] }, five, set) / B._score('Plain', plain, five, set), .95 * 100 / 125);
  // CRIT Rate over 100 % adds nothing
  const crit = v => [piece('circlet', 'critDMG_', { critRate_: v })]; near(B._score('Plain', plain, five, crit(95)), B._score('Plain', plain, five, crit(140)));
});

test('statsOf: what the character screen shows', () => {
  const s = B.statsOf('Furina', [piece('flower', 'hp', { critRate_: 3.9 }), piece('sands', 'hp_', {}, { set: 'TenacityOfTheMillelith' }), piece('goblet', 'hp_', {}, { set: 'TenacityOfTheMillelith' })], { level: 90, weapon: { key: 'Fleuve', level: 90 } });
  assert.deepEqual([s.hp, s.enerRech_, s.critRate_, s.critDMG_], [Math.round(15307.4 * (1 + .466 * 2 + .2) + 4780), 145.9, 28.1, 50]);
});

// ---- random collections ----
function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const draw = (r, odds) => { const e = Object.entries(odds); let q = r() * e.reduce((n, x) => n + x[1], 0); for (const [k, p] of e) if ((q -= p) < 0) return k; return e.at(-1)[0]; };
function drop(r, id, sets, stars = 5) {
  const slot = SLOTS[Math.floor(r() * 5)], main = draw(r, MAIN_ODDS[slot]), level = Math.min(TOP_LEVEL[stars], [0, 0, 4, 8, 12, 16, 20, 20][Math.floor(r() * 8)]), left = { ...SUB_ODDS }, subs = []; delete left[main];
  const add = () => { const key = draw(r, left); delete left[key]; subs.push({ key, value: ROLL[key] * ROLL_SIZE[stars] * TIERS[Math.floor(r() * 4)] }); };
  for (let n = r() < .2 ? 4 : 3; n; n--) add();
  for (let l = 4; l <= level; l += 4) if (subs.length < 4) add(); else { const s = subs[Math.floor(r() * 4)]; s.value += ROLL[s.key] * ROLL_SIZE[stars] * TIERS[Math.floor(r() * 4)]; }
  return { id: 'x' + id, set: sets[Math.floor(r() * sets.length)], slot, stars, level, main, subs, lock: false, on: '' };
}
const TEAM = ['Varesa', 'Furina', 'Fischl', 'Charlotte'], bag = (seed, n, sets, stars) => { const r = rng(seed); return Array.from({ length: n }, (_, i) => drop(r, i, sets, stars ? stars(r) : 5)); };

test('bestSet finds the same as trying every combination', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const key = TEAM[seed % 4], build = B.buildOf(key), sets = [build.sets[0][0], build.sets[1][0], 'GladiatorsFinale', 'EmblemOfSeveredFate'].slice(0, 2 + seed % 3), all = bag(seed, 20, sets), who = { key, level: [90, 80, 60][seed % 3] };
    const by = SLOTS.map(s => { const l = all.filter(a => a.slot === s); return l.length ? l : [null]; }); let top = 0;
    for (const a of by[0]) for (const b of by[1]) for (const c of by[2]) for (const d of by[3]) for (const e of by[4]) top = Math.max(top, B._score(key, build, who, [a, b, c, d, e]));
    const got = B.bestSet(all, key, { character: who }); near(B._score(key, build, who, Object.values(got.pieces)), top, 1e-9); assert.ok(got.exact);
  }
});

test('bestSet is quick with 1500 pieces', () => {
  const all = bag(5, 1500, Object.keys(SET_BONUS).slice(0, 45)); B.bestSet(all, 'Varesa');
  for (const key of TEAM) { const t = []; for (let i = 0; i < 3; i++) { const t0 = process.cpuUsage().user; const b = B.bestSet(all, key, { character: { key, level: 90 } }); t.push((process.cpuUsage().user - t0) / 1000); assert.ok(b.exact); } assert.ok(Math.min(...t) < 300, `${key} took ${t} ms`); }
});

test('bestSet leaves worn pieces alone unless allowed, and says why', () => {
  const all = bag(9, 300, ['LongNightsOath', 'GoldenTroupe', 'ObsidianCodex']); const mine = B.bestSet(all, 'Varesa'); for (const a of Object.values(mine.pieces)) a.on = 'Varesa';
  const other = B.bestSet(all, 'Fischl'), taken = B.bestSet(all, 'Fischl', { allowTaken: true }), safe = B.bestSet(all, 'Fischl', { allowTaken: true, others: ['Varesa'] });
  assert.ok(Object.values(other.pieces).every(a => a.on !== 'Varesa')); assert.ok(taken.score >= other.score); assert.equal(safe.score, other.score);
  const again = B.bestSet(all, 'Varesa'); assert.equal(again.gain, 0); assert.deepEqual(again.changes, []); assert.ok(again.why.length >= 1 && again.why.length <= 3);
  assert.equal(B.bestSet([], 'Varesa'), null); assert.equal(B.bestSet(all, 'Nobody'), null);
});

test('share gives every piece to one character only, the first chooses first', () => {
  const all = bag(3, 200, ['LongNightsOath', 'GoldenTroupe', 'NoblesseOblige']), roster = TEAM.map(key => ({ key, level: 90 })), out = B.share(all, roster, TEAM), ids = Object.values(out).flatMap(r => Object.values(r.pieces).filter(Boolean).map(a => a.id));
  assert.equal(new Set(ids).size, ids.length); assert.deepEqual(Object.keys(out), TEAM); assert.equal(out.Varesa.score, B.bestSet(all, 'Varesa', { character: roster[0], allowTaken: true }).score);
});

test('verdict: careful with food, short plain reasons', () => {
  const roster = TEAM.map(key => ({ key, level: 90 })), all = bag(21, 400, ['LongNightsOath', 'GoldenTroupe', 'NoblesseOblige', 'ArchaicPetra', 'RetracingBolide'], r => r() < .8 ? 5 : 4);
  const worn = B.share(all.slice(0, 120), roster, TEAM); for (const k in worn) for (const a of Object.values(worn[k].pieces)) if (a) a.on = k;
  const n = {}; for (const a of all) { const v = B.verdict(a, roster, all); n[v.verdict] = (n[v.verdict] || 0) + 1; assert.ok(v.reason.split(' ').length <= 12, v.reason); if (a.on) assert.ok(['keep', 'level'].includes(v.verdict)); }
  for (const k of ['wear', 'level', 'keep', 'feed']) assert.ok(n[k] > 0, k); assert.ok(n.feed / 400 < .7);
  const bad = piece('flower', 'hp', { def: 23, def_: 7.3, eleMas: 23, hp: 299 }, { set: 'RetracingBolide' }), nobody = [{ key: 'Varesa', level: 90 }];
  assert.equal(B.verdict(bad, nobody, all).verdict, 'feed'); assert.equal(B.verdict({ ...bad, lock: true }, nobody, all).verdict, 'keep'); assert.equal(B.verdict({ ...bad, on: 'Varesa' }, nobody, all).verdict, 'keep');
  // a CRIT circlet with a good small stat is never food, whoever he plays
  assert.notEqual(B.verdict(piece('circlet', 'critDMG_', { critRate_: 2.7, def: 16, hp: 209 }, { set: 'RetracingBolide', level: 0 }), nobody, all).verdict, 'feed');
  // clearly better than what she wears
  const old = piece('goblet', 'def_', { hp: 209 }, { id: 'old', on: 'Varesa', set: 'X' }); assert.equal(B.verdict(piece('goblet', 'electro_dmg_', { critRate_: 7.8, critDMG_: 14 }, { set: 'X' }), nobody, [old]).verdict, 'wear');
});

test('whoWants: the right set and stats come first', () => {
  const roster = TEAM.map(key => ({ key, level: 90 }));
  assert.equal(B.whoWants(piece('goblet', 'hydro_dmg_', { hp_: 11, critRate_: 7 }, { set: 'GoldenTroupe' }), roster)[0].key, 'Furina');
  assert.equal(B.whoWants(piece('circlet', 'critRate_', { critDMG_: 15, atk_: 9 }, { set: 'LongNightsOath' }), roster)[0].key, 'Varesa');
  assert.equal(B.whoWants(piece('circlet', 'heal_', { enerRech_: 12, atk_: 9 }, { set: 'NoblesseOblige' }), roster)[0].key, 'Charlotte');
});

test('nextUp: short list, free steps first', () => {
  const all = bag(8, 150, ['LongNightsOath', 'GoldenTroupe', 'NoblesseOblige']), roster = TEAM.map(key => ({ key, level: 90 })), first = B.nextUp(roster, all); assert.ok(first.length <= 5 && first[0].kind === 'swap' && first[0].resin === 0);
  const s = B.share(all, roster, TEAM); for (const k in s) for (const a of Object.values(s[k].pieces)) if (a) a.on = k;
  const later = B.nextUp(roster, all); assert.ok(later.some(x => x.kind === 'farm' && x.resin > 0 && x.gain > 0)); for (const x of later) assert.ok(x.text.length < 140 && !/undefined|NaN/.test(x.text), x.text);
});

test('builds.json: complete and sane', () => {
  const list = builds.list, statKeys = Object.keys(ROLL); assert.ok(Object.keys(list).length >= 125);
  for (const [key, all] of Object.entries(list)) for (const b of all) {
    assert.ok(b.sets.length && b.sets.every(([s, n]) => SET_BONUS[s] && n === 4), key + ' sets'); for (const s of ['sands', 'goblet', 'circlet']) assert.ok(b.main[s].length && b.main[s].every(k => MAIN_ODDS[s][k]), key + ' ' + s);
    assert.ok(Object.entries(b.subs).every(([k, w]) => statKeys.includes(k) && w > 0 && w <= 1), key + ' subs'); assert.ok(Object.values(b.subs).some(w => w >= .7), key); if (b.energy) assert.ok(b.energy[0] >= 100 && b.energy[1] > b.energy[0] && b.energy[1] <= 300, key + ' energy');
    assert.ok(b.note.length > 10 && b.note.length < 160 && !b.note.includes('!'), key + ' note'); assert.ok(['damage', 'support', 'heal', 'shield'].includes(b.kind));
  }
  if (real.characters) for (const k of Object.keys(real.characters.list)) assert.ok(list[k], 'no build for ' + k);
  if (real.weapons && real.characters) for (const [k, [b]] of Object.entries(list)) for (const w of [...b.weapons, ...b.free]) assert.equal(real.weapons.list[w]?.type, real.characters.list[k]?.weapon, k + ' ' + w);
  if (real.sets) for (const [k, [b]] of Object.entries(list)) for (const [s] of b.sets) assert.ok(real.sets.list[s], k + ' ' + s);
});

test('works with the real data files for every character', { skip: !(real.characters && real.weapons && real.sets) }, () => {
  B.setData({ ...real, builds }); const all = bag(2, 250, Object.keys(real.sets.list).filter(s => SET_BONUS[s]));
  for (const key of Object.keys(real.characters.list)) { const b = B.bestSet(all, key, { character: { key, level: 90 } }); assert.ok(b.exact && Number.isFinite(b.score) && b.score > 0, key); assert.ok(b.why.every(t => !/undefined|NaN/.test(t)), key + b.why); }
  setData();
});

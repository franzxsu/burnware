// Import and planning of characters. Run: node --test genshin/tests/characters.test.mjs
// The fixtures are cut from real answers of Enka.Network that lie in public repositories (kobinoisu/aboutme and Letanyan/Genshin_Team_Calc, both 2026,
// pizza-studio/PizzaHelperUnited, nikawamikan/genshin-status-image-builder from 2022). Names and UIDs are replaced.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { uid } from '../server/uid.mjs';
import { fromShowcase, fromGOOD, merge, samePiece, toGOOD } from '../js/characters/import.js';
import { advise, aim, days, goal, needs, onMap, resin } from '../js/characters/plan.js';

const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8'), file = (f) => JSON.parse(read(`../data/${f}.json`));
const data = Object.fromEntries(['characters', 'weapons', 'sets', 'materials', 'costs'].map((f) => [f, file(f)])), builds = file('builds').list;
const ask = (id, fetch) => uid(new URLSearchParams({ uid: id }), fetch), says = (body, status = 200, headers = {}) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
/** A fixture the way the app gets it: through the server part. */
const showcase = async (name) => { const raw = read(`fixtures/${name}.json`), a = await ask(JSON.parse(raw).uid, says(raw)); return JSON.parse(JSON.stringify(a.body)); };
const counts = (list) => Object.fromEntries(list.map((n) => [n.key, n.count]));
const someone = (key, more = {}) => ({ key, level: 1, ascension: 0, cons: 0, talents: { auto: 1, skill: 1, burst: 1 }, weapon: null, ...more });
const plain = (text) => { assert.ok(text.length > 20 && text.length < 330, text); assert.doesNotMatch(text, /!|undefined|NaN|null|\s{2}/); };

test('uid: checks the number before asking anybody', async () => {
  for (const bad of ['', '12345678', '012345678', '12345678901', 'furina']) {
    const a = await ask(bad, () => assert.fail('asked anyway')); assert.equal(a.status, 400); assert.equal(a.cache, 'no-store'); assert.match(a.body.error, /9 or 10 digits/);
  }
});

test('uid: asks Enka the way its rules want it, once until ttl is over', async () => {
  mock.timers.enable({ apis: ['Date'], now: 1e12 });
  try {
    const asked = [], fetch = async (url, o) => { asked.push([url, o.headers['user-agent']]); return says({ playerInfo: { nickname: 'A', level: 55, worldLevel: 8 }, avatarInfoList: [], ttl: 45 })(); };
    const a = await ask('800 000 100', fetch);
    assert.deepEqual(asked, [['https://enka.network/api/uid/800000100', 'GenshinCompanion/1.0 (+https://github.com/franzxsu/burnware)']]);
    assert.equal(a.cache, 'public, max-age=45, s-maxage=45');
    mock.timers.tick(30_000); assert.equal((await ask('800000100', fetch)).cache, 'public, max-age=15, s-maxage=15'); assert.equal(asked.length, 1);
    mock.timers.tick(16_000); await ask('800000100', fetch); assert.equal(asked.length, 2);
  } finally { mock.timers.reset(); }
});

test('uid: every error has a plain message that says what to do', async () => {
  mock.timers.enable({ apis: ['Date'], now: 1.1e12 }); // long ago, so that no waiting time is left over for the other tests
  try {
    const cases = [
      [400, { code: 'wrong_uid' }, 400, /9 or 10 digits/], [404, { code: 'not_found' }, 404, /No player has this UID/], [404, { code: 'profile_unavailable' }, 404, /Show Character Details/],
      [424, { code: 'maintenance' }, 424, /maintenance/], [500, { code: 'upstream_fail' }, 500, /few minutes/], [503, '<html>', 503, /not working/], [504, { code: 'upstream_timeout' }, 504, /did not answer/],
      [404, '', 404, /No player/], [403, 'no', 503, /not working/], [200, 'not json', 500, /could not read/],
    ];
    let id = 810000000; for (const [from, body, to, text] of cases) { const a = await ask(String(id++), says(body, from)); assert.equal(a.status, to); assert.match(a.body.error, text); assert.equal(a.cache, 'no-store'); plain(a.body.error); }
    const cut = await ask('810000050', async () => { throw new Error('connection reset'); }); assert.equal(cut.status, 503); plain(cut.body.error);
    // too fast: nobody asks again until the time is over, not even for another UID
    const busy = await ask('810000060', says('slow down', 429, { 'retry-after': '120' })); assert.equal(busy.status, 429); assert.equal(busy.body.wait, 120);
    mock.timers.tick(100_000); const held = await ask('810000061', () => assert.fail('asked anyway')); assert.equal(held.status, 429); assert.equal(held.body.wait, 20);
    mock.timers.tick(21_000); assert.equal((await ask('810000061', says({ playerInfo: {}, avatarInfoList: [] }))).status, 200);
  } finally { mock.timers.reset(); }
});

test('uid: says how to open the showcase when there is nothing to read', async () => {
  const hidden = await ask('820000001', says({ playerInfo: { nickname: 'A', level: 55, showAvatarInfoList: [{ avatarId: 10000089, level: 90 }] }, ttl: 60 }));
  assert.equal(hidden.status, 200); assert.match(hidden.body.hint, /details are hidden.*Edit Showcase.*Show Character Details/);
  const empty = await ask('820000002', says({ playerInfo: { nickname: 'A', level: 55 }, ttl: 60 })); assert.match(empty.body.hint, /showcase is empty/); plain(empty.body.hint);
  // the game hides some profiles, Enka then fills in a made-up player
  const odd = await ask('820000003', says({ profileUnavailable: true, playerInfo: { nickname: '???', level: 1 }, avatarInfoList: [], ttl: 60 }));
  assert.deepEqual(fromShowcase(odd.body, data).player, { name: '', ar: 0, wl: 0, uid: '820000003', region: '' });
});

test('showcase of 2026: characters, a Traveler, no doll', async () => {
  const small = await showcase('uid-7'); assert.ok(JSON.stringify(small).length < read('fixtures/uid-7.json').length * 0.7); assert.doesNotMatch(JSON.stringify(small), /signature|fightProp/);
  const s = fromShowcase(small, data);
  assert.deepEqual(s.player, { name: 'Player One', ar: 59, wl: 9, uid: '700000001', region: 'ASIA' }); assert.deepEqual(s.unknown, []);
  assert.deepEqual(s.characters.map((c) => c.key), ['Furina', 'Charlotte', 'TravelerCryo', 'Sandrone']);
  assert.deepEqual(s.characters[0], { key: 'Furina', level: 90, ascension: 6, cons: 0, talents: { auto: 1, skill: 10, burst: 10 }, weapon: { key: 'TheDockhandsAssistant', level: 90, ascension: 6, refine: 1 } });
  assert.equal(s.characters[1].cons, 4); assert.deepEqual(s.characters[1].weapon, { key: 'FavoniusCodex', level: 80, ascension: 5, refine: 3 });
  assert.deepEqual(s.characters[2].talents, { auto: 1, skill: 1, burst: 1 }); // the constellation bonus of 3 is not in it
  const { id, ...sands } = s.artifacts.find((a) => a.on === 'Furina' && a.slot === 'sands'); assert.match(id, /^[0-9a-z]{6}$/);
  assert.deepEqual(sands, { set: 'DisenchantmentInDeepShadow', slot: 'sands', stars: 5, level: 20, main: 'enerRech_', subs: [{ key: 'critDMG_', value: 15.5 }, { key: 'hp', value: 1016 }, { key: 'critRate_', value: 3.1 }, { key: 'atk_', value: 4.1 }], lock: false, on: 'Furina' });
  assert.equal(new Set(s.artifacts.map((a) => a.id)).size, s.artifacts.length); assert.ok(s.artifacts.every((a) => a.main && a.subs.every((x) => x.key && x.value > 0)));
});

test('showcase: Varesa in 2026, and an answer from 2022 without set ids', async () => {
  const v = fromShowcase(await showcase('uid-varesa'), data).characters[0];
  assert.deepEqual([v.key, v.talents, v.weapon.key], ['Varesa', { auto: 10, skill: 6, burst: 10 }, 'LostPrayerToTheSacredWinds']);
  const old = fromShowcase(await showcase('uid-2022'), data);
  assert.deepEqual(old.characters.map((c) => [c.key, c.ascension, c.cons, Object.values(c.talents).join('/')]), [['Noelle', 5, 6, '5/3/8'], ['Mona', 5, 1, '1/3/7'], ['TravelerDendro', 6, 4, '1/1/1']]); // Mona has a 4th skill id, her sprint
  assert.equal(old.artifacts.length, 15); assert.deepEqual(old.unknown, []);
});

test('showcase: things newer than our data are reported, not lost silently', () => {
  const s = fromShowcase({ playerInfo: {}, avatarInfoList: [{ avatarId: 10000999 }, { avatarId: 10000089, skillLevelMap: { 10891: 2 }, equipList: [{ itemId: 99999, weapon: { level: 1 } }, { itemId: 1, reliquary: { level: 1 }, flat: { equipType: 'EQUIP_RING', setId: 99 } }] }] }, data);
  assert.deepEqual(s.unknown, [{ what: 'character', id: 10000999 }, { what: 'weapon', id: 99999 }, { what: 'set', id: 99 }]);
  assert.deepEqual(s.characters, [{ key: 'Furina', level: 1, ascension: 0, cons: 0, talents: { auto: 2, skill: 1, burst: 1 }, weapon: { key: '', level: 1, ascension: 0, refine: 1 } }]);
});

const flower = (level, cr, cd, more = {}) => ({ id: 'mine', set: 'GoldenTroupe', slot: 'flower', stars: 5, level, main: 'hp', subs: [{ key: 'critRate_', value: cr }, { key: 'critDMG_', value: cd }, { key: 'atk', value: 18 }], lock: true, on: 'Furina', ...more });
test('samePiece: levelled up is the same, but only as far as levels allow', () => {
  const now = { ...flower(8, 7, 7.8), subs: [...flower(8, 7, 7.8).subs, { key: 'enerRech_', value: 5.8 }] };
  assert.ok(samePiece(flower(0, 3.5, 7.8), now)); // +8: the 4th line, then one line grew
  assert.ok(!samePiece(flower(4, 3.5, 7.8), now)); assert.ok(!samePiece(now, flower(0, 3.5, 7.8))); // too many changes, or backwards
  assert.ok(!samePiece(flower(20, 7, 14), flower(20, 10.5, 21))); // two finished pieces, one is just better
  assert.ok(samePiece(flower(20, 7, 14), flower(20, 7.1, 14))); assert.ok(!samePiece(flower(20, 7, 14), flower(20, 7, 14, { slot: 'plume' })));
});

test('merge: keeps what he typed, updates what the game says, no doubles', async () => {
  const now = fromShowcase(await showcase('uid-7'), data), real = now.artifacts.find((a) => a.on === 'Furina' && a.slot === 'flower');
  const before = { ...structuredClone(real), id: 'mine', level: 16, lock: true, note: 'nice', subs: real.subs.map((s) => (s.key === 'critRate_' ? { ...s, value: 12.4 } : s)) };
  const old = {
    player: { name: 'typed', server: 'asia' }, goals: { Furina: 1 },
    characters: [someone('Fischl', { level: 80 }), someone('Furina', { level: 70, pinned: true }), someone('TravelerAnemo', { talents: { auto: 6, skill: 2, burst: 2 } })],
    artifacts: [before, flower(20, 3.9, 7.8, { id: 'other' }), flower(0, 3.9, 7.8, { id: 'bag', on: 'Fischl' })],
  };
  const copy = structuredClone(old), m = merge(old, now), by = (k) => m.characters.find((c) => c.key === k), piece = (id) => m.artifacts.find((a) => a.id === id);
  assert.deepEqual(old, copy); // nothing is changed behind anybody's back
  assert.deepEqual(m.player, { name: 'Player One', server: 'asia', ar: 59, wl: 9, uid: '700000001', region: 'ASIA' }); assert.deepEqual(m.goals, { Furina: 1 });
  assert.equal(by('Fischl').level, 80); assert.equal(by('Furina').level, 90); assert.equal(by('Furina').pinned, true);
  assert.deepEqual([by('TravelerAnemo').level, by('TravelerAnemo').talents.auto, by('TravelerAnemo').weapon.key], [90, 6, 'LionsRoar']); // one person, one level, one weapon
  assert.deepEqual([piece('mine').level, piece('mine').lock, piece('mine').note, piece('mine').on], [20, true, 'nice', 'Furina']);
  assert.equal(piece('other').on, ''); assert.equal(piece('bag').on, 'Fischl');
  assert.equal(m.artifacts.length, now.artifacts.length + 2); assert.equal(m.unknown, undefined);
  assert.deepEqual(merge(m, now), m); assert.equal(merge({}, now).characters.length, 4);
});

test('GOOD: out and in again gives the same', async () => {
  const now = fromShowcase(await showcase('uid-7'), data), good = toGOOD({ ...now, weapons: [{ key: 'SacrificialSword', level: 1, ascension: 0, refine: 1 }] });
  assert.deepEqual([good.format, good.version], ['GOOD', 3]); assert.ok(good.artifacts.some((a) => a.location === 'Traveler'));
  assert.deepEqual(good.weapons.at(-1), { key: 'SacrificialSword', level: 1, ascension: 0, refinement: 1, location: '', lock: false });
  const back = fromGOOD(JSON.parse(JSON.stringify(good)));
  assert.deepEqual(back.characters, now.characters); assert.deepEqual(back.artifacts, now.artifacts); assert.deepEqual(back.weapons, [{ key: 'SacrificialSword', level: 1, ascension: 0, refine: 1 }]);
  assert.throws(() => fromGOOD({ format: 'other' }), /not a GOOD file/);
  const thin = fromGOOD({ format: 'GOOD', version: 1, source: 'x', artifacts: [{ setKey: 'GoldenTroupe', slotKey: 'plume', level: 0, rarity: 5, mainStatKey: 'atk', location: '', lock: true, substats: [{ key: '', value: 0 }, { key: 'hp', value: 299 }] }] });
  assert.deepEqual(thin.artifacts[0].subs, [{ key: 'hp', value: 299 }]); assert.deepEqual(thin.characters, []);
});

// Known totals. Costs: genshin-db and the game's own tables; again on oneesports.gg (420,000 Mora to ascend, 225,000 for a 5-star weapon) and bittopup.com (3 / 21 / 38 books, 6 weekly drops, 1,652,500 Mora).
test('needs: one character from 1 to 90', () => {
  assert.deepEqual(counts(needs(someone('Furina'), { level: 90 }, data)), {
    Mora: 420000 + 8362650 / 5, HerosWit: 419, VarunadaLazuriteSliver: 1, VarunadaLazuriteFragment: 9, VarunadaLazuriteChunk: 9, VarunadaLazuriteGemstone: 6,
    WaterThatFailedToTranscend: 46, LakelightLily: 168, WhopperflowerNectar: 18, ShimmeringNectar: 30, EnergyNectar: 36,
  });
});

test('needs: one talent from 1 to 10, and only that', () => {
  const top = someone('Furina', { level: 90, ascension: 6 });
  assert.deepEqual(counts(needs(top, { talents: { skill: 10 } }, data)), { Mora: 1652500, WhopperflowerNectar: 6, ShimmeringNectar: 22, EnergyNectar: 31, TeachingsOfJustice: 3, GuideToJustice: 21, PhilosophiesOfJustice: 38, LightlessMass: 6, CrownOfInsight: 1 });
  assert.equal(counts(needs(top, { talents: { auto: 10, skill: 10, burst: 10 } }, data)).Mora, 4957500); assert.deepEqual(needs(top, {}, data), []); assert.deepEqual(needs(top, { level: 80, talents: { skill: 1 } }, data), []);
});

test('needs: a weapon from 1 to 90, four and five stars', () => {
  const at = (key) => needs(someone('Furina', { weapon: { key, level: 1, ascension: 0, refine: 1 } }), { weapon: { level: 90 } }, data), of = (l, kind) => l.filter((n) => n.kind === kind).map((n) => n.count);
  const four = at('FleuveCendreFerryman'), five = at('SplendorOfTranquilWaters');
  assert.deepEqual([of(four, 'mora'), of(four, 'weaponDomain'), of(four, 'elite'), of(four, 'common'), four.find((n) => n.kind === 'weaponExp').exp], [[150000 + 604265], [3, 9, 9, 4], [15, 18, 27], [10, 15, 18], 6042650]);
  assert.deepEqual([of(five, 'mora'), of(five, 'weaponDomain'), of(five, 'elite'), of(five, 'common'), of(five, 'weaponExp')], [[225000 + 906445], [5, 14, 14, 6], [23, 27, 41], [15, 23, 27], [907]]);
});

test('needs: the last stretch, worked out by hand', () => {
  // ascend at 80: 120,000 Mora; 80 to 90: 3,423,125 EXP = 684,625 Mora; Skill 8 to 9: 450,000 Mora
  const list = needs(someone('Furina', { level: 80, ascension: 5, talents: { auto: 1, skill: 8, burst: 8 } }), { level: 90, talents: { skill: 9 } }, data);
  assert.deepEqual(counts(list), { Mora: 1254625, HerosWit: 172, VarunadaLazuriteGemstone: 6, WaterThatFailedToTranscend: 20, LakelightLily: 60, EnergyNectar: 24 + 9, PhilosophiesOfJustice: 12, LightlessMass: 2 });
  // World Level 8. Boss 20 / 2.56 = 8 runs; books 12 x 9 / 10.12 = 11; weekly 2 / 1.13 = 2; EXP / 122,500 = 28; Mora less what the others bring (48,000 + 26,125 + 16,200) / 60,000 = 20
  const r = resin(list, 8); assert.deepEqual(r.runs.map((x) => [x.kind, x.runs, x.resin]), [['boss', 8, 320], ['book', 11, 220], ['weekly', 2, 60], ['exp', 28, 560], ['mora', 20, 400]]);
  assert.deepEqual([r.resin, r.days, r.weeks], [1560, 9, 2]); assert.deepEqual([r.runs[2].low, r.runs[2].high], [1, 3]); assert.equal(resin(list, 9).runs[0].runs, 7); assert.deepEqual(resin([], 8), { resin: 0, days: 0, weeks: 0, runs: [] });
});

test('resin: high books can not be turned back into low ones', () => {
  // Skill 1 to 6 needs 3 / 21 / 0 books: (3 + 63) / (2.2 + 3 x 1.98) = 8.1, so 9 runs. Counting the 4-star books as well would say 7.
  assert.equal(resin(needs(someone('Furina', { level: 90, ascension: 6 }), { talents: { skill: 6 } }, data)).runs.find((r) => r.kind === 'book').runs, 9);
});

test('goal: a talent needs an ascension, an ascension needs a level', () => {
  const g = goal(someone('Furina', { level: 70, ascension: 4, talents: { auto: 1, skill: 6, burst: 6 } }), { talents: { skill: 9 } }, data); assert.deepEqual([g.level, g.ascension, g.talents.skill], [80, 6, 9]);
  const h = goal(someone('Furina'), { level: 80 }, data); assert.deepEqual([h.level, h.ascension], [80, 5]); // 80/80, one more ascension only if asked for
  const w = goal(someone('Furina', { weapon: { key: 'DullBlade', level: 1, ascension: 0, refine: 1 } }), { weapon: { level: 90 } }, data).weapon; assert.deepEqual([w.level, w.ascension], [70, 4]);
  assert.equal(goal(someone('Furina', { level: 100, ascension: 6 }), { level: 90 }, data).level, 100);
});

test('needs: Travelers take three books in turn and have their own exceptions', () => {
  const top = { level: 90, ascension: 6 }, of = (key, t) => counts(needs(someone(key, top), { talents: t }, data));
  const anemo = of('TravelerAnemo', { burst: 5 }); assert.deepEqual([anemo.TeachingsOfFreedom, anemo.GuideToResistance, anemo.GuideToBallad, anemo.GuideToFreedom, anemo.DiviningScroll], [3, 2, 4, 6, 6]);
  assert.equal(of('TravelerGeo', { auto: 2 }).TeachingsOfFreedom, 3); assert.equal(of('TravelerGeo', { skill: 2 }).TeachingsOfProsperity, 3);
  assert.equal(of('TravelerPyro', { skill: 10 }).TheCornerstoneOfStarsAndFlames, 4); assert.equal(of('TravelerAnemo', { skill: 10 }).DvalinsSigh, 6);
});

test('needs: every character and every weapon adds up', () => {
  for (const key of Object.keys(data.characters.list)) {
    const list = needs(someone(key), { level: 90, talents: { auto: 10, skill: 10, burst: 10 } }, data), sum = (kind) => list.filter((n) => n.kind === kind).reduce((s, n) => s + n.count, 0);
    assert.deepEqual([list[0].count, sum('gem'), sum('boss'), sum('local'), sum('common'), sum('book'), sum('crown')], [2092530 + 4957500, 25, key.startsWith('Traveler') ? 0 : 46, 168, 84 + 177, 186, 3], key);
    assert.ok(list.every((n) => n.name && n.kind && Number.isInteger(n.count)), key);
  }
  for (const [key, w] of Object.entries(data.weapons.list)) if (w.mats) assert.ok(needs(someone('Furina'), { weapon: { key, level: 90 } }, data).every((n) => n.name && n.count > 0), key);
});

test('days and onMap', () => {
  const list = needs(someone('Furina', { weapon: { key: 'FleuveCendreFerryman', level: 1, ascension: 0, refine: 1 } }), { level: 90, talents: { skill: 9 }, weapon: { level: 90 } }, data);
  assert.deepEqual(days(list, 2).today.map((n) => n.key), ['TeachingsOfJustice', 'GuideToJustice', 'PhilosophiesOfJustice']); // Tuesday
  assert.ok(days(list, 0).later.length === 0 && days(list, 3).today.length === 0); assert.equal(days(list, 3).later.find((n) => n.kind === 'book').next, 5); assert.equal(days(list, 6).later[0].next, 0); // Sunday: everything is open
  assert.ok(days(list, 3).always.some((n) => n.key === 'LakelightLily'));
  assert.deepEqual(onMap(list).slice(0, 2), [548, 553]); assert.ok(onMap(list).includes(47)); assert.equal(new Set(onMap(list)).size, onMap(list).length);
  const other = structuredClone(data); for (const m of Object.values(other.materials.list)) { m.labels = m.map; delete m.map; } assert.deepEqual(onMap(needs(someone('Furina'), { level: 90 }, other)), onMap(needs(someone('Furina'), { level: 90 }, data)));
});

test('advise: first things first, in plain words', () => {
  const ferry = { key: 'FleuveCendreFerryman', level: 60, ascension: 4, refine: 1 }, furina = someone('Furina', { level: 80, ascension: 5, talents: { auto: 1, skill: 6, burst: 6 }, weapon: ferry });
  const steps = advise(furina, builds.Furina[0], data); assert.deepEqual(steps.map((s) => s.id), ['weapon-70', 'level-80', 'weapon-80', 'first-8', 'weapon-90', 'first-9', 'second-8', 'level-90', 'auto']);
  assert.equal(steps[3].text, 'Raise the Elemental Skill to 8: it does most of the damage.'); assert.deepEqual(steps[3].target, { talents: { skill: 8 } });
  assert.deepEqual([steps[3].title, steps[3].why], ['Elemental Skill to 8', 'It does most of the damage.']);
  assert.deepEqual(aim(furina, builds.Furina[0], data), { level: 90, ascension: 6, talents: { auto: 1, skill: 9, burst: 8 }, weapon: { level: 90, ascension: 6 } }); assert.deepEqual(aim(someone('Venti'), builds.Venti[0], data).talents, { auto: 1, skill: 6, burst: 6 });
  // the steps together cost what the whole way costs (each one rounds up its runs)
  const whole = resin(needs(furina, { level: 90, talents: { skill: 9, burst: 8 }, weapon: { level: 90 } }, data)).resin, sum = steps.reduce((s, x) => s + x.resin, 0); assert.ok(sum >= whole && sum < whole * 1.25, `${sum} for ${whole}`);
  assert.match(advise(someone('Charlotte'), builds.Charlotte[0], data).find((s) => s.id === 'first-6').text, /Elemental Burst to 6: the healing comes from it/);
  assert.match(advise({ ...furina, weapon: { ...ferry, key: 'CoolSteel' } }, builds.Furina[0], data)[0].text, /^Cool Steel is not among/);
  assert.match(advise(someone('Furina'), null, data).find((s) => s.id === 'talents').text, /no checked order/); // nothing made up without build data
});

test('advise: works for everybody', () => {
  for (const [key, list] of Object.entries(builds)) for (const b of list) for (const c of [someone(key, { weapon: { key: b.free?.[0] ?? b.weapons[0], level: 1, ascension: 0, refine: 1 } }), someone(key, { level: 90, ascension: 6, talents: { auto: 10, skill: 10, burst: 10 } })]) {
    const steps = advise(c, b, data); if (c.level === 90) assert.deepEqual(steps.filter((s) => s.target), [], key); else assert.ok(steps.length > 5, key);
    for (const s of steps) { plain(s.text); assert.ok(s.title && s.title.length < 48 && /^[A-Z].*\.$/.test(s.why), `${s.title} | ${s.why}`); assert.ok(!s.target || needs(c, s.target, data).length, `${key} ${s.id}`); }
  }
});

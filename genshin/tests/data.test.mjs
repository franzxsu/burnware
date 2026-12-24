// Checks genshin/data/{characters,weapons,sets,materials,costs}.json. No network.
// Run: node --test genshin/tests/data.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { brokenLinks, goodKey, sharedWords, shrinks, toText } from '../tools/update-data.mjs';

const url = name => new URL(`../data/${name}.json`, import.meta.url);
const read = name => JSON.parse(fs.readFileSync(url(name), 'utf8'));
const files = Object.fromEntries(['characters', 'weapons', 'sets', 'materials', 'costs'].map(n => [n, read(n)]));
const [C, W, S, M] = [files.characters.list, files.weapons.list, files.sets.list, files.materials.list];
const costs = files.costs;

const ELEMENTS = ['anemo', 'geo', 'electro', 'dendro', 'hydro', 'pyro', 'cryo'];
const TYPES = ['sword', 'claymore', 'polearm', 'bow', 'catalyst'];
const STATS = ['hp_', 'atk_', 'def_', 'eleMas', 'enerRech_', 'heal_', 'critRate_', 'critDMG_', 'physical_dmg_', ...ELEMENTS.map(e => `${e}_dmg_`)];
const KINDS = ['gem', 'boss', 'local', 'common', 'book', 'weekly', 'weaponDomain', 'elite', 'ore', 'exp', 'weaponExp', 'crown', 'mora'];
const sum = list => list.reduce((a, b) => a + b, 0);

test('one game version in all files, and everybody is there', () => {
  for (const f of Object.values(files)) assert.equal(f.version, files.characters.version);
  assert.match(files.characters.version, /^\d+\.\d+$/);
  assert.ok(Object.keys(C).length >= 131);
  assert.ok(Object.keys(W).length >= 257);
  assert.ok(Object.keys(S).length >= 65);
  assert.ok(Object.keys(M).length >= 530);
  for (const e of ['Anemo', 'Geo', 'Electro', 'Dendro', 'Hydro', 'Pyro', 'Cryo']) assert.ok(C[`Traveler${e}`], e);
  for (const k of ['Danica', 'Anastasya', 'Vesna', 'Sandrone', 'Columbina', 'Varesa', 'Furina', 'Charlotte', 'Fischl']) assert.ok(C[k], k);
});

test('characters have the agreed shape', () => {
  const fresh = [];
  for (const [key, c] of Object.entries(C)) {
    if (!key.startsWith('Traveler')) assert.equal(goodKey(c.name), key);
    assert.ok(Number.isInteger(c.id) && c.name && c.since, key);
    assert.ok(ELEMENTS.includes(c.element) && TYPES.includes(c.weapon) && [4, 5].includes(c.stars), key);
    assert.ok(STATS.includes(c.up), key);
    assert.ok(c.base.hp > 8000 && c.base.hp < 17000 && c.base.atk > 90 && c.base.atk < 420 && c.base.def > 350 && c.base.def < 1100 && c.base.up > 5, key);
    assert.match(c.icon, /^UI_AvatarIcon_\w+$/);
    if (c.skills) assert.equal(c.skills.length, 3, key); else fresh.push(key); // Enka needs some days for a new character
    for (const k of ['gem', 'local', 'common', 'book', 'weekly']) assert.ok(c.mats[k], `${key} ${k}`);
    if (!key.startsWith('Traveler')) assert.equal(M[c.mats.boss].kind, 'boss');
    for (const k of ['gem', 'local', 'common', 'weekly']) assert.equal(M[c.mats[k]].kind, k, `${key} ${k}`);
  }
  assert.ok(fresh.length < 6, `no skill ids: ${fresh}`);
  assert.equal(new Set(Object.values(C).filter(c => !c.ids).map(c => c.id)).size, Object.values(C).filter(c => !c.ids).length, 'ids are unique');
});

test('weapons have the agreed shape', () => {
  for (const [key, w] of Object.entries(W)) {
    assert.equal(goodKey(w.name), key);
    assert.ok(TYPES.includes(w.type) && w.stars >= 1 && w.stars <= 5 && w.atk > 100 && w.atk < 800, key);
    if (w.sub) assert.ok(STATS.includes(w.sub.key) && w.sub.value > 0, key);
    else assert.ok(w.stars < 3, `${key} has no second stat`);
    assert.match(w.icon, /^UI_EquipIcon_\w+$/);
    if (w.mats) for (const k of ['weaponDomain', 'elite', 'common']) assert.equal(M[w.mats[k]].kind, k, `${key} ${k}`);
  }
  const free = Object.keys(W).filter(k => !W[k].mats); for (const k of ['ExaiphanesBlade', 'PrizedIsshinBlade']) assert.ok(free.includes(k));
  assert.ok(free.length < 6, `only quest weapons need nothing: ${free}`);
});

test('sets have icons, piece names, a place and short notes', () => {
  const fresh = [];
  for (const [key, s] of Object.entries(S)) {
    assert.equal(goodKey(s.name), key);
    const slots = 'one' in s ? ['circlet'] : ['flower', 'plume', 'sands', 'goblet', 'circlet'];
    assert.deepEqual(Object.keys(s.icon), slots);
    assert.deepEqual(Object.keys(s.pieces), slots);
    for (const i of Object.values(s.icon)) assert.match(i, new RegExp(`^UI_RelicIcon_${s.id}_[1-5]$`));
    if (!('one' in s ? s.one : s.two && s.four)) fresh.push(key); // the newest ones wait for a note in tools/notes.json
    if (s.stars.includes(5) && !(s.domain || s.from)) fresh.push(`${key} (where from)`);
  }
  assert.ok(fresh.length < 6, `no note: ${fresh}`);
});

test('notes are short plain sentences', () => {
  const notes = [...Object.values(W).map(w => w.note), ...Object.values(S).flatMap(s => [s.one, s.two, s.four])].filter(Boolean);
  for (const n of notes) {
    assert.ok(n.length <= 90, n);
    assert.doesNotMatch(n, /!|undefined|\{|<|\bnull\b/, n);
  }
  assert.deepEqual(Object.keys(W).filter(k => [3, 4].includes(W[k].stars) && !W[k].note), [], '3 and 4 star weapons without a note');
});

test('materials: kinds, weekdays, places and map labels', () => {
  for (const [key, m] of Object.entries(M)) {
    assert.equal(goodKey(m.name), key);
    assert.ok(KINDS.includes(m.kind), key);
    assert.match(m.icon, /^UI_\w+$/);
    if (['book', 'weaponDomain'].includes(m.kind)) {
      assert.equal(m.days.length, 3, key);
      assert.ok(m.days.includes(0) && m.domain && m.region, key);
      assert.ok(['1,4', '2,5', '3,6'].includes(m.days.filter(Boolean).join()), key);
    } else assert.ok(m.from || m.region, `${key}: where from`);
    if (['local', 'boss', 'common', 'elite', 'ore'].includes(m.kind)) assert.ok(m.map?.length && m.map.every(Number.isInteger), `${key} has no map label`);
  }
  const tiers = {};
  for (const [key, m] of Object.entries(M)) if (m.family) (tiers[m.family] ??= []).push([m.kind, m.stars, key]);
  for (const [name, t] of Object.entries(tiers)) {
    assert.equal(new Set(t.map(x => x[0])).size, 1, `${name} mixes kinds`);
    assert.equal(t.length, ['gem', 'weaponDomain'].includes(t[0][0]) ? 4 : 3, name);
    assert.deepEqual(t.map(x => x[1]), t.map((x, i) => t[0][1] + i), `${name} is not in order`);
  }
  for (const kind of ['gem', 'book', 'common', 'elite', 'weaponDomain']) assert.ok(Object.values(M).filter(m => m.kind === kind).every(m => m.family), kind);
});

test('every key points to something', () => {
  assert.deepEqual(brokenLinks(files), []);
  for (const m of Object.values(M)) for (const g of m.gems ?? []) assert.ok(Object.values(M).some(x => x.kind === 'gem' && x.family === g), g);
  for (const k of [...Object.keys(costs.expItems), ...Object.keys(costs.weaponExpItems), 'Mora', 'CrownOfInsight']) assert.ok(M[k], k);
});

test('cost tables add up to the known totals', () => {
  assert.equal(costs.ascension.length, 6);
  assert.equal(costs.talent.length, 9);
  const total = (rows, k, i) => sum(rows.map(r => (i === undefined ? r[k] : r[k][i])));
  assert.equal(total(costs.ascension, 'mora'), 420000);
  assert.deepEqual([0, 1, 2, 3].map(i => total(costs.ascension, 'gem', i)), [1, 9, 9, 6]);
  assert.equal(total(costs.ascension, 'boss'), 46);
  assert.equal(total(costs.ascension, 'local'), 168);
  assert.deepEqual([0, 1, 2].map(i => total(costs.ascension, 'common', i)), [18, 30, 36]);
  assert.equal(total(costs.talent, 'mora'), 1652500);
  assert.deepEqual([0, 1, 2].map(i => total(costs.talent, 'book', i)), [3, 21, 38]);
  assert.equal(total(costs.talent, 'weekly'), 6);
  assert.equal(total(costs.talent, 'crown'), 1);
  assert.equal(costs.levelExp.length, 89);
  assert.equal(sum(costs.levelExp), 8362650);
  assert.deepEqual([3, 4, 5].map(s => sum(costs.weaponExp[s])), [3988200, 6042650, 9064450]);
  for (const s of [1, 2, 3, 4, 5]) {
    assert.equal(costs.weaponExp[s].length, 89);
    assert.equal(costs.weapon[s].length, s < 3 ? 4 : 6);
    for (const row of costs.weapon[s]) assert.deepEqual([row.weaponDomain.length, row.elite.length, row.common.length], [4, 3, 3]);
  }
  assert.deepEqual(costs.expItems, { WanderersAdvice: 1000, AdventurersExperience: 5000, HerosWit: 20000 });
  assert.deepEqual(costs.weaponExpItems, { EnhancementOre: 400, FineEnhancementOre: 2000, MysticEnhancementOre: 10000 });
});

// Each of these was looked up in genshin-db and in a second source (named behind it).
test('facts checked in two sources', () => {
  const who = (k, ...want) => assert.deepEqual([C[k].element, C[k].weapon, C[k].up, C[k].base.up, C[k].stars, C[k].region], want, k);
  who('Furina', 'hydro', 'sword', 'critRate_', 19.2, 5, 'Fontaine'); // genshin-optimizer
  who('Varesa', 'electro', 'catalyst', 'critRate_', 19.2, 5, 'Natlan'); // genshin-optimizer
  who('Fischl', 'electro', 'bow', 'atk_', 24, 4, 'Mondstadt'); // genshin-optimizer
  who('Charlotte', 'cryo', 'catalyst', 'atk_', 24, 4, 'Fontaine'); // genshin-optimizer
  who('Anastasya', 'cryo', 'bow', 'critDMG_', 38.4, 5, 'Snezhnaya'); // Enka
  assert.equal(Math.round(C.Furina.base.hp), 15307); // paimon-moe
  assert.equal(C.Danica.id, 10000147); // HoYoLAB map
  assert.deepEqual([Math.round(W.FleuveCendreFerryman.atk), W.FleuveCendreFerryman.sub], [510, { key: 'enerRech_', value: 45.9 }]); // genshin-optimizer
  assert.equal(M[C.Furina.mats.book].family, 'Justice'); // paimon-moe
  assert.deepEqual([M.PhilosophiesOfJustice.days, M.PhilosophiesOfJustice.domain], [[2, 5, 0], 'Pale Forgotten Glory']); // paimon-moe (days)
  assert.deepEqual([C.Furina.mats.boss, M[C.Furina.mats.boss].from, M[C.Furina.mats.boss].map], ['WaterThatFailedToTranscend', 'Hydro Tulpa', [553]]); // HoYoLAB map
  assert.deepEqual([M[C.Varesa.mats.local].name, M[C.Varesa.mats.local].map], ['Skysplit Gembloom', [673]]); // HoYoLAB map
  assert.deepEqual(C.TravelerAnemo.mats.book.map(k => M[k].family), ['Freedom', 'Resistance', 'Ballad']); // genshin-optimizer
  assert.deepEqual(C.TravelerPyro.talentMats.weeklyCount, [1, 1, 1, 1]); // genshin-optimizer
  assert.deepEqual(C.TravelerGeo.talentMats.normal.book, C.TravelerAnemo.mats.book); // genshin-optimizer
  assert.deepEqual(S.GoldenTroupe.stars, [4, 5]); // genshin-optimizer
});

test('the files stay small', () => {
  const bytes = Object.keys(files).map(n => fs.statSync(url(n)).size);
  assert.ok(sum(bytes) < 400 * 1024, `${sum(bytes)} bytes`);
});

test('names become GOOD keys, families find their shared words', () => {
  assert.equal(goodKey('Fleuve Cendre Ferryman'), 'FleuveCendreFerryman');
  assert.equal(goodKey("Amos' Bow"), 'AmosBow');
  assert.equal(goodKey('Ocean-Hued Clam'), 'OceanHuedClam');
  assert.equal(goodKey('Nighttime Whispers in the Echoing Woods'), 'NighttimeWhispersInTheEchoingWoods');
  assert.equal(goodKey('"Tourbillon Device"'), 'TourbillonDevice');
  assert.equal(sharedWords(['Teachings of Justice', 'Guide to Justice', 'Philosophies of Justice']), 'Justice');
  assert.equal(sharedWords(["Boreal Wolf's Milk Tooth", "Boreal Wolf's Cracked Tooth", "Boreal Wolf's Nostalgia"]), 'Boreal Wolf');
});

test('the update refuses broken or much smaller data', () => {
  assert.deepEqual(shrinks(files, files), []);
  assert.deepEqual(shrinks(files, {}), [], 'the first run is fine');
  const half = structuredClone(files);
  half.weapons.list = Object.fromEntries(Object.entries(W).slice(0, 120));
  assert.ok(shrinks(half, files).some(r => r.startsWith('weapons.json would have only 120')));
  assert.ok(shrinks(half, {}).length, 'even without old files');
  const older = structuredClone(files);
  older.characters.version = '7.2';
  assert.ok(shrinks(older, files).some(r => r.includes('7.2')));
  assert.deepEqual(JSON.parse(toText(files.sets)), files.sets);
});

test('the first set is the one the guides put first', () => {
  const list = read('builds').list;
  for (const [who, set] of Object.entries({ Varesa: 'LongNightsOath', Furina: 'GoldenTroupe', Fischl: 'GoldenTroupe', Charlotte: 'NoblesseOblige', RaidenShogun: 'EmblemOfSeveredFate', Mavuika: 'ObsidianCodex', Neuvillette: 'MarechausseeHunter', HuTao: 'CrimsonWitchOfFlames', Escoffier: 'GoldenTroupe', Wanderer: 'DesertPavilionChronicle', SangonomiyaKokomi: 'OceanHuedClam', KukiShinobu: 'FlowerOfParadiseLost', Nahida: 'DeepwoodMemories', Yelan: 'EmblemOfSeveredFate', Xilonen: 'ScrollOfTheHeroOfCinderCity', KaedeharaKazuha: 'ViridescentVenerer', Zhongli: 'TenacityOfTheMillelith' })) assert.equal(list[who][0].sets[0][0], set, who);
});

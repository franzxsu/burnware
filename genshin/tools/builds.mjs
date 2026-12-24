// Makes data/builds.json: what every character wants from artifacts and weapons.
//
//   node genshin/tools/builds.mjs <sources folder> [data folder]
//
// The sources folder holds shallow clones (see data/SOURCES.md or the list below):
//   agd/    DimbreathBot/AnimeGameData             the game's own recommendations for newer characters, craftable weapons
//   miao/   yoimiya-kokomi/miao-plugin (MIT)       how much each small stat counts, 0..100
//   kqm/    mchabib/genshin-build-checker          names and numbers out of the KQM quick guides
//   rater/  StaZzeRboY/genshin-artifact-rater-data sets and main stats out of the KQM quick guides, newer
// Only names and numbers are taken. Roles, scaling and every sentence are our own (table WHO and HIS below).
// Nothing of the clones is ever run, only read.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [SRC, DATA = path.join(HERE, '../data')] = process.argv.slice(2).filter(a => a !== '-v');
if (!SRC) { console.error('usage: node genshin/tools/builds.mjs <sources folder> [data folder]'); process.exit(1); }
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const from = (...p) => path.join(SRC, ...p);
const table = n => read(from('agd/ExcelBinOutput', n + '.json'));
const plain = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const chars = read(path.join(DATA, 'characters.json')), weapons = read(path.join(DATA, 'weapons.json')), sets = read(path.join(DATA, 'sets.json'));
const setKey = n => Object.keys(sets.list).find(k => plain(k) === plain(n) || plain(sets.list[k].name) === plain(n));

// role, what the damage / healing / shield grows with, main kind of hit.
// Scaling is read off the talent tables: 'atk+2eleMas' means each point of mastery is worth two points of ATK.
const WHO = {
  Albedo: 'side def skill', Alhaitham: 'main atk+2eleMas skill', Aloy: 'side atk burst', Amber: 'support atk burst', AratakiItto: 'main atk+0.98def charged',
  Arlecchino: 'main atk normal', Baizhu: 'heal hp -', Barbara: 'heal hp -', Beidou: 'side atk burst', Bennett: 'heal hp -', Candace: 'support hp burst',
  Charlotte: 'heal atk -', Chasca: 'main atk charged', Chevreuse: 'heal hp -', Chiori: 'side atk+1.25def skill', Chongyun: 'side atk burst', Citlali: 'shield eleMas -',
  Clorinde: 'main atk normal', Collei: 'side atk burst', Cyno: 'main atk normal', Dehya: 'support hp burst', Diluc: 'main atk normal', Diona: 'heal hp -',
  Dori: 'heal hp -', Emilie: 'side atk skill', Escoffier: 'side atk skill', Eula: 'main atk burst', Faruzan: 'support atk burst', Fischl: 'side atk skill',
  Freminet: 'main atk skill', Furina: 'side hp skill', Gaming: 'main atk plunge', Ganyu: 'main atk charged', Gorou: 'support def -', HuTao: 'main atk+0.06hp charged',
  Iansan: 'support atk -', Ifa: 'heal eleMas react', Jean: 'heal atk -', Kachina: 'side def skill', KaedeharaKazuha: 'support eleMas react', Kaeya: 'side atk burst',
  KamisatoAyaka: 'main atk burst', KamisatoAyato: 'main atk normal', Kaveh: 'main eleMas react', Keqing: 'main atk charged', Kinich: 'main atk skill', Kirara: 'shield hp -',
  Klee: 'main atk charged', KujouSara: 'support atk burst', KukiShinobu: 'heal eleMas react', LanYan: 'shield atk -', Layla: 'shield hp -', Lisa: 'side atk burst',
  Lynette: 'support atk burst', Lyney: 'main atk charged', Mavuika: 'main atk burst', Mika: 'heal hp -', Mona: 'support atk burst', Mualani: 'main hp normal',
  Nahida: 'side atk+2eleMas skill', Navia: 'main atk skill', Neuvillette: 'main hp charged', Nilou: 'side hp react', Ningguang: 'main atk charged',
  Noelle: 'main atk+0.68def normal', Ororon: 'side atk burst', Qiqi: 'heal atk -', RaidenShogun: 'main atk burst', Razor: 'main atk normal', Rosaria: 'side atk burst',
  SangonomiyaKokomi: 'heal hp -', Sayu: 'heal atk -', Sethos: 'main atk+eleMas charged', Shenhe: 'support atk -', ShikanoinHeizou: 'main atk skill', Sigewinne: 'heal hp -',
  Skirk: 'main atk normal', Sucrose: 'support eleMas react', Tartaglia: 'main atk normal', Thoma: 'shield hp -', Tighnari: 'main atk charged', Varesa: 'main atk plunge',
  Venti: 'support eleMas react', Wanderer: 'main atk normal', Wriothesley: 'main atk normal', Xiangling: 'side atk burst', Xianyun: 'heal atk -', Xiao: 'main atk plunge',
  Xilonen: 'support def -', Xingqiu: 'side atk burst', Xinyan: 'side atk burst', YaeMiko: 'side atk skill', Yanfei: 'main atk charged', Yaoyao: 'heal hp -', Yelan: 'side hp burst',
  Yoimiya: 'main atk normal', YumemizukiMizuki: 'main eleMas react', YunJin: 'support def -', Zhongli: 'shield hp -',
  TravelerAnemo: 'support atk burst', TravelerGeo: 'side atk burst', TravelerElectro: 'side atk burst', TravelerDendro: 'side atk burst', TravelerHydro: 'side atk skill',
  TravelerPyro: 'side atk skill', TravelerCryo: 'side atk special',
  // from here on: newer characters; the game itself recommends their stats. 'special' = Lunar or Stellar reaction damage
  Dahlia: 'shield hp -', Ineffa: 'side atk special', Lauma: 'support eleMas special', Flins: 'main atk special', Aino: 'support eleMas react', Nefer: 'main eleMas special',
  Durin: 'side atk burst', Jahoda: 'heal atk -', Columbina: 'side hp special', Zibai: 'main def special', Illuga: 'support eleMas -', Varka: 'main atk normal',
  Linnea: 'side def special', Lohen: 'main atk normal', Nicole: 'shield atk -', Prune: 'support atk -', Sandrone: 'main atk special', Mitya: 'dealer eleMas special',
  Valeriy: 'shield atk -', Vodyanitsa: 'heal hp -', Vesna: 'dealer atk special', Danica: 'shield atk -', Alyosha: 'support atk -', Anastasya: 'dealer atk special', Odette: 'side atk special',
};
const ROLE = { main: 'Main damage', side: 'Side damage', dealer: 'Damage', support: 'Support', heal: 'Healer', shield: 'Shield' };
const KIND = { main: 'damage', side: 'damage', dealer: 'damage', support: 'support', heal: 'heal', shield: 'shield' };

// Checked by hand for the characters he plays: both guides and the weight table were compared, and the
// Energy Recharge row that fits his team (Varesa, Furina, Fischl, Charlotte) was taken.
const HIS = {
  Varesa: { sets: ['LongNightsOath', 'ObsidianCodex', 'MarechausseeHunter'], energy: [100, 120], note: 'Her plunging attacks do the damage. CRIT first, then ATK %.' },
  Furina: { energy: [180, 200], note: 'Her Elemental Skill hits while others fight and grows with HP. As the only Hydro she needs about 200 % Energy Recharge.' },
  Fischl: { sets: ['GoldenTroupe', 'ThunderingFury', 'Thundersoother', 'GildedDreams', 'TenacityOfTheMillelith'], subs: { enerRech_: .4 }, energy: [100, 120], note: 'Her Elemental Skill (Oz) hits while others fight. CRIT first, then ATK %.' },
  Charlotte: { energy: [185, 230], note: 'Heals the team with her Elemental Burst. Energy Recharge first, then ATK %.' },
  Mona: { sets: ['NoblesseOblige', 'CelestialGift', 'TenacityOfTheMillelith', 'EmblemOfSeveredFate'], energy: [200, 250], note: 'Her Elemental Burst makes the whole team hit harder. Energy Recharge first.' },
  Tighnari: { sets: ['WanderersTroupe', 'GildedDreams', 'DeepwoodMemories'], energy: [130, 160], note: 'His charged arrows do the damage. CRIT and mastery first.' },
  TravelerAnemo: { sets: ['ViridescentVenerer', 'NoblesseOblige'], note: 'Weakens enemies for the other elements with the Viridescent Venerer set.' },
  TravelerCryo: { note: 'Best with Electro in the team. CRIT first, then ATK %.' },
  Diona: { energy: [180, 210], note: 'Shields and heals with HP. Enough Energy Recharge for her Elemental Burst.' },
  Collei: { sets: ['DeepwoodMemories', 'Instructor', 'NoblesseOblige', 'GildedDreams'], energy: [160, 200] },
  Kachina: { energy: [200, 230], note: 'Her Elemental Skill hits while others fight and grows with DEF.' },
  Dori: { sets: ['NoblesseOblige', 'DeepwoodMemories', 'OceanHuedClam', 'Instructor'], note: 'Heals and gives energy. HP % and Energy Recharge.' },
  Xingqiu: { energy: [180, 220], note: 'His Elemental Burst hits while others attack. Energy Recharge first, then CRIT.' },
  Xiangling: { note: 'Her Elemental Burst does the damage. Energy Recharge first, then CRIT.' },
  Sucrose: { energy: null, note: 'Gives the team her Elemental Mastery. Mastery on every piece.' },
  Kaeya: { energy: [160, 190], note: 'His Elemental Burst hits while others fight. Energy Recharge and CRIT.' },
  Lynette: { energy: [150, 200] },
  Noelle: { main: { sands: ['def_', 'atk_'], goblet: ['geo_dmg_', 'def_'], circlet: ['critRate_', 'critDMG_'] }, energy: [180, 200], note: 'Her Elemental Burst turns DEF into ATK. CRIT, then DEF %.' },
  Barbara: { note: 'Heals with HP. HP % on every piece, healing bonus on the circlet.' },
};

// The order of sets where the guide is about another way to play than the role above, or has none. Checked by hand against several guides.
const ORDER = {
  Amber: ['Instructor', 'ScrollOfTheHeroOfCinderCity', 'NoblesseOblige'], Dehya: ['TenacityOfTheMillelith', 'ScrollOfTheHeroOfCinderCity', 'Instructor', 'SilkenMoonsSerenade', 'DeepwoodMemories'],
  Kirara: ['TenacityOfTheMillelith', 'DeepwoodMemories', 'Instructor', 'NoblesseOblige'], KujouSara: ['NoblesseOblige', 'TenacityOfTheMillelith', 'EmblemOfSeveredFate', 'ScrollOfTheHeroOfCinderCity'],
  Mavuika: ['ObsidianCodex', 'ScrollOfTheHeroOfCinderCity', 'MarechausseeHunter', 'TenacityOfTheMillelith', 'ArchaicPetra'], Rosaria: ['EmblemOfSeveredFate', 'GildedDreams', 'Lavawalker', 'NoblesseOblige', 'UnfinishedReverie'],
  Skirk: ['FinaleOfTheDeepGalleries', 'MarechausseeHunter', 'BlizzardStrayer', 'GladiatorsFinale'], Thoma: ['NoblesseOblige', 'TenacityOfTheMillelith', 'GildedDreams'],
  Wriothesley: ['MarechausseeHunter', 'DisenchantmentInDeepShadow', 'BlizzardStrayer', 'GildedDreams'], YaeMiko: ['GoldenTroupe', 'DisenchantmentInDeepShadow', 'GildedDreams', 'HeartOfTheFurnace'],
  Yanfei: ['CrimsonWitchOfFlames', 'MarechausseeHunter', 'WanderersTroupe', 'ShimenawasReminiscence', 'GildedDreams', 'EmblemOfSeveredFate'], YumemizukiMizuki: ['ViridescentVenerer', 'GildedDreams', 'ScarletProof'],
};

// ---- readers -------------------------------------------------------------------------------------------------
const STAT = { hp: 'hp_', atk: 'atk_', def: 'def_', cpct: 'critRate_', cdmg: 'critDMG_', mastery: 'eleMas', recharge: 'enerRech_', heal: 'heal_', dmg: 'dmg', phy: 'phy' };
const PROP = { 2: 'hp', 3: 'hp_', 5: 'atk', 6: 'atk_', 8: 'def', 9: 'def_', 20: 'critRate_', 22: 'critDMG_', 23: 'enerRech_', 26: 'heal_', 28: 'eleMas', 30: 'physical_dmg_', 40: 'pyro_dmg_', 41: 'electro_dmg_', 42: 'hydro_dmg_', 43: 'dendro_dmg_', 44: 'anemo_dmg_', 45: 'geo_dmg_', 46: 'cryo_dmg_' };
const FOLDER = { TravelerAnemo: ['anemo', 'anemo'], TravelerGeo: ['geo'], TravelerElectro: ['electro'], TravelerDendro: ['dendro'], TravelerHydro: ['hydro'], TravelerPyro: ['pyro'], TravelerCryo: ['cryo'] };

/** The 0..100 table of the MIT plugin; the "damage" variant of a support when his role here is damage. */
function miaoWeights() {
  const base = from('miao/resources/meta-gs'), main = fs.readFileSync(base + '/artifact/artis-mark.js', 'utf8'), all = read(base + '/character/data.json'), out = {};
  const pairs = s => Object.fromEntries([...s.matchAll(/(\w+):\s*(\d+)/g)].map(m => [STAT[m[1]] || m[1], +m[2]]));
  const byName = Object.fromEntries([...main.matchAll(/^\s*(\S+?):\s*\{([^}]*)\}/gm)].map(m => [m[1], pairs(m[2])]));
  for (const [key, c] of Object.entries(chars.list)) {
    if (key.startsWith('Traveler')) {
      const js = fs.readFileSync(base + '/character/旅行者/artis.js', 'utf8');
      const m = js.match(new RegExp(`case '${key.slice(8).toLowerCase()}':[^{]*\\{([^}]*)\\}`)); if (m) out[key] = { normal: pairs(m[1]) };
      continue;
    }
    const name = (all[c.id] || {}).name || (Object.values(all).find(x => +x.id === c.id) || {}).name; if (!byName[name]) continue;
    out[key] = { normal: byName[name] };
    out[key].witch = /Hexenzirkel: true/.test(fs.readFileSync(`${base}/character/${name}/calc.js`, 'utf8')); // did "Witch's Homework"
    const file = `${base}/character/${name}/artis.js`; if (!fs.existsSync(file)) continue;
    const m = fs.readFileSync(file, 'utf8').match(/cdmg >= \d+\) \{([\s\S]*?)\n  \}/);
    if (m) out[key].damage = { ...byName[name], ...Object.fromEntries([...m[1].matchAll(/particularAttr\.(\w+) = (\d+)/g)].slice(0, 7).map(x => [STAT[x[1]] || x[1], +x[2]])) };
  }
  return out;
}

/** What the game recommends itself (newer characters only). Field names are scrambled in the dump, so they are told apart by content. */
function gameTips() {
  const out = {};
  const setNames = Object.fromEntries(Object.entries(sets.list).map(([k, v]) => [v.id, k]));
  for (const r of table('AvatarRecommendDataExcelConfigData')) {
    const key = r.elementType === 'Ice' ? 'TravelerCryo' : Object.keys(chars.list).find(k => chars.list[k].id === r.avatarId && !k.startsWith('Traveler')); if (!key) continue;
    const f = k => (r[k] || []).map(x => PROP[x]);
    out[key] = { sands: f('MONNIOJMLBK'), goblet: f('HEJOBNBOFNP'), circlet: f('JDCOAPCNIJG'), subs: f('COEMBLGLDBB'), sets: (r.NAPCOBLBPPO || []).filter(x => x.length === 1).map(x => setNames[x[0]]).filter(Boolean) };
  }
  return out;
}

const WORDS = [[/heal/i, ['heal_']], [/crit rate/i, ['critRate_']], [/crit dmg/i, ['critDMG_']], [/crit/i, ['critRate_', 'critDMG_']], [/physical/i, ['physical_dmg_']], [/elemental dmg|^elem$/i, ['elem']], [/phys/i, ['physical_dmg_']],
  [/^er$|recharge/i, ['enerRech_']], [/^em$|mastery/i, ['eleMas']], [/flat atk/i, ['atk']], [/flat hp/i, ['hp']], [/flat def/i, ['def']], [/atk/i, ['atk_']], [/hp/i, ['hp_']], [/def/i, ['def_']], [/^cr$/i, ['critRate_', 'critDMG_']], [/^cd$/i, ['critDMG_']]];
const stat = (w, el) => (WORDS.find(([re]) => re.test(w.trim())) || [0, []])[1].map(k => k === 'elem' ? el + '_dmg_' : k);
const uniq = a => [...new Set(a)];

/** Names and numbers of the KQM quick guides, from two repos that read them. */
function guides() {
  const out = {}, dir = from('kqm/backend/scrape-data/Character'), newer = read(from('rater/data/guides.json')).chars;
  const find = n => Object.keys(chars.list).find(k => plain(k) === plain(n) || (!k.startsWith('Traveler') && plain(chars.list[k].name) === plain(n)));
  for (const f of fs.readdirSync(dir)) {
    const j = read(path.join(dir, f)), m = f.match(/^(\w+)-traveler/), key = m ? 'Traveler' + m[1][0].toUpperCase() + m[1].slice(1) : find(j.canonName); if (!key) { console.warn('guide without a character:', f); continue; }
    const el = chars.list[key].element, p = j.parsed;
    out[key] = {
      day: (j.guideUpdated || '').slice(0, 10), energy: p.erRequirements || [],
      builds: (p.builds || []).map(b => ({ sands: uniq(b.sands.flatMap(w => stat(w, el))), goblet: uniq(b.goblet.flatMap(w => stat(w, el))), circlet: uniq(b.circlet.flatMap(w => stat(w, el))), subs: uniq(b.substatPriority.flatMap(w => stat(w, el))) })),
      sets: (p.sets || []).filter(s => s.pieces === 4).map(s => setKey(s.name)).filter(Boolean),
      named: Object.keys(sets.list).map(k => [plain((j.raw || {}).artifactSets).indexOf(plain(sets.list[k].name)), k]).filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0]).map(x => x[1]), // names only, in the order of the text
      weapons: p.weaponsRanked || [],
    };
  }
  for (const [n, g] of Object.entries(newer)) {
    const key = find(n); if (!key) continue; const o = out[key] ||= { energy: [], builds: [], sets: [], named: [], weapons: [] }, el = chars.list[key].element;
    // the newer list knows only 4-piece sets that a guide names; circlets only for looks are no real sets
    o.sets = uniq([...(g.sets || []).map(setKey), ...o.sets]).filter(k => k && !/^Prayers/.test(k));
    if (!o.builds.length && g.mains) o.builds.push({ ...Object.fromEntries(['sands', 'goblet', 'circlet'].map(s => [s, uniq((g.mains[s] || []).flatMap(w => stat(w === 'em' ? 'EM' : w, el)))])), subs: [] });
  }
  return out;
}

const median = a => { const s = [...a].sort((x, y) => x - y); return s[(s.length - 1) >> 1]; };
/** One range out of a guide's many rows: the middle of the rows that ask for no special weapon and no constellations. */
function energyOf(rows) {
  const plainRows = rows.filter(r => !/fav|sig|r5|c[1-6]|amber|not recommended|insight|elegy|echoing|warbow|every other/i.test(r.label));
  const use = plainRows.length ? plainRows : rows; if (!use.length) return null;
  const low = median(use.map(r => r.min)), good = median(use.map(r => r.max || r.min + 20));
  return [Math.min(low, 250), Math.min(Math.max(good, low + 10), 280)];
}

// ---- put together ----------------------------------------------------------------------------------------------
const miao = miaoWeights(), game = gameTips(), kqm = guides();
const forged = new Set(table('ForgeExcelConfigData').map(f => f.resultItemId));
const FISHED = ['TheCatch', 'EndOfTheLine', 'FleuveCendreFerryman']; // sold by the Fishing Association for fish
const isFree = k => { const w = weapons.list[k]; return w.stars >= 3 && (/Forging|Fishing|chests|Quest/i.test(w.from || '') || forged.has(w.id) || w.stars === 3 || FISHED.includes(k)); };
const weaponKey = (n, type) => Object.keys(weapons.list).filter(k => weapons.list[k].type === type).find(k => plain(k) === plain(n) || plain(weapons.list[k].name) === plain(n));

// Energy Recharge where no guide gives a number: the middle need of characters whose weight in the plugin is about the same.
const known = Object.keys(kqm).filter(k => miao[k] && kqm[k].energy.length).map(k => [miao[k].normal.enerRech_ || 0, energyOf(kqm[k].energy)]);
const energyLike = w => { const near = known.filter(x => Math.abs(x[0] - w) <= 10).map(x => x[1]); return near.length > 3 ? [median(near.map(e => e[0])), median(near.map(e => e[1]))] : null; };

const list = {}, guessed = [], notes = [];
for (const [key, c] of Object.entries(chars.list)) {
  if (!WHO[key]) { console.warn('no role for', key); continue; }
  const [role, scale, hit] = WHO[key].split(' '), kind = KIND[role], el = c.element + '_dmg_', his = HIS[key] || {}, tip = game[key], g = kqm[key], guess = [];
  const by = Object.fromEntries(scale.split('+').map(p => { const m = p.match(/^([\d.]*)(\w+)$/); return [m[2], +(m[1] || 1)]; }));
  const w = miao[key] ? (kind === 'damage' || /burst|skill|charged/.test(hit)) && miao[key].damage || miao[key].normal : null;
  const pct = k => k === 'eleMas' ? k : k + '_', scales = Object.keys(by).map(pct);

  // main stats: the guide build that fits the role, else the game's own tip, else what the weights say
  const fits = b => (kind === 'damage' ? 0 : scales.some(s => b.goblet.includes(s)) ? 0 : 2) + (kind === 'damage' && !b.circlet.some(k => /crit/.test(k)) ? 1 : 0);
  const build = g && [...g.builds].filter(b => b.sands.length && b.goblet.length && b.circlet.length).sort((a, b) => fits(a) - fits(b))[0];
  let main = build || (tip && { sands: tip.sands, goblet: tip.goblet, circlet: tip.circlet });
  if (!main) {
    guess.push('main');
    const top = scales.filter(s => s !== 'eleMas' || scales.length === 1);
    main = { sands: uniq([...top, ...(w && w.enerRech_ >= 90 ? ['enerRech_'] : []), ...(w && w.eleMas >= 75 ? ['eleMas'] : [])]), goblet: w && w.phy >= 100 ? ['physical_dmg_', el] : w && w.dmg ? [el, ...top] : top, circlet: w && w.critRate_ ? ['critRate_', 'critDMG_'] : w && w.heal_ ? ['heal_', ...top] : top };
  }
  main = his.main || { sands: main.sands, goblet: main.goblet, circlet: main.circlet };
  if (kind === 'damage' && main.circlet.some(k => /^crit/.test(k))) main.circlet = uniq([...main.circlet, 'critRate_', 'critDMG_']); // one of the two CRIT stats always works for the other

  // small stats: weights of the plugin; a stat that a guide or the game names on top gets a small one
  const subs = {};
  for (const k of ['hp_', 'atk_', 'def_', 'critRate_', 'critDMG_', 'eleMas', 'enerRech_']) if (w && w[k]) subs[k] = w[k] / 100;
  const named = uniq([...(build ? build.subs : []), ...(tip ? tip.subs : [])]).filter(k => ['hp_', 'atk_', 'def_', 'critRate_', 'critDMG_', 'eleMas', 'enerRech_'].includes(k));
  for (const k of named) if (!subs[k]) subs[k] = k === 'enerRech_' ? .5 : w ? .3 : .75;
  Object.assign(subs, his.subs);
  const baseOf = { hp: c.base.hp, atk: c.base.atk + 540, def: c.base.def }, roll = { hp: 298.75, atk: 19.45, def: 23.15 }, rollPct = { hp: .0583, atk: .0583, def: .0729 };
  for (const k of ['hp', 'atk', 'def']) if (subs[k + '_']) subs[k] = +(subs[k + '_'] * roll[k] / (rollPct[k] * baseOf[k])).toFixed(2); // a flat roll, measured in % rolls

  const place = k => { const i = g.named.indexOf(k); return i < 0 ? 99 : i; }; // the list of sets has no order, the guide's text has
  const setList = his.sets || ORDER[key] || uniq([...(g ? [...g.sets].sort((a, b) => place(a) - place(b)) : []), ...(tip ? tip.sets : [])]);
  for (const k of setList) if (!sets.list[k]) throw new Error(`${key}: no set ${k}`);
  if (!setList.length && g && g.named) setList.push(...g.named);
  if (!setList.length) guess.push('sets');
  if (!setList.length) setList.push(...({ damage: [{ anemo: 'ViridescentVenerer', geo: 'ArchaicPetra', dendro: 'DeepwoodMemories' }[c.element] || 'EmblemOfSeveredFate', 'GildedDreams'], support: ['NoblesseOblige'], heal: ['NoblesseOblige', 'OceanHuedClam'], shield: ['TenacityOfTheMillelith', 'NoblesseOblige'] })[kind]);
  let energy = his.energy || (g && energyOf(g.energy));
  if (!energy && his.energy !== null && w && w.enerRech_ >= 30) { energy = energyLike(w.enerRech_); if (energy) guess.push('energy'); } // below 30 the plugin says he hardly needs any
  else if (energy && energy[0] >= 130) subs.enerRech_ = Math.max(subs.enerRech_ || 0, +Math.min(1, (energy[0] - 100) / 100).toFixed(2)); // a big need makes every roll of it count

  // weapons: the guide's order; only names that exist and that this character can hold
  let arms = g ? uniq(g.weapons.flatMap(n => n.replace(/^\d★\s*|^R\d\s*/g, '').split(/\s*[/,]\s*/)).map(n => weaponKey(n, c.weapon)).filter(Boolean)) : [];
  const want = Object.entries(subs).filter(([k]) => k.endsWith('_') || k === 'eleMas').sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const spare = Object.keys(weapons.list).filter(k => weapons.list[k].type === c.weapon && isFree(k) && weapons.list[k].sub && want.slice(0, 3).includes(weapons.list[k].sub.key)).sort((a, b) => weapons.list[b].stars - weapons.list[a].stars || want.indexOf(weapons.list[a].sub.key) - want.indexOf(weapons.list[b].sub.key));
  if (!arms.length) { arms = spare.slice(0, 4); guess.push('weapons'); }
  arms = arms.slice(0, 9);
  const free = uniq([...arms.filter(isFree), ...spare.slice(0, 3)]).slice(0, 4);

  const b = { role: ROLE[role], kind, by, ...(hit !== '-' && { hit }), sets: setList.slice(0, 6).map(k => [k, 4]), main, subs, energy, weapons: arms, free, ...(miao[key]?.witch && { witch: true }), note: his.note || line(kind, role, by, hit, subs, energy) };
  if (guess.length) { b.guess = true; b.guessed = guess; guessed.push(key + ':' + guess.join('+')); }
  list[key] = [b];
}

/** One plain line for characters without a hand-written one, only from the facts above. */
function line(kind, role, by, hit, subs, energy) {
  const S = { hp: 'HP', atk: 'ATK', def: 'DEF', eleMas: 'Elemental Mastery' }, scale = Object.keys(by).map(k => S[k]).join(' and ');
  const H = { normal: 'Normal Attacks', charged: 'Charged Attacks', plunge: 'plunging attacks', skill: 'the Elemental Skill', burst: 'the Elemental Burst', react: 'reactions', special: 'Lunar or Stellar reactions' };
  const what = { damage: `Damage comes from ${H[hit]} and grows with ${scale}.`, heal: `Healing grows with ${scale}.`, shield: `The shield grows with ${scale}.`, support: `Helps the team, grows with ${scale}.` }[kind];
  const er = energy && energy[0] >= 160 ? ' Needs a lot of Energy Recharge.' : subs.critRate_ >= 1 && kind === 'damage' ? ' CRIT first.' : '';
  return what + er;
}

fs.writeFileSync(path.join(HERE, '../data/builds.json'), JSON.stringify({ version: chars.version, list }));
console.log(Object.keys(list).length, 'characters,', guessed.length, 'with a derived part');
if (process.argv.includes('-v')) {
  console.log(guessed.join(' '));
  for (const k of Object.keys(HIS)) { const g = kqm[k], w = miao[k]; if (!g || !w || !g.builds.length) { console.log(k, 'only one source'); continue; }
    const mine = list[k][0].subs, first = uniq(g.builds.flatMap(b => b.subs.slice(0, 5))).filter(x => /_$|eleMas/.test(x)), v = list[k][0].kind === 'damage' && w.damage || w.normal;
    console.log(k, 'guide only:', first.filter(x => !v[x]).join() || '-', '| weights only:', Object.keys(v).filter(x => v[x] >= 50 && !first.includes(x) && mine[x]).join() || '-'); }
}

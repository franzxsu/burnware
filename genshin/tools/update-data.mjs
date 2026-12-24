/**
 * Rebuilds genshin/data/{characters,weapons,sets,materials,costs}.json from public data sets.
 * Run it after every game update:
 *
 *   node genshin/tools/update-data.mjs            download, build, write
 *   node genshin/tools/update-data.mjs --check    the same, but write nothing
 *   node genshin/tools/update-data.mjs --force    write even if the new data is much smaller
 *   node genshin/tools/update-data.mjs --from X   use files already downloaded to folder X
 *   node genshin/tools/update-data.mjs --keep     keep the downloads and say where they are
 *
 * Own words (set bonuses, weapon passives, some places) live in notes.json next to this file.
 * Where everything comes from: genshin/data/SOURCES.md
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(HERE, '..', 'data');
const RAW = 'https://raw.githubusercontent.com/';
const DIST = `${RAW}theBowja/genshin-db-dist/main/data/gzips/`;
const TABLES = `${RAW}DimbreathBot/AnimeGameData/master/ExcelBinOutput/`;
const MAP = `${RAW}kxxoling/genshin-map-data/main/data/`;

const FOLDERS = ['characters', 'talents', 'weapons', 'artifacts', 'materials', 'domains', 'enemies'];
const CHINESE = ['materials', 'enemies'];
/** These may fail: then the values in the old files are kept. */
const EXTRAS = {
  'levels.json': `${TABLES}AvatarLevelExcelConfigData.json`,
  'weapon-levels.json': `${TABLES}WeaponLevelExcelConfigData.json`,
  'enka.json': `${RAW}EnkaNetwork/API-docs/master/store/gi/avatars.json`,
  'map-items.json': `${MAP}items.json`,
  'map-labels.json': `${MAP}teyvat/labels.json`,
};

/** Fewer entries than this means a broken download, never a real game version. */
const AT_LEAST = { characters: 130, weapons: 255, sets: 63, materials: 500 };

const WEAPON = {
  WEAPON_SWORD_ONE_HAND: 'sword', WEAPON_CLAYMORE: 'claymore', WEAPON_POLE: 'polearm',
  WEAPON_BOW: 'bow', WEAPON_CATALYST: 'catalyst',
};
const STAT = {
  HP_PERCENT: 'hp_', ATTACK_PERCENT: 'atk_', DEFENSE_PERCENT: 'def_', ELEMENT_MASTERY: 'eleMas',
  CHARGE_EFFICIENCY: 'enerRech_', HEAL_ADD: 'heal_', CRITICAL: 'critRate_', CRITICAL_HURT: 'critDMG_',
  PHYSICAL_ADD_HURT: 'physical_dmg_', WIND_ADD_HURT: 'anemo_dmg_', ROCK_ADD_HURT: 'geo_dmg_',
  ELEC_ADD_HURT: 'electro_dmg_', WATER_ADD_HURT: 'hydro_dmg_', FIRE_ADD_HURT: 'pyro_dmg_',
  ICE_ADD_HURT: 'cryo_dmg_', GRASS_ADD_HURT: 'dendro_dmg_',
};
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet'];

const TRAVELER = { boy: 10000005, girl: 10000007 };
/** Wonderland dolls: no element, no materials, nothing to level. */
const NOT_CHARACTERS = [10000117, 10000118];
/** The Geo Traveler's Normal Attack costs what the Anemo Traveler's talents cost (genshin-optimizer, libs/gi/mats). */
const NORMAL_ATTACK_LIKE = { TravelerGeo: 'TravelerAnemo' };

/** Items that are not in any ascension list but belong to the costs or the map. */
const EXP = { "Wanderer's Advice": 'exp', "Adventurer's Experience": 'exp', "Hero's Wit": 'exp',
  'Enhancement Ore': 'weaponExp', 'Fine Enhancement Ore': 'weaponExp', 'Mystic Enhancement Ore': 'weaponExp' };

// ---------------------------------------------------------------- small helpers

/** 'Ocean-Hued Clam' -> 'OceanHuedClam', the key style of the GOOD format. */
export function goodKey(name) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-\u2013\u2014]/g, ' ')
    .replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean)
    .map(w => w[0].toUpperCase() + w.slice(1)).join('');
}

const uniq = list => [...new Set(list)];
const round1 = n => Math.round(n * 10) / 10;
const items = costs => Object.values(costs ?? {}).flat();
const statKey = prop => (prop ? STAT[prop.replace('FIGHT_PROP_', '')] : undefined);
const byVersion = (a, b) => a.split('.')[0] - b.split('.')[0] || a.split('.')[1] - b.split('.')[1];
/** Chinese names are written with different dots and quotes in different places. */
const plain = s => s.replace(/[「」『』“”"·・\s]/g, '');

/** The words that all names of one family share: 'Mask of ...', '... from Guyun' -> 'Guyun'. */
export function sharedWords(names) {
  const split = names.map(n => n.split(' '));
  let best = [];
  const [first, ...rest] = split;
  for (let i = 0; i < first.length; i++) {
    for (let j = first.length; j > i + best.length; j--) {
      const part = first.slice(i, j).join(' ');
      if (rest.every(w => ` ${w.join(' ')} `.includes(` ${part} `))) { best = first.slice(i, j); break; }
    }
  }
  const small = /^(of|the|a|an|from|to|and)$/i;
  while (best.length && small.test(best[0])) best = best.slice(1);
  while (best.length && small.test(best.at(-1))) best = best.slice(0, -1);
  return best.join(' ').replace(/'s$/, '');
}

// ---------------------------------------------------------------- download

async function download(url, file) {
  let last;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(180000) });
      if (!res.ok) throw new Error(`answer ${res.status}`);
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      return;
    } catch (error) {
      last = error;
      await new Promise(done => setTimeout(done, attempt * 1500));
    }
  }
  throw new Error(`${url} could not be downloaded (${last.message})`);
}

/** One file out of an npm package (tar: 512-byte headers, contents padded to 512). */
function untar(tar, wanted) {
  for (let at = 0; at + 512 <= tar.length;) {
    const name = tar.toString('utf8', at, at + 100).replace(/\0.*$/s, '');
    const size = parseInt(tar.toString('utf8', at + 124, at + 136), 8) || 0;
    if (name.endsWith(wanted)) return tar.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`${wanted} is not in the package`);
}

/** Loads genshin-db from its small split files; if those are gone, from the big npm package. */
async function loadGenshinDb(dir, offline) {
  const parts = [...FOLDERS.map(f => ['english', 'English', f]), ...CHINESE.map(f => ['chinesesimplified', 'ChineseSimplified', f])];
  const db = {};
  const add = (raw, language, folder) => {
    const part = (db[folder] ??= {});
    part[language === 'English' ? 'en' : 'zh'] = raw.data[language][folder];
    if (language !== 'English') return;
    for (const kind of ['image', 'stats', 'curve', 'version']) part[kind] = raw[kind]?.[folder] ?? {};
  };
  try {
    for (const [prefix, language, folder] of parts) {
      const file = path.join(dir, `${prefix}-${folder}.gz`);
      if (!offline) await download(`${DIST}${prefix}-${folder}.min.json.gzip`, file);
      add(JSON.parse(zlib.gunzipSync(fs.readFileSync(file))), language, folder);
    }
  } catch (error) {
    if (offline) throw error;
    console.log(`The small files are not reachable (${error.message}). Trying the npm package, about 40 MB.`);
    const info = path.join(dir, 'npm.json');
    const tgz = path.join(dir, 'npm.tgz');
    await download('https://registry.npmjs.org/genshin-db/latest', info);
    await download(JSON.parse(fs.readFileSync(info, 'utf8')).dist.tarball, tgz);
    const raw = JSON.parse(untar(zlib.gunzipSync(fs.readFileSync(tgz)), 'data.min.json').toString('utf8'));
    for (const [, language, folder] of parts) add(raw, language, folder);
  }
  return db;
}

async function loadExtras(dir, offline, warn) {
  const out = {};
  for (const [name, url] of Object.entries(EXTRAS)) {
    const file = path.join(dir, name);
    try {
      if (!offline) await download(url, file);
      out[name.replace('.json', '')] = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      warn(`${name}: ${error.message}. The values in the old files stay.`);
    }
  }
  return out;
}

// ---------------------------------------------------------------- build

/** Material keys and tiers for everything that ascensions and talents ask for. */
function buildMaterials(db, extras, notes, old, warn) {
  const byId = new Map(Object.values(db.materials.en).map(m => [m.id, m]));
  const slug = new Map(Object.entries(db.materials.en).map(([s, m]) => [m.id, s]));
  const chinese = new Map(Object.values(db.materials.zh).map(m => [m.id, m]));
  const key = id => goodKey(byId.get(id).name);

  const kindOf = m => {
    const type = m.typeText;
    if (m.name === 'Mora') return 'mora';
    if (m.name === 'Crown of Insight') return 'crown';
    if (EXP[m.name]) return EXP[m.name];
    if (type.startsWith('Local Specialty')) return 'local';
    if (type === 'Character Ascension Material') return 'gem';
    if (type === 'Character Talent Material') return 'book';
    if (type === 'Weapon Ascension Material') return 'weaponDomain';
    if (type === 'Character Level-Up Material') return m.rarity === 5 ? 'weekly' : 'boss';
    if (type === 'Forging Ore') return 'ore';
    if (type === 'Character and Weapon Enhancement Material') return 'enemy';
    throw new Error(`Unknown kind of material: ${m.name} (${type})`);
  };

  const people = Object.values(db.characters.en).filter(c => !NOT_CHARACTERS.includes(c.id));
  const users = [...people, ...Object.values(db.talents.en), ...Object.values(db.weapons.en)];
  const used = new Set(users.flatMap(u => items(u.costs).map(x => x.id)));
  for (const m of byId.values()) if (EXP[m.name] || m.typeText === 'Forging Ore') used.add(m.id);

  // Weekly bosses drop three things each; list all three even if nobody needs one yet.
  for (const e of Object.values(db.enemies.en)) {
    const weekly = (e.rewardPreview ?? []).filter(r => byId.get(r.id) && byId.get(r.id).typeText === 'Character Level-Up Material' && byId.get(r.id).rarity === 5);
    if (weekly.some(r => used.has(r.id))) weekly.forEach(r => used.add(r.id));
  }

  // Tiers belong together when one character or weapon needs them for the same thing.
  const family = new Map();
  const join = ids => {
    const all = new Set(ids);
    for (const id of ids) for (const other of family.get(id) ?? []) all.add(other);
    for (const id of all) family.set(id, all);
  };
  for (const u of users) {
    const slots = { gem: [], weaponDomain: [], common: [], elite: [], books: {} };
    for (const x of items(u.costs)) {
      const m = byId.get(x.id);
      const kind = kindOf(m);
      if (kind === 'gem' || kind === 'weaponDomain') slots[kind].push(x.id);
      if (kind === 'book') (slots.books[m.name.split(' ').at(-1)] ??= []).push(x.id);
    }
    // Weapons list two enemy families per step: first the elite one, then the common one.
    for (const step of Object.values(u.costs ?? {})) {
      const enemy = step.filter(x => kindOf(byId.get(x.id)) === 'enemy');
      if (enemy.length === 2) slots.elite.push(enemy[0].id);
      if (enemy.length) slots.common.push(enemy.at(-1).id);
    }
    [slots.gem, slots.weaponDomain, slots.common, slots.elite, ...Object.values(slots.books)].filter(l => l.length).forEach(join);
  }
  const tiersOf = id => [...(family.get(id) ?? [id])].sort((a, b) => byId.get(a).rarity - byId.get(b).rarity || a - b);

  const nameOf = new Map();
  for (const id of family.keys()) {
    const tiers = tiersOf(id);
    if (id !== tiers[0]) continue;
    const lowest = byId.get(id);
    const name = kindOf(lowest) === 'enemy' ? lowest.name : sharedWords(tiers.map(t => byId.get(t).name)) || lowest.name;
    for (const t of tiers) nameOf.set(t, name);
  }

  const domains = new Map(Object.values(db.domains.en).map(d => [d.id, d]));
  const enemies = Object.values(db.enemies.en);
  const drops = (e, id) => (e.rewardPreview ?? []).some(r => r.id === id);
  const firstDrop = e => (e.rewardPreview ?? []).map(r => byId.get(r.id)).find(m => m && kindOfSafe(m) === 'enemy')?.id;
  const kindOfSafe = m => { try { return kindOf(m); } catch { return ''; } };

  const from = (id, kind) => {
    const m = byId.get(id);
    if (notes.from?.[key(tiersOf(id)[0])]) return notes.from[key(tiersOf(id)[0])];
    const who = enemies.filter(e => drops(e, id));
    const names = list => uniq(list.map(e => notes.names?.[e.name] ?? (e.investigation?.name ?? e.name).replace(/^"|"$/g, '')));
    if (kind === 'boss' || kind === 'weekly') {
      const known = who.filter(e => e.investigation);
      return names(known.length ? known : who).join(', ');
    }
    if (kind === 'enemy') {
      const listed = who.filter(e => e.investigation);
      const main = listed.filter(e => tiersOf(id).includes(firstDrop(e)));
      if (listed.length) return names(main.length ? main : listed).join(', ');
      return (m.sources ?? []).map(s => /^Dropped by (?:the )?(.+)$/.exec(s)?.[1]).filter(Boolean).join(', ');
    }
    return '';
  };

  const list = {};
  for (const id of [...used].sort((a, b) => a - b)) {
    const m = byId.get(id);
    let kind = kindOf(m);
    const tiers = tiersOf(id);
    const entry = { id, name: m.name, kind, stars: m.rarity ?? 0, icon: db.materials.image[slug.get(id)]?.filename_icon ?? `UI_ItemIcon_${id}` };
    // An enemy family that starts at one star is used by characters too, one that starts at two stars only by weapons.
    if (kind === 'enemy') entry.kind = byId.get(tiers[0]).rarity === 1 ? 'common' : 'elite';
    if (nameOf.has(id)) entry.family = nameOf.get(id);
    if (kind === 'local') entry.region = /\((.+)\)/.exec(m.typeText)[1];
    if (m.daysOfWeek) entry.days = m.daysOfWeek.map(d => DAYS.indexOf(d));
    if (m.dropDomainId) {
      const d = domains.get(m.dropDomainId) ?? Object.values(db.domains.en).find(x => x.name.startsWith(m.dropDomainName));
      if (d) Object.assign(entry, { domain: d.entranceName, region: d.regionName });
    }
    const where = from(id, kind);
    if (where) entry.from = where;
    if (kind === 'exp' || kind === 'weaponExp') entry.exp = Number(/Gives ([\d,]+) EXP/.exec(m.description)[1].replace(/,/g, ''));
    list[key(id)] = entry;
  }

  // One star tier can miss its domain in the source; the rest of the family knows it.
  for (const e of Object.values(list)) {
    if (e.kind !== 'book' && e.kind !== 'weaponDomain') continue;
    const kin = Object.values(list).find(o => o.family === e.family && o.kind === e.kind && o.domain);
    for (const k of ['days', 'domain', 'region']) if (!e[k] && kin?.[k]) e[k] = kin[k];
    if (!e.days || !e.domain) throw new Error(`${e.name} has no domain or no weekdays`);
  }

  // Which gems each world boss drops, by family.
  for (const e of Object.values(list)) {
    if (e.kind !== 'boss') continue;
    const boss = enemies.filter(x => x.investigation && drops(x, e.id));
    const gems = uniq(boss.flatMap(x => x.rewardPreview.map(r => byId.get(r.id)).filter(m => m && kindOfSafe(m) === 'gem').map(m => nameOf.get(m.id)))).filter(Boolean);
    if (gems.length) e.gems = gems;
  }

  addMapLabels(list, { db, extras, notes, old, warn, byId, chinese, tiersOf, key });
  return { list, key, kindOf, byId, tiersOf };
}

/**
 * Finds the labels of the official HoYoLAB map for each material.
 * Two hints: the Chinese "dropped by" text names the enemy exactly like the map does, and the map's own
 * ascension picker lists three labels per character or weapon.
 */
function addMapLabels(list, { db, extras, notes, old, warn, byId, chinese, tiersOf, key }) {
  const labels = extras['map-labels'];
  const picker = extras['map-items'];
  if (!labels || !picker) {
    for (const [k, e] of Object.entries(list)) if (old.materials?.list?.[k]?.map) e.map = old.materials.list[k].map;
    return;
  }
  const byName = {};
  for (const group of labels) for (const l of group.children ?? []) (byName[group.id] ??= new Map()).set(plain(l.name), l.id);
  const [SPECIALTIES, ORES, ENEMIES] = [byName[10], byName[11], byName[50]];
  if (!SPECIALTIES || !ORES || !ENEMIES) { warn('The map has other groups now: no labels matched.'); return; }

  const enemyLabel = name => {
    const n = plain(name);
    if (ENEMIES.has(n)) return ENEMIES.get(n);
    const longest = [...ENEMIES.keys()].filter(l => n.endsWith(l)).sort((a, b) => b.length - a.length)[0];
    return longest && ENEMIES.get(longest);
  };
  const chineseEnemy = new Map(Object.values(db.enemies.zh).map(e => [e.id, e.name]));

  const main = new Map();
  const sometimes = new Map();
  for (const [k, e] of Object.entries(list)) {
    const zh = chinese.get(e.id);
    if (e.kind === 'local') main.set(k, [SPECIALTIES.get(plain(zh.name))]);
    if (e.kind === 'ore') main.set(k, [ORES.get(plain(zh.name))]);
    if (['boss', 'weekly', 'common', 'elite'].includes(e.kind)) {
      const texts = (zh.sources ?? []).map(s => /^(?:\d+级以上)?(.+?)(少量)?掉落$/.exec(s)).filter(Boolean);
      const own = texts.filter(t => !t[2]).map(t => enemyLabel(t[1]));
      if (e.kind === 'weekly') {
        const who = Object.values(db.enemies.en).filter(x => (x.rewardPreview ?? []).some(r => r.id === e.id));
        own.push(...who.map(x => ENEMIES.get(plain(chineseEnemy.get(x.id) ?? ''))));
      }
      main.set(k, own);
      sometimes.set(k, texts.filter(t => t[2]).map(t => enemyLabel(t[1])));
    }
  }
  const claimed = new Map();
  for (const [k, ids] of main) for (const id of ids) if (id) (claimed.get(id) ?? claimed.set(id, new Set()).get(id)).add(list[k].family ?? k);

  // What the picker shows for (nearly) every user of a material belongs to it too.
  const seen = new Map();
  const people = new Map([...Object.values(db.characters.en), ...Object.values(db.weapons.en)].map(x => [x.id, x]));
  for (const row of [...picker.avatars, ...picker.weapons]) {
    for (const base of uniq(items(people.get(row.id)?.costs).map(x => tiersOf(x.id)[0]))) {
      if (!byId.has(base)) continue;
      const s = seen.get(key(base)) ?? seen.set(key(base), { users: 0, ids: {} }).get(key(base));
      s.users++;
      for (const id of row.labels) s.ids[id] = (s.ids[id] ?? 0) + 1;
    }
  }
  const enemyIds = new Set(ENEMIES.values());

  for (const [k, e] of Object.entries(list)) {
    if (notes.map?.[k]) { e.map = notes.map[k]; continue; }
    if (!main.has(k)) continue;
    const base = key(tiersOf(e.id)[0]);
    const ids = [...(main.get(base) ?? main.get(k))];
    const s = seen.get(base);
    if ((e.kind === 'common' || e.kind === 'elite') && s?.users >= 4) {
      for (const [id, n] of Object.entries(s.ids)) {
        const free = !claimed.has(+id) || (sometimes.get(base) ?? []).includes(+id);
        if (n >= s.users * 0.8 && free && enemyIds.has(+id)) ids.push(+id);
      }
    }
    const found = uniq(ids.filter(Boolean));
    if (found.length) e.map = found;
  }
  // Gems have no label of their own: show every world boss that drops them.
  for (const e of Object.values(list)) {
    if (e.kind !== 'gem') continue;
    const map = uniq(Object.values(list).filter(b => b.gems?.includes(e.family)).flatMap(b => b.map ?? []));
    if (map.length) e.map = map;
  }
}

/** Stats at the highest level: base x growth curve + what the last ascension adds. */
function topStats(part, slug) {
  const s = part.stats[slug];
  const last = s.promotion.at(-1);
  const grow = stat => part.curve[last.maxlevel][s.curve[stat]] ?? 1;
  return { s, last, grow };
}

function characterMats(costs, mat) {
  const mats = {};
  for (const x of items(costs)) {
    const kind = mat.list[mat.key(x.id)].kind;
    if (kind === 'mora' || kind === 'crown') continue;
    mats[kind] ??= mat.key(mat.tiersOf(x.id)[0]);
  }
  return mats;
}

/** Traveler talents use three book families in turn: level 2 the first, level 3 the second, level 4 the third, then again. */
function rotatingBooks(costs, mat) {
  return ['lvl2', 'lvl3', 'lvl4'].map(l => costs[l].find(x => mat.kindOf(mat.byId.get(x.id)) === 'book')).map(x => mat.key(mat.tiersOf(x.id)[0]));
}

function buildCharacters(db, extras, mat, old, warn) {
  const list = {};
  const talents = new Map(Object.values(db.talents.en).map(t => [t.id, t]));
  const enka = extras.enka ?? {};
  const add = (key, c, slug, more) => {
    const { s, last, grow } = topStats(db.characters, slug);
    const up = statKey(c.substatType);
    if (!up || !WEAPON[c.weaponType]) throw new Error(`${c.name}: unknown stat or weapon type`);
    const image = db.characters.image[slug] ?? {};
    list[key] = {
      id: c.id, name: c.name, element: (c.elementText ?? '').toLowerCase(), weapon: WEAPON[c.weaponType], stars: c.rarity,
      region: c.region || (c.associationType?.startsWith('ASSOC_NODKRAI') ? 'Nod-Krai' : ''),
      up,
      base: {
        hp: round1(s.base.hp * grow('hp') + last.hp),
        atk: round1(s.base.attack * grow('attack') + last.attack),
        def: round1(s.base.defense * grow('defense') + last.defense),
        up: round1(last.specialized * (up === 'eleMas' ? 1 : 100)),
      },
      since: db.characters.version[slug], icon: image.filename_icon, mats: characterMats(c.costs, mat), ...more,
    };
  };

  for (const [slug, c] of Object.entries(db.characters.en)) {
    if (NOT_CHARACTERS.includes(c.id) || Object.values(TRAVELER).includes(c.id)) continue;
    const key = goodKey(c.name);
    const talent = talents.get(c.id) ?? db.talents.en[slug];
    if (!talent) { warn(`${c.name} has no talents in the source yet, left out.`); continue; }
    const mats = characterMats(talent.costs, mat);
    const skills = enka[c.id]?.SkillOrder ?? old.characters?.list?.[key]?.skills;
    if (!skills) warn(`${c.name}: no skill ids at Enka yet, the UID import cannot read the talents.`);
    add(key, c, slug, skills ? { skills } : {});
    Object.assign(list[key].mats, { book: mats.book, weekly: mats.weekly });
    if (mats.common !== list[key].mats.common) throw new Error(`${c.name} needs two kinds of common materials`);
  }

  // The source dates an element by when its texts appeared. It cannot be older than the books it needs.
  const madeIn = new Map(Object.entries(db.materials.en).map(([s, m]) => [m.id, db.materials.version[s]]));
  const firstPlayable = (name, t) => [db.talents.version[name] ?? '1.0', ...items(t.costs).map(x => madeIn.get(x.id))]
    .filter(v => /^\d+\.\d+$/.test(v)).sort(byVersion).at(-1);
  const [slug, girl] = Object.entries(db.characters.en).find(([, c]) => c.id === TRAVELER.girl);
  for (const [name, t] of Object.entries(db.talents.en).filter(([n]) => n.startsWith('traveler'))) {
    const element = name.slice('traveler'.length);
    const key = `Traveler${element[0].toUpperCase()}${element.slice(1)}`;
    const depots = [t.id - 200, t.id]; // Enka tells the elements apart by this number: 504 / 704 is Anemo
    const [boy, own] = [TRAVELER.boy, TRAVELER.girl].map((id, i) => enka[`${id}-${depots[i]}`]?.SkillOrder);
    const kept = old.characters?.list?.[key];
    const mats = characterMats(t.costs, mat);
    add(key, { ...girl, name: `Traveler (${element[0].toUpperCase()}${element.slice(1)})`, elementText: element, region: '' }, slug, {
      since: firstPlayable(name, t), ids: [TRAVELER.boy, TRAVELER.girl], depots,
      ...(own ? { skills: own, skillsBoy: boy } : kept ? { skills: kept.skills, skillsBoy: kept.skillsBoy } : {}),
    });
    Object.assign(list[key].mats, { book: rotatingBooks(t.costs, mat), weekly: mats.weekly });
    const weekly = ['lvl7', 'lvl8', 'lvl9', 'lvl10'].map(l => t.costs[l].find(x => mat.list[mat.key(x.id)].kind === 'weekly').count);
    list[key].talentMats = { common: mats.common, ...(weekly.join() !== '1,1,2,2' ? { weeklyCount: weekly } : {}) };
  }
  for (const [key, like] of Object.entries(NORMAL_ATTACK_LIKE)) {
    list[key].talentMats.normal = { book: list[like].mats.book, common: list[like].talentMats.common, weekly: list[like].mats.weekly };
  }
  return list;
}

function buildWeapons(db, mat, notes) {
  const list = {};
  for (const [slug, w] of Object.entries(db.weapons.en).sort((a, b) => a[1].id - b[1].id)) {
    const key = goodKey(w.name);
    if (list[key]) { (list[key].ids ??= [list[key].id]).push(w.id); continue; } // quest weapon with one id per stage
    const { s, last, grow } = topStats(db.weapons, slug);
    const sub = statKey(w.mainStatType);
    if (w.mainStatType && !sub) throw new Error(`${w.name}: unknown stat ${w.mainStatType}`);
    const mats = {};
    for (const x of items(w.costs)) {
      const m = mat.list[mat.key(x.id)];
      if (m.kind !== 'mora') mats[m.kind] ??= mat.key(mat.tiersOf(x.id)[0]);
    }
    list[key] = {
      id: w.id, name: w.name, type: WEAPON[w.weaponType], stars: w.rarity,
      atk: round1(s.base.attack * grow('attack') + last.attack),
      sub: sub ? { key: sub, value: round1(s.base.specialized * grow('specialized') * (sub === 'eleMas' ? 1 : 100)) } : null,
      ...(last.maxlevel < 90 ? { max: last.maxlevel } : {}),
      since: db.weapons.version[slug], icon: db.weapons.image[slug]?.filename_icon,
      ...(Object.keys(mats).length ? { mats } : {}),
      ...(notes.weaponFrom?.[key] ? { from: notes.weaponFrom[key] } : {}),
      note: notes.weapons?.[key] ?? '',
    };
  }
  return list;
}

function buildSets(db, notes) {
  const home = new Map();
  for (const d of Object.values(db.domains.en)) {
    for (const r of d.rewardPreview ?? []) if (r.rarity === 5) home.set(r.name, { domain: d.entranceName, region: d.regionName });
  }
  const list = {};
  for (const [slug, a] of Object.entries(db.artifacts.en).sort((x, y) => x[1].id - y[1].id)) {
    const key = goodKey(a.name);
    const slots = SLOTS.filter(s => a[s]);
    const note = notes.sets?.[key] ?? {};
    list[key] = {
      id: a.id, name: a.name, stars: a.rarityList,
      ...(a.effect1Pc ? { one: note.one ?? '' } : { two: note.two ?? '', four: note.four ?? '' }),
      icon: Object.fromEntries(slots.map(s => [s, db.artifacts.image[slug][`filename_${s}`]])),
      pieces: Object.fromEntries(slots.map(s => [s, a[s].name])),
      domain: home.get(a.name)?.domain ?? '', region: home.get(a.name)?.region ?? '',
      ...(note.from ? { from: note.from } : {}),
      since: db.artifacts.version[slug],
    };
  }
  return list;
}

/** The step tables are the same for everybody; this checks it and keeps one copy. */
function buildCosts(db, extras, mat, old, warn) {
  const kind = id => mat.list[mat.key(id)].kind;
  const table = (steps, shape) => steps.map(step => {
    const row = structuredClone(shape);
    for (const x of step) {
      const k = kind(x.id);
      if (k === 'mora') row.mora = x.count;
      else if (Array.isArray(row[k])) row[k][mat.tiersOf(x.id).indexOf(x.id)] = x.count;
      else row[k] = x.count;
    }
    return row;
  });
  const most = rows => {
    const count = {};
    for (const [who, r] of rows) (count[JSON.stringify(r)] ??= []).push(who);
    const [first, ...others] = Object.entries(count).sort((a, b) => b[1].length - a[1].length);
    for (const [, who] of others) warn(`Other costs than usual: ${who.join(', ')}`);
    return JSON.parse(first[0]);
  };
  const steps = (costs, names) => names.map(n => costs[n]).filter(Boolean);
  const phases = [1, 2, 3, 4, 5, 6].map(n => `ascend${n}`);
  const levels = [2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `lvl${n}`);
  const normal = Object.values(db.characters.en).filter(c => !NOT_CHARACTERS.includes(c.id) && !Object.values(TRAVELER).includes(c.id));

  const ascension = most(normal.map(c => [c.name, table(steps(c.costs, phases), { mora: 0, gem: [0, 0, 0, 0], boss: 0, local: 0, common: [0, 0, 0] })]));
  const talent = most(Object.values(db.talents.en).filter(t => !t.name.startsWith('Traveler'))
    .map(t => [t.name, table(steps(t.costs, levels), { mora: 0, book: [0, 0, 0], common: [0, 0, 0], weekly: 0, crown: 0 })]));
  const weapon = {};
  for (const stars of [1, 2, 3, 4, 5]) {
    const some = Object.values(db.weapons.en).filter(w => w.rarity === stars && items(w.costs).length > 6);
    weapon[stars] = most(some.map(w => [w.name, table(steps(w.costs, phases), { mora: 0, weaponDomain: [0, 0, 0, 0], elite: [0, 0, 0], common: [0, 0, 0] })]));
  }

  let { levelExp, weaponExp } = old.costs ?? {};
  if (extras.levels) levelExp = extras.levels.slice(0, 89).map(l => l.exp);
  const wl = extras['weapon-levels'];
  if (wl) weaponExp = Object.fromEntries([1, 2, 3, 4, 5].map(s => [s, wl.slice(0, 89).map(l => l.requiredExps[s - 1])]));
  if (levelExp?.length !== 89 || Object.values(weaponExp ?? {}).some(l => l.length !== 89)) throw new Error('The EXP tables are missing');
  const giving = k => Object.fromEntries(Object.entries(mat.list).filter(([, m]) => m.kind === k).map(([key, m]) => [key, m.exp]));

  return {
    caps: [20, 40, 50, 60, 70, 80, 90],
    ascension, talent, weapon, levelExp, weaponExp,
    // Mora per EXP: 4000 for one Hero's Wit, 1000 for one Mystic Enhancement Ore.
    moraPerExp: 0.2, weaponMoraPerExp: 0.1,
    expItems: giving('exp'), weaponExpItems: giving('weaponExp'),
  };
}

/** Builds all five files in memory. */
export function build(db, extras, notes, old = {}, warn = () => {}) {
  const versions = ['characters', 'weapons', 'artifacts'].flatMap(f => Object.values(db[f].version)).filter(v => /^\d+\.\d+$/.test(v));
  const version = versions.sort(byVersion).at(-1);
  const mat = buildMaterials(db, extras, notes, old, warn);
  const sorted = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  return {
    characters: { version, list: sorted(buildCharacters(db, extras, mat, old, warn)) },
    weapons: { version, list: sorted(buildWeapons(db, mat, notes)) },
    sets: { version, list: sorted(buildSets(db, notes)) },
    materials: { version, list: mat.list },
    costs: { version, ...buildCosts(db, extras, mat, old, warn) },
  };
}

// ---------------------------------------------------------------- checks and output

/** Every key that points to a material must exist. */
export function brokenLinks(files) {
  const known = files.materials.list;
  const bad = [];
  const look = (who, value) => {
    if (typeof value === 'string') { if (!known[value]) bad.push(`${who}: ${value}`); } else if (Array.isArray(value)) value.filter(v => typeof v === 'string').forEach(v => look(who, v));
    else if (value && typeof value === 'object') Object.values(value).forEach(v => look(who, v));
  };
  for (const [k, c] of Object.entries(files.characters.list)) { look(k, c.mats); look(k, c.talentMats); }
  for (const [k, w] of Object.entries(files.weapons.list)) look(k, w.mats);
  return bad;
}

/** Reasons not to replace the old files. Empty = fine. */
export function shrinks(files, old) {
  const reasons = [];
  for (const [name, least] of Object.entries(AT_LEAST)) {
    const now = Object.keys(files[name].list).length;
    const before = Object.keys(old[name]?.list ?? {}).length;
    if (now < least) reasons.push(`${name}.json would have only ${now} entries`);
    else if (now < before * 0.97) reasons.push(`${name}.json would shrink from ${before} to ${now} entries`);
  }
  for (const name of Object.keys(files)) {
    const [now, before] = [JSON.stringify(files[name]).length, old[name] ? JSON.stringify(old[name]).length : 0];
    if (now < before * 0.8) reasons.push(`${name}.json would shrink from ${before} to ${now} characters`);
  }
  if (old.characters && byVersion(files.characters.version, old.characters.version) < 0) reasons.push(`the download is for game version ${files.characters.version}, the old data is for ${old.characters.version}`);
  return reasons;
}

/** Minified, but one entry per line, so that a change is easy to see in git. */
export function toText(data) {
  if (!data.list) return JSON.stringify(data) + '\n';
  const rows = Object.entries(data.list).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`);
  return `{"version":${JSON.stringify(data.version)},"list":{\n${rows.join(',\n')}\n}}\n`;
}

function readOld() {
  const old = {};
  for (const name of ['characters', 'weapons', 'sets', 'materials', 'costs']) {
    try { old[name] = JSON.parse(fs.readFileSync(path.join(DATA, `${name}.json`), 'utf8')); } catch { /* first run */ }
  }
  return old;
}

function summary(files, old) {
  const lines = [`Game version ${files.characters.version}${old.characters ? ` (before: ${old.characters.version})` : ''}`];
  for (const name of ['characters', 'weapons', 'sets', 'materials']) {
    const [now, before] = [files[name].list, old[name]?.list];
    const fresh = before ? Object.keys(now).filter(k => !before[k]).map(k => now[k].name) : [];
    const gone = before ? Object.keys(before).filter(k => !now[k]) : [];
    lines.push(`${name}: ${Object.keys(now).length}${fresh.length ? `, new: ${fresh.join(', ')}` : before ? ', nothing new' : ''}${gone.length ? `, gone: ${gone.join(', ')}` : ''}`);
  }
  const onMap = Object.values(files.materials.list).filter(m => ['local', 'boss', 'common', 'elite', 'ore'].includes(m.kind));
  const lost = onMap.filter(m => !m.map).map(m => m.name);
  lines.push(`map labels: ${onMap.length - lost.length} of ${onMap.length} found${lost.length ? `, missing: ${lost.join(', ')}` : ''}`);
  const bare = [
    ...Object.entries(files.sets.list).filter(([, s]) => ('one' in s ? !s.one : !s.two || !s.four)).map(([k]) => k),
    ...Object.entries(files.weapons.list).filter(([, w]) => !w.note && w.stars > 2).map(([k]) => k),
  ];
  const known = k => old.weapons?.list?.[k] || old.sets?.list?.[k];
  const fresh = old.weapons ? bare.filter(k => !known(k)) : [];
  if (bare.length) lines.push(`without a note in tools/notes.json: ${bare.length}${fresh.length ? `, new ones: ${fresh.join(', ')}` : ''}`);
  return lines.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const given = args.includes('--from') ? args[args.indexOf('--from') + 1] : '';
  const dir = given ? path.resolve(given) : fs.mkdtempSync(path.join(os.tmpdir(), 'genshin-data-'));
  const warnings = [];
  const warn = text => warnings.push(text);
  try {
    if (!given) console.log('Downloading ...');
    const notes = JSON.parse(fs.readFileSync(path.join(HERE, 'notes.json'), 'utf8'));
    const old = readOld();
    const db = await loadGenshinDb(dir, Boolean(given));
    const files = build(db, await loadExtras(dir, Boolean(given), warn), notes, old, warn);
    const broken = brokenLinks(files);
    if (broken.length) throw new Error(`Keys without a material: ${broken.join(', ')}`);

    console.log(summary(files, old));
    for (const w of warnings) console.log(`Note: ${w}`);
    const reasons = shrinks(files, old);
    if (reasons.length && !args.includes('--force')) {
      console.log(`\nStopped, nothing was written:\n- ${reasons.join('\n- ')}\nTry again later. If this is right, run it with --force.`);
      process.exitCode = 1;
      return;
    }
    if (args.includes('--check')) { console.log('Only checked, nothing was written.'); return; }
    let bytes = 0;
    const waiting = Object.entries(files).map(([name, data]) => {
      const target = path.join(DATA, `${name}.json`);
      const text = toText(data);
      bytes += Buffer.byteLength(text);
      fs.writeFileSync(`${target}.new`, text);
      return target;
    });
    // Rename only when all five are complete, so a crash never leaves half of an update.
    for (const target of waiting) fs.renameSync(`${target}.new`, target);
    console.log(`Written to ${path.relative(process.cwd(), DATA) || DATA}: 5 files, ${Math.round(bytes / 1024)} KB`);
  } catch (error) {
    console.log(`Stopped, nothing was written: ${error.message}`);
    process.exitCode = 1;
  } finally {
    if (args.includes('--keep')) console.log(`Downloads are in ${dir}`);
    else if (!given) fs.rmSync(dir, { recursive: true, force: true });
  }
}

const started = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (started) await main();

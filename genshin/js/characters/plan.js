// What a character still needs, how much resin that is, where and when to get it, and what to do first. Pure functions, no screen.
// data: { characters, weapons, materials, costs }, the files in data/.
const TALENTS = { auto: 'normal attack', skill: 'Elemental Skill', burst: 'Elemental Burst' };
const KINDS = ['mora', 'exp', 'gem', 'boss', 'local', 'common', 'book', 'weekly', 'crown', 'weaponDomain', 'elite', 'weaponExp'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** The lowest ascension that allows this talent level (breakLevel in the game's ProudSkillExcelConfigData). */
const opens = (talent) => (talent < 2 ? 0 : Math.ceil(talent / 2) + 1);

const families = new WeakMap();
/** The items of one family from the lowest star to the highest, found by any one of them. */
function family(materials, key) {
  if (!families.has(materials)) {
    const all = new Map(); for (const [k, m] of Object.entries(materials.list)) if (m.family) { const f = `${m.kind}|${m.family}`; all.set(f, [...(all.get(f) ?? []), k]); }
    for (const l of all.values()) l.sort((a, b) => materials.list[a].stars - materials.list[b].stars); families.set(materials, all);
  }
  const m = materials.list[key]; return families.get(materials).get(`${m?.kind}|${m?.family}`) ?? [key];
}

/**
 * Makes a goal whole: a talent needs an ascension, an ascension needs a level. target: any of { level, ascension, talents: { auto, skill, burst },
 * weapon: { key, level, ascension } }; what is left out stays as it is. Another weapon key means: that weapon from level 1.
 */
export function goal(character, target, data) {
  const { caps } = data.costs, fits = (level) => caps.findIndex((c) => Math.min(level, 90) <= c), talents = {};
  for (const t of Object.keys(TALENTS)) talents[t] = Math.max(character.talents[t], Math.min(10, target?.talents?.[t] ?? 0));
  const ascension = Math.max(character.ascension, target?.ascension ?? 0, fits(target?.level ?? 1), ...Object.keys(TALENTS).map((t) => (talents[t] > character.talents[t] ? opens(talents[t]) : 0)));
  const level = Math.max(character.level, Math.min(90, target?.level ?? 1), ascension > character.ascension ? caps[ascension - 1] : 1);
  const out = { level, ascension, talents, weapon: null }, key = target?.weapon?.key ?? character.weapon?.key, w = data.weapons.list[key];
  if (w) {
    const now = key === character.weapon?.key ? character.weapon : { level: 1, ascension: 0, refine: 1 }, top = w.stars > 2 ? 6 : 4; // 1 and 2 stars end at level 70
    const asc = clamp(Math.max(now.ascension, target?.weapon?.ascension ?? 0, fits(target?.weapon?.level ?? 1)), 0, top);
    out.weapon = { ...now, key, ascension: asc, level: Math.max(now.level, Math.min(caps[top], target?.weapon?.level ?? 1), asc > now.ascension ? caps[asc - 1] : 1), from: { level: now.level, ascension: now.ascension } };
  }
  return out;
}

/**
 * Everything it takes from here to the goal: [{ key, name, kind, count, stars, ...where and when }]. Mora has the key Mora; EXP is counted in the
 * biggest book or ore, with the exact amount in `exp`.
 */
export function needs(character, target, data) {
  const { materials, costs } = data, who = data.characters.list[character.key], to = goal(character, target, data), sum = new Map(), exact = {};
  const add = (key, n) => { if (key && n > 0) sum.set(key, (sum.get(key) ?? 0) + n); }, tiers = (key, counts) => { if (key) { const l = family(materials, key); counts.forEach((n, i) => add(l[i], n)); } };
  const grow = (table, from, level, item, rate) => { let e = 0; for (let l = from; l < level; l++) e += table[l - 1] ?? 0; add('Mora', e * rate); if (e) { exact[item] = e; add(item, Math.ceil(e / materials.list[item].exp)); } };

  for (let a = character.ascension; a < to.ascension && who; a++) {
    const c = costs.ascension[a], m = who.mats; add('Mora', c.mora); add(m.boss, c.boss); add(m.local, c.local); tiers(m.gem, c.gem); tiers(m.common, c.common);
  }
  grow(costs.levelExp, character.level, to.level, 'HerosWit', costs.moraPerExp);
  for (const t of Object.keys(TALENTS)) for (let l = character.talents[t] + 1; l <= to.talents[t] && who; l++) {
    // a Traveler uses three books in turn, and other enemy drops for talents than for ascending
    const c = costs.talent[l - 2], more = who.talentMats, m = { ...who.mats, ...more, ...(t === 'auto' && more?.normal) }, book = [m.book].flat();
    add('Mora', c.mora); tiers(book[(l - 2) % book.length], c.book); tiers(m.common, c.common); add(m.weekly, c.weekly && (more?.weeklyCount?.[l - 7] ?? c.weekly)); add('CrownOfInsight', c.crown);
  }
  if (to.weapon) {
    const w = data.weapons.list[to.weapon.key], { from } = to.weapon;
    for (let a = from.ascension; a < to.weapon.ascension; a++) { const c = costs.weapon[w.stars][a]; add('Mora', c.mora); for (const k of ['weaponDomain', 'elite', 'common']) tiers(w.mats?.[k], c[k]); }
    grow(costs.weaponExp[w.stars], from.level, to.weapon.level, 'MysticEnhancementOre', costs.weaponMoraPerExp);
  }
  return [...sum].map(([key, n]) => {
    const { name = key, kind = '', stars = 0, family: f, days: d, domain, from, region, map, labels } = materials.list[key] ?? {}, on = map ?? labels;
    return { key, name, kind, count: Math.ceil(n - 1e-6), stars, ...(exact[key] && { exp: exact[key] }), ...(f && { family: f }), ...(d && { days: d }), ...(domain && { domain }), ...(from && { from }), ...(region && { region }), ...(on?.length && { map: on }) };
  }).sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.name.localeCompare(b.name) * (a.family !== b.family) || a.stars - b.stars);
}

/* What one run gives on average, by World Level. From MaterialDropDistribution in Snap Hutao (DGP Studio, MIT licence, numbers only). Checked: genshin-db
   also has 2.556 boss drops; https://bittopup.com/article/Genshin-Impact-Talent-Books-Schedule-Complete-Weekly has the same 2.2 / 1.98 / 0.22 books (= 10.12
   counted in the lowest book) and 2.4 weekly drops. `forge` is counted in the lowest weapon item. Dream Solvents (0.33 a run): genshin-db. */
const SAME = { mora: 60000, exp: 122500, books: [2.2, 1.98, 0.22], bookMora: 2375, forge: 16.708, forgeMora: 2200 }, SOLVENT = 0.33;
const DROPS = {
  6: { ...SAME, boss: 2.2, bossMora: 4725, weekly: 1.55, weeklyMora: 8000 }, 7: { ...SAME, boss: 2.56, bossMora: 5200, weekly: 2.1, weeklyMora: 8100 },
  8: { ...SAME, boss: 2.56, bossMora: 6000, weekly: 2.4, weeklyMora: 8100 }, 9: { ...SAME, boss: 3, bossMora: 6000, weekly: 2.4, weeklyMora: 8100 },
};
const COST = { leyLine: 20, domain: 20, boss: 40, weekly: 30 }; // weekly: the first three fights of a week, after that 60
export const RESIN_A_DAY = 180; // one every 8 minutes

/** How many runs until the average has given enough. Three lower items make one of the next, never the other way round. */
function runsFor(items, average) {
  let have = 0, want = 0, runs = 0;
  average.forEach((a, i) => { have += a * 3 ** i; want += (items.find((n) => n.stars === i + 2)?.count ?? 0) * 3 ** i; runs = Math.max(runs, want / have); });
  return Math.ceil(runs - 1e-9);
}

/**
 * The expected runs: { resin, days, weeks, runs: [{ kind, name, where, runs, resin, low?, high?, days? }] }. `days` is the resin alone, `weeks` the weekly boss
 * (one fight a week). Its three drops are random, so it has a range: low if every drop can be used, high if Dream Solvents never come.
 * Gems are not counted, they drop along with the bosses. Below World Level 6 it takes longer than this says.
 */
export function resin(list, worldLevel = 8) {
  const at = DROPS[clamp(worldLevel, 6, 9)], runs = []; let earned = 0;
  const run = (kind, one, n, cost, mora = 0, more = {}) => { runs.push({ kind, name: one.name, where: one.domain ?? one.from ?? '', runs: n, resin: n * cost, ...more }); earned += n * mora; };
  const groups = (kind) => { const m = new Map(); for (const n of list) if (n.kind === kind) { const f = n.family ?? n.key; m.set(f, [...(m.get(f) ?? []), n]); } return m; };
  for (const n of list) if (n.kind === 'boss') run('boss', n, Math.ceil(n.count / at.boss), COST.boss, at.bossMora);
  for (const [name, l] of groups('book')) run('book', { ...l[0], name }, runsFor(l, at.books), COST.domain, at.bookMora, { days: l[0].days });
  for (const [name, l] of groups('weaponDomain')) run('weaponDomain', { ...l[0], name }, Math.ceil(l.reduce((s, n) => s + n.count * 3 ** (n.stars - 2), 0) / at.forge), COST.domain, at.forgeMora, { days: l[0].days });
  for (const n of list) if (n.kind === 'weekly') run('weekly', n, Math.ceil(n.count / (at.weekly / 3 + SOLVENT)), COST.weekly, at.weeklyMora, { low: Math.ceil(n.count / at.weekly), high: Math.ceil(n.count / (at.weekly / 3)) });
  const exp = list.find((n) => n.kind === 'exp'), mora = (list.find((n) => n.kind === 'mora')?.count ?? 0) - earned;
  if (exp) run('exp', { name: 'EXP books', from: 'Blossom of Revelation' }, Math.ceil((exp.exp ?? exp.count * 20000) / at.exp), COST.leyLine);
  if (mora > 0) run('mora', { name: 'Mora', from: 'Blossom of Wealth' }, Math.ceil(mora / at.mora), COST.leyLine);
  const total = runs.reduce((s, r) => s + r.resin, 0);
  return { resin: total, days: Math.ceil(total / RESIN_A_DAY), weeks: Math.max(0, ...runs.filter((r) => r.kind === 'weekly').map((r) => r.runs)), runs };
}

/** What is open on a weekday (0 = Sunday; the game's day starts at 4 in the morning, server time): { today, always, later }. later: with `next`, the day it opens. */
export function days(list, weekday) {
  const soon = (n) => Math.min(...n.days.map((d) => (d - weekday + 7) % 7 || 7));
  return {
    today: list.filter((n) => n.days?.includes(weekday)), always: list.filter((n) => !n.days),
    later: list.filter((n) => n.days && !n.days.includes(weekday)).map((n) => ({ ...n, next: (weekday + soon(n)) % 7 })),
  };
}

/** The kinds of points to show on the map. Gems only when no boss is needed anyway, because almost every boss drops some. */
export function onMap(list) {
  const boss = list.some((n) => n.kind === 'boss');
  return [...new Set(['local', 'boss', 'elite', 'common', ...(boss ? [] : ['gem'])].flatMap((k) => list.filter((n) => n.kind === k).flatMap((n) => n.map ?? n.labels ?? [])))];
}

/* Which talent holds the numbers a character is there for, where builds.json alone can't say it: its `hit` names the kind of attack, but the numbers of that
   attack can stand in another talent, and healers and shields have no `hit`. Read from the talent tables in genshin-db (lines with Hit DMG, Healing, Shield). */
const HOLDS = Object.fromEntries(Object.entries({
  skill: 'Tartaglia KamisatoAyato Gaming Mualani Skirk Varka Lohen Clorinde Chasca KukiShinobu Chevreuse Sigewinne Ifa Vodyanitsa Zhongli Kirara Layla Citlali LanYan Nicole Valeriy Danica',
  burst: 'Cyno Jean Bennett Diona Sayu Dori Mika Charlotte Xianyun Jahoda Dahlia', 'skill burst': 'Barbara Qiqi SangonomiyaKokomi Yaoyao Baizhu Thoma',
}).flatMap(([talents, names]) => names.split(' ').map((n) => [n, talents.split(' ')])));
const HIT = { normal: ['auto'], charged: ['auto'], plunge: ['auto'], skill: ['skill'], burst: ['burst'] };
const WORDS = { hp_: 'HP', atk_: 'ATK', def_: 'DEF', eleMas: 'Elemental Mastery', enerRech_: 'Energy Recharge', heal_: 'healing', critRate_: 'CRIT Rate', critDMG_: 'CRIT DMG', physical_dmg_: 'physical damage' };
const words = (stat) => WORDS[stat] ?? (stat?.endsWith('_dmg_') ? `${stat[0].toUpperCase()}${stat.slice(1, -5)} damage` : '');
const either = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l.at(-1)}` : l[0]), both = (l) => l.map((k) => TALENTS[k]).join(' and the '), cap = (t) => t[0].toUpperCase() + t.slice(1);

/**
 * What to do first, for a beginner: [{ id, title, why, text, target, resin }], best first. title and why are the short form of text. target goes straight into
 * needs(), it is null when there is nothing to count.
 * resin: what this step takes once the steps before it are done.
 * build: one entry of data/builds.json, or nothing. The order is a rule of thumb: first what opens the next talents, then the weapon, then the talent that does
 * the work, each up to where the costs jump (6, then 8, then 9), and the last ten levels at the end.
 */
export function advise(character, build, data, worldLevel = 8) {
  const who = data.characters.list[character.key], name = who?.name ?? character.key, weapon = data.weapons.list[character.weapon?.key], out = [];
  let at = character; // where the character is when the steps so far are done
  const care = build?.kind === 'heal' || build?.kind === 'shield', main = (care || HIT[build?.hit] ? HOLDS[character.key] : null) ?? HIT[build?.hit] ?? [];
  const why = care ? `the ${build.kind === 'heal' ? 'healing' : 'shield'} comes from ${main.length > 1 ? 'both' : 'it'}` : 'it does most of the damage';
  const step = (id, title, text, target = null, why = text.replace(/^.*?[:.] /, '')) => {
    out.push({ id, title, why: cap(why), text, target, resin: target ? resin(needs(at, target, data), worldLevel).resin : 0 });
    if (target) { const { level, ascension, talents, weapon: w } = goal(at, target, data); at = { ...at, level, ascension, talents, weapon: w && { key: w.key, level: w.level, ascension: w.ascension, refine: w.refine } }; }
  };

  const stats = [...new Set(['ATK', words(weapon?.sub?.key)])].filter(Boolean).join(' and ');
  const level = (to, ascension) => { if (at.ascension < ascension) step(`level-${to}`, at.level < to ? `Level ${to}, then ascend` : `Ascend at level ${to}`, `${at.level < to ? `Raise ${name} to level ${to} and ascend` : `Ascend ${name}, level ${to} is reached`}. That opens talent levels ${2 * ascension - 3} and ${2 * ascension - 2}${words(who?.up) && ` and adds ${words(who.up)}`}.`, { level: to, ascension }); };
  const arm = (to) => { if (weapon && at.weapon.level < Math.min(to, weapon.stars > 2 ? 90 : 70)) step(`weapon-${to}`, `Weapon to level ${to}`, `Raise the weapon, ${weapon.name}, to level ${to}. More ${stats} with every level.`, { weapon: { level: to } }); };
  const raise = (id, list, to, reason) => { const l = list.filter((k) => at.talents[k] < to); if (l.length) step(`${id}-${to}`, `${cap(both(l))} to ${to}`, `Raise the ${both(l)} to ${to}${reason(l)}`, { talents: Object.fromEntries(l.map((k) => [k, to])) }); };
  const first = (to) => raise('first', main, to, () => `: ${why}.`), others = main.length ? ['skill', 'burst'].filter((k) => !main.includes(k)) : [];
  const second = (to) => raise('second', others, to, (l) => `. ${l.length > 1 ? 'They help' : 'It helps'} less than the ${both(main)}, so ${l.length > 1 ? 'they come' : 'it comes'} after.`);

  if (weapon?.stars < 5 && build?.free?.length && !build.guessed?.includes('weapons') && ![...build.weapons, ...build.free].includes(character.weapon.key)) {
    const l = build.free.map((k) => data.weapons.list[k]?.name).filter(Boolean).slice(0, 3);
    const text = `${weapon.name} is not among the weapons known to work for this role. Free ones that are: ${either(l)}. If you have one, level that instead.`;
    if (l.length) step('weapon', 'Look at the weapon first', text, null, `These suit the role and cost no wishes: ${either(l)}.`);
  }
  level(70, 5); arm(70); first(6);
  if (!main.length) step('talents', 'The talent you use most to 6', `Raise the talent you use most to 6 first. There is no checked order for ${name} yet.`);
  level(80, 6); arm(80);
  const top = () => { if (at.level < 90) step('level-90', 'Level 90', build?.hit === 'react' ? `Raise ${name} to level 90: the damage of elemental reactions grows with the level.` : `Raise ${name} to level 90 last. These ten levels take ${share(data.costs.levelExp)} % of all the EXP.`, { level: 90 }); };
  if (build?.hit === 'react') top();
  first(8); second(6); arm(90); first(9); second(8);
  if (build?.hit !== 'react') top();
  if (main.length && !main.includes('auto') && at.talents.auto < 6) step('auto', `Leave the normal attack at ${at.talents.auto}`, `Leave the normal attack at ${at.talents.auto}. This role does not need it.`);
  return out;
}
const share = (exp) => { const sum = (l) => l.reduce((a, b) => a + b, 0); return Math.round(100 * sum(exp.slice(79)) / sum(exp)); };

/** A goal worth having, all of the advice together: { level, ascension, talents, weapon }. Talents without a checked order stop at 6. */
export function aim(character, build, data) {
  const steps = advise(character, build, data), talents = { ...character.talents }, raise = (o) => { for (const [k, v] of Object.entries(o)) talents[k] = Math.max(talents[k], v); };
  for (const s of steps) if (s.target?.talents) raise(s.target.talents); if (steps.some((s) => s.id === 'talents')) raise({ skill: 6, burst: 6 });
  const { level, ascension, weapon } = goal(character, { level: 90, talents, weapon: { level: 90 } }, data); return { level, ascension, talents, weapon: weapon && { level: weapon.level, ascension: weapon.ascension } };
}

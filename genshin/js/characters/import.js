// Brings characters and artifacts in: from his public showcase (by UID) and from other tools (GOOD files). Pure functions, no screen.
const SLOTS = { EQUIP_BRACER: 'flower', EQUIP_NECKLACE: 'plume', EQUIP_SHOES: 'sands', EQUIP_RING: 'goblet', EQUIP_DRESS: 'circlet' };
const STATS = {
  HP: 'hp', HP_PERCENT: 'hp_', ATTACK: 'atk', ATTACK_PERCENT: 'atk_', DEFENSE: 'def', DEFENSE_PERCENT: 'def_', ELEMENT_MASTERY: 'eleMas', CHARGE_EFFICIENCY: 'enerRech_',
  HEAL_ADD: 'heal_', CRITICAL: 'critRate_', CRITICAL_HURT: 'critDMG_', PHYSICAL_ADD_HURT: 'physical_dmg_', WIND_ADD_HURT: 'anemo_dmg_', ROCK_ADD_HURT: 'geo_dmg_',
  ELEC_ADD_HURT: 'electro_dmg_', WATER_ADD_HURT: 'hydro_dmg_', FIRE_ADD_HURT: 'pyro_dmg_', ICE_ADD_HURT: 'cryo_dmg_', GRASS_ADD_HURT: 'dendro_dmg_',
};
const stat = (prop) => STATS[String(prop).replace('FIGHT_PROP_', '')] ?? '';
const BOY = 10000005, GIRL = 10000007, DOLLS = [10000117, 10000118]; // the dolls (Manekin, Manekina) can't be levelled
/** The Traveler is one person with one level and one weapon, whatever the element. */
const person = (key) => (key.startsWith('Traveler') ? 'Traveler' : key);

/** Same content, same id: 6 letters and digits made from what is on the piece. */
function idOf(a) {
  let h = 2166136261; const s = [a.set, a.slot, a.stars, a.level, a.main, ...a.subs.map((x) => x.key + x.value)].join('|');
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36).padStart(6, '0').slice(-6);
}
/** Gives every piece an id of its own. taken: ids that are in use already. */
function number(list, taken = new Set()) {
  for (const a of list) { const id = a.id || idOf(a); a.id = id; for (let n = 2; taken.has(a.id); n++) a.id = `${id}-${n}`; taken.add(a.id); }
  return list;
}

const indexes = new WeakMap();
/** Finds things by the numbers the game uses. */
function byId(data) {
  if (!indexes.has(data)) {
    const of = (list) => new Map(Object.entries(list).map(([key, x]) => [x.id, key])), people = new Map(), depots = new Map();
    for (const [key, c] of Object.entries(data.characters.list)) if (c.depots) c.depots.forEach((d) => depots.set(d, key)); else people.set(c.id, key);
    indexes.set(data, { people, depots, weapons: of(data.weapons.list), sets: of(data.sets.list) });
  }
  return indexes.get(data);
}

/**
 * The answer of server/uid.mjs (Enka's format) in our own shapes. data: { characters, weapons, sets }, the files in data/.
 * unknown: things that are newer than our data, as { what: 'character' | 'weapon' | 'set', id }.
 */
export function fromShowcase(json, data) {
  const find = byId(data), characters = [], artifacts = [], unknown = [], p = json.playerInfo ?? {};
  for (const a of json.avatarInfoList ?? []) {
    if (DOLLS.includes(a.avatarId)) continue;
    const traveler = a.avatarId === BOY || a.avatarId === GIRL, key = traveler ? find.depots.get(a.skillDepotId) : find.people.get(a.avatarId);
    if (!key) { unknown.push({ what: 'character', id: a.avatarId }); continue; }
    const c = data.characters.list[key], order = (a.avatarId === BOY && c.skillsBoy) || c.skills || Object.keys(a.skillLevelMap ?? {}).map(Number).sort((x, y) => x - y);
    const [auto, skill, burst] = order.map((id) => Number(a.skillLevelMap?.[id]) || 1), prop = (id) => Number(a.propMap?.[id]?.val) || 0; // a 0 is left out
    const me = { key, level: prop(4001) || 1, ascension: prop(1002), cons: Math.min(6, a.talentIdList?.length ?? 0), talents: { auto, skill, burst }, weapon: null };
    for (const e of a.equipList ?? []) {
      if (e.weapon) {
        const w = find.weapons.get(e.itemId); if (!w) unknown.push({ what: 'weapon', id: e.itemId });
        me.weapon = { key: w ?? '', level: e.weapon.level ?? 1, ascension: e.weapon.promoteLevel ?? 0, refine: (Object.values(e.weapon.affixMap ?? {})[0] ?? 0) + 1 };
      } else if (e.reliquary && SLOTS[e.flat?.equipType]) {
        const set = find.sets.get(e.flat.setId); if (!set) { unknown.push({ what: 'set', id: e.flat.setId }); continue; }
        artifacts.push({
          id: '', set, slot: SLOTS[e.flat.equipType], stars: e.flat.rankLevel, level: e.reliquary.level - 1, main: stat(e.flat.reliquaryMainstat?.mainPropId),
          subs: (e.flat.reliquarySubstats ?? []).map((s) => ({ key: stat(s.appendPropId), value: s.statValue })), lock: false, on: key,
        });
      }
    }
    characters.push(me);
  }
  return { player: { name: p.nickname ?? '', ar: p.level ?? 0, wl: p.worldLevel ?? 0, uid: json.uid ?? '', region: json.region ?? '' }, characters, artifacts: number(artifacts), unknown };
}

const slack = (key) => (key.endsWith('_') ? 0.11 : 1.01); // tools round a little differently
/** Is `now` the same piece as `old`, maybe levelled up since? One line grows or appears every 4 levels, never more. */
export function samePiece(old, now) {
  if (['set', 'slot', 'stars', 'main'].some((k) => old[k] !== now[k]) || old.level > now.level || old.subs.length > now.subs.length) return false;
  let changes = now.subs.length - old.subs.length;
  for (const s of old.subs) {
    const v = now.subs.find((x) => x.key === s.key)?.value;
    if (v == null || v < s.value - slack(s.key)) return false;
    if (v > s.value + slack(s.key)) changes++;
  }
  return changes <= Math.floor(now.level / 4) - Math.floor(old.level / 4);
}

/**
 * Puts an import into what is there already. What the game says now counts for the characters in it; everything else stays:
 * other characters, artifacts nobody shows, locks, and anything he added to them himself.
 */
export function merge(old, now) {
  const have = { player: {}, characters: [], artifacts: [], ...old }, news = new Map(now.characters.map((c) => [c.key, c])), traveler = now.characters.find((c) => person(c.key) === 'Traveler');
  const characters = have.characters.map((c) => {
    const n = news.get(c.key); news.delete(c.key);
    if (n) return { ...c, ...n, weapon: n.weapon ?? c.weapon };
    return traveler && person(c.key) === 'Traveler' ? { ...c, level: traveler.level, ascension: traveler.ascension, weapon: traveler.weapon ?? c.weapon } : c;
  }).concat([...news.values()]);

  const shown = new Set(now.characters.map((c) => person(c.key))), left = [...have.artifacts].sort((a, b) => b.level - a.level), found = new Map(), fresh = [];
  for (const a of now.artifacts) {
    const at = left.findIndex((o) => samePiece(o, a));
    if (at < 0) { fresh.push({ ...a }); continue; }
    const [o] = left.splice(at, 1); found.set(o, { ...o, ...a, id: o.id, lock: !!(o.lock || a.lock) });
  }
  // someone in the import wears exactly what the import says, so older pieces go back into the bag
  const artifacts = have.artifacts.map((o) => found.get(o) ?? (o.on && shown.has(person(o.on)) ? { ...o, on: '' } : o));
  number(fresh, new Set(artifacts.map((a) => a.id)));
  const player = { ...have.player }; for (const [k, v] of Object.entries(now.player ?? {})) if (v) player[k] = v;
  // only a full export knows the weapons nobody wears, so its list replaces the old one
  return { ...have, player, characters, artifacts: [...artifacts, ...fresh], ...(now.weapons && { weapons: now.weapons }) };
}

const between = (v, a, b) => Math.min(b, Math.max(a, Math.round(Number(v)) || a));
/** Reads a GOOD file (Genshin Optimizer, scanners). Weapons that nobody wears come back in `weapons`. */
export function fromGOOD(json) {
  if (json?.format !== 'GOOD') throw new Error('This is not a GOOD file. Export it from the other tool again and choose GOOD.');
  const characters = (json.characters ?? []).map((c) => ({
    key: c.key, level: between(c.level, 1, 100), ascension: between(c.ascension, 0, 6), cons: between(c.constellation, 0, 6),
    talents: { auto: between(c.talent?.auto, 1, 15), skill: between(c.talent?.skill, 1, 15), burst: between(c.talent?.burst, 1, 15) }, weapon: null,
  }));
  // a place on the Traveler is written without the element
  const who = (key) => characters.find((c) => c.key === key || (key === 'Traveler' && person(c.key) === key))?.key ?? key ?? '', weapons = [];
  for (const w of json.weapons ?? []) {
    const mine = { key: w.key, level: between(w.level, 1, 90), ascension: between(w.ascension, 0, 6), refine: between(w.refinement, 1, 5) }, c = w.location && characters.filter((x) => person(x.key) === person(w.location));
    if (c?.length) for (const x of c) x.weapon = { ...mine }; else weapons.push(mine);
  }
  const line = (s) => ({ key: s.key, value: Number(s.value) }), artifacts = (json.artifacts ?? []).map((a) => ({
    id: '', set: a.setKey, slot: a.slotKey, stars: between(a.rarity, 1, 5), level: between(a.level, 0, 20), main: a.mainStatKey, subs: (a.substats ?? []).filter((s) => s.key && s.value > 0).map(line), lock: !!a.lock, on: who(a.location),
  }));
  return { player: { name: '', ar: 0, wl: 0 }, characters, artifacts: number(artifacts), weapons };
}

/** Writes a GOOD file, version 3 (https://frzyc.github.io/genshin-optimizer/#/doc). */
export function toGOOD(state) {
  const seen = new Set(), weapon = (w, location) => ({ key: w.key, level: w.level, ascension: w.ascension, refinement: w.refine, location, lock: false });
  return {
    format: 'GOOD', version: 3, source: 'Genshin Companion',
    characters: state.characters.map((c) => ({ key: c.key, level: c.level, constellation: c.cons, ascension: c.ascension, talent: { ...c.talents } })),
    artifacts: state.artifacts.map((a) => ({
      setKey: a.set, slotKey: a.slot, level: a.level, rarity: a.stars, mainStatKey: a.main, location: person(a.on ?? ''), lock: !!a.lock, substats: a.subs.map(({ key, value }) => ({ key, value })),
    })),
    weapons: [
      ...state.characters.filter((c) => c.weapon?.key && !seen.has(person(c.key)) && seen.add(person(c.key))).map((c) => weapon(c.weapon, person(c.key))),
      ...(state.weapons ?? []).map((w) => weapon(w, '')),
    ],
  };
}

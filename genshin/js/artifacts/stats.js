// Artifact numbers: main stats, small-stat rolls, odds, set bonuses, level tables. No game texts.
// Rolls, main stats, set numbers and level tables: read from the game's own tables (version 7.3).
// Odds of stats: frzyc/genshin-optimizer, libs/gi/upopt/src/consts.ts (MIT, see data/SOURCES.md).

export const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
export const ELEMENTS = ['anemo', 'geo', 'electro', 'hydro', 'pyro', 'cryo', 'dendro'];

/** Highest level by stars. */
export const TOP_LEVEL = { 1: 4, 2: 4, 3: 12, 4: 16, 5: 20 };

/** One small-stat roll at its best on a 5-star piece. A roll is 70, 80, 90 or 100 % of this, each as likely. */
export const ROLL = { hp: 298.75, atk: 19.45, def: 23.15, hp_: 5.83, atk_: 5.83, def_: 7.29, eleMas: 23.31, enerRech_: 6.48, critRate_: 3.89, critDMG_: 7.77 };
export const TIERS = [.7, .8, .9, 1];
export const MEAN_ROLL = .85;
/** Rolls on pieces with fewer stars are smaller by this factor. */
export const ROLL_SIZE = { 1: .25, 2: .4, 3: .6, 4: .8, 5: 1 };

/** How often a new small stat is this one (out of the stats still possible). An upgrade hits each of the four lines equally often. */
export const SUB_ODDS = { hp: 6, atk: 6, def: 6, hp_: 4, atk_: 4, def_: 4, eleMas: 4, enerRech_: 4, critRate_: 3, critDMG_: 3 };

const element = v => Object.fromEntries(ELEMENTS.map(e => [e + '_dmg_', v]));
/** Chance of each main stat when a piece of that slot drops. */
export const MAIN_ODDS = {
  flower: { hp: 1 },
  plume: { atk: 1 },
  sands: { hp_: 80 / 300, atk_: 80 / 300, def_: 80 / 300, eleMas: .1, enerRech_: .1 },
  goblet: { hp_: 77 / 400, atk_: 77 / 400, def_: 76 / 400, eleMas: .025, physical_dmg_: .05, ...element(.05) },
  circlet: { hp_: .22, atk_: .22, def_: .22, eleMas: .04, critRate_: .1, critDMG_: .1, heal_: .1 },
};

/** Main stat at level 0 and level 20; it grows in a straight line. */
const MAIN = {
  5: { hp: [717, 4780], atk: [47, 311], hp_: [7, 46.6], atk_: [7, 46.6], def_: [8.7, 58.3], critRate_: [4.7, 31.1], critDMG_: [9.3, 62.2], enerRech_: [7.8, 51.8], heal_: [5.4, 35.9], eleMas: [28, 186.5], physical_dmg_: [8.7, 58.3], ...element([7, 46.6]) },
  4: { hp: [645, 4302], atk: [42, 280], hp_: [6.3, 42], atk_: [6.3, 42], def_: [7.9, 52.5], critRate_: [4.2, 28], critDMG_: [8.4, 56], enerRech_: [7, 46.6], heal_: [4.8, 32.3], eleMas: [25.2, 167.9], physical_dmg_: [7.9, 52.5], ...element([6.3, 42]) },
  3: { hp: [430, 2868], atk: [28, 187], hp_: [5.2, 35], atk_: [5.2, 35], def_: [6.6, 43.7], critRate_: [3.5, 23.3], critDMG_: [7, 46.6], enerRech_: [5.8, 38.9], heal_: [4, 26.9], eleMas: [21, 139.9], physical_dmg_: [6.6, 43.7], ...element([5.2, 35]) },
};
/** Value of a main stat at a level. */
export function mainValue(key, stars, level) {
  const t = MAIN[Math.min(5, Math.max(3, stars))][key]; if (!t) return 0;
  return t[0] + (t[1] - t[0]) * Math.min(level, TOP_LEVEL[stars] || 20) / 20;
}
/** A main stat at level 20 is worth exactly this many of the best small rolls (46.6 = 8 x 5.83). */
export const MAIN_WORTH = 8;

/** Share of the level 90 value (base HP, ATK, DEF) by stars, for [level, ascension]. The same for every character of that rarity. */
const LEVELS = [[1, 0], [20, 0], [20, 1], [40, 1], [40, 2], [50, 2], [50, 3], [60, 3], [60, 4], [70, 4], [70, 5], [80, 5], [80, 6], [90, 6]];
const SHARE = {
  4: [.084, .215, .278, .416, .461, .530, .590, .659, .703, .772, .817, .886, .931, 1],
  5: [.078, .202, .269, .402, .450, .517, .581, .649, .696, .765, .813, .882, .930, 1],
};
const ascOf = level => level > 80 ? 6 : level > 70 ? 5 : level > 60 ? 4 : level > 50 ? 3 : level > 40 ? 2 : level > 20 ? 1 : 0;
export function levelShare(stars, level = 90, ascension) {
  const asc = Math.max(ascension ?? 0, ascOf(level)), t = SHARE[stars === 4 ? 4 : 5];
  if (level >= 90) return 1;
  const i = LEVELS.findIndex(([l, a], n) => a === asc && LEVELS[n + 1]?.[1] === asc && level >= l && level <= LEVELS[n + 1][0]);
  if (i < 0) return t[LEVELS.findIndex(([, a]) => a === asc)];
  const [a, b] = [LEVELS[i][0], LEVELS[i + 1][0]];
  return t[i] + (t[i + 1] - t[i]) * (level - a) / (b - a);
}
/** The bonus stat of a character comes with ascensions 2 to 6 in steps of 0, 1, 2, 2, 3, 4 quarters. */
export const upShare = (level = 90, ascension) => [0, 0, 1, 2, 2, 3, 4][Math.max(ascension ?? 0, ascOf(level))] / 4;

/** Weapons: share of the level 90 ATK, and of the second stat. */
const WEAPON_AT = [1, 20, 40, 50, 60, 70, 80, 90], WEAPON_ATK = [.08, .26, .45, .57, .69, .81, .93, 1], WEAPON_SUB = [.218, .385, .561, .648, .736, .824, .912, 1];
export function weaponShare(level = 90) {
  const i = Math.max(0, WEAPON_AT.findIndex(l => l >= level)), hi = level >= 90 ? 7 : i, lo = Math.max(0, hi - 1);
  const f = WEAPON_AT[hi] === WEAPON_AT[lo] ? 1 : Math.min(1, (level - WEAPON_AT[lo]) / (WEAPON_AT[hi] - WEAPON_AT[lo]));
  return { atk: WEAPON_ATK[lo] + (WEAPON_ATK[hi] - WEAPON_ATK[lo]) * f, sub: WEAPON_SUB[lo] + (WEAPON_SUB[hi] - WEAPON_SUB[lo]) * f };
}

// Set bonuses in numbers. Besides stat keys: normal/charged/plunge/skill/burst_dmg_ count when that is the
// character's main kind of hit; dmg_ = all hits; react_dmg_ = bloom, swirl and the like; special_dmg_ = Lunar and
// Stellar reactions; burstByEnergy = the Emblem rule; team = how many per cent more the REST of the team hits for,
// worked out on a usual teammate (ATK +90 %, damage bonus +80 %, enemy resistance 10 %).
const T = (two, four = {}) => ({ two, four });
const NCP = v => ({ normal_dmg_: v, charged_dmg_: v, plunge_dmg_: v }), NC = v => ({ normal_dmg_: v, charged_dmg_: v });
const TEAM_ATK20 = 10.5, TEAM_RES40 = 27.8, TEAM_RES30 = 22.2, TEAM_EM = 10, teamBonus = v => +(v / 1.8).toFixed(1);
export const SET_BONUS = {
  ADayCarvedFromRisingWinds: T({ atk_: 18 }, { atk_: 25, witchCrit: 20 }), Adventurer: T({ hp: 1000 }), ArchaicPetra: T({ geo_dmg_: 15 }, { team: teamBonus(35) }),
  AubadeOfMorningstarAndMoon: T({ eleMas: 80 }, { special_dmg_: 60 }), Berserker: T({ critRate_: 12 }), BlizzardStrayer: T({ cryo_dmg_: 15 }, { critRate_: 40 }),
  BloodstainedChivalry: T({ physical_dmg_: 25 }), BraveHeart: T({ atk_: 18 }, { dmg_: 15 }), CelestialGift: T({ enerRech_: 20 }, { team: teamBonus(20) }),
  CrimsonWitchOfFlames: T({ pyro_dmg_: 15 }, { pyro_dmg_: 7.5, react_dmg_: 40 }), DeepwoodMemories: T({ dendro_dmg_: 15 }, { team: TEAM_RES30, dendroRes: 1 }), DefendersWill: T({ def_: 30 }),
  DesertPavilionChronicle: T({ anemo_dmg_: 15 }, NCP(40)), DisenchantmentInDeepShadow: T({ atk_: 18 }, { special_dmg_: 40, critRate_: 16 }), EchoesOfAnOffering: T({ atk_: 18 }, { normal_dmg_: 35 }),
  EmblemOfSeveredFate: T({ enerRech_: 20 }, { burstByEnergy: 1 }), EmpyreanSojourn: T({ enerRech_: 20 }, { skill_dmg_: 25, burst_dmg_: 25 }), EpochalAdvent: T({ atk_: 18 }, { critRate_: 40 }),
  FinaleOfTheDeepGalleries: T({ cryo_dmg_: 15 }, { normal_dmg_: 60, burst_dmg_: 60 }), FlowerOfParadiseLost: T({ eleMas: 80 }, { react_dmg_: 80, special_dmg_: 20 }), FragmentOfHarmonicWhimsy: T({ atk_: 18 }, { dmg_: 54 }),
  Gambler: T({ skill_dmg_: 20 }), GildedDreams: T({ eleMas: 80 }, { eleMas: 150 }), GladiatorsFinale: T({ atk_: 18 }, { normal_dmg_: 35 }), GoldenTroupe: T({ skill_dmg_: 20 }, { skill_dmg_: 25, skillFromSide: 25 }),
  HeartOfDepth: T({ hydro_dmg_: 15 }, NC(30)), HeartOfTheFurnace: T({ atk_: 18 }, { atk_: 12, special_dmg_: 50, team: 10 }), HuskOfOpulentDreams: T({ def_: 30 }, { def_: 24, geo_dmg_: 24 }),
  Instructor: T({ eleMas: 80 }, { eleMas: 120, team: TEAM_EM }), Lavawalker: T({}, { dmg_: 35 }), LongNightsOath: T({ plunge_dmg_: 25 }, { plunge_dmg_: 75 }), LuckyDog: T({ def: 100 }),
  MaidenBeloved: T({ heal_: 15 }, { heal_: 20 }), MarechausseeHunter: T(NC(15), { critRate_: 36 }), MartialArtist: T(NC(15), NC(25)), NightOfTheSkysUnveiling: T({ eleMas: 80 }, { critRate_: 30, special_dmg_: 10 }),
  NighttimeWhispersInTheEchoingWoods: T({ atk_: 18 }, { geo_dmg_: 50 }), NoblesseOblige: T({ burst_dmg_: 20 }, { atk_: 20, team: TEAM_ATK20 }), NymphsDream: T({ hydro_dmg_: 15 }, { atk_: 25, hydro_dmg_: 15 }),
  ObsidianCodex: T({ nightsoul_dmg_: 15 }, { critRate_: 40 }), OceanHuedClam: T({ heal_: 15 }), PaleFlame: T({ physical_dmg_: 25 }, { atk_: 18, physical_dmg_: 25 }), ResolutionOfSojourner: T({ atk_: 18 }),
  RetracingBolide: T({}, NC(40)), ScarletProof: T({ atk_: 18 }, { critRate_: 16, special_dmg_: 40 }), Scholar: T({ enerRech_: 20 }), ScrollOfTheHeroOfCinderCity: T({}, { ownElement: 12, team: teamBonus(12), natlanTeam: teamBonus(40) }),
  ShimenawasReminiscence: T({ atk_: 18 }, NCP(50)), SilkenMoonsSerenade: T({ enerRech_: 20 }, { team: TEAM_EM }), SongOfDaysPast: T({ heal_: 15 }), TenacityOfTheMillelith: T({ hp_: 20 }, { atk_: 20, team: TEAM_ATK20 }),
  TheExile: T({ enerRech_: 20 }), ThunderingFury: T({ electro_dmg_: 15 }, { react_dmg_: 40, special_dmg_: 20 }), Thundersoother: T({}, { dmg_: 35 }), UnfinishedReverie: T({ atk_: 18 }, { dmg_: 50 }),
  VermillionHereafter: T({ atk_: 18 }, { atk_: 48 }), ViridescentVenerer: T({ anemo_dmg_: 15 }, { react_dmg_: 60, team: TEAM_RES40 }), VourukashasGlow: T({ hp_: 20 }, { skill_dmg_: 10, burst_dmg_: 10 }), WanderersTroupe: T({ eleMas: 80 }, { charged_dmg_: 35 }),
};

/** Stat names in plain words. */
export const NAMES = {
  hp: 'flat HP', atk: 'flat ATK', def: 'flat DEF', hp_: 'HP %', atk_: 'ATK %', def_: 'DEF %', eleMas: 'Elemental Mastery', enerRech_: 'Energy Recharge', critRate_: 'CRIT Rate', critDMG_: 'CRIT DMG', heal_: 'Healing Bonus', physical_dmg_: 'Physical damage',
  ...Object.fromEntries(ELEMENTS.map(e => [e + '_dmg_', e[0].toUpperCase() + e.slice(1) + ' damage'])),
};

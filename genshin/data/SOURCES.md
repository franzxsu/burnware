# Game data: where it comes from

Made by `node genshin/tools/update-data.mjs` (run it after every game update). Do not edit the JSON files by hand:
own words (set bonuses, weapon passives, some places) are in `genshin/tools/notes.json` and survive a rebuild.
Only names, ids, numbers and own short notes are stored. No game texts, no pictures.

## Sources

| What | From | Licence |
|---|---|---|
| Characters, weapons, sets, materials, domains, bosses, costs | [theBowja/genshin-db](https://github.com/theBowja/genshin-db), through its split files in `genshin-db-dist` (reserve: the npm package `genshin-db`) | MIT |
| Which weapon can be forged, fished, wished for (`from` in weapons.json); second check of materials, weekdays, EXP | [MadeBaruna/paimon-moe](https://github.com/MadeBaruna/paimon-moe) | MIT |
| Costs of the Geo Traveler's Normal Attack; second check of all stats and materials | [frzyc/genshin-optimizer](https://github.com/frzyc/genshin-optimizer) | MIT |
| EXP per level (characters, weapons) | [DimbreathBot/AnimeGameData](https://github.com/DimbreathBot/AnimeGameData) (no longer updated; these tables do not change) | none, numbers used as facts |
| Skill ids for the import by UID | [EnkaNetwork/API-docs](https://github.com/EnkaNetwork/API-docs) `store/gi/avatars.json` | none, numbers used as facts |
| Label ids of the HoYoLAB map (`map`) | [kxxoling/genshin-map-data](https://github.com/kxxoling/genshin-map-data) `data/items.json`, `data/teyvat/labels.json` | none for the data, numbers used as facts |

If one of the last three is offline, the old values stay.

## What is in the files

Percentages are plain numbers (19.2 means 19.2%). Stats are for the highest level, one decimal: round before showing them.

- **characters.json**: `base` = level 90 with all ascensions. `base.up` is only what ascension adds (the 5% CRIT Rate and 50% CRIT DMG that everybody has are not in it).
  `mats.gem`, `common`, `book` = the lowest tier of the family. `skills` = ids of Normal Attack, Elemental Skill, Elemental Burst.
  Travelers have no `mats.boss`; `mats.book` is a list of three (level 2 needs the first, 3 the second, 4 the third, then again); `mats.common` is for ascension, `talentMats.common` for talents;
  `talentMats.normal` = the Normal Attack needs other things (Geo); `talentMats.weeklyCount` = weekly boss items for levels 7 to 10 if not 1, 1, 2, 2 (Pyro).
  `ids` = both twins, `depots` = Enka's skillDepotId for [Aether, Lumine], `skillsBoy` = Aether's skill ids. The two Wonderland Manekins are left out: ids 10000117 and 10000118.
- **weapons.json**: `max` = highest level if it is not 90 (1 and 2 stars). `sub` is null if there is no second stat. `mats` is missing for the two quest weapons that need nothing. `note` = refinement 1.
- **sets.json**: `two` and `four`, or `one` for the four sets that are a single circlet. `pieces` = names of the pieces. `domain` is empty for sets that do not drop as 5 stars in a domain.
- **materials.json**: `family` = the same text on all tiers, sorted by `stars`. `days`: 0 = Sunday. `from` = who drops it, with the names from the Adventurer Handbook.
  `gems` (bosses) = gem families this boss drops; a character's own boss often does not drop the right gem. `map` = label ids of the HoYoLAB map; for gems all world bosses that drop them. `stars` is 0 for specialties and ores.
  More kinds than planned: `ore`, `exp`, `weaponExp`, `crown`, `mora`.
- **costs.json**: arrays go from the lowest tier to the highest. `caps` = level cap after each ascension. `levelExp[0]` = from level 1 to 2. Levels 95 and 100 are not covered.

## Icons

Only names are stored. Hosts that other projects use for them (not tested from here):

- `https://upload-os-bbs.mihoyo.com/game_record/genshin/character_icon/UI_AvatarIcon_….png` (official server; side view: `character_side_icon/UI_AvatarIcon_Side_….png`; weapons and artifacts: `equip/UI_EquipIcon_….png`, `equip/UI_RelicIcon_….png`). No materials there.
- `https://enka.network/ui/NAME.png`: characters, weapons, artifacts, materials.
- `https://gi.yatta.moe/assets/UI/NAME.png`: the same, artifacts under `assets/UI/reliquary/`.
- `https://api.hakush.in/gi/UI/NAME.webp`: the same.

## Licence text (MIT)

genshin-db: Copyright (c) 2020 theBowja. paimon-moe: Copyright (c) 2021 Made Baruna. genshin-optimizer: Copyright (c) 2020-present, frzyc.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Genshin Impact and its names belong to HoYoverse. This is a private fan project.

## builds.json (what characters want from artifacts)

Made by `node genshin/tools/builds.mjs <sources folder>`; roles, scaling and all sentences are our own (tables `WHO` and `HIS` in that file). The first set is the one the app tells you to look for: it follows the order of the guide's text; for twelve characters the guide is about another way to play, and their order (table `ORDER`) was compared by hand with Icy Veins, Game8, Sportskeeda and Destructoid in December 2026.

| What | From | Licence |
|---|---|---|
| How much each small stat counts, who has done "Witch's Homework" | [yoimiya-kokomi/miao-plugin](https://github.com/yoimiya-kokomi/miao-plugin) `resources/meta-gs` | MIT |
| Main stats, set names, Energy Recharge numbers, weapon names of the KQM quick guides (keqingmains.com) | [mchabib/genshin-build-checker](https://github.com/mchabib/genshin-build-checker), [StaZzeRboY/genshin-artifact-rater-data](https://github.com/StaZzeRboY/genshin-artifact-rater-data) | none, names and numbers used as facts |
| The game's own tips for newer characters, craftable weapons, talent scaling, set numbers, artifact rolls | [DimbreathBot/AnimeGameData](https://github.com/DimbreathBot/AnimeGameData) (7.3) | none, numbers used as facts |
| Odds of main and small stats, reaction formulas (`js/artifacts/stats.js`, `best.js`) | [frzyc/genshin-optimizer](https://github.com/frzyc/genshin-optimizer) `libs/gi/upopt/src/consts.ts`, `libs/gi/wr` | MIT |

Not used: genshin-impact-helper-team/genshin-builds. Its licence forbids copying or deriving from its recommendations.

miao-plugin: Copyright (c) 2023 Yoimiya. MIT, same licence text as above.

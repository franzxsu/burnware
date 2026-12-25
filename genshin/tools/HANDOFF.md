# Instructions for the next AI

You are taking over the **Genshin Companion**, a website for people who play Genshin Impact. It is finished and online at https://burnware-three.vercel.app/genshin/. You work in this folder, `genshin/`, of the repository `franzxsu/burnware`. The other folders are other apps: leave them alone.

## Before you change anything

1. Read `genshin/README.md`, then the files of the part you are going to change.
2. Say in a few plain sentences what you want to do, and wait for a yes.
3. Look at the app while you work: `node genshin/tools/serve.mjs`, then open http://localhost:8000/genshin/.

## What it does

| Tab | Files | Job |
| --- | --- | --- |
| Map | `js/map/` | Reads the round small map from the shared game window (PC, or an Xbox stream in a Discord tab), finds the player on the official map, leads him to the next chest, plans routes. On a phone he taps the teleport he is at. The camera is only an extra. |
| Artifacts | `js/artifacts/` | Reads artifacts from screenshots or from a profile (UID), says keep or not and who should wear them, builds the best sets. |
| Characters | `js/characters/` | Loads characters by UID, says what to do next, what it costs and where it is on the map. |
| Today | `js/today/` | Open domains, resin, codes, events, things to tick off. |

`js/app.js` is the frame with the tabs, `js/ui.js` has the building blocks (`el`, `icon`, `sheet`, `toast`), `js/store.js` keeps things on the device. `server/` is the server, put together into `api/genshin.mjs`. `data/` is game data made by `tools/update-data.mjs`, never by hand. Own notes about weapons and sets are in `tools/notes.json`, builds in `data/builds.json`.

## Rules

- No framework, no build step, no new libraries, no tracking, no accounts. Plain JavaScript modules and CSS.
- Words in the app are short and plain, for someone who doesn't know the game's jargon. Say "Elemental Skill", not "E" or "talent 2". No marketing, no emoji, no Latin.
- Magenta is only for the way to go and for the one main button on a screen. Everything has to work on an iPhone (Safari, from the home screen) and on a PC (Chrome, Edge).
- Never guess in front of the player. If the app isn't sure, it says so. Numbers and facts about the game need a source, written in `data/SOURCES.md`.
- It only looks at the screen. It never touches the game, its files, its memory or its network traffic, and never asks for a password or cookie.
- No map pictures or icons of the game in the repository. They are loaded from the official addresses while the app runs.
- No names, no UIDs of real players, no keys in the repository. It is public.
- Commits have one author, the owner. No "Co-Authored-By", no "Generated with". Don't commit or push yourself: `tools/update.bat` (choice 3) tests everything and puts it online under the right name.

## After every change

```
node genshin/tools/build-api.mjs          after changes in server/
node genshin/tools/build-files.mjs        always, or phones keep the old version
node --test genshin/tests/*.test.mjs      all have to pass
```

A new behaviour gets a test. Never make a test easier just so that it passes.

## Usual jobs

- **New game version:** `tools/update.bat`, choice 1. Then add notes for the new weapons and sets in `tools/notes.json`, and builds for the new characters in `data/builds.json`, with sources.
- **The map stays dark:** `server/map.mjs` asks HoYoLAB, then its Chinese twin, then a public copy on GitHub. Open `/api/genshin?do=info` and see which one answers (`"from"`).
- **Codes or events are missing:** `server/codes.mjs` and `server/news.mjs` ask several places. If one has changed its format, fix how it is read and add an example to `tests/fixtures/`.
- **The map doesn't find the player:** `js/map/spot.js` looks for the arrow in the middle of the small map, `js/map/find.js` compares the picture with the map (the fast part is `tools/eye.c`, built with `tools/build-eye.sh`). Ask for a screenshot and try with that.
- **An artifact is read wrong:** ask for the screenshot, add it as a test after covering the UID in the corner, then fix `js/artifacts/read.js`.

## Open jobs

Nothing here is broken. Do them only if the owner asks for "the next job":

1. 67 five-star weapons have no short note yet: add them to `tools/notes.json` (what the weapon does, in one plain sentence), then run `tools/update-data.mjs`.
2. 32 characters have a build with a derived part (`guessed` in `data/builds.json`): replace it with a checked one, with the source in `data/SOURCES.md`.
3. Whether an artifact is locked is read wrong on about 1 of 150 pictures, and that is never marked as doubtful.
4. The public copy of the map has no cave floors. They only show when HoYoLAB or its Chinese twin answers.
5. The live map can't see cliffs and doors: it shows the direction, not the path.

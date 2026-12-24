# Genshin Companion

A website that plays Genshin Impact next to you: a map that follows you, a judge for your artifacts, a plan for your characters, and what to do today.

Open it: https://burnware-three.vercel.app/genshin/

## Map

It reads the small round map on your screen, finds you on the official map, and leads you to the next chest.

- **On a PC** (Chrome or Edge): press *Share game* and pick the game's window. *Float it* puts the map on top of the game. *Install* makes it a program with its own window.
- **On an Xbox, with a laptop next to it:** stream the game to your own Discord server, open that stream on the laptop, press *Share game* and pick the Discord tab.
- **On a phone:** tap the teleport you are at, and it leads you from chest to chest.

It plans routes of 10 to 90 minutes, cuts a whole region into runs of 20 minutes, and ticks off what you walk over.

## Artifacts

Share the game window and click through your artifacts, or choose screenshots. For each one it says keep, level or feed, and who should wear it. It also builds the best set for a character from everything you have.

## Characters

Type your UID (in the game: bottom right corner). It loads the characters in your showcase and says what to do next, what that costs, and shows the things you need on the map.

## Today

Which domains are open for your team, when your resin is full, codes, events, and the things you do every day and week.

## How it works

- `tools/eye.c` (WebAssembly, no libraries) turns the small map and the big one into features that don't care about brightness or colour cast, searches the whole world in under a second, then follows you and corrects slant and drift.
- Artifacts are read on the device with [Tesseract](https://github.com/naptha/tesseract.js), and every number is checked against what the game can roll.
- Map, places of chests, codes and events are loaded while the app runs. Nothing of the map is stored in this repository. If HoYoLAB doesn't answer, the app uses miHoYo's Chinese map or the public weekly copy in [kxxoling/genshin-map-data](https://github.com/kxxoling/genshin-map-data). Characters come from [Enka.Network](https://enka.network). Where the game data comes from: [data/SOURCES.md](data/SOURCES.md).
- Your screen or pictures never leave the device. What you have is kept in the browser only.

It only looks at the screen. It doesn't touch the game, its files or its memory.

## For changes

On Windows, double-click [tools/update.bat](tools/update.bat): it gets the newest game data, tests it and puts it online, or hands the project to another AI. By hand:

```
node genshin/tools/serve.mjs         look at it on this computer
node genshin/tools/update-data.mjs   after a game update
node genshin/tools/build-api.mjs     after changes in server/
node genshin/tools/build-files.mjs   after every change
genshin/tools/build-eye.sh           after changes in tools/eye.c (needs clang)
node --test genshin/tests/*.test.mjs
```

Not affiliated with HoYoverse. Genshin Impact and its map belong to HoYoverse. Font: National Park (OFL).

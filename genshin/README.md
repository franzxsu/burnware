# Genshin Companion

A Genshin Impact map that follows you. It reads the small round map on your screen, finds you on the official map, and leads you to the next chest.

Open it: https://burnware-three.vercel.app/genshin/

**On a PC** (Chrome or Edge): press *Share game* and pick the game's window. *Float it* puts the map on top of the game. The browser menu can install it as an app.

**On an Xbox, with a laptop next to it:** stream the game to your own Discord server, open that stream on the laptop, press *Share game* and pick the Discord tab.

**On a phone:** tap the teleport you are at, and it leads you from chest to chest. The camera button does it live, with the phone standing in front of the TV.

## How it works

- `tools/eye.c` (WebAssembly, no libraries) turns the small map and the big one into features that don't care about brightness or colour cast, searches the whole world in under a second, then follows the player and corrects slant and drift.
- The big map, the places of chests and everything else come from HoYoLAB's official interactive map while the app runs. Nothing of it is stored in this repository. If HoYoLAB doesn't answer, the app uses miHoYo's Chinese map or the public weekly copy in [kxxoling/genshin-map-data](https://github.com/kxxoling/genshin-map-data).
- Your screen or camera picture never leaves the device. What you have picked up is kept in the browser only.

It only looks at the screen. It doesn't touch the game, its files or its memory.

## For changes

```
node genshin/tools/build-api.mjs     after changes in server/
node genshin/tools/build-files.mjs   after every change
genshin/tools/build-eye.sh           after changes in tools/eye.c (needs clang)
node --test genshin/tests/*.test.mjs
```

Not affiliated with HoYoverse. Genshin Impact and its map belong to HoYoverse. Font: National Park (OFL).

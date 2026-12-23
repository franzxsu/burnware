# Landmarks

Point your phone at a skyline, a mountain or an island and it names what you see, with height, year and distance. A web app for the home screen, at `/landmarks/`. No framework, nothing to install.

- **It knows what's really in view.** A mountain behind another mountain is not named, or only faintly and marked as hidden. The same goes for buildings behind buildings.
- **It lines itself up.** Compasses in phones are often 10 to 20 degrees off. The edge of the sky is known exactly, so the names are moved until that line fits the camera picture. If that doesn't work, drag the names onto the real thing with one finger.
- **In a street it finds your exact spot.** There the location is some metres off, and that's enough to put a name on the wrong house. Turn around once, slowly, and the roofs tell where you stand.
- **It works from anywhere.** Without the camera the view is drawn, and you can look from another place: from a famous viewpoint, from any address, or from the top of whatever you're looking at.
- **Tap a building** for its facts and for what's inside: shops, offices, restaurants.

## How it works

| Part | Where |
| --- | --- |
| The land: 1,440 lines go out from where you stand, over heights that get coarser with distance, with the Earth curving away and the air bending light | `js/ground.js` |
| What hides what: 3,600 slices of 0.1 degrees, every building from near to far, and one ranked list of everything with a name | `js/see.js` |
| Loading, in its own thread: first what's close, then better pictures as more arrives | `js/work.js`, `js/load.js` |
| Reads terrain pictures, map pieces and building files without a library | `js/files.js` |
| Boils the big public files down to the little that's needed. The function on the server is made from this | `js/boil.js`, `tools/api.js` |
| Finds the edge of the sky in the camera picture, and how wide the lens sees | `js/match.js`, `js/eye.js` |
| Finds the exact spot in a street. It tries hundreds of spots and directions, learns from the pictures what the sky looks like, and lets every house be higher or lower than the map says | `js/street.js` |
| Compass and motion | `js/look.js` |
| The drawn view, names, stems | `js/draw.js` |
| The sheet, places, settings | `js/panel.js` |
| Offline: the app is kept on the phone, and so is every place you've been | `sw.js`, `js/load.js` |

The camera picture never leaves the phone. Your place is rounded to about 10 km before it's used to look up names. For buildings, the servers see which 2 km square you're in.

**How well does lining up work?** In 320 tries with made-up pictures (real terrain, clouds, haze, noise, a compass that was up to 25 degrees off) it found the right direction 146 times, usually within 0.5 degrees and after 2 to 3 seconds. It said nothing 167 times and was wrong 7 times, 5 of them in one spot where the picture didn't match the map. With real cameras it hasn't been measured yet.

**And in a street?** Tried in 40 made-up streets with wires, trees and clouds. The location was about 9 m off, the compass up to 28 degrees, and 6 of 10 heights on the map were only guesses. After one slow turn it was sure in 116 of 120 tries, and right in 115 of them: usually within 1 m and 1 degree. Before the turn 25 % of the names sat on the right house, afterwards 85 %. At night it was sure in 80 of 96 tries and right in 78. A real street is still to come.

## Working on it

```sh
node landmarks/tests/serve.mjs            # http://localhost:8794/landmarks/ with a made-up world
node landmarks/tests/serve.mjs real       # the same with the real map servers
node --test landmarks/tests/*.test.mjs    # the tests
node landmarks/tools/build-api.mjs        # after a change to geo.js, files.js, boil.js or tools/api.js
node landmarks/tools/build-files.mjs      # after every change, so phones update all files together
```

In the made-up world tap "Look from another place" and type Testville.

The icon is `tools/icon.html`, photographed at 180, 192 and 512 pixels. `data/compass.json` is made from the World Magnetic Model 2025.

## Thanks

- Heights: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS, from [many public sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)
- Mountains, islands, towns, lakes: [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://openmaptiles.org), data from [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL)
- Buildings and what's inside them: [Overture Maps Foundation](https://overturemaps.org), with data from OpenStreetMap (ODbL), Microsoft, Google, Esri and others
- Facts: [Wikipedia](https://en.wikipedia.org) (CC BY-SA 4.0) and [Wikidata](https://www.wikidata.org) (CC0)
- Finding places by name: [Photon](https://photon.komoot.io), data from OpenStreetMap
- Typeface: [Red Hat Display](https://github.com/RedHatOfficial/RedHatFont), SIL Open Font License

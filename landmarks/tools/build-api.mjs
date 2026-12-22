// Makes api/land.mjs, the function on the server, out of the same code the phone has. Run it after every change to geo.js, files.js or boil.js.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), read = (f) => fs.readFileSync(path.join(here, '..', f), 'utf8').replace(/^import .*\n/gm, '').replace(/^export (?=(const|let|class|function|async))/gm, '').replace(/^export \{.*\};?\n/gm, '');
export const build = () => `/* What Landmarks looks up (a Vercel Function). This file is made by landmarks/tools/build-api.mjs, change it there.
   The big public files are read here and boiled down, so a phone loads a tenth of them, and answers are shared for weeks.
     ?names=lat,lon    mountains, islands, towns and lakes around there (OpenFreeMap, data from OpenStreetMap)
     ?known=lat,lon    what Wikipedia knows around there, with heights and years from Wikidata
     ?houses=x/y       the buildings of one map piece of level 14 (Overture Maps), &min=30 for only the tall ones
     ?inside=x/y       shops and offices in that piece (Overture Maps)
     ?find=text        a place by its name (Photon, data from OpenStreetMap)
     ?land=z/x/y       heights (Terrain Tiles on AWS), only for phones that can't get them directly
   Places are rounded to about 10 km before they get here. Nothing is stored. */
${read('js/geo.js')}
${read('js/files.js')}
${read('js/boil.js')}
${fs.readFileSync(path.join(here, 'api.js'), 'utf8')}`;
if (process.argv[1] === fileURLToPath(import.meta.url)) { const to = path.join(here, '../../api/land.mjs'); fs.writeFileSync(to, build()); console.log('api/land.mjs', fs.statSync(to).size, 'bytes'); }

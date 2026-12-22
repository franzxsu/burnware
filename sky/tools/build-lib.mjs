// Packs only the parts we use of two libraries into sky/lib, and makes data/earth.json.
// Run once after `npm install` in this folder. The results are kept in the repo, so the site needs no build step.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url), to = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url)), from = fileURLToPath(new URL('.', import.meta.url));
const pack = (name, contents, banner) => build({ stdin: { contents, resolveDir: from }, bundle: true, minify: true, format: 'esm', target: 'safari15', outfile: to(`lib/${name}`), banner: { js: banner }, legalComments: 'none', logLevel: 'warning' });

await pack('astro.js', `export { Body, Observer, MakeTime, Equator, Horizon, Illumination, MoonPhase, SearchRiseSet, SearchAltitude, Rotation_EQJ_HOR, RotateVector, Vector, GeoVector, SiderealTime } from 'astronomy-engine';`, '/* astronomy-engine 2.1.19, MIT, (c) Don Cross, https://github.com/cosinekitty/astronomy */');
await pack('orbit.js', `export { twoline2satrec } from './node_modules/satellite.js/dist/io.js'; export { sgp4, gstime } from './node_modules/satellite.js/dist/propagation.js';`, '/* satellite.js 7.2.0, MIT, (c) Shashwat Kandadai, https://github.com/shashwatak/satellite-js */');

// every 5 degrees: how far a compass is off (tenths of a degree), and how far sea level is from the GPS ellipsoid (metres)
const geo = require('geomagnetism'), egm = require('egm96-universal'), model = geo.model(new Date('2027-06-01')), lat0 = -80, step = 5, rows = 33, cols = 72, decl = [], geoid = [];
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const la = lat0 + r * step, lo = -180 + c * step; decl.push(Math.round(model.point([la, lo]).decl * 10)); geoid.push(Math.round(egm.meanSeaLevel(la, lo))); }
writeFileSync(to('data/earth.json'), JSON.stringify({ lat0, step, rows, cols, decl, geoid }));

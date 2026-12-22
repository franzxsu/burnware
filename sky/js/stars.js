// The Sun, the Moon, the planets and the stars, as seen from where you are.
import { Body, Equator, Horizon, Illumination, MakeTime, MoonPhase, Observer, Rotation_EQJ_HOR, SearchRiseSet } from '../lib/astro.js';
import { RAD, azOf, dir, elOf } from './geo.js';

const PLANETS = [[Body.Venus, 'The brightest thing up there after the Moon.'], [Body.Jupiter, 'The biggest planet. Binoculars show up to four moons next to it.'], [Body.Saturn, 'The one with the rings. A small telescope shows them.'], [Body.Mars, 'Look for a steady, slightly red dot.'], [Body.Mercury, 'Only shows up close to sunrise or sunset.']];
export const heaven = { bodies: [], stars: [], lines: [], sun: -90, at: 0, observer: null, state: 'idle' };
const tmp = [0, 0, 0];

export async function loadStars(get) {
  const [s, l] = await Promise.all([get('data/stars.json'), get('data/lines.json')]), unit = (ra, de) => [Math.cos(de * RAD) * Math.cos(ra * RAD), Math.cos(de * RAD) * Math.sin(ra * RAD), Math.sin(de * RAD)];
  heaven.stars = s.map(([ra, de, mag, bv, name, con]) => ({ u: unit(ra, de), v: [0, 0, -1], mag, bv, name: name ?? '', about: name ? `A bright star${con ? ` in ${con}` : ''}.` : '', kind: 'star' }));
  heaven.lines = l.map(([name, rank, ra, de, segs]) => ({ name, rank, u: unit(ra, de), v: [0, 0, -1], segs: segs.map((g) => { const p = []; for (let i = 0; i < g.length; i += 2) p.push({ u: unit(g[i], g[i + 1]), v: [0, 0, -1] }); return p; }) }));
  heaven.at = 0; heaven.state = 'ok';
}

/** Turns the whole sky to the right moment. Cheap enough to do every few seconds. */
export function turnSky(spot, now) {
  const t = MakeTime(new Date(now)), o = heaven.observer = new Observer(spot.lat, spot.lon, spot.h), m = Rotation_EQJ_HOR(t, o).rot;
  // this library's axes are north, west, up
  const go = (x) => { const [a, b, c] = x.u; tmp[0] = m[0][0] * a + m[1][0] * b + m[2][0] * c; tmp[1] = m[0][1] * a + m[1][1] * b + m[2][1] * c; x.v[0] = -tmp[1]; x.v[1] = tmp[0]; x.v[2] = m[0][2] * a + m[1][2] * b + m[2][2] * c; };
  heaven.stars.forEach(go);
  for (const l of heaven.lines) { go(l); for (const s of l.segs) s.forEach(go); }
  const body = (b, name, about, kind) => {
    const e = Equator(b, t, o, true, true), h = Horizon(t, o, e.ra, e.dec, 'normal'), old = heaven.bodies.find((x) => x.name === name) ?? { name, about, kind, body: b };
    return Object.assign(old, { v: dir(h.azimuth, h.altitude), az: h.azimuth, el: h.altitude, mag: b === Body.Sun ? -26.7 : Illumination(b, t).mag });
  };
  const sun = body(Body.Sun, 'Sun', 'Never look at it through binoculars or a zoom lens.', 'sun'), moon = body(Body.Moon, 'Moon', '', 'moon');
  moon.phase = MoonPhase(t); moon.part = Illumination(Body.Moon, t).phase_fraction; moon.look = phase(moon.phase); moon.about = `${moon.look}, ${Math.round(moon.part * 100)}% lit and ${moon.phase < 180 ? 'growing' : 'shrinking'}.`;
  heaven.bodies = [sun, moon, ...PLANETS.map(([b, about]) => body(b, b, about, 'planet'))];
  heaven.sun = sun.el; heaven.at = now;
}
const phase = (p) => (p < 7 || p > 353 ? 'New moon' : p < 83 || p > 277 ? 'Crescent' : p < 97 || p > 263 ? 'Half moon' : p < 173 ? 'Nearly full' : p < 187 ? 'Full moon' : 'Just past full');

/** When it next comes up or goes down. Worked out once per thing and hour. */
export function upDown(b, now) {
  if (!b.body || !heaven.observer) return null;
  if (b.times && now - b.times.at < 1800e3 && (!b.times.next || b.times.next > now)) return b.times;
  const t = MakeTime(new Date(now)), up = SearchRiseSet(b.body, heaven.observer, +1, t, 2)?.date?.getTime(), down = SearchRiseSet(b.body, heaven.observer, -1, t, 2)?.date?.getTime();
  return (b.times = { at: now, up, down, next: Math.min(up ?? Infinity, down ?? Infinity) });
}
/** Colour of a star from its colour number: blue-white to orange. */
export const tint = (bv) => (bv < 0 ? '#cfe0ff' : bv < 0.4 ? '#f2f5ff' : bv < 0.8 ? '#fff8ea' : bv < 1.3 ? '#ffe6bd' : '#ffd0a0');
export const here = (x) => ({ az: azOf(x.v), el: elOf(x.v) });

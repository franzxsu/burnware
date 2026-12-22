// Satellites: where they are now, and which ones you'll be able to see.
import { azOf, ecef, elOf } from './geo.js';
import { lit, magnitude, read, sun, track } from './orbit.js';
import { keep, kept } from './store.js';

export const sats = { list: [], passes: null, epoch: 0, state: 'idle' };
let brightness = {}, text = '', worker = null, asked = 0;

// The orbits come from CelesTrak. These copies are renewed every few hours; the first fresh one is used.
const COPIES = [
  ['https://raw.githubusercontent.com/mrmykey/tlecdn/main/100-brightest.txt', 'https://raw.githubusercontent.com/mrmykey/tlecdn/main/space-stations.txt'],
  ['https://raw.githubusercontent.com/Nithin18Khan/planetarium-data/data/celestrak/visual.tle', 'https://raw.githubusercontent.com/Nithin18Khan/planetarium-data/data/celestrak/stations.tle'],
  ['https://raw.githubusercontent.com/caelo-works/tle-mirror/main/tle/visual.tle', 'https://raw.githubusercontent.com/caelo-works/tle-mirror/main/tle/stations.tle'],
  ['https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=tle', 'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle'],
];
const FRESH = 3 * 86400e3;
const middle = (list) => { const e = list.map((s) => s.epoch).sort((a, b) => a - b); return e[e.length >> 1] ?? 0; };

export async function loadSats(get) {
  brightness = await get('data/satellites.json');
  const old = kept('orbits'); if (old) use(old.text);
  if (old && Date.now() - old.at < 5 * 3600e3 && Date.now() - sats.epoch < FRESH) { sats.state = 'ok'; return; }
  let best = null;
  for (const urls of COPIES) {
    try {
      const [a, b] = await Promise.all(urls.map(async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(r.status); return r.text(); }));
      const t = `${a.trimEnd()}\n${b.trimEnd()}\n`, e = middle(read(a));
      if (e && (!best || e > best.e)) best = { t, e };
      if (Date.now() - e < FRESH) break;
    } catch { /* try the next copy */ }
  }
  if (best && best.e > sats.epoch) { use(best.t); keep('orbits', { at: Date.now(), text: best.t }); }
  sats.state = sats.list.length ? 'ok' : 'none';
}
const PART = /POISK|NAUKA|WENTIAN|MENGTIAN|PROGRESS|SOYUZ|SHENZHOU|TIANZHOU|DRAGON|CREW|CYGNUS|OBJECT|DEB|HTV/; // parts of, or visitors to, the two stations
function use(t) {
  const once = new Map();
  for (const s of read(t)) if (!PART.test(s.raw) && !once.has(s.id)) once.set(s.id, { ...s, ...who(s), std: brightness[s.id] ?? 5 });
  sats.list = [...once.values()]; text = t; sats.epoch = middle(sats.list);
}

const ROCKETS = [[/^SL-3 /, 'Vostok'], [/^SL-4 /, 'Soyuz'], [/^SL-6 /, 'Molniya'], [/^SL-8 /, 'Kosmos'], [/^SL-12 /, 'Proton'], [/^SL-14 /, 'Tsyklon'], [/^SL-16 /, 'Zenit'], [/^CZ-/, 'Long March'], [/^ARIANE 5/, 'Ariane 5'], [/^ARIANE/, 'Ariane 4'], [/^DELTA/, 'Delta'], [/^H-2A/, 'H-IIA'], [/^GSLV/, 'GSLV'], [/^TITAN/, 'Titan'], [/^ATLAS/, 'Atlas'], [/^THOR/, 'Thor']];
const KNOWN = {
  25544: ['Space Station (ISS)', 'About the size of a football field, with people living on it.'], 48274: ['Tiangong station', 'China’s space station, with people living on it.'], 20580: ['Hubble telescope', 'It has been taking pictures of space since 1990.'],
  27386: ['Envisat', 'A dead European satellite the size of a bus.'], 16908: ['Ajisai', 'A Japanese ball covered in mirrors, used to measure the Earth. It flashes.'], 59588: ['Solar sail (ACS3)', 'A NASA test of a sail pushed along by sunlight.'],
  25994: ['Terra', 'A NASA satellite that watches the Earth.'], 27424: ['Aqua', 'A NASA satellite that watches the water on Earth.'], 694: ['Atlas Centaur', 'A rocket stage from 1963, still up there.'],
};
/** A name and a line about it, in normal words. */
export function who(s) {
  const k = KNOWN[s.id]; if (k) return { name: k[0], about: k[1], star: s.id === 25544 || s.id === 48274 };
  if (/R\/B/.test(s.raw)) { const r = ROCKETS.find(([re]) => re.test(s.raw)); return { name: `${r ? r[1] : 'Old'} rocket`, about: `The empty upper part of a rocket, left in orbit${s.year ? ` since ${s.year}` : ''}.` }; }
  if (/^SPACEMOBILE/.test(s.raw)) return { name: `BlueBird ${+s.raw.slice(-3)}`, about: 'A satellite with a huge flat antenna that talks to normal phones.' };
  const c = /^COSMOS (\d+)/.exec(s.raw); if (c) return { name: `Kosmos ${c[1]}`, about: `A ${s.year < 1992 ? 'Soviet' : 'Russian'} satellite from ${s.year}.` };
  const w = s.raw.replace(/\s*\(.*\)/, ''), n = /[a-z]/.test(w) || w.length < 5 || /\d/.test(w) ? w : w[0] + w.slice(1).toLowerCase();
  return { name: n, about: `A satellite${s.year ? ` launched in ${s.year}` : ''}.` };
}
export const nameOf = (p) => sats.list.find((s) => s.id === p.id) ?? { ...who(p), id: p.id };

/** Works out direction and brightness of every satellite, now and one second later, so the page can glide between the two. */
export function place(spot, now) {
  const here = ecef(spot.lat, spot.lon, spot.h).map((v) => v / 1000), s = sun(now), out = [];
  for (const q of sats.list) {
    const p = track(q.rec, now); if (!p) continue;
    const a = spot.look([p[0] * 1000, p[1] * 1000, p[2] * 1000]); q.el = elOf(a.v);
    if (q.el < -3) { q.v = null; continue; }
    const p2 = track(q.rec, now + 1000), b = p2 && spot.look([p2[0] * 1000, p2[1] * 1000, p2[2] * 1000]);
    q.t = now; q.v = a.v; q.v2 = b ? b.v : a.v; q.az = azOf(a.v); q.d = a.d; q.lit = lit(p, s); q.mag = q.lit ? magnitude(q.std, p, here, s) : 99; q.high = Math.hypot(...p) - 6371;
    out.push(q);
  }
  return out;
}
export const glide = (q, now) => { const k = (now - q.t) / 1000; return [q.v[0] + (q.v2[0] - q.v[0]) * k, q.v[1] + (q.v2[1] - q.v[1]) * k, q.v[2] + (q.v2[2] - q.v[2]) * k]; };

/** Looks for the next visible passes in the background. */
export function findPasses(spot, done) {
  if (!text) return;
  const n = ++asked, job = { n, text, brightness, lat: spot.lat, lon: spot.lon, h: spot.h, from: Date.now() };
  const got = (e) => { if (e.data.n !== n || !e.data.passes) return; sats.passes = e.data.passes.filter((p) => !PART.test(p.raw)); done(); };
  try { worker ??= new Worker(new URL('./passes.js', import.meta.url), { type: 'module' }); worker.onmessage = got; worker.postMessage(job); } catch { import('./passes.js').then((m) => got({ data: { n, passes: m.find(job) } })); }
}
export const bright = (m) => (m < -1.5 ? 'very bright' : m < 0.5 ? 'as bright as the brightest stars' : m < 2 ? 'easy to see' : 'faint, needs a dark place');

// The planes around you: fetched every few seconds, and moved along by their own speed in between.
import { FT, KT, RAD, bearing, clamp, km, seaLevel, shift, wrap } from './geo.js';

export const planes = new Map();
export const feed = { state: 'idle', from: '', at: 0, wait: 5000, count: 0 };
let air = {}, lines = {}, types = {}, seen = new Map();

export async function loadNames(get) {
  [air, lines, types] = await Promise.all(['airports', 'airlines', 'types'].map((n) => get(`data/${n}.json`)));
  for (const p of planes.values()) { Object.assign(p, name(p.raw)); p.route = undefined; } // planes that were faster than these lists
}
export const airport = (c) => (air[c] ? { code: c, iata: air[c][0], city: air[c][1], name: air[c][2], country: air[c][3], lat: air[c][4], lon: air[c][5] } : null);

/** Cities you can pick by hand: one airport for each, by name. */
export function cities() {
  const best = new Map();
  for (const code of Object.keys(air)) { const a = airport(code), old = best.get(a.city); if (!old || (a.iata && !old.iata)) best.set(a.city, a); }
  return [...best.values()].map((a) => ({ ...a, key: a.city.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() })).sort((x, y) => x.city.localeCompare(y.city));
}

/** Asks for the planes around a spot. */
export async function fetchPlanes(spot, signal) {
  const r = await fetch(`/api/planes?lat=${spot.lat.toFixed(1)}&lon=${spot.lon.toFixed(1)}`, { signal, cache: 'no-store' });
  if (!r.ok) throw Object.assign(new Error('no planes'), { status: r.status });
  const d = await r.json();
  take(d, Date.now()); feed.from = d.from; feed.at = Date.now();
}

/** Takes in one answer. */
export function take(d, now) {
  // a phone with a wrong clock would think every plane is old
  const at = Math.abs(d.now - now) > 20e3 ? now - 700 : Math.min(d.now, now);
  for (const a of d.planes) {
    if (a.f) a.f = a.f.replace(/[^a-z0-9-]/gi, '') || undefined;
    const t = at - (a.s ?? 0) * 1000, old = planes.get(a.h);
    if (old && t < old.t - 500) continue; // an older position than the one we have
    const before = old && spotAt(old, now);
    const p = old ?? { hex: a.h, trail: [], born: now };
    const geom = a.ag != null ? a.ag * FT : a.ab != null ? a.ab * FT + seaLevel(a.la, a.lo) : old?.h ?? null;
    Object.assign(p, { t, lat: a.la, lon: a.lo, h: geom, ft: a.ab ?? a.ag ?? null, ground: !!a.g, v: (a.v ?? 0) * KT, k: a.k ?? old?.k ?? null, w: Math.abs(a.w ?? 0) < 6 ? a.w ?? 0 : 0, c: (a.c ?? 0) * FT / 60, last: now, mil: !!a.m, squawk: a.q ?? null, cat: a.y ?? '' });
    if (!old || (a.f ?? '') !== p.call || (a.t ?? '') !== p.type) { p.raw = a; Object.assign(p, { call: a.f ?? '', reg: a.r ?? '', type: a.t ?? '', ...name(a) }); p.route = undefined; }
    const end = p.trail.at(-1); if (!end || t - end[0] > 3500) p.trail.push([t, a.la, a.lo, geom]); if (p.trail.length > 90) p.trail.shift();
    if (before) { // slide to the new position instead of jumping
      const after = spotAt({ ...p, fix: null }, now);
      p.fix = { t: now, lat: before.lat - after.lat, lon: wrap(before.lon - after.lon), h: (before.h ?? 0) - (after.h ?? 0) };
      if (km(before.lat, before.lon, after.lat, after.lon) > 8) p.fix = null;
    }
    planes.set(a.h, p);
  }
  for (const [k, p] of planes) if (now - p.t > 45e3) planes.delete(k);
  feed.count = planes.size;
}

/** Where a plane is at a moment. */
export function spotAt(p, now) {
  const s = clamp((now - p.t) / 1000, -5, 45); let north = 0, east = 0;
  if (p.k != null && p.v > 1) {
    const w = p.w * RAD, k = p.k * RAD;
    if (Math.abs(p.w) > 0.15) { const s1 = clamp(s, -5, 20); north = p.v * (Math.sin(k + w * s1) - Math.sin(k)) / w; east = -p.v * (Math.cos(k + w * s1) - Math.cos(k)) / w; const k2 = k + w * s1; north += p.v * (s - s1) * Math.cos(k2); east += p.v * (s - s1) * Math.sin(k2); }
    else { north = p.v * s * Math.cos(k); east = p.v * s * Math.sin(k); }
  }
  let [lat, lon] = shift(p.lat, p.lon, north, east), h = p.h == null ? null : Math.max(0, p.h + p.c * clamp(s, -5, 30));
  if (p.fix) { const left = Math.exp(-(now - p.fix.t) / 450); if (left > 0.004) { lat += p.fix.lat * left; lon += p.fix.lon * left; if (h != null) h += p.fix.h * left; } else p.fix = null; }
  return { lat, lon, h };
}

const tidy = (s) => s.toLowerCase().replace(/(^|[\s\-/(.])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(Ii|Iii|Iv|Us|Usa|Pt|Llc|Neo|Atr)\b/g, (x) => (x === 'Neo' ? 'neo' : x.toUpperCase()));
/** The words for a plane: a flight number people know, the airline, and what kind of plane it is. */
function name(a) {
  const call = a.f ?? '', m = /^([A-Z]{3})0*(\d[0-9A-Z]*)$/.exec(call), line = m && lines[m[1]], kind = types[a.t];
  const plain = m && /^\d{1,4}$/.test(m[2]);
  return {
    title: line && plain && line[1] ? `${line[1]} ${m[2]}` : call || a.r || (a.m ? 'Military plane' : 'Unnamed plane'),
    line: line ? line[0] : a.m ? 'Military' : '', code: m && line ? m[1] : '', num: m ? m[2] : '',
    model: kind ? kind[0] : a.d ? tidy(a.d) : '', size: kind ? kind[1] : { A1: 'l', A2: 'l', A5: 'w', A7: 'h' }[a.y] ?? 'm',
  };
}

// ---------- where a flight comes from and goes to ----------
const PLACES = [(f) => `https://cdn.jsdelivr.net/gh/vradarserver/standing-data@main/routes/schema-01/${f}`, (f) => `https://raw.githubusercontent.com/vradarserver/standing-data/main/routes/schema-01/${f}`];
async function table(file) {
  for (const at of PLACES) {
    try { const r = await fetch(at(file), { signal: AbortSignal.timeout(7000) }); if (r.ok) return new Map((await r.text()).split(/\r?\n/).slice(1).map((l) => l.split(',')).filter((c) => c.length > 4).map((c) => [c[0], c[4]])); if (r.status === 404) return null; } catch { /* try the next one */ }
  }
  throw new Error('no routes');
}
/** All known flights of an airline. The biggest airlines are split by the first digit of the flight number. */
const flights = (code, first) => {
  const one = (k, f) => { if (!seen.has(k)) { const p = table(f); seen.set(k, p); p.catch(() => setTimeout(() => seen.delete(k), 60e3)); } return seen.get(k); };
  return one(code, `${code[0]}/${code}-all.csv`).then((t) => t ?? one(code + first, `${code[0]}/${code}-${first}.csv`));
};
/** Looks up a plane's route once. `p.route` becomes { from, to, done } or null when it isn't known. */
export async function route(p) {
  if (p.route !== undefined || !p.code) { p.route ??= null; return p.route; }
  p.route = null; const call = p.call;
  try {
    const t = await flights(p.code, p.num[0]), stops = t?.get(p.code + p.num)?.split('-').map(airport);
    if (p.call === call && stops?.length > 1 && stops.every(Boolean)) p.route = fits(p, stops);
  } catch { setTimeout(() => { if (p.call === call && !p.route) p.route = undefined; }, 60e3); }
  return p.route;
}
/** The list of flights can be out of date, so the plane has to be somewhere along the way and not flying backwards. */
export function fits(p, stops) {
  let best = null;
  for (let i = 0; i + 1 < stops.length; i++) {
    const a = stops[i], b = stops[i + 1], all = km(a.lat, a.lon, b.lat, b.lon), gone = km(a.lat, a.lon, p.lat, p.lon), left = km(p.lat, p.lon, b.lat, b.lon), extra = gone + left - all;
    if (all < 20 || extra > Math.max(120, all * 0.25)) continue;
    // far from both ends it has to be heading roughly towards the destination
    const off = p.k == null ? 0 : Math.abs(wrap(p.k - bearing(p.lat, p.lon, b.lat, b.lon)));
    if (off > 100 && gone > 90 && left > 90) continue;
    if (!best || extra < best.extra) best = { from: a, to: b, all, extra };
  }
  return best && { from: best.from, to: best.to, all: best.all };
}
export const left = (p) => (p.route ? km(p.lat, p.lon, p.route.to.lat, p.route.to.lon) : null);

/** One or two words for what it is doing. */
export function doing(p) {
  const r = p.route, up = p.c > 1.8, down = p.c < -1.8;
  if (p.ft != null && p.ft < 9000) {
    if (down && (!r || km(p.lat, p.lon, r.to.lat, r.to.lon) < 70)) return 'landing';
    if (up && (!r || km(p.lat, p.lon, r.from.lat, r.from.lon) < 70)) return 'taking off';
  }
  return up ? 'climbing' : down ? 'coming down' : '';
}

// ---------- photo of this very plane, from Planespotters.net (they want the photographer named and linked) ----------
const shots = new Map();
export function photo(p) {
  if (!shots.has(p.hex)) shots.set(p.hex, (async () => {
    for (const what of [`hex/${p.hex.toUpperCase()}`, p.reg && `reg/${encodeURIComponent(p.reg)}`]) {
      if (!what) continue;
      const r = await fetch(`https://api.planespotters.net/pub/photos/${what}`, { signal: AbortSignal.timeout(8000) });
      const f = r.ok && (await r.json()).photos?.[0], big = f && (f.thumbnail_large ?? f.thumbnail);
      if (big?.src?.startsWith('https://') && f.link?.startsWith('https://')) return { src: big.src, w: big.size?.width, h: big.size?.height, link: f.link, by: f.photographer };
    }
    return null;
  })().catch(() => { setTimeout(() => shots.delete(p.hex), 30e3); return null; }));
  return shots.get(p.hex);
}

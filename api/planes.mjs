/* Sky's plane lookup (a Vercel Function on the ordinary Node.js runtime, not Edge: the plane networks refuse Edge servers).
   They don't answer web pages directly, so this asks for the phone. The place is rounded to about 10 km first, so the
   networks never learn where the person is, and answers are shared for a few seconds to go easy on them.
   Data: adsb.fi (personal, non-commercial use) and adsb.lol (ODbL 1.0). */
const UA = 'Sky/1.0 (personal plane finder; +https://github.com/franzxsu/burnware)';
const MILES = 60; // nautical miles around the place, about 110 km
const SOURCES = [
  { id: 'adsb.fi', url: (la, lo) => `https://opendata.adsb.fi/api/v3/lat/${la}/lon/${lo}/dist/${MILES}`, gap: 1100 },
  { id: 'adsb.lol', url: (la, lo) => `https://api.adsb.lol/v2/point/${la}/${lo}/${MILES}`, gap: 250 },
];
const rest = new Map(), last = new Map(), kept = new Map(); // when to leave a source alone, when it was asked, latest answers

const json = (data, status = 200, cache = 'no-store') => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache } });
const num = (v, d = 0) => (Number.isFinite(v) ? +v.toFixed(d) : undefined);
const call = (v) => (typeof v === 'string' ? v.replace(/[^a-z0-9-]/gi, '').slice(0, 8) || undefined : undefined); // a crew that typed nothing sends @@@@@@@@
const text = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined);

/** Keeps only what the app uses. Short names, because this is sent every few seconds. */
export function slim(d) {
  const list = Array.isArray(d?.ac) ? d.ac : Array.isArray(d?.aircraft) ? d.aircraft : null;
  if (!list) return null;
  const now = d.now > 1e11 ? d.now : d.now * 1000, out = [];
  for (const a of list) {
    const p = Number.isFinite(a.lat) && Number.isFinite(a.lon) ? a : a.lastPosition && Number.isFinite(a.lastPosition.lat) ? { ...a, ...a.lastPosition } : null;
    if (!p || typeof a.hex !== 'string') continue;
    const age = p.seen_pos ?? a.seen ?? 0;
    if (!(age < 60)) continue;
    out.push({
      h: a.hex.replace('~', '').slice(0, 6), f: call(a.flight), r: text(a.r, 10), t: text(a.t, 4), d: text(a.desc, 48), o: text(a.ownOp, 48),
      la: num(p.lat, 5), lo: num(p.lon, 5), s: num(age, 1),
      g: a.alt_baro === 'ground' ? 1 : undefined, ab: num(a.alt_baro), ag: num(a.alt_geom),
      v: num(a.gs), k: num(a.track, 1), w: num(a.track_rate, 2), c: num(a.geom_rate ?? a.baro_rate),
      y: text(a.category, 2), q: /^7[567]00$/.test(a.squawk) ? a.squawk : undefined, m: a.dbFlags & 1 ? 1 : undefined,
    });
  }
  return { now: Math.round(now) || Date.now(), planes: out };
}

async function ask(src, la, lo) {
  const t = Date.now();
  if ((rest.get(src.id) ?? 0) > t) return null;
  const wait = (last.get(src.id) ?? 0) + src.gap - t;
  if (wait > 0) await new Promise((ok) => setTimeout(ok, Math.min(wait, 1200)));
  last.set(src.id, Date.now());
  try {
    const r = await fetch(src.url(la, lo), { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) {
      const after = Number(r.headers.get('retry-after'));
      rest.set(src.id, Date.now() + (r.status === 429 ? Math.min(600, after > 0 ? after : 20) : r.status === 403 ? 300 : 15) * 1000);
      return null;
    }
    const d = slim(await r.json());
    return d && { ...d, from: src.id };
  } catch { rest.set(src.id, Date.now() + 10e3); return null; }
}

export async function GET(req) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'Only for the Sky app' }, 403);
  const q = new URL(req.url, 'http://x').searchParams, lat = q.has('lat') ? Number(q.get('lat')) : NaN, lon = q.has('lon') ? Number(q.get('lon')) : NaN;
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return json({ error: 'Needs lat and lon' }, 400);
  const la = lat.toFixed(1), lo = lon.toFixed(1), key = `${la},${lo}`;
  for (const src of SOURCES) {
    const d = await ask(src, la, lo);
    if (d) { kept.set(key, d); if (kept.size > 50) kept.delete(kept.keys().next().value); return json(d, 200, 'public, max-age=0, s-maxage=3'); }
  }
  // nobody answered: positions from less than a minute ago are still useful, because the app moves the planes along
  const old = kept.get(key);
  if (old && Date.now() - old.now < 60e3) return json({ ...old, old: 1 });
  return json({ error: 'busy' }, 503);
}

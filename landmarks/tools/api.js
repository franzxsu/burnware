
// ---------- the server's part ----------
const UA = 'Landmarks/1.0 (personal viewpoint app; https://github.com/franzxsu/burnware)';
const LAND = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/', 'https://elevation-tiles-prod-eu.s3.eu-central-1.amazonaws.com/terrarium/'];
const get = (url, { range, ms = 9000 } = {}) => (globalThis.pretend ?? fetch)(url, { headers: { 'user-agent': UA, ...(range && { range }) }, signal: AbortSignal.timeout(ms) });
const maps = new Maps(get);
const json = (data, status = 200, days = 0) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': days ? `public, max-age=${days > 1 ? 86400 : 3600}, s-maxage=${days * 86400}, stale-while-revalidate=${days * 5 * 86400}` : 'no-store' } });
const at = (s) => { const [a, b] = String(s).split(',').map(Number); return Math.abs(a) <= 85 && Math.abs(b) <= 180 ? [+a.toFixed(1), +b.toFixed(1)] : null; };
const spot = (s, z = 14) => { const [x, y] = String(s).split('/').map(Number), n = 2 ** z; return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < n && y < n ? [x, y] : null; };

export async function GET(req) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'Only for the Landmarks app' }, 403);
  const q = new URL(req.url, 'http://x').searchParams;
  try {
    if (q.has('names')) { const p = at(q.get('names')); if (p) { const d = await maps.around(...p); return json(d, 200, d.miss ? 0.05 : 20); } }
    else if (q.has('known')) { const p = at(q.get('known')); if (p) return json(await maps.known(...p), 200, 20); }
    else if (q.has('houses')) { const p = spot(q.get('houses')); if (p) return json(await maps.buildings(...p, Math.min(200, Math.max(0, Number(q.get('min')) || 0))), 200, 30); }
    else if (q.has('inside')) { const p = spot(q.get('inside')); if (p) return json(await maps.inside(...p), 200, 20); }
    else if (q.has('find')) { const t = q.get('find').trim().slice(0, 80), p = at(q.get('near') ?? ''); if (t) return json(await maps.find(t, ...(p ?? [])), 200, 5); }
    else if (q.has('land')) {
      const [z, x, y] = q.get('land').split('/').map(Number); if (Number.isInteger(z) && z >= 5 && z <= 13 && spot(`${x}/${y}`, z)) for (const base of LAND) { const r = await get(`${base}${z}/${x}/${y}.png`).catch(() => null); if (r?.ok) return new Response(r.body, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=2592000, s-maxage=31536000, immutable' } }); }
      return json({ error: 'no heights' }, 502);
    }
    return json({ error: 'Not a question I know' }, 400);
  } catch (e) { return json({ error: String(e?.message ?? e).slice(0, 80) }, 502); }
}

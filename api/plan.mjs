/* Carries a floor plan from one device to another (a Vercel Function), for Floor Plan's five-letter codes.
   What arrives is already scrambled with a key made from those letters. The letters themselves never get here, so nothing here can
   read a plan. It is forgotten after 15 minutes.
     POST ?id=...          leaves something under a name (32 hex digits, also made from the letters)
     GET  ?id=...          picks it up
     GET  ?id=...&look=1   { there, taken }: whether it is there and whether somebody has picked it up
   It is kept in Vercel's Runtime Cache, which all copies of this function in a region share, and in this copy's own memory. */
const KEEP = 15 * 60, MOST = 64 * 1024, MANY = 400, near = new Map();
/** The shared cache, the way @vercel/functions' getCache() finds it. Elsewhere, for example on your own computer, there is none. */
const far = () => globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.cache;
const say = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

function sweep() { const now = Date.now(); for (const [k, v] of near) if (v.until < now) near.delete(k); while (near.size > MANY) near.delete(near.keys().next().value); }
async function get(k) { sweep(); try { const v = await far()?.get(`floorplan-${k}`); if (v != null) return v; } catch { /* then from memory */ } return near.get(k)?.v ?? null; }
async function set(k, v, secs) { near.set(k, { v, until: Date.now() + secs * 1000 }); sweep(); try { await far()?.set(`floorplan-${k}`, v, { ttl: secs, name: 'floor plan on its way' }); } catch { /* memory has it */ } }

const nameOf = (req) => { const id = new URL(req.url, 'http://x').searchParams.get('id') ?? ''; return /^[0-9a-f]{32}$/.test(id) ? id : null; };
const stranger = (req) => !['same-origin', 'none', null].includes(req.headers.get('sec-fetch-site'));

export async function POST(req) {
  if (stranger(req)) return say({ error: 'Only for Floor Plan' }, 403); const id = nameOf(req); if (!id) return say({ error: 'Needs an id' }, 400);
  if (Number(req.headers.get('content-length')) > MOST) return say({ error: 'Too big' }, 413); const data = new Uint8Array(await req.arrayBuffer()); if (data.length < 30) return say({ error: 'Empty' }, 400); if (data.length > MOST) return say({ error: 'Too big' }, 413);
  if (await get(id)) return say({ error: 'Taken' }, 409); await set(id, Buffer.from(data).toString('base64'), KEEP); return say({ ok: true });
}
export async function GET(req) {
  if (stranger(req)) return say({ error: 'Only for Floor Plan' }, 403); const id = nameOf(req); if (!id) return say({ error: 'Needs an id' }, 400); const v = await get(id);
  if (new URL(req.url, 'http://x').searchParams.has('look')) return say({ there: !!v, taken: !!(v && await get(`${id}-taken`)) });
  if (!v) return say({ error: 'Nothing here' }, 404); await set(`${id}-taken`, 1, KEEP); return new Response(Buffer.from(v, 'base64'), { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } });
}

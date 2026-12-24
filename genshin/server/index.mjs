/* Genshin Companion's helper on the server (a Vercel Function). This file is made by genshin/tools/build-api.mjs, change the parts in
   genshin/server/ instead. What it does is chosen with ?do=...  Nothing about the person is stored. */
import { PARTS as mapParts } from './map.mjs';
import { uid } from './uid.mjs';
import { codes } from './codes.mjs';
import { news } from './news.mjs';

const PARTS = { ...mapParts, uid, codes, news };
export async function GET(req) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return Response.json({ error: 'Only for the app itself' }, { status: 403 });
  const q = new URL(req.url, 'http://x').searchParams, part = Object.hasOwn(PARTS, q.get('do') ?? '') ? PARTS[q.get('do')] : null;
  if (!part) return Response.json({ error: 'Unknown question' }, { status: 400 });
  try {
    const a = await part(q, fetch), raw = a.type || a.body instanceof Uint8Array || a.body instanceof ReadableStream;
    return new Response(raw ? a.body : JSON.stringify(a.body), { status: a.status, headers: { 'content-type': a.type ?? 'application/json; charset=utf-8', 'cache-control': a.cache ?? 'no-store', 'x-content-type-options': 'nosniff' } });
  } catch (e) { return Response.json({ error: 'The other server does not answer right now', why: String(e?.message ?? e).slice(0, 200) }, { status: 503, headers: { 'cache-control': 'no-store' } }); }
}

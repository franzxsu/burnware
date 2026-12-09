/* Shiori's MangaDex proxy (a Vercel Edge Function).
   MangaDex sends no CORS headers to other websites and asks apps to proxy their
   users' requests, with an honest User-Agent and no Via header. This only passes
   GET requests to a short list of API paths, and lets Vercel's CDN cache answers. */
export const config = { runtime: 'edge' };

const UA = 'Shiori/1.0 (personal manga reader PWA; +https://github.com/franzxsu/burnware)';
const ALLOWED = /^\/(manga|chapter|at-home\/server|statistics\/manga|cover|author|group)(\/|\?|$)/;
const TTL = [[/^\/manga\/tag/, 86400], [/^\/at-home\//, 0], [/^\/manga\/random/, 0], [/^\/statistics\//, 1800], [/^\/manga\/[0-9a-f-]{36}\/(feed|aggregate)/, 120], [/^\/chapter/, 120], [/^\/manga\/[0-9a-f-]{36}(\?|$)/, 600], [/^\/(cover|author|group)/, 3600], [/^\/manga/, 300]];
const json = (status, detail) => new Response(JSON.stringify({ result: 'error', errors: [{ status, detail }] }), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export default async function handler(req) {
  if (req.method !== 'GET') return json(405, 'Only GET is allowed');
  const u = new URL(req.url).searchParams.get('u') || '';
  if (!u.startsWith('/') || u.startsWith('//') || !ALLOWED.test(u)) return json(400, 'That MangaDex path is not allowed here');
  let r;
  try { r = await fetch('https://api.mangadex.org' + u, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); }
  catch (e) { return json(502, 'MangaDex did not answer'); }
  const ttl = (TTL.find(([re]) => re.test(u)) || [null, 60])[1];
  const h = new Headers({ 'content-type': r.headers.get('content-type') || 'application/json; charset=utf-8', 'x-shiori': 'md' });
  h.set('cache-control', r.ok && ttl ? `public, max-age=${Math.min(ttl, 120)}, s-maxage=${ttl}, stale-while-revalidate=${ttl * 4}` : 'no-store');
  for (const k of ['retry-after', 'x-ratelimit-remaining', 'x-ratelimit-retry-after']) { const v = r.headers.get(k); if (v) h.set(k, v); }
  return new Response(r.body, { status: r.status, headers: h });
}

/* Shiori's image proxy (a Vercel Edge Function) for covers and chapter pages.
   MangaDex serves the wrong picture to images shown straight from its servers on
   other sites, so pictures come through here. Only MangaDex hosts are allowed.
   Pages from MangaDex@Home servers are reported back to MangaDex, as they ask. */
export const config = { runtime: 'edge' };

const UA = 'Shiori/1.0 (personal manga reader PWA; +https://github.com/franzxsu/burnware)';
const allowed = (host) => host === 'uploads.mangadex.org' || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.mangadex\.network$/.test(host);
const err = (status, msg) => new Response(msg, { status, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });

export default async function handler(req, ctx) {
  if (req.method !== 'GET') return err(405, 'GET only');
  let t; try { t = new URL(new URL(req.url).searchParams.get('u') || ''); } catch (e) { return err(400, 'Bad address'); }
  if (t.protocol !== 'https:' || !allowed(t.hostname)) return err(403, 'Not a MangaDex image');
  const t0 = Date.now(); let r = null;
  try { r = await fetch(t.href, { headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8' } }); }
  catch (e) { r = null; }
  const type = r ? r.headers.get('content-type') || '' : '', ok = !!r && r.ok && type.startsWith('image/');
  /* MangaDex@Home asks every client to report how each image load went */
  if (t.hostname !== 'uploads.mangadex.org' && t.pathname.startsWith('/data')) {
    const report = fetch('https://api.mangadex.network/report', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA }, body: JSON.stringify({ url: t.href, success: ok, cached: !!r && (r.headers.get('x-cache') || '').startsWith('HIT'), bytes: r ? +(r.headers.get('content-length') || 0) : 0, duration: Date.now() - t0 }) }).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(report);
  }
  if (!r) return err(502, 'Image server did not answer');
  if (!ok) return err(r.status >= 400 ? r.status : 502, 'Image failed');
  return new Response(r.body, { status: 200, headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable', 'x-shiori': 'img' } });
}

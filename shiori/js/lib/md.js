/* MangaDex, through our own little proxy (MangaDex asks apps on other sites to proxy:
   their API sends no CORS headers to other websites). Requests are queued so we
   stay well under their limit of about 5 a second. */
import { settings } from './store.js';

export const API = () => (settings.get('proxy') || '/api').replace(/\/$/, '');
const mem = new Map();   // url -> { t, data }
export const forgetCache = () => mem.clear();   // pull-to-refresh: ask MangaDex again
const ALL_RATINGS = ['safe', 'suggestive', 'erotica', 'pornographic'];

/* ---- the queue: at most 3 at once, and a gap between starts. Background lookups
   (suggestions) wait in their own line, two at a time at most, behind anything you tapped. ---- */
let active = 0, lowActive = 0, lastStart = 0; const waiting = [], later = [];
function pump() {
  while (active < 3 && (waiting.length || (later.length && lowActive < 2))) {
    const gap = 230 - (Date.now() - lastStart);
    if (gap > 0) { setTimeout(pump, gap); return; }
    const low = !waiting.length, job = low ? later.shift() : waiting.shift();
    active++; if (low) lowActive++; lastStart = Date.now();
    job().finally(() => { active--; if (low) lowActive--; pump(); });
  }
}
const queued = (fn, low = false) => new Promise((res, rej) => { (low ? later : waiting).push(() => fn().then(res, rej)); pump(); });

export function qs(params) {
  const out = [];
  for (const [k, v] of Object.entries(params || {})) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
    if (Array.isArray(v)) v.forEach(x => out.push(`${encodeURIComponent(k.endsWith('[]') ? k : k + '[]').replace(/%5B%5D$/, '[]')}=${encodeURIComponent(x)}`));
    else if (typeof v === 'object') for (const [a, b] of Object.entries(v)) out.push(`${k}[${a}]=${encodeURIComponent(b)}`);
    else out.push(`${k}=${encodeURIComponent(v)}`);
  }
  return out.join('&');
}
export class MDError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

/* get('/manga', {...}, { ttl: seconds to reuse, soft: params to drop if MangaDex says 400 }) */
export async function get(path, params = {}, { ttl = 300, soft = [], low = false } = {}) {
  const q = qs(params), target = path + (q ? '?' + q : ''), url = `${API()}/md?u=${encodeURIComponent(target)}`;
  const hit = mem.get(url); if (hit && Date.now() - hit.t < ttl * 1000) return hit.data;
  let res, tries = 0;
  for (;;) {
    try { res = await queued(() => fetch(url, { headers: { Accept: 'application/json' } }), low); }
    catch (e) { if (hit) return hit.data; throw new MDError(navigator.onLine ? 'Could not reach MangaDex. Try again in a moment.' : 'You are offline.', 0); }
    if (res.status === 429 && tries++ < 2) { await new Promise(r => setTimeout(r, 1500 * tries)); continue; }
    break;
  }
  /* the service worker answers this way when there is no internet and nothing saved */
  if (res.headers.get('x-offline')) { if (hit) return hit.data; throw new MDError('You are offline.', 0); }
  let data = null; try { data = await res.json(); } catch (e) { /* not json */ }
  if (res.status === 400 && soft.length) { const p = { ...params }; soft.forEach(k => delete p[k]); return get(path, p, { ttl, low }); }
  if (!res.ok || !data || data.result === 'error') {
    if (hit) return hit.data;
    const detail = data && data.errors && data.errors[0] && (data.errors[0].detail || data.errors[0].title);
    throw new MDError(res.status === 404 ? 'Not found on MangaDex.' : res.status === 429 ? 'MangaDex says slow down. Wait a few seconds.' : res.status === 403 ? 'MangaDex refused the request (403).' : detail || `MangaDex error ${res.status}`, res.status);
  }
  mem.set(url, { t: Date.now(), data }); if (mem.size > 300) mem.delete(mem.keys().next().value);
  return data;
}

/* ---- turning MangaDex's JSON into something nicer ---- */
const prefer = () => [...settings.get('langs'), 'en', 'ja-ro', 'ko-ro', 'zh-ro'];
export function pickLang(obj) { if (!obj) return ''; for (const l of prefer()) if (obj[l]) return obj[l]; const v = Object.values(obj); return v[0] || ''; }
export function pickTitle(title, alts = []) {
  for (const l of prefer()) { if (title && title[l]) return title[l]; const a = alts.find(x => x[l]); if (a) return a[l]; }
  return (title && Object.values(title)[0]) || (alts[0] && Object.values(alts[0])[0]) || 'Untitled';
}
export function mapManga(d) {
  const a = d.attributes || {}, rel = d.relationships || [];
  const cover = rel.find(r => r.type === 'cover_art');
  const people = (t) => rel.filter(r => r.type === t).map(r => ({ id: r.id, name: (r.attributes && r.attributes.name) || '' })).filter(p => p.name);
  const title = pickTitle(a.title, a.altTitles);
  const alts = [...new Set((a.altTitles || []).map(o => Object.values(o)[0]).concat(Object.values(a.title || {})).filter(t => t && t !== title))];
  return {
    id: d.id, title, alts, desc: pickLang(a.description), status: a.status, year: a.year, demo: a.publicationDemographic, rating: a.contentRating,
    tags: (a.tags || []).map(t => ({ id: t.id, name: (t.attributes && t.attributes.name && (t.attributes.name.en || Object.values(t.attributes.name)[0])) || '', group: t.attributes && t.attributes.group })),
    lang: a.originalLanguage, links: a.links || {}, lastChapter: a.lastChapter, lastVolume: a.lastVolume,
    cover: (cover && cover.attributes && cover.attributes.fileName) || null, latest: a.latestUploadedChapter || null, langs: a.availableTranslatedLanguages || [],
    authors: people('author'), artists: people('artist'), related: rel.filter(r => r.type === 'manga').map(r => ({ id: r.id, rel: r.related })),
    updatedAt: a.updatedAt, createdAt: a.createdAt,
  };
}
export function mapChapter(d) {
  const a = d.attributes || {}, rel = d.relationships || [];
  const m = rel.find(r => r.type === 'manga');
  return {
    id: d.id, vol: a.volume, ch: a.chapter, title: a.title || '', lang: a.translatedLanguage, pages: a.pages || 0, ext: a.externalUrl || null,
    at: a.readableAt || a.publishAt || a.createdAt, mangaId: m && m.id, mangaTitle: m && m.attributes ? pickTitle(m.attributes.title, m.attributes.altTitles) : null,
    groups: rel.filter(r => r.type === 'scanlation_group').map(r => ({ id: r.id, name: (r.attributes && r.attributes.name) || 'Unknown group' })),
    user: (rel.find(r => r.type === 'user' && r.attributes) || { attributes: {} }).attributes.username || null,
  };
}
export const chLabel = (c, short = false) => {
  const n = c.ch != null && c.ch !== '' ? `Ch. ${c.ch}` : c.vol ? '' : 'Oneshot';
  const v = c.vol && !short ? `Vol. ${c.vol} ` : '';
  return (v + n).trim() + (c.title && !short ? ` · ${c.title}` : '');
};
export const chNum = (c) => { const n = parseFloat(c.ch); return isNaN(n) ? -1 : n; };

/* ---- the calls Shiori makes ---- */
const ratings = () => settings.get('ratings');
const langs = () => settings.get('langs');
const base = (extra = {}) => ({ 'includes[]': ['cover_art'], 'contentRating[]': ratings(), ...extra });
const withLangFilter = (p) => settings.get('hideNoChapters') ? { ...p, 'availableTranslatedLanguage[]': langs(), hasAvailableChapters: 'true' } : p;
const SOFT = ['availableTranslatedLanguage[]', 'hasAvailableChapters'];
const blocked = () => settings.get('blockedTags') || [];
const list = (r) => ({ items: (r.data || []).map(mapManga), total: r.total || 0, offset: r.offset || 0 });

export const MD = {
  async search(f = {}, offset = 0, limit = 24) {
    const p = withLangFilter(base({
      title: f.q || null, 'includedTags[]': f.tags || [], 'excludedTags[]': [...(f.exTags || []), ...blocked()], 'status[]': f.status || [], 'publicationDemographic[]': f.demo || [],
      'originalLanguage[]': f.orig || [], year: f.year || null, order: f.order ? { [f.order]: f.order === 'title' ? 'asc' : 'desc' } : (f.q ? { relevance: 'desc' } : { followedCount: 'desc' }),
      'contentRating[]': f.ratings && f.ratings.length ? f.ratings : ratings(), authorOrArtist: f.author || null, limit, offset,
    }));
    return list(await get('/manga', p, { soft: SOFT, ttl: 300 }));
  },
  popularNew: async () => list(await get('/manga', withLangFilter(base({ order: { followedCount: 'desc' }, createdAtSince: new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 19), limit: 12, 'excludedTags[]': blocked() })), { soft: SOFT, ttl: 900 })),
  popular: async (offset = 0, limit = 24) => list(await get('/manga', withLangFilter(base({ order: { followedCount: 'desc' }, limit, offset, 'excludedTags[]': blocked() })), { soft: SOFT, ttl: 900 })),
  top: async (offset = 0, limit = 24) => list(await get('/manga', withLangFilter(base({ order: { rating: 'desc' }, limit, offset, 'excludedTags[]': blocked() })), { soft: SOFT, ttl: 900 })),
  fresh: async (offset = 0, limit = 24) => list(await get('/manga', withLangFilter(base({ order: { createdAt: 'desc' }, limit, offset, 'excludedTags[]': blocked() })), { soft: SOFT, ttl: 600 })),
  async latest(offset = 0, limit = 48) {
    const r = await get('/chapter', { 'translatedLanguage[]': langs(), 'includes[]': ['scanlation_group'], 'contentRating[]': ratings(), order: { readableAt: 'desc' }, limit, offset }, { ttl: 120 })
      .catch(() => get('/chapter', { 'translatedLanguage[]': langs(), 'includes[]': ['scanlation_group'], 'contentRating[]': ratings(), order: { publishAt: 'desc' }, limit, offset }, { ttl: 120 }));
    const chs = (r.data || []).map(mapChapter).filter(c => c.mangaId);
    const byManga = new Map(); for (const c of chs) if (!byManga.has(c.mangaId)) byManga.set(c.mangaId, c);
    const mangas = await MD.byIds([...byManga.keys()]);
    const out = []; for (const [id, c] of byManga) { const m = mangas.get(id); if (m && !m.tags.some(t => blocked().includes(t.id))) out.push({ manga: m, chapter: c }); }
    return { items: out, total: r.total || 0 };
  },
  async byIds(ids) {
    const map = new Map();
    for (let i = 0; i < ids.length; i += 100) {
      const r = await get('/manga', { 'ids[]': ids.slice(i, i + 100), 'includes[]': ['cover_art'], 'contentRating[]': ALL_RATINGS, limit: 100 }, { ttl: 120 });
      (r.data || []).map(mapManga).forEach(m => map.set(m.id, m));
    }
    return map;
  },
  manga: async (id) => mapManga((await get(`/manga/${id}`, { 'includes[]': ['cover_art', 'author', 'artist'] }, { ttl: 600 })).data),
  /* for suggestions: quiet lookups in the background line */
  lookup: async (title, limit = 5) => list(await get('/manga', withLangFilter(base({ title, limit, order: { relevance: 'desc' }, 'excludedTags[]': blocked() })), { soft: SOFT, ttl: 86400, low: true })).items,
  alike: async (tagIds, limit = 24) => list(await get('/manga', withLangFilter(base({ 'includedTags[]': tagIds, 'excludedTags[]': blocked(), order: { followedCount: 'desc' }, limit })), { soft: SOFT, ttl: 3600, low: true })).items,
  /* a random title among the 1,000 most-followed that match (your languages, content and hidden tags apply) */
  randomFrom: async ({ tags = [], status = [] } = {}) => {
    const p = withLangFilter(base({ 'includedTags[]': tags, 'excludedTags[]': blocked(), 'status[]': status, order: { followedCount: 'desc' }, limit: 1 }));
    const first = await get('/manga', p, { soft: SOFT, ttl: 3600 });
    const total = Math.min(first.total || 0, 1000); if (!total) return null;
    return list(await get('/manga', { ...p, offset: Math.floor(Math.random() * total) }, { soft: SOFT, ttl: 600 })).items[0] || null;
  },
  random: async () => mapManga((await get('/manga/random', { 'includes[]': ['cover_art'], 'contentRating[]': ratings() }, { ttl: 0 })).data),
  async stats(ids) {
    if (!ids.length) return {};
    const r = await get('/statistics/manga', { 'manga[]': ids }, { ttl: 1800 });
    return r.statistics || {};
  },
  /* every chapter, in your languages, newest first */
  async feed(id, { fresh = false } = {}) {
    const all = [];
    for (let offset = 0; offset < 10000; offset += 500) {
      const r = await get(`/manga/${id}/feed`, { 'translatedLanguage[]': langs(), 'includes[]': ['scanlation_group'], 'contentRating[]': ALL_RATINGS, order: { volume: 'desc', chapter: 'desc' }, limit: 500, offset }, { ttl: fresh ? 0 : 120 });
      (r.data || []).forEach(d => all.push(mapChapter(d)));
      if (offset + 500 >= (r.total || 0)) break;
    }
    all.forEach(c => { c.mangaId = c.mangaId || id; });
    return all;
  },
  async recent(id, n = 20) {
    const r = await get(`/manga/${id}/feed`, { 'translatedLanguage[]': langs(), 'includes[]': ['scanlation_group'], 'contentRating[]': ALL_RATINGS, order: { readableAt: 'desc' }, limit: n }, { ttl: 0, soft: [] })
      .catch(() => get(`/manga/${id}/feed`, { 'translatedLanguage[]': langs(), 'contentRating[]': ALL_RATINGS, order: { publishAt: 'desc' }, limit: n }, { ttl: 0 }));
    return (r.data || []).map(mapChapter).map(c => ({ ...c, mangaId: c.mangaId || id }));
  },
  /* the latest releases of a title (in your languages), for guessing when the next one comes: background, cached an hour */
  releases: async (id, n = 60) => ((await get(`/manga/${id}/feed`, { 'translatedLanguage[]': langs(), 'contentRating[]': ALL_RATINGS, order: { readableAt: 'desc' }, limit: n }, { ttl: 3600, low: true })).data || []).map(mapChapter),
  chapter: async (id) => mapChapter((await get(`/chapter/${id}`, { 'includes[]': ['scanlation_group', 'manga'] }, { ttl: 600 })).data),
  /* always ask for a server on the normal HTTPS port: our proxy (and some school or office networks) may not reach odd ports */
  async atHome(id, fresh = false) {
    const r = await get(`/at-home/server/${id}`, { forcePort443: 'true' }, { ttl: fresh ? 0 : 60, soft: ['forcePort443'] });
    return { base: r.baseUrl, hash: r.chapter.hash, data: r.chapter.data || [], saver: r.chapter.dataSaver || [] };
  },
  async tags() {
    const r = await get('/manga/tag', {}, { ttl: 86400 });
    return (r.data || []).map(t => ({ id: t.id, name: t.attributes.name.en || Object.values(t.attributes.name)[0], group: t.attributes.group })).sort((a, b) => a.name.localeCompare(b.name));
  },
  async covers(id) {
    const r = await get('/cover', { 'manga[]': [id], limit: 100, order: { volume: 'asc' } }, { ttl: 3600 });
    return (r.data || []).map(c => ({ file: c.attributes.fileName, vol: c.attributes.volume, locale: c.attributes.locale }));
  },
  author: async (id) => { const r = await get(`/author/${id}`, {}, { ttl: 3600 }); return { id, name: r.data.attributes.name, bio: pickLang(r.data.attributes.biography) }; },
};

/* "Because you read X": what AniList readers recommend after X, found on MangaDex,
   topped up with popular MangaDex titles that share X's genres. Each list is kept
   for a day, and every lookup waits in the background line so it never slows
   down what you tap. */
import { MD } from './md.js';
import { kv, library, history, cache, settings, db, bus } from './store.js';

const DAY = 864e5, WEEK = 7 * DAY;
const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');

/* AniList answers browser apps directly; no account is needed to read recommendations */
async function anilist(query, variables) {
  const r = await fetch('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query, variables }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors) throw new Error('AniList ' + r.status);
  return j.data;
}
async function anilistId(m) {
  if (m.links && m.links.al) return +m.links.al;
  const d = await anilist('query ($s: String) { Media(search: $s, type: MANGA) { id } }', { s: m.title }).catch(() => null);
  return (d && d.Media && d.Media.id) || null;
}
/* AniList's recommendations for one title, best rated first */
async function anilistRecs(id) {
  const d = await anilist(`query ($id: Int) { Media(id: $id, type: MANGA) { recommendations(sort: [RATING_DESC], perPage: 20) {
    nodes { rating mediaRecommendation { id type isAdult title { english romaji native } synonyms } } } } }`, { id });
  const nodes = (d.Media && d.Media.recommendations && d.Media.recommendations.nodes) || [];
  return nodes.filter(n => n.mediaRecommendation && n.mediaRecommendation.type === 'MANGA' && n.rating > 0)
    .map(({ mediaRecommendation: x }) => ({ id: x.id, adult: x.isAdult, titles: [x.title.english, x.title.romaji, x.title.native, ...(x.synonyms || [])].filter(Boolean) }));
}
/* the same title on MangaDex: it links to that AniList entry, or (with no AniList link) has exactly that name */
async function onMangaDex(rec, map) {
  const old = map[rec.id];
  if (old && (old.v || Date.now() - old.t < WEEK)) return old.v;
  let found = null;
  for (const t of [...new Set(rec.titles.slice(0, 2))]) {
    const items = await MD.lookup(t, 5).catch(() => []);
    found = items.find(m => m.links && +m.links.al === rec.id) || items.find(m => !(m.links && m.links.al) && [m.title, ...m.alts].some(x => norm(x) === norm(t)));
    if (found) break;
  }
  map[rec.id] = { v: found ? found.id : null, t: Date.now() };
  return map[rec.id].v;
}
/* popular titles with the same genres (and the same long-strip format, for webtoons) */
async function sameGenres(m) {
  const tags = m.tags || [];
  const pick = [...tags.filter(t => t.group === 'genre').slice(0, 2), ...tags.filter(t => t.group === 'theme').slice(0, 1), ...tags.filter(t => /long strip/i.test(t.name))].map(t => t.id);
  if (!pick.length) return [];
  let items = await MD.alike(pick, 24).catch(() => []);
  if (items.length < 8 && pick.length > 2) items = items.concat(await MD.alike(pick.slice(0, 2), 24).catch(() => []));
  if (items.length < 8 && pick.length > 1) items = items.concat(await MD.alike(pick.slice(0, 1), 24).catch(() => []));   // rare mix: one genre is enough
  return items;
}

/* ids of titles like m, best first. exclude: ids to leave out (your library, what you read) */
export async function similar(m, { exclude = new Set(), max = 16, fresh = false } = {}) {
  const key = 'recs:' + m.id, hit = await kv.get(key);
  let ids = !fresh && hit && Date.now() - hit.t < DAY ? hit.ids : null;
  if (!ids) {
    ids = []; const seen = new Set([m.id]);
    const add = (id) => { if (id && !seen.has(id)) { seen.add(id); ids.push(id); } };
    try {
      const id = await anilistId(m);
      if (id) {
        const recs = await anilistRecs(id), map = (await kv.get('al2md')) || {}, adultOk = settings.get('ratings').includes('pornographic');
        for (const r of recs.slice(0, 14)) { if (ids.length >= 12) break; if (r.adult && !adultOk) continue; add(await onMangaDex(r, map)); }
        await kv.set('al2md', map);
      }
    } catch (e) { /* AniList did not answer: genres only */ }
    for (const x of await sameGenres(m)) { if (ids.length >= 30) break; if (norm(x.title) !== norm(m.title)) add(x.id); }   // another edition of the same work is not a suggestion
    await kv.set(key, { t: Date.now(), ids });
  }
  return ids.filter(id => !exclude.has(id)).slice(0, max);
}
/* the full details of a title, from the phone if we have them */
export async function mangaFor(id) { return (await cache.manga(id)) || MD.manga(id); }
/* what to base suggestions on: the last title you read, and one more from your recent
   reading or your library that changes each day */
export async function seeds() {
  const hist = await history.list(), lib = await library.list();
  const recent = [...new Set(hist.map(x => x.mangaId))];
  const pool = [...new Set([...recent.slice(1, 10), ...lib.filter(x => x.shelf === 'reading').map(x => x.id), ...lib.map(x => x.id)])].filter(id => id !== recent[0]);
  const out = recent[0] ? [recent[0]] : [];
  if (pool.length) out.push(pool[Math.floor(Date.now() / DAY) % pool.length]);
  return out;
}
/* titles you already know: your library and your reading history */
export async function known() { return new Set([...(await library.list()).map(x => x.id), ...(await history.list()).map(x => x.mangaId)]); }
/* the lists depend on your languages, content and hidden tags: start fresh when those change */
export async function forget() { const all = await db.all('kv'); await Promise.all(all.filter(r => r.k.startsWith('recs:')).map(r => db.del('kv', r.k))); }
bus.on('settings', (k) => { if (['blockedTags', 'langs', 'ratings', 'hideNoChapters', '*'].includes(k)) forget().catch(() => {}); });
/* Trending this week: AniList's most talked-about manga right now, found on MangaDex. Kept for 12 hours. */
export async function trending({ fresh = false } = {}) {
  const hit = await kv.get('trending');
  if (!fresh && hit && Date.now() - hit.t < 12 * 36e5) return hit.ids;
  const d = await anilist('query { Page(perPage: 30) { media(type: MANGA, sort: [TRENDING_DESC], isAdult: false) { id title { english romaji native } synonyms } } }', {});
  const list = (d.Page && d.Page.media) || [], map = (await kv.get('al2md')) || {}, ids = [];
  for (const x of list) {
    if (ids.length >= 24) break;
    const id = await onMangaDex({ id: x.id, titles: [x.title.english, x.title.romaji, x.title.native, ...(x.synonyms || [])].filter(Boolean) }, map);
    if (id && !ids.includes(id)) ids.push(id);
  }
  await kv.set('al2md', map); await kv.set('trending', { t: Date.now(), ids });
  return ids;
}

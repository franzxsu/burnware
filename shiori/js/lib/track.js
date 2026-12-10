/* AniList sync (optional): when you finish a chapter, your AniList progress moves too.
   AniList allows browser apps to call it directly. You paste a token once. */
import { settings } from './store.js';
import { chNum } from './md.js';

const GQL = 'https://graphql.anilist.co';
async function q(query, variables = {}) {
  const tok = settings.get('alToken');
  const r = await fetch(GQL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify({ query, variables }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors) throw new Error((j.errors && j.errors[0] && j.errors[0].message) || 'AniList error ' + r.status);
  return j.data;
}
const idCache = new Map();
export const AL = {
  connected: () => !!settings.get('alToken'),
  authUrl: (clientId) => `https://anilist.co/api/v2/oauth/authorize?client_id=${encodeURIComponent(clientId)}&response_type=token`,
  async connect(token) {
    settings.set('alToken', token.trim());
    try { const d = await q('query { Viewer { id name avatar { medium } } }'); settings.set('alUser', { id: d.Viewer.id, name: d.Viewer.name, avatar: d.Viewer.avatar && d.Viewer.avatar.medium }); return d.Viewer; }
    catch (e) { settings.set('alToken', ''); throw e; }
  },
  disconnect() { settings.set('alToken', ''); settings.set('alUser', null); },
  /* MangaDex usually knows the AniList id; if not, search by title */
  async mediaId(m) {
    if (idCache.has(m.id)) return idCache.get(m.id);
    let id = m.links && m.links.al ? +m.links.al : null;
    if (!id) { try { const d = await q('query ($s: String) { Media(search: $s, type: MANGA) { id } }', { s: m.title }); id = d.Media && d.Media.id; } catch (e) { id = null; } }
    idCache.set(m.id, id); return id;
  },
  async entry(m) {
    const id = await AL.mediaId(m); if (!id) return null;
    const d = await q('query ($id: Int) { Media(id: $id) { id siteUrl chapters title { romaji } mediaListEntry { id status progress score } } }', { id });
    return d.Media;
  },
  /* called when a chapter is finished: only ever moves progress forward */
  async finished(m, c) {
    if (!AL.connected() || !settings.get('alSync') || settings.get('incognito')) return null;
    const n = Math.floor(chNum(c)); if (n <= 0) return null;
    const media = await AL.entry(m); if (!media) return null;
    const cur = media.mediaListEntry ? media.mediaListEntry.progress || 0 : 0;
    if (n <= cur) return null;
    const done = media.chapters && n >= media.chapters;
    await q('mutation ($id: Int, $p: Int, $s: MediaListStatus) { SaveMediaListEntry(mediaId: $id, progress: $p, status: $s) { id progress status } }', { id: media.id, p: n, s: done ? 'COMPLETED' : 'CURRENT' });
    return { n, title: media.title.romaji };
  },
  /* your Shiori score (1-10) onto your AniList entry, only if the title is already on your AniList list. scoreRaw is out of 100 */
  async setScore(m, score) {
    const media = await AL.entry(m); if (!media || !media.mediaListEntry) return false;
    await q('mutation ($id: Int, $r: Int) { SaveMediaListEntry(mediaId: $id, scoreRaw: $r) { id } }', { id: media.id, r: score * 10 }); return true;
  },
  async setStatus(m, status) { const id = await AL.mediaId(m); if (!id) throw new Error('Not found on AniList'); await q('mutation ($id: Int, $s: MediaListStatus) { SaveMediaListEntry(mediaId: $id, status: $s) { id } }', { id, s: status }); },
};

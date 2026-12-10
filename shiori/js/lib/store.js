/* Everything Shiori remembers lives on your phone: settings in localStorage,
   your library, progress, history, downloads and stats in IndexedDB. */

/* ---- a tiny event bus ---- */
const subs = {};
export const bus = {
  on(ev, fn) { (subs[ev] = subs[ev] || new Set()).add(fn); return () => subs[ev].delete(fn); },
  emit(ev, data) { (subs[ev] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); },
};

/* ---- settings ---- */
const DEFAULTS = {
  theme: 'dark', accent: '#f2542d', cols: 3, langs: ['en'], ratings: ['safe', 'suggestive'], hideNoChapters: true, blockedTags: [],
  mode: 'auto', fit: 'screen', bg: 'black', gap: true, dataSaver: false, crop: false, keepAwake: true, tapInvert: false, showPage: true, preload: 3, brightness: 100, autoScroll: 40, dbl: 'auto',
  autoUpdate: true, updateHours: 6, markOnFinish: true, continuous: true, autoDl: 'off', autoDlWifi: true, oneRow: true, pageFilter: 'none', customShelves: [], hiddenTitles: [], randomPick: { tags: [], strip: false, done: false }, alToken: '', alClient: '', alUser: null, alSync: true, proxy: '/api', lastUpdate: 0, libSort: 'read', libView: 'grid', chapterSort: 'desc', edgeBack: true, pullRefresh: true, incognito: false,
};
let S = {};
try { S = JSON.parse(localStorage.getItem('shiori.settings') || '{}'); } catch (e) { S = {}; }
export const settings = {
  get(k) { return k in S ? S[k] : DEFAULTS[k]; },
  set(k, v) { S[k] = v; try { localStorage.setItem('shiori.settings', JSON.stringify(S)); } catch (e) { /* full or private */ } bus.emit('settings', k); },
  all() { return { ...DEFAULTS, ...S }; },
  replace(obj) { S = { ...obj }; try { localStorage.setItem('shiori.settings', JSON.stringify(S)); } catch (e) { /* ignore */ } bus.emit('settings', '*'); },
};

/* ---- IndexedDB ---- */
const STORES = { library: 'id', progress: 'id', history: 'mangaId', downloads: 'id', manga: 'id', updates: 'id', stats: 'd', kv: 'k' };
let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open('shiori', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const [name, key] of Object.entries(STORES)) if (!d.objectStoreNames.contains(name)) {
        const s = d.createObjectStore(name, { keyPath: key });
        if (name === 'progress' || name === 'downloads' || name === 'updates') s.createIndex('manga', 'mangaId');
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('Close other Shiori tabs and try again'));
  });
  return dbp;
}
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function tx(store, mode, fn) { const d = await open(); const t = d.transaction(store, mode); const out = await fn(t.objectStore(store)); await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); return out; }
export const db = {
  get: (s, k) => tx(s, 'readonly', st => req(st.get(k))),
  put: (s, v) => tx(s, 'readwrite', st => req(st.put(v))),
  putAll: (s, vs) => tx(s, 'readwrite', st => Promise.all(vs.map(v => req(st.put(v))))),
  del: (s, k) => tx(s, 'readwrite', st => req(st.delete(k))),
  all: (s) => tx(s, 'readonly', st => req(st.getAll())),
  by: (s, index, k) => tx(s, 'readonly', st => req(st.index(index).getAll(k))),
  clear: (s) => tx(s, 'readwrite', st => req(st.clear())),
  count: (s) => tx(s, 'readonly', st => req(st.count())),
};
export const kv = { get: async (k, d = null) => { const r = await db.get('kv', k); return r ? r.v : d; }, set: (k, v) => db.put('kv', { k, v }) };

/* ---- the library: what you follow, on which shelf ---- */
const BUILTIN = [{ id: 'reading', label: 'Reading' }, { id: 'plan', label: 'Plan to read' }, { id: 'done', label: 'Completed' }, { id: 'hold', label: 'On hold' }, { id: 'drop', label: 'Dropped' }];
/* the five built-in shelves, then the ones you made (Settings key customShelves). The array is updated in place,
   so every screen that imported it sees new shelves */
export const SHELVES = [...BUILTIN];
const syncShelves = () => SHELVES.splice(0, SHELVES.length, ...BUILTIN, ...(settings.get('customShelves') || []));
syncShelves(); bus.on('settings', (k) => { if (k === 'customShelves' || k === '*') syncShelves(); });
export const isCustomShelf = (id) => !BUILTIN.some(s => s.id === id) && SHELVES.some(s => s.id === id);
/* a title on a shelf that no longer exists counts as Plan to read */
export const shelfOf = (entry) => SHELVES.some(s => s.id === entry.shelf) ? entry.shelf : 'plan';
export const brief = (m) => ({ id: m.id, title: m.title, cover: m.cover, status: m.status, tags: (m.tags || []).map(t => t.name), lang: m.lang, latest: m.latest, authors: (m.authors || []).map(a => a.name).join(', '), links: m.links || {} });
export const library = {
  get: (id) => db.get('library', id),
  list: () => db.all('library'),
  async add(m, shelf = 'reading') { const old = await db.get('library', m.id); const v = { ...(old || {}), ...brief(m), shelf: old ? old.shelf : shelf, addedAt: old ? old.addedAt : Date.now(), unread: old ? old.unread || 0 : 0, checkedAt: old ? old.checkedAt : Date.now() }; if (shelf && !old) v.shelf = shelf; await db.put('library', v); bus.emit('library', m.id); return v; },
  async patch(id, p) { const v = await db.get('library', id); if (!v) return null; Object.assign(v, p); await db.put('library', v); bus.emit('library', id); return v; },
  async remove(id) { await db.del('library', id); bus.emit('library', id); },
};
/* ---- progress per chapter ---- */
export const progress = {
  get: (id) => db.get('progress', id),
  async forManga(mangaId) { const rows = await db.by('progress', 'manga', mangaId); const m = new Map(); rows.forEach(r => m.set(r.id, r)); return m; },
  async save(c, page, pages, read) {
    const old = await db.get('progress', c.id);
    const v = { id: c.id, mangaId: c.mangaId, ch: c.ch, vol: c.vol, page, pages, read: read || (old && old.read) || false, at: Date.now() };
    await db.put('progress', v); bus.emit('progress', c.mangaId); return v;
  },
  async mark(chs, read) { await db.putAll('progress', chs.map(c => ({ id: c.id, mangaId: c.mangaId, ch: c.ch, vol: c.vol, page: read ? Math.max(0, (c.pages || 1) - 1) : 0, pages: c.pages || 0, read, at: Date.now() }))); if (chs[0]) bus.emit('progress', chs[0].mangaId); },
};
/* ---- history: the last chapter you opened in each manga ---- */
export const history = {
  list: async () => (await db.all('history')).sort((a, b) => b.at - a.at),
  /* incognito: nothing goes into history */
  touch: (e) => settings.get('incognito') ? Promise.resolve() : db.put('history', { ...e, at: Date.now() }).then(() => bus.emit('history')),
  remove: (mangaId) => db.del('history', mangaId).then(() => bus.emit('history')),
  clear: () => db.clear('history').then(() => bus.emit('history')),
};
/* manga details, kept so pages open offline */
export const cache = {
  manga: (id) => db.get('manga', id),
  putManga: (m) => db.put('manga', { ...m, cachedAt: Date.now() }),
};

/* Everything Hanasou remembers lives on your phone: settings in localStorage,
   progress, reviews, recordings and stats in IndexedDB. (Adapted from Shiori's store.js.) */

/* ---- a tiny event bus ---- */
const subs = {};
export const bus = {
  on(ev, fn) { (subs[ev] = subs[ev] || new Set()).add(fn); return () => subs[ev].delete(fn); },
  emit(ev, data) { (subs[ev] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); },
};

/* ---- settings ---- */
const DEFAULTS = {
  theme: 'dark', accent: '#6c7dff',
  furi: 'n4',            // furigana: 'all' everywhere, 'n4' only on N4-and-harder kanji, 'off'
  romaji: false,         // romaji under Japanese lines (off by default)
  showEn: true,          // English under Japanese lines
  voice: '', voice2: '', // speechSynthesis voice names ('' = pick automatically)
  rate: 1, slowRate: 0.65,
  sr: 'auto',            // speech recognition: 'auto' (when the phone has it) or 'off'
  rpText: 'tap',         // role-play: what staff say is 'tap' (hidden until you tap), 'show', or 'after' (shown once you answer)
  autoPlay: true,
  tripStart: '', tripEnd: '', examDate: '',
  goal: 20,              // minutes a day
  newGrammar: 2,         // new grammar points a day
  newWords: 10,          // new words a day
  newKanji: 5,           // new kanji a day
  me: { name: '', from: '', job: '' },
  srNote: false,
  edgeBack: true,        // swipe in from the left edge to go back (installed app)
  pullRefresh: false,    // pull down at the top to reload the screen
};
let S = {};
try { S = JSON.parse(localStorage.getItem('hanasou.settings') || '{}'); } catch (e) { S = {}; }
export const settings = {
  get(k) { return k in S ? S[k] : DEFAULTS[k]; },
  set(k, v) { S[k] = v; try { localStorage.setItem('hanasou.settings', JSON.stringify(S)); } catch (e) { /* full or private */ } bus.emit('settings', k); },
  all() { return { ...DEFAULTS, ...S }; },
  replace(obj) { S = { ...obj }; try { localStorage.setItem('hanasou.settings', JSON.stringify(S)); } catch (e) { /* ignore */ } bus.emit('settings', '*'); },
};

/* ---- IndexedDB ----
   kv: odds and ends · stats: one row per day · marks: what you did with each phrase or item
   srs: spaced-repetition cards · rec: your recordings · log: every answer, for weak areas */
const STORES = { kv: 'k', stats: 'd', marks: 'id', srs: 'id', rec: 'id', log: 'n' };
let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open('hanasou', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const [name, key] of Object.entries(STORES)) if (!d.objectStoreNames.contains(name)) {
        const s = d.createObjectStore(name, name === 'log' ? { keyPath: key, autoIncrement: true } : { keyPath: key });
        if (name === 'srs') { s.createIndex('due', 'due'); s.createIndex('deck', 'deck'); }
        if (name === 'log') s.createIndex('at', 'at');
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('Close other Hanasou tabs and try again'));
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
  range: (s, index, range) => tx(s, 'readonly', st => req(st.index(index).getAll(range))),
  clear: (s) => tx(s, 'readwrite', st => req(st.clear())),
  count: (s) => tx(s, 'readonly', st => req(st.count())),
};
export const kv = { get: async (k, d = null) => { const r = await db.get('kv', k); return r ? r.v : d; }, set: (k, v) => db.put('kv', { k, v }) };

/* ---- marks: one row per phrase / sign / grammar point / question you touched ----
   { id, star, seen, ok, bad, last, kind } — 'kind' says where it came from (trip, sign, grammar…) */
export const marks = {
  get: (id) => db.get('marks', id),
  all: () => db.all('marks'),
  async patch(id, fn, kind = '') { const m = (await db.get('marks', id)) || { id, kind, star: false, seen: 0, ok: 0, bad: 0, last: 0 }; fn(m); if (kind && !m.kind) m.kind = kind; m.last = Date.now(); await db.put('marks', m); bus.emit('marks', id); return m; },
  async star(id, on, kind) { return marks.patch(id, m => { m.star = on; }, kind); },
  async starred() { return (await db.all('marks')).filter(m => m.star); },
};
/* every answer you give, kept for weak areas: { item, kind, tag, ok, at } */
export const log = {
  add: (e) => db.put('log', { ...e, at: Date.now() }).then(() => bus.emit('log')),
  since: (t) => db.range('log', 'at', IDBKeyRange.lowerBound(t)),
  all: () => db.all('log'),
};

/* Downloads: chapter pages saved on the phone (Cache Storage), one page at a
   time, so a chapter can be read on the jeepney with no signal. */
import { MD, chLabel } from './md.js';
import { pageUrl } from './img.js';
import { db, bus, settings, progress } from './store.js';
import { byNumber } from './order.js';

const CACHE = 'shiori-pages';
const key = (chId, i) => `${location.origin}/shiori-offline/${chId}/${i}`;
const queue = [];              // chapter ids waiting their turn
let running = null, current = null;
/* throw away the pages saved so far for a chapter that will not finish */
async function purge(id, n) { if (!n || !('caches' in window)) return; const cache = await caches.open(CACHE); for (let i = 0; i < n; i++) await cache.delete(key(id, i)); }

export const dl = {
  /* chapterId -> { c, m, done, total, status: 'queued' | 'saving' | 'error', error } */
  state: new Map(),
  async has(id) { return !!(await db.get('downloads', id)); },
  forManga: (mangaId) => db.by('downloads', 'manga', mangaId),
  all: () => db.all('downloads'),
  /* what to download next for a title: the chapters after the furthest one you finished, one per
     chapter number (your usual group's version), skipping ones saved or on their way.
     n = how many (0 = all). pre can carry the chapter list and progress if you have them. */
  async plan(m, n = 0, pre = {}) {
    const [chs, prog, saved] = await Promise.all([pre.chs || MD.feed(m.id), pre.prog || progress.forManga(m.id), dl.forManga(m.id)]);
    const have = new Set(saved.map(d => d.id)), busy = (c) => { const st = dl.state.get(c.id); return st && st.status !== 'error'; };
    const all = byNumber(chs.filter(c => !c.ext), prog);
    let from = 0; all.forEach((g, i) => { if (g.read) from = i + 1; });
    const todo = all.slice(from).filter(g => !g.all.some(c => have.has(c.id) || busy(c)));
    return { list: (n ? todo.slice(0, n) : todo).map(g => g.rep), left: todo.length };
  },
  /* for each manga: chapters saved, waiting or downloading, and failed */
  async info() {
    const map = new Map(), get = (id) => { if (!map.has(id)) map.set(id, { saved: 0, left: 0, err: 0 }); return map.get(id); };
    (await db.all('downloads')).forEach(d => get(d.mangaId).saved++);
    for (const st of dl.state.values()) { const x = get(st.m.id); if (st.status === 'error') x.err++; else x.left++; }
    return map;
  },
  /* how many chapters are still waiting or downloading (for one manga, or all) */
  pending: (mangaId) => [...dl.state.values()].filter(st => !mangaId || st.m.id === mangaId).length,
  /* queue chapters; one that failed before is tried again. Returns how many were queued. */
  add(chapters, manga) {
    let n = 0;
    for (const c of chapters) {
      const old = dl.state.get(c.id);
      if (c.ext || (old && old.status !== 'error')) continue;
      dl.state.set(c.id, { c, m: manga, done: 0, total: c.pages || 0, status: 'queued' });
      queue.push(c.id); n++;
    }
    bus.emit('downloads'); run(); return n;
  },
  /* stop one chapter: take it out of the line, or stop it mid-download
     (the download loop notices and throws away what it saved) */
  cancel(id) {
    const st = dl.state.get(id); if (!st) return;
    const i = queue.indexOf(id); if (i >= 0) queue.splice(i, 1);
    dl.state.delete(id);
    if (st !== current) purge(id, st.done);
    bus.emit('downloads');
  },
  /* stop everything still downloading for one manga, or for every manga. Returns how many. */
  stop(mangaId) {
    const ids = [...dl.state].filter(([, st]) => !mangaId || st.m.id === mangaId).map(([id]) => id);
    ids.forEach(id => dl.cancel(id)); return ids.length;
  },
  async remove(id) {
    if (dl.state.has(id)) dl.cancel(id);
    const rec = await db.get('downloads', id);
    if ('caches' in window) { const cache = await caches.open(CACHE); const n = rec ? rec.count : 200; for (let i = 0; i < n; i++) await cache.delete(key(id, i)); }
    await db.del('downloads', id); bus.emit('downloads');
  },
  /* the saved pages, as local picture links */
  async pages(id) {
    const rec = await db.get('downloads', id); if (!rec || !('caches' in window)) return null;
    const cache = await caches.open(CACHE), out = [];
    for (let i = 0; i < rec.count; i++) { const r = await cache.match(key(id, i)); if (!r) return null; out.push(URL.createObjectURL(await r.blob())); }
    return out;
  },
  async usage() { try { return await navigator.storage.estimate(); } catch (e) { return null; } },
  /* pages left behind when the app was closed in the middle of a download: nothing points at them, so delete them */
  async sweep() {
    if (!('caches' in window)) return 0;
    const cache = await caches.open(CACHE), byId = new Map();
    for (const req of await cache.keys()) { const id = new URL(req.url).pathname.split('/')[2]; if (!byId.has(id)) byId.set(id, []); byId.get(id).push(req); }
    let n = 0;
    for (const [id, reqs] of byId) { if (dl.state.has(id) || (await db.get('downloads', id))) continue; for (const r of reqs) { await cache.delete(r); n++; } }
    return n;
  },
};

async function run() {
  if (running) return;
  running = (async () => {
    while (queue.length) {
      const id = queue.shift(), st = dl.state.get(id); if (!st) continue;
      const { c, m } = st, live = () => dl.state.get(id) === st;   // false once it is cancelled
      current = st; st.status = 'saving'; bus.emit('downloads');
      let saved = 0;
      try {
        const cache = await caches.open(CACHE);
        let at = await MD.atHome(c.id), saver = settings.get('dataSaver'), files = saver ? at.saver : at.data, bytes = 0;
        st.total = files.length;
        for (let i = 0; i < files.length; i++) {
          if (!live()) throw new Error('cancelled');
          let r = null;
          for (let t = 0; t < 3 && !(r && r.ok); t++) {
            try { r = await fetch(pageUrl(at, files[i], saver)); } catch (e) { r = null; }
            if (!(r && r.ok) && t === 0) { at = await MD.atHome(c.id, true); files = saver ? at.saver : at.data; }
          }
          if (!live()) throw new Error('cancelled');
          if (!(r && r.ok)) throw new Error('page ' + (i + 1) + ' would not download');
          const blob = await r.blob(); bytes += blob.size;
          await cache.put(key(c.id, i), new Response(blob, { headers: { 'content-type': blob.type || 'image/jpeg' } }));
          saved = st.done = i + 1; bus.emit('downloads');
        }
        if (!live()) throw new Error('cancelled');
        await db.put('downloads', { id: c.id, mangaId: m.id, title: m.title, cover: m.cover, label: chLabel(c), ch: c.ch, vol: c.vol, chTitle: c.title, groups: c.groups, lang: c.lang, count: files.length, bytes, at: Date.now(), saver });
        /* cancelled in the last moment, while it was being saved: undo that too */
        if (!live()) { await db.del('downloads', c.id); throw new Error('cancelled'); }
        dl.state.delete(id);
      } catch (e) {
        if (!live()) await purge(id, saved);
        else { st.status = 'error'; st.error = e.message; }
      }
      current = null; bus.emit('downloads');
    }
    running = null;
  })();
}

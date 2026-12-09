/* Downloads: chapter pages saved on the phone (Cache Storage), one page at a
   time, so a chapter can be read on the jeepney with no signal. */
import { MD, chLabel } from './md.js';
import { pageUrl } from './img.js';
import { db, bus, settings } from './store.js';

const CACHE = 'shiori-pages';
const key = (chId, i) => `${location.origin}/shiori-offline/${chId}/${i}`;
const queue = []; let running = null;
export const dl = {
  state: new Map(),   // chapterId -> { done, total, status: 'queued'|'saving'|'error' }
  async has(id) { return !!(await db.get('downloads', id)); },
  forManga: (mangaId) => db.by('downloads', 'manga', mangaId),
  all: () => db.all('downloads'),
  add(chapters, manga) {
    for (const c of chapters) {
      if (c.ext || dl.state.has(c.id)) continue;
      dl.state.set(c.id, { done: 0, total: c.pages || 0, status: 'queued' });
      queue.push({ c, m: manga });
    }
    bus.emit('downloads'); run();
  },
  cancel(id) { const i = queue.findIndex(j => j.c.id === id); if (i >= 0) queue.splice(i, 1); dl.state.delete(id); bus.emit('downloads'); },
  async remove(id) {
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
};
async function run() {
  if (running) return;
  running = (async () => {
    while (queue.length) {
      const { c, m } = queue.shift(); const st = dl.state.get(c.id); if (!st) continue;
      st.status = 'saving'; bus.emit('downloads');
      try {
        const cache = await caches.open(CACHE);
        let at = await MD.atHome(c.id), saver = settings.get('dataSaver'), files = saver ? at.saver : at.data, bytes = 0;
        st.total = files.length;
        for (let i = 0; i < files.length; i++) {
          if (!dl.state.has(c.id)) throw new Error('cancelled');
          let r = null;
          for (let t = 0; t < 3 && !(r && r.ok); t++) {
            try { r = await fetch(pageUrl(at, files[i], saver)); } catch (e) { r = null; }
            if (!(r && r.ok) && t === 0) { at = await MD.atHome(c.id, true); files = saver ? at.saver : at.data; }
          }
          if (!(r && r.ok)) throw new Error('page ' + (i + 1) + ' would not download');
          const blob = await r.blob(); bytes += blob.size;
          await cache.put(key(c.id, i), new Response(blob, { headers: { 'content-type': blob.type || 'image/jpeg' } }));
          st.done = i + 1; bus.emit('downloads');
        }
        await db.put('downloads', { id: c.id, mangaId: m.id, title: m.title, cover: m.cover, label: chLabel(c), ch: c.ch, vol: c.vol, chTitle: c.title, groups: c.groups, lang: c.lang, count: files.length, bytes, at: Date.now(), saver });
        dl.state.delete(c.id);
      } catch (e) {
        if (e.message !== 'cancelled') { st.status = 'error'; st.error = e.message; } else dl.state.delete(c.id);
      }
      bus.emit('downloads');
    }
    running = null;
  })();
}

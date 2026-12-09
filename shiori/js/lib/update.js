/* Checking your library for new chapters: one batched request tells us which
   manga changed, then only those get their newest chapters fetched. */
import { MD, chLabel } from './md.js';
import { db, library, settings, bus } from './store.js';
import { dl } from './offline.js';

let running = null;
export const updates = {
  list: async () => (await db.all('updates')).sort((a, b) => b.at - a.at),
  unseen: async () => (await db.all('updates')).filter(u => !u.seen).length,
  async markSeen(ids) { const all = await db.all('updates'); await db.putAll('updates', all.filter(u => !ids || ids.includes(u.id)).map(u => ({ ...u, seen: true }))); bus.emit('updates'); badge(); },
  async clear() { await db.clear('updates'); bus.emit('updates'); badge(); },
  running: () => !!running,
  check(force = false) {
    if (running) return running;
    running = (async () => {
      const items = (await library.list()).filter(i => i.shelf !== 'drop' && i.shelf !== 'done');
      if (!items.length) return 0;
      bus.emit('checking', true);
      let found = 0;
      try {
        const fresh = await MD.byIds(items.map(i => i.id));
        for (const it of items) {
          const m = fresh.get(it.id);
          if (m && !force && it.latest && m.latest === it.latest) { if (m.cover !== it.cover) await library.patch(it.id, { cover: m.cover }); continue; }
          const since = it.checkedAt || it.addedAt || 0;
          let chs = [];
          try { chs = await MD.recent(it.id, 20); } catch (e) { continue; }
          const known = new Set((await db.by('updates', 'manga', it.id)).map(u => u.id));
          const newer = chs.filter(c => Date.parse(c.at) > since && !known.has(c.id));
          if (newer.length) {
            await db.putAll('updates', newer.map(c => ({ id: c.id, mangaId: it.id, title: it.title, cover: (m && m.cover) || it.cover, label: chLabel(c), ch: c.ch, vol: c.vol, chTitle: c.title, lang: c.lang, groups: c.groups, pages: c.pages, ext: c.ext, at: Date.parse(c.at) || Date.now(), seen: false })));
            found += newer.length;
            autoDownload(it, newer, m);
          }
          await library.patch(it.id, { latest: m ? m.latest : it.latest, cover: (m && m.cover) || it.cover, status: m ? m.status : it.status, checkedAt: Date.now(), unread: (it.unread || 0) + newer.length });
        }
        settings.set('lastUpdate', Date.now());
      } finally { bus.emit('checking', false); bus.emit('updates'); badge(); }
      return found;
    })().finally(() => { running = null; });
    return running;
  },
};
/* Settings > Download new chapters: queue the new ones (one per chapter number) for titles on
   the chosen shelf. "Only on Wi-Fi" works where the phone says what it is on (Android); iPhone does not say. */
function autoDownload(it, chs, m) {
  const mode = settings.get('autoDl'); if (!mode || mode === 'off' || (mode === 'reading' && it.shelf !== 'reading')) return;
  const conn = navigator.connection; if (settings.get('autoDlWifi') && conn && (conn.type === 'cellular' || conn.saveData)) return;
  const seen = new Set(), pick = chs.filter(c => !c.ext && !seen.has(c.ch || c.id) && seen.add(c.ch || c.id))
    .sort((a, b) => (parseFloat(a.ch) || 0) - (parseFloat(b.ch) || 0)).slice(0, 6);   // the next six to read, in order
  if (pick.length) dl.add(pick.map(c => ({ ...c, mangaId: it.id })), { id: it.id, title: it.title, cover: (m && m.cover) || it.cover });
}
/* the number on the home-screen icon (works when installed, on iPhone and Android) */
export async function badge() {
  try { const n = await updates.unseen(); if (navigator.setAppBadge) { if (n) navigator.setAppBadge(n); else navigator.clearAppBadge(); } } catch (e) { /* not supported */ }
}

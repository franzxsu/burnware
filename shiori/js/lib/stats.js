/* Reading stats: pages, chapters and minutes per day, plus which genres you read. */
import { db, settings, bus } from './store.js';
import { dayKey } from './dom.js';

/* incognito: nothing is counted. Pages also count by hour of the day (h), for the night owl and early bird badges */
async function bump(fn) { if (settings.get('incognito')) return; const d = dayKey(); const row = (await db.get('stats', d)) || { d, pages: 0, chapters: 0, ms: 0, tags: {}, titles: {} }; fn(row); await db.put('stats', row); bus.emit('stats'); }
export const stats = {
  page: () => bump(r => { r.pages++; const hr = new Date().getHours(); r.h = r.h || {}; r.h[hr] = (r.h[hr] || 0) + 1; }),
  time: (ms) => bump(r => { r.ms += ms; }),
  chapter: (m) => bump(r => { r.chapters++; r.titles[m.id] = (r.titles[m.id] || 0) + 1; for (const t of (m.tags || []).map(t => t.name || t)) r.tags[t] = (r.tags[t] || 0) + 1; }),
  /* one calendar year, for Wrapped: totals, genres, titles, chapters per month, the longest run of days, the biggest day */
  async year(y) {
    const rows = (await db.all('stats')).filter(r => r.d.startsWith(y + '-')).sort((a, b) => a.d.localeCompare(b.d));
    const Y = { y, pages: 0, chapters: 0, ms: 0, tags: {}, titles: {}, months: Array(12).fill(0), days: 0, best: 0, top: null };
    let run = 0, prev = null;
    for (const r of rows) {
      Y.pages += r.pages; Y.chapters += r.chapters; Y.ms += r.ms; Y.months[+r.d.slice(5, 7) - 1] += r.chapters;
      for (const k in r.tags) Y.tags[k] = (Y.tags[k] || 0) + r.tags[k]; for (const k in r.titles) Y.titles[k] = (Y.titles[k] || 0) + r.titles[k];
      if (r.pages > 0) { Y.days++; const t = Date.parse(r.d); run = prev != null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; Y.best = Math.max(Y.best, run); prev = t; }
      if (!Y.top || r.pages > Y.top.pages) Y.top = r;
    }
    return Y;
  },
  async summary() {
    const rows = (await db.all('stats')).sort((a, b) => a.d.localeCompare(b.d));
    const tot = { pages: 0, chapters: 0, ms: 0, tags: {}, titles: {} };
    for (const r of rows) { tot.pages += r.pages; tot.chapters += r.chapters; tot.ms += r.ms; for (const k in r.tags) tot.tags[k] = (tot.tags[k] || 0) + r.tags[k]; for (const k in r.titles) tot.titles[k] = (tot.titles[k] || 0) + r.titles[k]; }
    /* streak: days in a row (ending today or yesterday) with at least one page */
    const days = new Set(rows.filter(r => r.pages > 0).map(r => r.d)); let streak = 0, best = 0, run = 0;
    for (let t = Date.now(), i = 0; i < 3650; i++, t -= 864e5) { const k = dayKey(t); if (days.has(k)) streak++; else if (i > 0 || streak) break; }
    let prev = null; for (const r of rows) { if (!r.pages) continue; const t = Date.parse(r.d); run = prev != null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
    const last30 = []; for (let i = 29; i >= 0; i--) { const k = dayKey(Date.now() - i * 864e5); const r = rows.find(x => x.d === k); last30.push({ d: k, pages: r ? r.pages : 0, chapters: r ? r.chapters : 0, ms: r ? r.ms : 0 }); }
    return { tot, streak, best, last30, days: days.size };
  },
};

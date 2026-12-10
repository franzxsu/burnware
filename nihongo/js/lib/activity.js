/* Study time, streaks and what you did each day (one row per day in IndexedDB 'stats').
   Time counts while you are actively using the app: taps less than a minute apart add up. */
import { db, bus } from './store.js';
import { dayKey } from './dom.js';

const blank = (d) => ({ d, ms: 0, speak: 0, items: 0, reviews: 0, ok: 0, bad: 0, tasks: {} });
let last = 0, pending = 0, pend = {}, timer = 0;
async function flush() {
  timer = 0;
  if (!pending && !Object.keys(pend).length) return;
  const d = dayKey(), row = (await db.get('stats', d)) || blank(d);
  row.ms += pending; pending = 0;
  for (const k in pend) { if (k.startsWith('task:')) row.tasks[k.slice(5)] = pend[k]; else row[k] = (row[k] || 0) + pend[k]; }
  pend = {};
  await db.put('stats', row); bus.emit('activity', row);
}
const soon = () => { if (!timer) timer = setTimeout(() => flush().catch(() => {}), 4000); };
export const activity = {
  touch() { const now = Date.now(); if (last && now - last < 60000) pending += now - last; last = now; soon(); },
  add(field, n = 1) { activity.touch(); pend[field] = (pend[field] || 0) + n; soon(); },
  done(task) { pend['task:' + task] = Date.now(); soon(); return flush(); },
  flush,
  async today() { await flush(); const d = dayKey(); return (await db.get('stats', d)) || blank(d); },
  /* streak: days in a row (ending today or yesterday) with at least a minute of study or anything practiced */
  async summary() {
    await flush();
    const rows = (await db.all('stats')).sort((a, b) => a.d.localeCompare(b.d));
    const active = (r) => r.ms >= 60000 || r.speak || r.items || r.reviews;
    const days = new Set(rows.filter(active).map(r => r.d));
    let streak = 0;
    for (let t = Date.now(), i = 0; i < 3650; i++, t -= 864e5) { const k = dayKey(t); if (days.has(k)) streak++; else if (i > 0 || streak) break; }
    let best = 0, run = 0, prev = null;
    for (const r of rows) { if (!active(r)) continue; const t = Date.parse(r.d); run = prev != null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
    const tot = rows.reduce((a, r) => ({ ms: a.ms + r.ms, speak: a.speak + (r.speak || 0), items: a.items + (r.items || 0), reviews: a.reviews + (r.reviews || 0), ok: a.ok + (r.ok || 0), bad: a.bad + (r.bad || 0) }), { ms: 0, speak: 0, items: 0, reviews: 0, ok: 0, bad: 0 });
    const last30 = []; for (let i = 29; i >= 0; i--) { const k = dayKey(Date.now() - i * 864e5); const r = rows.find(x => x.d === k); last30.push(r || blank(k)); }
    return { streak, best, days: days.size, tot, last30 };
  },
};
document.addEventListener('pointerdown', () => activity.touch(), { passive: true, capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { last = 0; flush().catch(() => {}); } });

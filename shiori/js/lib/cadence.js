/* When is the next chapter likely? A guess from a title's recent releases in your languages:
   releases a few hours apart count as one drop (groups often post several at once),
   the usual gap is the middle one of the last eight, and the next drop is that long after the last. */
import { MD } from './md.js';
import { kv, library, shelfOf } from './store.js';

const DAY = 864e5;
/* chs: chapters with .ch and .at. Returns { every (days), last, next (ms), regular, hiatus, due } or null */
export function estimate(chs, now = Date.now()) {
  const first = new Map();
  for (const c of chs) { const t = Date.parse(c.at); if (!t || t > now + DAY) continue; const k = c.ch || c.id; if (!first.has(k) || t < first.get(k)) first.set(k, t); }
  const drops = []; let prev = -Infinity;
  for (const t of [...first.values()].sort((a, b) => a - b)) { if (t - prev > 20 * 3.6e6) drops.push(t); prev = t; }
  if (drops.length < 4) return null;
  const ev = drops.slice(-9), gaps = [];
  for (let i = 1; i < ev.length; i++) gaps.push((ev[i] - ev[i - 1]) / DAY);
  const every = gaps.slice().sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
  const regular = gaps.filter(g => Math.abs(g - every) <= Math.max(1.5, every * 0.4)).length / gaps.length >= 0.6;
  const last = drops[drops.length - 1], next = last + every * DAY;
  const hiatus = now - last > Math.max(45, every * 3) * DAY;
  return { every, last, next, regular, hiatus, due: !hiatus && next <= now };
}
export function everyText(e) {
  const d = e.every;
  const base = d <= 1.5 ? 'about daily' : d >= 5.5 && d <= 8.5 ? 'about weekly' : d >= 12 && d <= 16 ? 'about every 2 weeks' : d >= 25 && d <= 35 ? 'about monthly' : `about every ${Math.round(d)} days`;
  return e.regular ? base : base + ', on and off';
}
const dayFmt = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
export function nextText(e) {
  if (e.hiatus) return 'Nothing new for a while: maybe on a break';
  if (e.due) return 'Next chapter is due any day';
  const days = Math.round((e.next - Date.now()) / DAY);
  return days <= 1 ? 'Next chapter expected tomorrow' : `Next chapter expected around ${dayFmt(e.next)}`;
}

/* every ongoing title in your library (not Completed or Dropped), estimated; onEach(item) as each one is ready.
   Cached for 12 hours, and sooner when the title has a new chapter. */
export async function forLibrary(onEach, alive = () => true) {
  const items = (await library.list()).filter(e => e.status !== 'completed' && e.status !== 'cancelled' && !['done', 'drop'].includes(shelfOf(e)));
  for (const it of items) {
    if (!alive()) return;
    const k = 'cad:' + it.id; let c = await kv.get(k);
    if (!c || Date.now() - c.t > 12 * 3.6e6 || c.latest !== it.latest) {
      try { c = { t: Date.now(), latest: it.latest, est: estimate(await MD.releases(it.id)) }; await kv.set(k, c); }
      catch (e) { if (!c) continue; }
    }
    if (c.est && alive()) onEach({ m: it, est: c.est });
  }
}

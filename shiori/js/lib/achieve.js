/* Achievements: badges worked out from your reading stats, library, downloads, saved pages and scores.
   Nothing extra is recorded for them except which ones you have already been told about. */
import { db, kv, library, settings, bus } from './store.js';
import { toast, debounce } from './dom.js';
import { nav } from './nav.js';

const B = (id, name, desc, icon, tier, goal, val) => ({ id, name, desc, icon, tier, goal, val });
export const BADGES = [
  B('first', 'First chapter', 'Finish a chapter', 'book', 'bronze', 1, c => c.chapters),
  B('ch100', 'Bookworm', 'Read 100 chapters', 'book', 'silver', 100, c => c.chapters),
  B('ch500', 'Devourer', 'Read 500 chapters', 'book', 'gold', 500, c => c.chapters),
  B('ch1000', 'Legend', 'Read 1,000 chapters', 'trophy', 'gold', 1000, c => c.chapters),
  B('pages', 'Page turner', 'Read 10,000 pages', 'layers', 'silver', 10000, c => c.pages),
  B('hours', 'A whole day', 'Spend 24 hours reading, all told', 'clock', 'silver', 24, c => Math.floor(c.ms / 3.6e6)),
  B('binge', 'Binge', 'Read 20 chapters in one day', 'flame', 'silver', 20, c => c.bestDay),
  B('marathon', 'Marathon', 'Read 50 chapters in one day', 'zap', 'gold', 50, c => c.bestDay),
  B('streak7', 'On a roll', 'Read 7 days in a row', 'flame', 'bronze', 7, c => c.best),
  B('streak30', 'Habit', 'Read 30 days in a row', 'flame', 'gold', 30, c => c.best),
  B('night', 'Night owl', 'Read 100 pages between midnight and 4 a.m.', 'moon', 'silver', 100, c => c.night),
  B('early', 'Early bird', 'Read 100 pages between 5 and 8 a.m.', 'sun', 'silver', 100, c => c.early),
  B('genres', 'Explorer', 'Read chapters from 15 different genres', 'globe', 'silver', 15, c => c.tags),
  B('titles', 'Sampler', 'Read chapters of 10 different titles', 'grid', 'bronze', 10, c => c.titles),
  B('lib50', 'Librarian', 'Keep 50 titles in your library', 'library', 'silver', 50, c => c.lib),
  B('done1', 'Finisher', 'Put a title on your Completed shelf', 'checks', 'bronze', 1, c => c.done),
  B('done10', 'Completionist', 'Put 10 titles on your Completed shelf', 'trophy', 'gold', 10, c => c.done),
  B('dl50', 'Prepared', 'Have 50 chapters downloaded', 'download', 'bronze', 50, c => c.dls),
  B('saved10', 'Curator', 'Save 10 pages you love', 'heart', 'bronze', 10, c => c.saved),
  B('critic', 'Critic', 'Give 20 titles a score', 'star', 'silver', 20, c => c.scored),
  B('shelf', 'Organiser', 'Make a shelf of your own', 'folder', 'bronze', 1, c => c.shelves),
];

/* every badge with how far along you are: { ...badge, v, got } */
export async function progressAll() {
  const [rows, lib, dls, saved, sc] = await Promise.all([db.all('stats'), library.list(), db.count('downloads'), kv.get('saved', []), kv.get('scores', {})]);
  const c = { pages: 0, chapters: 0, ms: 0, bestDay: 0, night: 0, early: 0, best: 0 }, tags = new Set(), titles = new Set();
  for (const r of rows) {
    c.pages += r.pages || 0; c.chapters += r.chapters || 0; c.ms += r.ms || 0; c.bestDay = Math.max(c.bestDay, r.chapters || 0);
    Object.keys(r.tags || {}).forEach(t => tags.add(t)); Object.keys(r.titles || {}).forEach(t => titles.add(t));
    for (const k in (r.h || {})) { const x = +k; if (x < 4) c.night += r.h[k]; else if (x >= 5 && x < 8) c.early += r.h[k]; }
  }
  let run = 0, prev = null;
  for (const d of rows.filter(r => r.pages > 0).map(r => r.d).sort()) { const t = Date.parse(d); run = prev != null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; c.best = Math.max(c.best, run); prev = t; }
  Object.assign(c, { tags: tags.size, titles: titles.size, lib: lib.length, done: lib.filter(e => e.shelf === 'done').length, dls, saved: (saved || []).length, scored: Object.keys(sc || {}).length, shelves: (settings.get('customShelves') || []).length });
  return BADGES.map(b => { const v = Math.max(0, Math.min(b.goal, b.val(c) || 0)); return { ...b, v, got: v >= b.goal }; });
}

/* tell you about badges you just earned. The very first time, the ones you already had are counted quietly */
let checking = false;
export async function checkNew() {
  if (checking) return []; checking = true;
  try {
    const all = await progressAll(), seenList = await kv.get('ach:seen', null), got = all.filter(b => b.got);
    if (seenList === null) {
      await kv.set('ach:seen', got.map(b => b.id));
      if (got.length) toast(`You already have ${got.length} achievement${got.length === 1 ? '' : 's'}`, { label: 'See', run: () => nav.go('/achievements') });
      return got;
    }
    const seen = new Set(seenList), fresh = got.filter(b => !seen.has(b.id));
    if (fresh.length) {
      await kv.set('ach:seen', [...seen, ...fresh.map(b => b.id)]);
      toast(fresh.length === 1 ? `Achievement unlocked: ${fresh[0].name}` : `${fresh.length} achievements unlocked`, { label: 'See', run: () => nav.go('/achievements') });
      bus.emit('achievements');
    }
    return fresh;
  } catch (e) { return []; } finally { checking = false; }
}
/* look again a few seconds after anything that could earn one */
export function watchAchievements() {
  const soon = debounce(checkNew, 4000);
  ['stats', 'library', 'saved', 'scores', 'downloads', 'settings'].forEach(ev => bus.on(ev, soon));
  setTimeout(checkNew, 6000);
}

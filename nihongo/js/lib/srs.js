/* Your review cards (grammar now; vocabulary and kanji join later), scheduled with FSRS (fsrs.js).
   A card: { id, deck, state, step, s, d, due, last, reps, lapses, added } in the 'srs' store.
   "Due" means: a review card due any time today, or a learning card due within the next 20 minutes. */
import { db, bus } from './store.js';
import { scheduler, newCard, AGAIN, HARD, GOOD, EASY, REVIEW } from './fsrs.js';

/* the fuzz (a little randomness so cards learned together don't stay bunched) is seeded by the card and its
   review count, so the interval shown on a button is exactly the one you get */
const seed = (str) => { let a = 2166136261; for (let i = 0; i < str.length; i++) a = Math.imul(a ^ str.charCodeAt(i), 16777619); return () => { a = Math.imul(a ^ (a >>> 15), 2246822507); a = Math.imul(a ^ (a >>> 13), 3266489909); a ^= a >>> 16; return (a >>> 0) / 4294967296; }; };
const fsrsFor = (c) => scheduler({ retention: 0.9, random: seed(c.id + ':' + (c.reps || 0)) });
const fsrs = scheduler({ retention: 0.9 });
const AHEAD = 20 * 60e3;
const endOfDay = (now) => { const d = new Date(now); d.setHours(23, 59, 59, 999); return +d; };
export const isDue = (c, now = Date.now()) => c.state === REVIEW ? c.due <= endOfDay(now) : c.due <= now + AHEAD;

export const srs = {
  get: (id) => db.get('srs', id),
  deck: (deck) => db.by('srs', 'deck', deck),
  async add(id, deck, now = Date.now()) {
    const had = await db.get('srs', id);
    if (had) return had;
    const c = { id, deck, ...newCard(now), reps: 0, lapses: 0, added: now };
    await db.put('srs', c); bus.emit('srs', id);
    return c;
  },
  /* g: 1 Again · 2 Hard · 3 Good · 4 Easy */
  async rate(id, g, now = Date.now()) {
    const c = await db.get('srs', id);
    if (!c) return null;
    const n = { ...c, ...fsrsFor(c).review(c, g, now), reps: (c.reps || 0) + 1, lapses: (c.lapses || 0) + (g === AGAIN && c.state === REVIEW ? 1 : 0) };
    await db.put('srs', n); bus.emit('srs', id);
    return n;
  },
  async remove(id) { await db.del('srs', id); bus.emit('srs', id); },
  /* when each grade would bring the card back, in ms from now (a card that isn't in the deck yet counts as new) */
  async preview(card, now = Date.now()) {
    const c = card && card.state ? card : { reps: 0, ...newCard(now), ...(card || {}) };
    const f = fsrsFor(c), out = {};
    for (const g of [AGAIN, HARD, GOOD, EASY]) out[g] = f.review(c, g, now).due - now;
    return out;
  },
  async due(deck, now = Date.now()) {
    const cards = deck ? await db.by('srs', 'deck', deck) : await db.all('srs');
    return cards.filter(c => isDue(c, now)).sort((a, b) => a.due - b.due);
  },
  /* how many cards come due on each of the next n days (index 0 = today, including overdue ones) */
  async forecast(deck, n = 7, now = Date.now()) {
    const cards = deck ? await db.by('srs', 'deck', deck) : await db.all('srs'), out = Array(n).fill(0);
    const day0 = new Date(now); day0.setHours(0, 0, 0, 0);
    for (const c of cards) { const k = Math.max(0, Math.floor((c.due - day0) / 864e5)); if (k < n) out[k]++; }
    return out;
  },
  retrievability: (c, now = Date.now()) => fsrs.retrievability(c, now),
};
/* words for how well you know a card */
export function level(c) {
  if (!c) return { key: 'new', label: 'New' };
  if (c.state !== REVIEW) return { key: 'learning', label: 'Learning' };
  if (c.s >= 21) return { key: 'known', label: 'Known' };
  return { key: 'review', label: 'Reviewing' };
}
export function untilText(t, now = Date.now()) {
  const ms = t - now;
  if (ms <= 60e3) return 'now';
  if (ms < 3600e3) return `in ${Math.round(ms / 60e3)} min`;
  if (ms < 864e5) return `in ${Math.round(ms / 3600e3)} h`;
  const d = Math.round(ms / 864e5);
  return d === 1 ? 'tomorrow' : `in ${d} days`;
}

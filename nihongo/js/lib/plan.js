/* Today's plan: 15–20 minutes (Settings → Daily plan), picked fresh each day and the same all day.
   Each task has a key; screens call activity.done(key) when you finish that kind of practice.
   Grammar reviews come first (they're what keeps things from slipping), then a new grammar point,
   then speaking, because conversation is the weak spot. */
import { trip, seeded } from './data.js';
import { settings } from './store.js';
import { dayKey } from './dom.js';
import { srs } from './srs.js';
import { grammar, cardId } from './grammar.js';
import { plain } from './ruby.js';

const NUM_MODES = [['price', 'Prices: listen'], ['counter', 'Counters'], ['time', 'Times'], ['date', 'Dates']];
export async function todayPlan() {
  const rnd = seeded(dayKey());
  const [idx, due, cards, pts] = await Promise.all([trip.index(), srs.due('grammar'), srs.deck('grammar'), grammar.all()]);
  const sit = idx[Math.floor(rnd() * idx.length)];
  const nm = NUM_MODES[Math.floor(rnd() * NUM_MODES.length)];
  const goal = +settings.get('goal') || 20, per = +settings.get('newGrammar') || 2;
  const have = new Set(cards.map(c => c.id)), nxt = pts.find(p => !have.has(cardId(p.id)));
  const tasks = [];
  if (due.length) tasks.push({ key: 'review', ic: 'cards', title: `Grammar reviews (${due.length})`, sub: 'What’s due today', min: Math.min(8, Math.max(2, Math.round(due.length * 0.4))), href: '#/gq/review' });
  if (nxt) tasks.push({ key: 'grammar', ic: 'book', title: per > 1 ? `${per} new grammar points` : 'A new grammar point', sub: `Next: ${plain(nxt.p)} (${nxt.m})`, min: 3 * per, href: '#/gp/' + nxt.id });
  tasks.push(
    { key: 'quick', ic: 'bolt', title: 'Quick response', sub: '10 everyday lines: answer naturally, fast', min: 4, href: '#/quick' },
    { key: 'qa', ic: 'mic', title: 'Answer the question', sub: 'Out loud, in your own words', min: 5, href: '#/qa/all' },
    { key: 'listen', ic: 'ear', title: 'What did they just say?', sub: `Polite staff Japanese · ${sit.title}`, min: 4, href: `#/sit/${sit.id}/listen` },
    { key: 'sayit', ic: 'swap', title: 'Say it in Japanese', sub: '10 phrases from English', min: 3, href: '#/sayit' },
    { key: 'numbers', ic: 'yen', title: `Numbers: ${nm[1]}`, sub: '10 rounds', min: 3, href: `#/numbers/${nm[0]}` });
  let total = 0; const out = [];
  for (const t of tasks) { if (total + t.min > goal + 2 && out.length >= 2) break; out.push(t); total += t.min; }
  return { tasks: out, goal };
}

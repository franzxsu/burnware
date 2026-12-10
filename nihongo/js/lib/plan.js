/* Today's plan: 15–20 minutes (Settings → Daily plan), picked fresh each day and the same all day.
   Each task has a key; screens call activity.done(key) when you finish that kind of practice.
   Speaking gets a slot every day because it's the weak spot. N3 grammar and reviews join as they land. */
import { trip, seeded } from './data.js';
import { settings } from './store.js';
import { dayKey } from './dom.js';

const NUM_MODES = [['price', 'Prices: listen'], ['counter', 'Counters'], ['time', 'Times'], ['date', 'Dates']];
export async function todayPlan() {
  const rnd = seeded(dayKey());
  const idx = await trip.index();
  const sit = idx[Math.floor(rnd() * idx.length)];
  const nm = NUM_MODES[Math.floor(rnd() * NUM_MODES.length)];
  const goal = +settings.get('goal') || 20;
  const extra = (window.__planExtra || []).map(f => f(rnd)).filter(Boolean);   /* grammar, reviews… add themselves */
  const tasks = [
    ...extra,
    { key: 'quick', ic: 'bolt', title: 'Quick response', sub: '10 everyday lines: answer naturally, fast', min: 4, href: '#/quick' },
    { key: 'qa', ic: 'mic', title: 'Answer the question', sub: 'Out loud, in your own words', min: 5, href: '#/qa/all' },
    { key: 'listen', ic: 'ear', title: 'What did they just say?', sub: `Polite staff Japanese · ${sit.title}`, min: 4, href: `#/sit/${sit.id}/listen` },
    { key: 'sayit', ic: 'swap', title: 'Say it in Japanese', sub: '10 phrases from English', min: 3, href: '#/sayit' },
    { key: 'numbers', ic: 'yen', title: `Numbers: ${nm[1]}`, sub: '10 rounds', min: 3, href: `#/numbers/${nm[0]}` },
  ];
  let total = 0; const out = [];
  for (const t of tasks) { if (total + t.min > goal + 2 && out.length >= 2) break; out.push(t); total += t.min; }
  return { tasks: out, goal };
}

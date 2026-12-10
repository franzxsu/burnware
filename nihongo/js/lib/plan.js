/* Today's plan: 15–20 minutes, picked fresh each day (the same picks all day long).
   Each task has a key; screens call activity.done(key) when you finish that kind of practice. */
import { trip, seeded, shuffle } from './data.js';
import { marks, settings } from './store.js';
import { dayKey } from './dom.js';

const NUM_MODES = [['price', 'Prices: listen'], ['counter', 'Counters'], ['time', 'Times'], ['date', 'Dates'], ['say', 'Prices: say it']];
export async function todayPlan() {
  const rnd = seeded(dayKey());
  const idx = await trip.index(), all = await marks.all();
  const doneRp = new Set(all.filter(m => m.kind === 'rp').map(m => m.id.split('.')[0]));
  /* the situation of the day: one you haven't role-played yet, else any; during the trip, keep cycling */
  const fresh = idx.filter(s => !doneRp.has(s.id)), pickFrom = fresh.length ? fresh : idx;
  const sit = pickFrom[Math.floor(rnd() * pickFrom.length)];
  const s = await trip.get(sit.id);
  const rpN = Math.floor(rnd() * s.rp.length);
  const nm = NUM_MODES[Math.floor(rnd() * NUM_MODES.length)];
  const goal = +settings.get('goal') || 20;
  const tasks = [
    { key: 'trip', ic: s.icon || 'chat', title: `Role-play: ${s.rp[rpN].title}`, sub: s.title, min: 5, href: `#/rp/${s.id}/${rpN}` },
    { key: 'listen', ic: 'ear', title: 'What did they just say?', sub: `Listening drill · ${s.title}`, min: 4, href: `#/sit/${s.id}/listen` },
    { key: 'shadow', ic: 'repeat', title: 'Shadow today’s lines', sub: 'Out loud, hands-free', min: 4, href: `#/shadow/${s.id}` },
    { key: 'numbers', ic: 'yen', title: `Numbers: ${nm[1]}`, sub: '10 rounds', min: 3, href: `#/numbers/${nm[0]}` },
  ];
  if (goal >= 20) tasks.push({ key: 'signs', ic: 'sign', title: 'Sign quiz', sub: '15 signs you will see', min: 3, href: '#/signs/quiz' });
  return { sit: s, tasks: tasks.slice(0, goal <= 10 ? 3 : goal <= 15 ? 4 : 5), goal };
}
export { shuffle };

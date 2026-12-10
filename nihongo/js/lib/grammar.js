/* N3 grammar data (built by tools/build_grammar.py) and the three kinds of question made from it:
   fill   — pick the grammar that fits the gap (the wrong answers were written by hand)
   order  — put the pieces of the sentence in order (like JLPT N3 文法 問題2)
   meaning — match the pattern and its meaning */
import { load, shuffle } from './data.js';

export const grammar = {
  index: () => load('grammar/index.json'),
  group: (gid) => load(`grammar/${gid}.json`),
  async all() { const idx = await grammar.index(); return idx.groups.flatMap(g => g.points.map(p => ({ ...p, gid: g.id }))); },
  async find(pid) {
    const idx = await grammar.index();
    const g = idx.groups.find(x => x.points.some(p => p.id === pid));
    if (!g) return null;
    const full = await grammar.group(g.id);
    return { group: full, point: full.points.find(p => p.id === pid), index: idx };
  },
};
export const cardId = (pid) => 'g:' + pid;
export const pidOf = (cid) => cid.slice(2);

/* the questions one grammar point can make; `others` = other points (with p and m) for the meaning question */
export function questions(point, others, rnd = Math.random) {
  const qs = [];
  for (const x of point.ex) {
    if (x.opts && x.opts.length >= 2) qs.push({ type: 'fill', point, x });
    if (x.ch) qs.push({ type: 'order', point, x });
  }
  const pool = shuffle(others.filter(o => o.id !== point.id && o.m !== point.m), rnd).slice(0, 3);
  if (pool.length === 3) qs.push({ type: 'meaning', point, pool, flip: rnd() < 0.5 });
  return qs;
}
/* a set of questions for practicing one point: every fill-in, two word-order, one meaning */
export function practiceSet(point, others) {
  const qs = questions(point, others);
  const fills = qs.filter(q => q.type === 'fill'), orders = shuffle(qs.filter(q => q.type === 'order')).slice(0, 2), mean = qs.filter(q => q.type === 'meaning');
  return [...mean, ...shuffle([...fills, ...orders])].slice(0, 5);
}
/* one question for a review: rotate the kind so you meet the point from different sides */
export function reviewQuestion(point, others, reps = 0) {
  const qs = questions(point, others);
  const want = ['fill', 'order', 'meaning'][reps % 3];
  const pick = qs.filter(q => q.type === want);
  return (pick.length ? shuffle(pick) : shuffle(qs))[0];
}
/* which pieces of an example go in the word-order question: four around the answer */
export function orderWindow(x, rnd = Math.random) {
  const n = x.ch.length, size = Math.min(4, n);
  const lo = Math.max(0, x.ai - size + 1), hi = Math.min(x.ai, n - size);
  const start = lo + Math.floor(rnd() * (hi - lo + 1));
  return { before: x.ch.slice(0, start), pieces: x.ch.slice(start, start + size), after: x.ch.slice(start + size) };
}

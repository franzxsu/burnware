/* Today's plan: 15–20 minutes (Settings → Daily plan), picked fresh each day and the same all day.
   Each task has a key; screens call activity.done(key) when you finish that kind of practice.
   Reviews always come first (they keep what you've learned from slipping) and speaking always gets a slot
   (it's the weak spot); new grammar, words and kanji fill the rest of your minutes. */
import { trip, seeded } from './data.js';
import { settings } from './store.js';
import { dayKey } from './dom.js';
import { srs } from './srs.js';
import { grammar, cardId } from './grammar.js';
import { vocab, kanji, wordCard, kanjiCard } from './vocab.js';
import { plain } from './ruby.js';
import { reading, typeLabel } from './reading.js';

const NUM_MODES = [['price', 'Prices: listen'], ['counter', 'Counters'], ['time', 'Times'], ['date', 'Dates']];
const SPEAK = [
  { key: 'quick', ic: 'bolt', title: 'Quick response', sub: '10 everyday lines: answer naturally, fast', min: 4, href: '#/quick' },
  { key: 'qa', ic: 'mic', title: 'Answer the question', sub: 'Out loud, in your own words', min: 5, href: '#/qa/all' },
  { key: 'sayit', ic: 'swap', title: 'Say it in Japanese', sub: '10 phrases from English', min: 3, href: '#/sayit' },
];
export async function todayPlan() {
  const day = dayKey(), rnd = seeded(day);
  const [idx, gDue, vDue, kDue, gC, vC, kC, pts, words, kjs, ridx, rdone] = await Promise.all([trip.index(), srs.due('grammar'), srs.due('vocab'), srs.due('kanji'),
    srs.deck('grammar'), srs.deck('vocab'), srs.deck('kanji'), grammar.all(), vocab.words().catch(() => []), kanji.all().catch(() => []),
    reading.index().catch(() => ({ passages: [] })), reading.results().catch(() => new Map())]);
  const sit = idx[Math.floor(rnd() * idx.length)], nm = NUM_MODES[Math.floor(rnd() * NUM_MODES.length)];
  const goal = +settings.get('goal') || 20, perG = +settings.get('newGrammar') || 2, perW = +settings.get('newWords') || 10, perK = +settings.get('newKanji') || 5;
  const has = (cards) => new Set(cards.map(c => c.id));
  const gHas = has(gC), vHas = has(vC), kHas = has(kC);
  const nxtG = pts.find(p => !gHas.has(cardId(p.id))), nxtW = words.filter(w => !vHas.has(wordCard(w.id))).slice(0, 3), nxtK = kjs.filter(k => k.lv === 'N3' && !kHas.has(kanjiCard(k.c))).slice(0, perK);
  const due = gDue.length + vDue.length + kDue.length;
  const parts = [gDue.length && `${gDue.length} grammar`, vDue.length && `${vDue.length} words`, kDue.length && `${kDue.length} kanji`].filter(Boolean);
  const must = [], extra = [];
  if (due || gC.length + vC.length + kC.length) must.push({ key: 'reviews', ic: 'cards', title: due ? `Reviews (${due})` : 'Reviews', sub: due ? parts.join(' · ') : 'Nothing due right now', min: Math.min(10, Math.max(2, Math.round(due * 0.25))), href: '#/review', done: !due });
  const speak = SPEAK[Math.floor(Date.parse(day) / 864e5) % SPEAK.length];
  must.push(speak);
  if (nxtG) extra.push({ key: 'grammar', ic: 'book', title: perG > 1 ? `${perG} new grammar points` : 'A new grammar point', sub: `Next: ${plain(nxtG.p)} (${nxtG.m})`, min: 3 * perG, href: '#/gp/' + nxtG.id });
  if (nxtW.length) extra.push({ key: 'words', ic: 'cards', title: `${perW} new words`, sub: 'Next: ' + nxtW.map(w => plain(w.w)).join('、') + '…', min: Math.ceil(perW / 2), href: '#/cards/vocab/learn' });
  /* new kanji and a reading passage take turns at the front, so a short day still gets each every other day */
  const nxtR = ridx.passages.find(x => !rdone.has(x.id));
  const rTask = nxtR && { key: 'reading', ic: 'note', title: 'Read: ' + plain(nxtR.title), sub: `${typeLabel(nxtR.type)} · ${nxtR.nq} questions · tap any word`, min: 5, href: '#/r/' + nxtR.id };
  const kTask = nxtK.length && { key: 'kanji', ic: 'pen', title: `${perK} new kanji`, sub: 'Next: ' + nxtK.map(k => k.c).join(' '), min: perK, href: '#/cards/kanji/learn' };
  extra.push(...(Math.floor(Date.parse(day) / 864e5) % 2 ? [kTask, rTask] : [rTask, kTask]).filter(Boolean));
  extra.push({ key: 'listen', ic: 'ear', title: 'What did they just say?', sub: `Polite staff Japanese · ${sit.title}`, min: 4, href: `#/sit/${sit.id}/listen` },
    { key: 'numbers', ic: 'yen', title: `Numbers: ${nm[1]}`, sub: '10 rounds', min: 3, href: `#/numbers/${nm[0]}` });
  let total = must.reduce((n, t) => n + t.min, 0);
  const picked = new Set(must);
  for (const t of extra) { if (total + t.min > goal + 2) continue; picked.add(t); total += t.min; }
  const order = ['reviews', 'grammar', 'words', 'kanji', 'reading', 'quick', 'qa', 'sayit', 'listen', 'numbers'];
  return { tasks: [...picked].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)), goal };
}

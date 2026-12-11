/* Review: everything that's due today (grammar, words, kanji) in one place, scheduled by FSRS so you see
   each thing just before you'd forget it.
   #/review */
import { h, icon, btn } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { srs, level, untilText } from '../lib/srs.js';
import { grammar } from '../lib/grammar.js';
import { vocab, kanji, DECKS } from '../lib/vocab.js';
import { topbar, section } from './parts.js';
import { levelDot } from './gparts.js';

const START = { grammar: '/gq/review', vocab: '/cards/vocab/review', kanji: '/cards/kanji/review' };
const LEARN = { grammar: '/g', vocab: '/cards/vocab/learn', kanji: '/cards/kanji/learn' };

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'Review', large: true, sub: 'A few minutes a day keeps it all fresh' });
  const decks = Object.keys(DECKS);
  const [dues, cardsBy, fcs, totals] = await Promise.all([
    Promise.all(decks.map(d => srs.due(d))), Promise.all(decks.map(d => srs.deck(d))), Promise.all(decks.map(d => srs.forecast(d, 7))),
    Promise.all([grammar.all().then(x => x.length), vocab.words().then(x => x.length).catch(() => 0), kanji.all().then(x => x.filter(k => k.lv === 'N3').length).catch(() => 0)])]);
  const due = dues.reduce((n, d) => n + d.length, 0), started = cardsBy.reduce((n, c) => n + c.length, 0);
  root.append(bar);
  if (due) {
    const first = decks.find((d, i) => dues[i].length);
    root.append(h('div.rhero', h('div.rnum', String(due)), h('div', h('b', due === 1 ? 'card due' : 'cards due'), h('small', `About ${Math.max(1, Math.round(due * 0.25))} min`)),
      btn('btn primary', icon('cards', 18) + 'Start', () => nav.go(START[first]))));
  } else {
    const soon = cardsBy.flat().sort((a, b) => a.due - b.due)[0];
    root.append(h('div.rhero.calm', h('div.rnum', '✓'), h('div', h('b', started ? 'All caught up' : 'Nothing to review yet'), h('small', soon ? 'Next review ' + untilText(soon.due) : 'Learn some grammar, words or kanji and they show up here.'))));
  }
  /* each deck: what's due, how well you know it */
  root.append(section('Your decks', null, h('div.rdecks', decks.map((d, i) => {
    const by = { learning: 0, review: 0, known: 0 };
    cardsBy[i].forEach(c => { const k = level(c).key; if (k in by) by[k]++; });
    return h('div.rdeck',
      h('div.rdeck-top', h('span', { html: icon(DECKS[d].icon, 20) }), h('b', DECKS[d].name), h('small', `${cardsBy[i].length} of ${totals[i]} started`)),
      h('div.rlevels.mini', [['learning', 'Learning'], ['review', 'Reviewing'], ['known', 'Known']].map(([k, t]) => h('div', levelDot(k), h('b', String(by[k])), h('small', t)))),
      h('div.cta-row', dues[i].length ? btn('btn primary', `Review ${dues[i].length}`, () => nav.go(START[d])) : null, btn('btn ghost', icon('plus', 18) + 'Learn new', () => nav.go(LEARN[d]))));
  })), 'cards'));
  /* the next seven days, all decks together */
  const fc = [...Array(7).keys()].map(k => fcs.reduce((n, f) => n + f[k], 0));
  const names = [...Array(7).keys()].map(k => { const d = new Date(); d.setDate(d.getDate() + k); return k === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' }); });
  const top = Math.max(1, ...fc);
  root.append(section('Coming up', null, fc.every(n => !n) ? h('p.hint', { style: { padding: '0 18px' } }, 'Nothing scheduled this week yet.') : h('div.fcast', fc.map((n, k) => h('div.fcol', h('b', n ? String(n) : ''), h('i', { style: { height: Math.round(n / top * 64) + 'px' } }), h('small', names[k])))), 'calendar'));
  root.append(section('Extra practice', null, h('div.modes',
    h('a.mode', { href: '#/gq/mix', html: `${icon('shuffle')}<span>Mixed grammar quiz<small>10 questions from the points you’ve started (doesn’t change your schedule)</small></span>${icon('chevR', 18)}` }),
    h('a.mode', { href: '#/v', html: `${icon('cards')}<span>Browse the words<small>Search all N3 vocabulary</small></span>${icon('chevR', 18)}` }),
    h('a.mode', { href: '#/k', html: `${icon('pen')}<span>Kanji and stroke order<small>N3, N4 and N5 kanji</small></span>${icon('chevR', 18)}` })), 'quiz'));
  root.append(h('p.foot', 'Reviews are scheduled with FSRS, the same algorithm Anki uses.'));
  ctx.restore();
  return () => bar._off && bar._off();
}

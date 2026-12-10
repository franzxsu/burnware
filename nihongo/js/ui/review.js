/* Review: what's due today, in one place, scheduled by FSRS so you see each thing just before you'd forget it.
   Grammar now; vocabulary and kanji join here when they land.
   #/review */
import { h, icon, btn } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { srs, level, untilText } from '../lib/srs.js';
import { grammar } from '../lib/grammar.js';
import { topbar, section } from './parts.js';
import { levelDot } from './gparts.js';
import { nextNew } from './grammar.js';

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'Review', large: true, sub: 'A few minutes a day keeps it all fresh' });
  const [due, cards, fc, all] = await Promise.all([srs.due('grammar'), srs.deck('grammar'), srs.forecast('grammar', 7), grammar.all()]);
  root.append(bar);
  if (due.length) {
    root.append(h('div.rhero', h('div.rnum', String(due.length)), h('div', h('b', due.length === 1 ? 'grammar point due' : 'grammar points due'), h('small', `About ${Math.max(1, Math.round(due.length * 0.4))} min`)),
      btn('btn primary', icon('cards', 18) + 'Start', () => nav.go('/gq/review'))));
  } else {
    const soon = cards.slice().sort((a, b) => a.due - b.due)[0], nxt = await nextNew();
    root.append(h('div.rhero.calm', h('div.rnum', '✓'), h('div', h('b', cards.length ? 'All caught up' : 'Nothing to review yet'), h('small', soon ? 'Next review ' + untilText(soon.due) : 'Learn a grammar point and it shows up here.')),
      nxt ? btn('btn ghost', icon('plus', 18) + 'Learn', () => nav.go('/gp/' + nxt.id)) : null));
  }
  /* the next seven days */
  const names = [...Array(7).keys()].map(k => { const d = new Date(); d.setDate(d.getDate() + k); return k === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' }); });
  const top = Math.max(1, ...fc);
  root.append(section('Coming up', null, fc.every(n => !n) ? h('p.hint', { style: { padding: '0 18px' } }, 'Nothing scheduled this week yet.') : h('div.fcast', fc.map((n, k) => h('div.fcol', h('b', n ? String(n) : ''), h('i', { style: { height: Math.round(n / top * 64) + 'px' } }), h('small', names[k])))), 'calendar'));
  /* how well you know the grammar */
  const by = { new: all.length - cards.length, learning: 0, review: 0, known: 0 };
  cards.forEach(c => by[level(c).key]++);
  root.append(section('N3 grammar', '#/g', h('div.rlevels', [['new', 'New'], ['learning', 'Learning'], ['review', 'Reviewing'], ['known', 'Known']].map(([k, t]) => h('div', levelDot(k), h('b', String(by[k])), h('small', t)))), 'book'));
  root.append(section('Extra practice', null, h('div.modes',
    h('a.mode', { href: '#/gq/mix', html: `${icon('shuffle')}<span>Mixed grammar quiz<small>10 questions from the points you’ve started</small></span>${icon('chevR', 18)}` }),
    h('a.mode', { href: '#/g', html: `${icon('book')}<span>Quiz one group<small>Open a group in Grammar, then “Quiz me”</small></span>${icon('chevR', 18)}` })), 'quiz'));
  root.append(h('p.foot', 'Vocabulary and kanji reviews will join this tab next. Reviews are scheduled with FSRS, the same algorithm Anki uses.'));
  ctx.restore();
  return () => bar._off && bar._off();
}

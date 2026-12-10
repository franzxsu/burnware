/* Out and about: everyday situations in Japan (shops, trains, restaurants…) with what you say, what staff say
   to you, role-plays, plus signs, numbers, your saved phrases and the emergency card. Reached from Speak. */
import { h, icon, esc } from '../lib/dom.js';
import { trip } from '../lib/data.js';
import { marks } from '../lib/store.js';
import { topbar, section } from './parts.js';
import { rubyHTML } from '../lib/ruby.js';

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'Out and about', back: '/speak', sub: 'Shops, trains, restaurants, hotels…' });
  const tool = (href, ic, label, hint, cls = '') => h('a.tool' + cls, { href, html: `${icon(ic)}<span>${esc(label)}<small>${esc(hint)}</small></span>` });
  root.append(bar,
    h('div.tools',
      tool('#/signs', 'sign', 'Signs & kanji', 'What the signs say'),
      tool('#/numbers', 'yen', 'Numbers', 'Prices, times, counters'),
      tool('#/saved', 'star', 'My phrases', 'Saved for the trip'),
      tool('#/emergency', 'alert', 'Emergency', '110 · 119 · help', '.warn'),
      tool('#/emergency?allergy=1', 'utensils', 'Allergy card', 'Show it at restaurants'),
      tool('#/shadow/all', 'repeat', 'Shadow it all', 'Hands-free listening')));
  const grid = h('div.sits');
  root.append(section('Situations', null, grid, 'store'));
  const [idx, all] = await Promise.all([trip.index(), marks.all()]);
  const done = new Set(all.filter(m => m.kind === 'rp' && m.ok).map(m => m.id.split('.')[0]));
  for (const s of idx) {
    grid.append(h('a.sit', { href: `#/sit/${s.id}` },
      h('span', { html: icon(s.icon, 26) }), h('b', s.title), h('span.jp', { lang: 'ja', html: rubyHTML(s.jp) }),
      h('small', `${s.n.say + s.n.hear} phrases · ${s.n.rp} role-play${s.n.rp === 1 ? '' : 's'}`), done.has(s.id) ? h('span.done', '✓') : null));
  }
  root.append(h('p.foot', 'Every line is natural, current Japanese. Polite (です/ます) unless marked casual. Staff keigo is marked keigo.'));
  ctx.restore();
  return () => bar._off && bar._off();
}

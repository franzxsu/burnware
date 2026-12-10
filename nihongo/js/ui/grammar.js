/* N3 grammar: every group with your progress, the next new point to learn, and reviews that are due.
   #/g            all groups
   #/g/<group>    the points in one group */
import { h, icon, btn, esc } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { grammar, cardId } from '../lib/grammar.js';
import { srs, level } from '../lib/srs.js';
import { rubyHTML } from '../lib/ruby.js';
import { topbar, section, empty } from './parts.js';
import { useBadge, levelDot } from './gparts.js';

const cardsById = async () => new Map((await srs.deck('grammar')).map(c => [c.id, c]));
/* the next point you haven't started, in the order of the groups */
export async function nextNew() {
  const cards = await cardsById();
  return (await grammar.all()).find(p => !cards.has(cardId(p.id))) || null;
}

export async function render(ctx) {
  const { root, params } = ctx;
  return params[0] ? groupPage(ctx, params[0]) : home(ctx);
  async function home() {
    const [idx, cards, due] = await Promise.all([grammar.index(), cardsById(), srs.due('grammar')]);
    const total = idx.groups.reduce((n, g) => n + g.points.length, 0);
    const bar = topbar({ title: 'Grammar', back: '/n3', sub: `N3 · ${total} points · ${cards.size} started` });
    root.append(bar);
    const nxt = idx.groups.flatMap(g => g.points).find(p => !cards.has(cardId(p.id)));
    root.append(h('div.gtop',
      nxt ? h('a.gnext', { href: '#/gp/' + nxt.id }, h('small', 'Next new point'), h('div.jp', { lang: 'ja', html: rubyHTML(nxt.p) }), h('span', nxt.m), h('b', { html: 'Learn it' + icon('chevR', 16) })) : h('div.gnext', h('small', 'All points started'), h('span', 'Every N3 point is in your reviews. Keep them fresh.')),
      due.length ? btn('btn primary', icon('cards', 18) + `Review ${due.length} due`, () => nav.go('/gq/review')) : h('p.hint', { style: { padding: '0 4px' } }, 'No grammar reviews due. Learn a new point, or quiz yourself on a group.')));
    root.append(section('Groups', null, h('div.ggroups', idx.groups.map(g => {
      const n = g.points.filter(p => cards.has(cardId(p.id))).length;
      return h('a.ggroup', { href: '#/g/' + g.id },
        h('div', h('b', g.title), h('small.jp', { lang: 'ja', html: rubyHTML(g.jp) }), h('div.gbar', h('i', { style: { width: Math.round(n / g.points.length * 100) + '%' } }))),
        h('span.gcount', `${n}/${g.points.length}`));
    })), 'book'));
    root.append(h('p.foot', 'There is no official N3 grammar list: the JLPT hasn’t published one since 2010. These points follow the common N3 prep books, plus the spoken forms you’ll hear every day.'));
    ctx.restore();
    return () => bar._off && bar._off();
  }
  async function groupPage(_, gid) {
    const g = await grammar.group(gid).catch(() => null);
    if (!g) { root.append(topbar({ title: 'Grammar', back: '/g' }), empty('book', 'Not found')); return; }
    const cards = await cardsById();
    const bar = topbar({ title: g.title, back: '/g', sub: `${g.points.length} points` });
    root.append(bar, h('div.gabout', h('div.jp', { lang: 'ja', html: rubyHTML(g.jp) }), h('p', g.about)),
      h('div.cta-row', btn('btn primary', icon('shuffle', 18) + 'Quiz me on this group', () => nav.go('/gq/group/' + g.id))),
      h('div.glist', g.points.map(p => {
        const c = cards.get(cardId(p.id)), lv = level(c);
        return h('a.grow', { href: '#/gp/' + p.id }, levelDot(lv.key), h('div', h('div.jp', { lang: 'ja', html: rubyHTML(p.p) }), h('small', p.m)), p.use !== 'everyday' ? useBadge(p.use) : null, h('span', { html: icon('chevR', 16) }));
      })),
      h('div.glegend', ['new', 'learning', 'review', 'known'].map(k => h('span', levelDot(k), esc({ new: 'New', learning: 'Learning', review: 'Reviewing', known: 'Known' }[k])))));
    ctx.restore();
    return () => bar._off && bar._off();
  }
}

/* One grammar point: the pattern, how to make it, what it means, what not to mix it up with, and examples
   (casual and polite, with audio). Then practice it, and it joins your reviews.
   #/gp/<point id> */
import { h, icon, btn, toast, menu, ask } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { grammar, cardId } from '../lib/grammar.js';
import { srs, level, untilText } from '../lib/srs.js';
import { EASY } from '../lib/fsrs.js';
import { marks } from '../lib/store.js';
import { topbar, empty } from './parts.js';
import { pointBody, patternText, levelDot } from './gparts.js';

export async function render(ctx) {
  const { root, params } = ctx;
  const found = await grammar.find(params[0]);
  if (!found) { root.append(topbar({ title: 'Grammar', back: '/g' }), empty('book', 'Not found', 'That grammar point doesn’t exist.')); return; }
  const { group, point: p } = found;
  const i = group.points.indexOf(p), prev = group.points[i - 1], next = group.points[i + 1];
  const bar = topbar({ title: patternText(p), back: '/g/' + group.id, sub: group.title, actions: [btn('icon-btn', icon('dots'), () => more(), { 'aria-label': 'More' })] });
  const status = h('div.gstatus');
  root.append(bar, ...pointBody(p), status,
    h('div.gnav', prev ? h('a.gnav-a', { href: '#/gp/' + prev.id, html: icon('back', 16) + `<span>${patternText(prev)}</span>` }) : h('span'), next ? h('a.gnav-a.next', { href: '#/gp/' + next.id, html: `<span>${patternText(next)}</span>` + icon('chevR', 16) }) : h('span')));
  marks.patch(p.id, m => { m.seen++; }, 'grammar').catch(() => {});

  async function paint() {
    const c = await srs.get(cardId(p.id)), lv = level(c);
    status.replaceChildren(
      h('div.gstate', levelDot(lv.key), h('span', c ? `${lv.label} · next review ${untilText(c.due)}` : 'Not in your reviews yet')),
      h('div.cta-row', btn('btn primary', icon('quiz', 18) + (c ? 'Practice again' : 'Practice it'), () => nav.go('/gq/learn/' + p.id)),
        c ? null : btn('btn ghost', icon('check', 18) + 'I know this one', async () => { await srs.add(cardId(p.id), 'grammar'); await srs.rate(cardId(p.id), EASY); toast('Added. It comes back in about a week to check.'); paint(); })));
  }
  function more() {
    menu(patternText(p), [
      { label: 'Practice it', icon: 'quiz', run: () => nav.go('/gq/learn/' + p.id) },
      { label: 'Quiz me on this group', icon: 'shuffle', run: () => nav.go('/gq/group/' + group.id) },
      { label: 'Remove from my reviews', icon: 'x', danger: true, run: async () => { if (!(await srs.get(cardId(p.id)))) return toast('It isn’t in your reviews'); if (await ask('Remove from reviews?', 'Its review history goes too. You can add it again by practicing it.', 'Remove', true)) { await srs.remove(cardId(p.id)); paint(); } } },
    ]);
  }
  await paint();
  ctx.restore();
  return () => bar._off && bar._off();
}

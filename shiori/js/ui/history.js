/* History: the last chapter of each manga you opened, to jump straight back in. */
import { h, icon, btn, ask, toast } from '../lib/dom.js';
import { history, bus } from '../lib/store.js';
import { nav } from '../lib/nav.js';
import { topbar, action, row, empty, when } from './parts.js';

export async function render(ctx) {
  const { root } = ctx;
  let q = '';
  const bar = topbar({ title: 'History', back: '/more', actions: [action('trash', 'Clear history', async () => { if (await ask('Clear history?', 'Your reading progress and library stay. Only this list is cleared.', 'Clear', true)) { await history.clear(); toast('History cleared'); } })] });
  const find = h('label.search-box.inline', { html: icon('search', 18) }, h('input', { type: 'search', placeholder: 'Search history', on: { input: (e) => { q = e.target.value.toLowerCase(); paint(); } } }));
  const body = h('div');
  root.append(bar, h('div.pad-x', find), body);
  async function paint() {
    const list = (await history.list()).filter(e => !q || e.title.toLowerCase().includes(q));
    if (!list.length) { body.replaceChildren(empty('clock', q ? 'No matches' : 'Nothing read yet', q ? '' : 'Chapters you open will be listed here.', q ? null : btn('btn primary', 'Find something', () => nav.go('/'))));  return; }
    body.replaceChildren(h('div.rows', list.map(e => row({
      m: { id: e.mangaId, title: e.title, cover: e.cover }, href: `#/read/${e.chapterId}`, line1: e.label + (e.pages ? ` · page ${Math.min(e.page + 1, e.pages)} of ${e.pages}` : ''), line2: when(e.at),
      trail: h('div.trail2', btn('icon-btn', icon('book', 18), (ev) => { ev.preventDefault(); ev.stopPropagation(); nav.go('/manga/' + e.mangaId); }, { 'aria-label': 'Open manga' }), btn('icon-btn', icon('x', 18), (ev) => { ev.preventDefault(); ev.stopPropagation(); history.remove(e.mangaId); }, { 'aria-label': 'Remove' })),
    }))));
  }
  const off = bus.on('history', paint);
  await paint(); ctx.restore();
  return () => off();
}

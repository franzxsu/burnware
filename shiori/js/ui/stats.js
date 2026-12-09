/* Reading stats: totals, streak, the last 30 days, favourite genres, most read titles. */
import { h, fmtNum, esc, icon } from '../lib/dom.js';
import { wrappedYear } from './wrapped.js';
import { stats } from '../lib/stats.js';
import { library, history } from '../lib/store.js';
import { topbar, empty } from './parts.js';

export async function render(ctx) {
  const { root } = ctx, s = await stats.summary(), T = s.tot;
  root.append(topbar({ title: 'Reading stats', back: '/more' }), h('a.wbanner', { href: '#/wrapped', html: `${icon('sparkle', 22)}<span><b>Your ${wrappedYear()} Wrapped</b><small>Your year in Shiori, ready to share</small></span>${icon('chevR', 18)}` }));
  if (!T.pages) { root.append(empty('chart', 'No reading yet', 'Read a chapter and your stats start here.')); return; }
  const hours = T.ms / 3.6e6;
  const tile = (n, l) => h('div.tile', h('b', n), h('span', l));
  root.append(h('div.tiles', tile(fmtNum(T.chapters), 'chapters'), tile(fmtNum(T.pages), 'pages'), tile(hours >= 10 ? Math.round(hours) : hours.toFixed(1), 'hours'), tile(s.streak, 'day streak'), tile(s.best, 'best streak'), tile(s.days, 'days read')));
  /* last 30 days, pages per day */
  const max = Math.max(1, ...s.last30.map(d => d.pages)), W = 300, H = 110, bw = W / 30;
  const bars = s.last30.map((d, i) => { const bh = d.pages / max * (H - 18); return `<rect x="${(i * bw + 1).toFixed(1)}" y="${(H - 14 - bh).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${Math.max(d.pages ? 2 : 0, bh).toFixed(1)}" rx="1.5"><title>${d.d}: ${d.pages} pages</title></rect>`; }).join('');
  root.append(h('section.sec', h('div.sec-head', h('h2', 'Last 30 days')), h('div.chart', { html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pages read per day for the last 30 days">${bars}<text x="0" y="${H - 2}">${s.last30[0].d.slice(5)}</text><text x="${W}" y="${H - 2}" text-anchor="end">today</text></svg>` })));
  /* favourite genres */
  const tags = Object.entries(T.tags).sort((a, b) => b[1] - a[1]).slice(0, 8), tmax = tags.length ? tags[0][1] : 1;
  if (tags.length) root.append(h('section.sec', h('div.sec-head', h('h2', 'Favourite genres')), h('div.hbars', tags.map(([n, c]) => h('div.hbar', h('span', n), h('i', { style: { width: (c / tmax * 100) + '%' } }), h('b', c))))));
  /* most read */
  const lib = new Map((await library.list()).map(m => [m.id, m])), hist = new Map((await history.list()).map(x => [x.mangaId, x]));
  const titles = Object.entries(T.titles).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, c]) => { const m = lib.get(id) || hist.get(id); return m ? `<li><a href="#/manga/${id}">${esc(m.title)}</a><b>${c}</b></li>` : ''; }).join('');
  if (titles) root.append(h('section.sec', h('div.sec-head', h('h2', 'Most read')), h('ol.toplist', { html: titles })));
  ctx.restore();
}

/* "See all" lists: popular, top rated, newest, latest updates, and everything by one author. */
import { h, timeAgo } from '../lib/dom.js';
import { keep } from '../lib/hide.js';
import { MD, chLabel } from '../lib/md.js';
import { topbar, grid, card, row, skeleton, errorBox, empty, infinite } from './parts.js';
import { similar, mangaFor, trending } from '../lib/recs.js';

const KINDS = { popular: ['Popular', (o) => MD.popular(o, 30)], top: ['Top rated', (o) => MD.top(o, 30)], new: ['Recently added', (o) => MD.fresh(o, 30)] };
export async function render(ctx) {
  const { root, params, query } = ctx, kind = params[0];
  if (kind === 'latest') return latest(ctx);
  if (kind === 'similar') return similarList(ctx);
  if (kind === 'trending') return trendingList(ctx);
  const isAuthor = kind === 'author', title = isAuthor ? (query.name || 'Author') : (KINDS[kind] || KINDS.popular)[0];
  const load = isAuthor ? (o) => MD.search({ author: params[1], order: 'followedCount' }, o, 30) : (KINDS[kind] || KINDS.popular)[1];
  const body = h('div', skeleton(12)), end = h('div.more-sentinel');
  root.append(topbar({ title, back: '/', sub: isAuthor ? 'Works by this author or artist' : '' }), body, end);
  let offset = 0, total = Infinity, busy = false, g = null;
  async function more() {
    if (busy || offset >= total) return; busy = true;
    try {
      const r = await load(offset);
      if (!g) { g = r.items.length ? grid(r.items) : empty('search', 'Nothing here'); body.replaceChildren(g); } else keep(r.items).forEach(m => g.append(card(m)));
      total = r.total; offset += r.items.length; if (!r.items.length) total = 0;
    } catch (e) { if (!g) body.replaceChildren(errorBox(e, () => { busy = false; more(); })); }
    busy = false;
  }
  await more(); const stop = infinite(end, more); ctx.restore();
  return stop;
}
async function latest(ctx) {
  const { root } = ctx; const body = h('div', skeleton(10, 'rows')), end = h('div.more-sentinel');
  root.append(topbar({ title: 'Latest updates', back: '/', sub: 'New chapters in your languages' }), body, end);
  let offset = 0, busy = false, list = null, seen = new Set();
  async function more() {
    if (busy) return; busy = true;
    try {
      const r = await MD.latest(offset, 60); offset += 60;
      if (!list) { list = h('div.rows'); body.replaceChildren(list); }
      r.items.filter(x => !seen.has(x.manga.id)).forEach(({ manga: m, chapter: c }) => { seen.add(m.id); list.append(row({ m, href: `#/manga/${m.id}`, line1: chLabel(c, true) + (c.title ? ' · ' + c.title : ''), line2: `${c.groups.map(x => x.name).join(', ') || 'No group'} · ${timeAgo(c.at)}` })); });
    } catch (e) { if (!list) body.replaceChildren(errorBox(e, () => { busy = false; more(); })); }
    busy = false;
  }
  await more(); const stop = infinite(end, more); ctx.restore();
  return stop;
}
/* everything Shiori would suggest after one title */
async function similarList(ctx) {
  const { root, params, query } = ctx, body = h('div', skeleton(12));
  root.append(topbar({ title: query.name ? 'Like ' + query.name : 'You might also like', back: '/manga/' + params[1], sub: 'Picks from AniList readers, then titles with the same genres' }), body);
  const load = async () => {
    try {
      const m = await mangaFor(params[1]), ids = await similar(m, { max: 40 });
      const map = ids.length ? await MD.byIds(ids) : new Map(), items = ids.map(x => map.get(x)).filter(Boolean);
      body.replaceChildren(items.length ? grid(items) : empty('sparkle', 'No suggestions yet', 'MangaDex and AniList had nothing close to this one.'));
    } catch (e) { body.replaceChildren(errorBox(e, load)); }
  };
  await load(); ctx.restore();
}
/* Trending this week, all of it */
async function trendingList(ctx) {
  const { root } = ctx, body = h('div', skeleton(12));
  root.append(topbar({ title: 'Trending this week', back: '/', sub: 'What AniList readers are into right now' }), body);
  const load = async () => {
    try {
      const ids = await trending(), map = ids.length ? await MD.byIds(ids) : new Map(), items = ids.map(x => map.get(x)).filter(Boolean);
      body.replaceChildren(items.length ? grid(items) : empty('chart', 'Nothing yet', 'AniList did not answer. Try again in a bit.'));
    } catch (e) { body.replaceChildren(errorBox(e, load)); }
  };
  await load(); ctx.restore();
}

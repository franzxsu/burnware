/* Pieces most screens share: the top bar, cover cards, list rows, loading shimmer, empty states. */
import { h, icon, esc, btn, timeAgo } from '../lib/dom.js';
import { keep } from '../lib/hide.js';
import { cover } from '../lib/img.js';
import { nav } from '../lib/nav.js';

export function topbar({ title = '', back = false, actions = [], sub = '', large = false } = {}) {
  const left = back ? btn('icon-btn', icon('back'), () => (typeof back === 'function' ? back() : nav.back(typeof back === 'string' ? back : '/')), { 'aria-label': 'Back' }) : null;
  const bar = h('header.topbar' + (large ? '.large' : ''), h('div.tb-row', left, h('div.tb-title', h('h1', title), sub ? h('small', sub) : null), h('div.tb-actions', actions)));
  if (large) {
    const on = () => bar.classList.toggle('scrolled', scrollY > 24);
    addEventListener('scroll', on, { passive: true }); on();
    bar._off = () => removeEventListener('scroll', on);
  }
  return bar;
}
export const action = (name, label, run, extra = {}) => btn('icon-btn', icon(name), run, { 'aria-label': label, title: label, ...extra });

/* a cover card that opens the manga */
/* the download state of a title, on its cover: green "12 saved", "3 left" while downloading, red if it failed.
   x = { saved, left, err } from dl.info() */
export function dlPill(x) {
  if (!x || (!x.saved && !x.left && !x.err)) return null;
  if (x.left) return h('span.dlpill.busy', { title: `${x.left} chapter${x.left === 1 ? '' : 's'} downloading`, html: icon('download', 12) + `<b>${x.left}</b><span class="w">&nbsp;left</span>` });
  if (x.err && !x.saved) return h('span.dlpill.err', { title: 'Download failed: see More → Downloads', html: icon('x', 12) + '<span>Failed</span>' });
  return h('span.dlpill.ok', { title: `${x.saved} chapter${x.saved === 1 ? '' : 's'} saved on this phone`, html: icon('check', 12) + `<b>${x.saved}</b><span class="w">&nbsp;saved</span>` });
}
/* dl: the title's download state ({ saved, left, err }), shown as a pill on the cover */
export function card(m, { badge = null, sub = '', size = 256, progress = null, dl = null } = {}) {
  return h('a.card', { href: `#/manga/${m.id}`, 'aria-label': m.title },
    h('div.card-img', cover(m, size), badge != null && badge !== 0 ? h('span.badge', String(badge)) : null, dl ? dlPill(dl) : null, progress != null ? h('i.prog', { style: { width: Math.round(progress * 100) + '%' } }) : null),
    h('div.card-title', m.title), sub ? h('div.card-sub', sub) : null);
}
/* grids and rails leave out titles you marked "Not interested" */
export const grid = (items, opts) => h('div.grid', keep(items).map(m => card(m, typeof opts === 'function' ? opts(m) : opts)));
export const rail = (items, opts) => h('div.rail', keep(items).map(m => card(m, typeof opts === 'function' ? opts(m) : opts)));

/* a list row: cover thumb, title, a line or two of detail, an optional trailing button */
export function row({ m, href, title, line1 = '', line2 = '', trail = null, on = null, dim = false }) {
  const el = h(href ? 'a.lrow' : 'div.lrow', { href, class: dim ? 'dim' : '', on: on ? { click: on } : null },
    h('div.lrow-img', cover(m, 256)), h('div.lrow-text', h('b', title || m.title), line1 ? h('span', line1) : null, line2 ? h('small', line2) : null), trail);
  return el;
}
export const skeleton = (n = 9, kind = 'grid') => kind === 'rail' ? h('div.rail', Array.from({ length: n }, () => h('div.card.sk', h('div.card-img'), h('div.card-title', ' ')))) :
  kind === 'rows' ? h('div.rows', Array.from({ length: n }, () => h('div.lrow.sk', h('div.lrow-img'), h('div.lrow-text', h('b', ' '), h('span', ' '))))) :
  h('div.grid', Array.from({ length: n }, () => h('div.card.sk', h('div.card-img'), h('div.card-title', ' '))));
export function empty(ic, title, text = '', act = null) { return h('div.empty', { html: icon(ic, 40) }, h('h3', title), text ? h('p', text) : null, act); }
export function errorBox(err, retry) {
  return h('div.empty.err', { html: icon('offline', 40) }, h('h3', 'Could not load'), h('p', (err && err.message) || String(err)), retry ? btn('btn primary', 'Try again', retry) : null);
}
export function section(title, href, body, ic) {
  return h('section.sec', h('div.sec-head', h('h2', { html: (ic ? icon(ic, 18) : '') + esc(title) }), href ? h('a.more', { href, html: 'See all' + icon('chevR', 16) }) : null), body);
}
export const when = (t) => timeAgo(t);
/* load more when the end comes into view */
export function infinite(el, load) {
  const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) load(); }, { rootMargin: '600px 0px' });
  io.observe(el); return () => io.disconnect();
}

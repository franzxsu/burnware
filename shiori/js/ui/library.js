/* Library: your shelves, unread counts, sorting, and checking for new chapters. */
import { h, icon, esc, btn, menu, toast, haptic } from '../lib/dom.js';
import { library, history as hist, SHELVES, settings, bus, db } from '../lib/store.js';
import { updates } from '../lib/update.js';
import { nav } from '../lib/nav.js';
import { topbar, action, card, empty, row } from './parts.js';

const SORTS = [['read', 'Last read'], ['added', 'Recently added'], ['unread', 'Most unread'], ['title', 'Title A–Z'], ['updated', 'Last updated']];
export async function render(ctx) {
  const { root } = ctx;
  let shelf = ctx.query.shelf || 'reading', q = '', onlyUnread = false, onlyDl = false;
  const refresh = action('refresh', 'Check for new chapters', () => check(true));
  const bar = topbar({ title: 'Library', large: true, actions: [action('search', 'Find in library', () => { find.hidden = !find.hidden; if (!find.hidden) find.querySelector('input').focus(); }), refresh, action('sliders', 'Sort and view', options)] });
  const find = h('label.search-box.inline', { hidden: true, html: icon('search', 18) }, h('input', { type: 'search', placeholder: 'Filter your library', on: { input: (e) => { q = e.target.value.toLowerCase(); paint(); } } }));
  const tabs = h('div.chips.tabs'), body = h('div.libbody');
  root.append(bar, h('div.pad-x', find), tabs, body);
  const spin = (on) => refresh.classList.toggle('spin', !!on);
  spin(updates.running());

  async function paint() {
    const [items, hl, dls] = await Promise.all([library.list(), hist.list(), db.all('downloads')]);
    const lastRead = new Map(hl.map(x => [x.mangaId, x.at])), dlCount = new Map(); dls.forEach(d => dlCount.set(d.mangaId, (dlCount.get(d.mangaId) || 0) + 1));
    const counts = {}; items.forEach(i => counts[i.shelf] = (counts[i.shelf] || 0) + 1);
    tabs.replaceChildren(...[{ id: 'all', label: 'All' }, ...SHELVES].map(s => h('button.chip' + (shelf === s.id ? '.on' : ''), { type: 'button', on: { click: () => { shelf = s.id; haptic(); history.replaceState(history.state, '', '#/library?shelf=' + s.id); paint(); } } }, s.label, h('small', ' ' + (s.id === 'all' ? items.length : counts[s.id] || 0)))));
    let list = items.filter(i => (shelf === 'all' || i.shelf === shelf) && (!q || i.title.toLowerCase().includes(q)) && (!onlyUnread || i.unread > 0) && (!onlyDl || dlCount.get(i.id)));
    const sort = settings.get('libSort');
    list.sort(sort === 'title' ? (a, b) => a.title.localeCompare(b.title) : sort === 'added' ? (a, b) => b.addedAt - a.addedAt : sort === 'unread' ? (a, b) => (b.unread || 0) - (a.unread || 0) : sort === 'updated' ? (a, b) => (b.checkedAt || 0) - (a.checkedAt || 0) : (a, b) => (lastRead.get(b.id) || b.addedAt) - (lastRead.get(a.id) || a.addedAt));
    if (!items.length) { body.replaceChildren(empty('library', 'Your library is empty', 'Tap “Add to library” on any manga to keep it here and get told about new chapters.', btn('btn primary', icon('search', 18) + 'Find something to read', () => nav.go('/search')))); return; }
    if (!list.length) { body.replaceChildren(empty('folder', 'Nothing here', q ? 'No titles match that filter.' : 'This shelf is empty.')); return; }
    const opts = (m) => ({ badge: m.unread || null, dl: !!dlCount.get(m.id), sub: '' });
    if (settings.get('libView') === 'list') body.replaceChildren(h('div.rows', list.map(m => { const r = row({ m, href: `#/manga/${m.id}`, line1: m.authors || '', line2: [m.unread ? `${m.unread} unread` : 'Up to date', dlCount.get(m.id) ? `${dlCount.get(m.id)} downloaded` : ''].filter(Boolean).join(' · ') }); hold(r, m); return r; })));
    else body.replaceChildren(h('div.grid', list.map(m => { const c = card(m, opts(m)); hold(c, m); return c; })));
  }
  function hold(el, m) {
    let t = null, fired = false;
    el.addEventListener('pointerdown', () => { fired = false; t = setTimeout(() => { fired = true; haptic(15); itemMenu(m); }, 480); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(e => el.addEventListener(e, () => clearTimeout(t)));
    el.addEventListener('pointermove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(t); });
    el.addEventListener('click', (e) => { if (fired) { e.preventDefault(); } });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!fired) itemMenu(m); });
  }
  function itemMenu(m) {
    menu(m.title, [{ icon: 'book', label: 'Open', run: () => nav.go('/manga/' + m.id) },
      ...SHELVES.filter(s => s.id !== m.shelf).map(s => ({ icon: 'folder', label: 'Move to ' + s.label, run: async () => { await library.patch(m.id, { shelf: s.id }); toast('Moved to ' + s.label); } })),
      { icon: 'trash', label: 'Remove from library', danger: true, run: async () => { const old = await library.get(m.id); await library.remove(m.id); toast('Removed', { label: 'Undo', run: () => db.put('library', old).then(() => bus.emit('library')) }); } }]);
  }
  function options() {
    menu('Sort and view', [...SORTS.map(([v, l]) => ({ icon: settings.get('libSort') === v ? 'check' : 'sort', label: l, run: () => { settings.set('libSort', v); paint(); } })),
      { icon: settings.get('libView') === 'list' ? 'grid' : 'list', label: settings.get('libView') === 'list' ? 'Show as covers' : 'Show as a list', run: () => { settings.set('libView', settings.get('libView') === 'list' ? 'grid' : 'list'); paint(); } },
      { icon: onlyUnread ? 'check' : 'eye', label: 'Only titles with unread chapters', run: () => { onlyUnread = !onlyUnread; paint(); } },
      { icon: onlyDl ? 'check' : 'download', label: 'Only titles with downloads', run: () => { onlyDl = !onlyDl; paint(); } }]);
  }
  async function check(manual) {
    if (updates.running()) return;
    spin(true); if (manual) toast('Checking your library for new chapters…');
    try { const n = await updates.check(); if (manual) toast(n ? `${n} new chapter${n === 1 ? '' : 's'}!` : 'No new chapters yet', n ? { label: 'See', run: () => nav.go('/updates') } : null); }
    catch (e) { toast(e.message); }
    spin(false); paint();
  }
  const offs = [bus.on('library', paint), bus.on('checking', spin), bus.on('downloads', paint)];
  await paint(); ctx.restore();
  return () => { offs.forEach(f => f()); bar._off && bar._off(); };
}
void esc;

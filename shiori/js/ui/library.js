/* Library: your shelves, unread counts, what is saved for offline, sorting,
   selecting several titles at once, and checking for new chapters. */
import { h, icon, esc, btn, menu, toast, haptic, ask, prompt } from '../lib/dom.js';
import { library, history as hist, SHELVES, settings, bus, db, isCustomShelf, shelfOf } from '../lib/store.js';
import { updates } from '../lib/update.js';
import { dl } from '../lib/offline.js';
import { nav } from '../lib/nav.js';
import { topbar, action, card, empty, row, dlPill } from './parts.js';
import { downloadMenu } from './dlmenu.js';
import { scores, WORDS } from '../lib/scores.js';
import { rateSheet } from './rate.js';

const SORTS = [['read', 'Last read'], ['added', 'Recently added'], ['unread', 'Most unread'], ['title', 'Title A–Z'], ['updated', 'Last updated'], ['score', 'Your score']];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export async function render(ctx) {
  const { root } = ctx;
  await scores.load();   // your scores: for the Your score sort and the list view
  let shelf = ctx.query.shelf || 'reading', q = '', onlyUnread = false, onlyDl = false, selecting = false, items = [], shown = [];
  const sel = new Set(), holders = new Map();   // holders: title id -> where its download pill sits
  const refresh = action('refresh', 'Check for new chapters', () => check(true));
  const bar = topbar({ title: 'Library', large: true, actions: [action('search', 'Find in library', () => { find.hidden = !find.hidden; if (!find.hidden) find.querySelector('input').focus(); }), refresh,
    action('checks', 'Select titles', () => (selecting ? done() : startSelect())), action('sliders', 'Sort and view', options)] });
  const find = h('label.search-box.inline', { hidden: true, html: icon('search', 18) }, h('input', { type: 'search', placeholder: 'Filter your library', on: { input: (e) => { q = e.target.value.toLowerCase(); paint(); } } }));
  const tabs = h('div.chips.shelves'), body = h('div.libbody'), selbar = h('div.selbar');   // (not .tabs: that is the bottom bar's class)
  root.append(bar, h('div.pad-x', find), tabs, body, selbar);
  const spin = (on) => refresh.classList.toggle('spin', !!on);
  spin(updates.running());

  async function paint() {
    const [all, hl, info] = await Promise.all([library.list(), hist.list(), dl.info()]);
    items = all;
    const lastRead = new Map(hl.map(x => [x.mangaId, x.at])), has = (id) => { const x = info.get(id); return !!(x && (x.saved || x.left)); };
    const counts = {}; items.forEach(i => counts[shelfOf(i)] = (counts[shelfOf(i)] || 0) + 1);
    if (shelf !== 'all' && !SHELVES.some(s => s.id === shelf)) shelf = 'reading';
    const nDl = items.filter(i => has(i.id)).length;
    tabs.replaceChildren(
      /* saved for offline: its own switch, first in the row so it is one tap away */
      nDl || onlyDl ? h('button.chip.dlchip' + (onlyDl ? '.on' : ''), { type: 'button', html: icon('download', 14), on: { click: () => { onlyDl = !onlyDl; haptic(); paint(); } } }, 'Downloaded', h('small', ' ' + nDl)) : '',
      ...[{ id: 'all', label: 'All' }, ...SHELVES].map(s => h('button.chip' + (shelf === s.id ? '.on' : ''), { type: 'button', on: { click: () => { shelf = s.id; haptic(); history.replaceState(history.state, '', '#/library?shelf=' + s.id); paint(); } } }, s.label, h('small', ' ' + (s.id === 'all' ? items.length : counts[s.id] || 0)))),
      /* make your own shelf */
      h('button.chip.addshelf', { type: 'button', 'aria-label': 'New shelf', html: icon('plus', 14) + 'Shelf', on: { click: newShelf } }),
      );
    shown = items.filter(i => (shelf === 'all' || shelfOf(i) === shelf) && (!q || i.title.toLowerCase().includes(q)) && (!onlyUnread || i.unread > 0) && (!onlyDl || has(i.id)));
    const sort = settings.get('libSort');
    shown.sort(sort === 'score' ? (a, b) => scores.now(b.id) - scores.now(a.id) || a.title.localeCompare(b.title) : sort === 'title' ? (a, b) => a.title.localeCompare(b.title) : sort === 'added' ? (a, b) => b.addedAt - a.addedAt : sort === 'unread' ? (a, b) => (b.unread || 0) - (a.unread || 0) : sort === 'updated' ? (a, b) => (b.checkedAt || 0) - (a.checkedAt || 0) : (a, b) => (lastRead.get(b.id) || b.addedAt) - (lastRead.get(a.id) || a.addedAt));
    holders.clear();
    paintSel();
    if (!items.length) { body.replaceChildren(empty('library', 'Your library is empty', 'Tap “Add to library” on any manga (or the bookmark while reading) to keep it here and get told about new chapters.', btn('btn primary', icon('search', 18) + 'Find something to read', () => nav.go('/search')))); return; }
    if (!shown.length) { body.replaceChildren(empty('folder', 'Nothing here', q ? 'No titles match that filter.' : onlyDl ? 'Nothing on this shelf is downloaded.' : 'This shelf is empty.')); return; }
    body.classList.toggle('selecting', selecting);
    if (settings.get('libView') === 'list') body.replaceChildren(h('div.rows', shown.map(m => {
      const x = info.get(m.id), r = row({ m, href: `#/manga/${m.id}`, line1: m.authors || '', line2: (scores.now(m.id) ? `★ ${scores.now(m.id)} · ` : '') + (m.unread ? `${m.unread} unread` : 'Up to date'), trail: dlPill(x) });
      holders.set(m.id, r); wire(r, m); return r;
    })));
    else body.replaceChildren(h('div.grid', shown.map(m => { const c = card(m, { badge: m.unread || null, dl: info.get(m.id) }); holders.set(m.id, c.querySelector('.card-img')); wire(c, m); return c; })));
  }
  /* downloads move along page by page: update just the pills, a few times a second at most */
  let pillT = null;
  const pillsSoon = () => { if (!pillT) pillT = setTimeout(async () => {
    pillT = null; if (!root.isConnected) return;
    const info = await dl.info();
    for (const [id, el] of holders) { const old = el.querySelector(':scope > .dlpill'), p = dlPill(info.get(id)); if (old) old.remove(); if (p) el.append(p); }
    const chip = tabs.querySelector('.dlchip small'); if (chip) chip.textContent = ' ' + items.filter(i => { const x = info.get(i.id); return x && (x.saved || x.left); }).length;
    if (!tabs.querySelector('.dlchip') && [...info.values()].some(x => x.saved || x.left)) paint();
  }, 300); };

  /* tap opens, long-press shows the menu; while selecting, tap picks */
  function wire(el, m) {
    const mark = () => { el.classList.toggle('sel', sel.has(m.id)); };
    if (selecting) { el.classList.add('pick'); mark(); }
    let t = null, fired = false;
    el.addEventListener('pointerdown', () => { fired = false; t = setTimeout(() => { fired = true; haptic(15); if (selecting) toggle(m.id, mark); else itemMenu(m); }, 480); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(e => el.addEventListener(e, () => clearTimeout(t)));
    el.addEventListener('pointermove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(t); });
    el.addEventListener('click', (e) => { if (fired) { e.preventDefault(); return; } if (selecting) { e.preventDefault(); toggle(m.id, mark); } });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!fired && !selecting) itemMenu(m); });
  }
  function toggle(id, mark) { sel.has(id) ? sel.delete(id) : sel.add(id); haptic(); mark(); paintSel(); }

  /* ---- selecting several titles ---- */
  function startSelect(id) { selecting = true; sel.clear(); if (id) sel.add(id); paint(); }
  function done() { selecting = false; sel.clear(); paint(); }
  function paintSel() {
    selbar.classList.toggle('on', selecting);
    if (!selecting) { selbar.replaceChildren(); return; }
    selbar.replaceChildren(h('span', sel.size ? `${sel.size} selected` : 'Tap titles to select'),
      btn('btn ghost sm', sel.size === shown.length && shown.length ? 'None' : 'All', () => { if (sel.size === shown.length) sel.clear(); else shown.forEach(m => sel.add(m.id)); paint(); }),
      btn('icon-btn', icon('download'), () => sel.size ? bulkMenu() : toast('Select some titles first'), { 'aria-label': 'Download' }),
      btn('icon-btn', icon('trash'), () => sel.size ? bulkDelete() : toast('Select some titles first'), { 'aria-label': 'Delete downloads' }),
      btn('icon-btn', icon('folder'), () => sel.size ? moveMenu() : toast('Select some titles first'), { 'aria-label': 'Move to shelf' }),
      btn('icon-btn', icon('x'), done, { 'aria-label': 'Done' }));
  }
  function bulkMenu() {
    menu(`Download ${plural(sel.size, 'title')}`, [
      { icon: 'download', label: 'Next 5 chapters of each', run: () => bulk(5) },
      { icon: 'download', label: 'Next 10 chapters of each', run: () => bulk(10) },
      { icon: 'download', label: 'Everything after your last read chapter', hint: 'Can be a lot of chapters', run: () => bulk(0) },
    ]);
  }
  async function bulk(n) {
    const list = items.filter(m => sel.has(m.id)); done();
    toast(`Finding chapters for ${plural(list.length, 'title')}…`);
    let added = 0, titles = 0, failed = 0;
    for (const m of list) { try { const { list: chs } = await dl.plan(m, n); const k = dl.add(chs, m); added += k; if (k) titles++; } catch (e) { failed++; } }
    toast(added ? `Downloading ${plural(added, 'chapter')} from ${plural(titles, 'title')}` + (failed ? ` · ${failed} could not be checked` : '') : failed ? 'Could not reach MangaDex. Try again when you are online.' : 'Nothing left to download for those');
  }
  async function bulkDelete() {
    const ids = [...sel], info = await dl.info();
    const saved = ids.reduce((a, id) => a + ((info.get(id) || {}).saved || 0), 0), left = ids.reduce((a, id) => a + ((info.get(id) || {}).left || 0), 0);
    if (!saved && !left) return toast('Nothing downloaded for those');
    if (!(await ask('Delete downloads?', [saved ? `${plural(saved, 'saved chapter')} from ${plural(ids.length, 'title')} will be removed from this phone.` : '', left ? `${left} still downloading will stop.` : ''].filter(Boolean).join(' '), 'Delete', true))) return;
    for (const id of ids) { dl.stop(id); for (const d of await dl.forManga(id)) await dl.remove(d.id); }
    toast('Deleted their downloads'); done();
  }
  function moveMenu() {
    const ids = [...sel];
    menu(`Move ${plural(ids.length, 'title')} to`, SHELVES.map(s => ({ icon: 'folder', label: s.label, run: async () => { for (const id of ids) await library.patch(id, { shelf: s.id }); toast(`Moved to ${s.label}`); done(); } })));
  }

  /* ---- one title's menu (long-press) ---- */
  async function itemMenu(m) {
    const x = (await dl.info()).get(m.id);
    menu(m.title, [{ icon: 'book', label: 'Open', run: () => nav.go('/manga/' + m.id) },
      { icon: 'download', label: 'Download…', hint: x && x.left ? `${x.left} downloading` : x && x.saved ? `${x.saved} chapter${x.saved === 1 ? '' : 's'} saved` : 'Save chapters to read offline', run: () => downloadMenu(m) },
      { icon: 'star', label: scores.now(m.id) ? `Your score: ${scores.now(m.id)} · ${WORDS[scores.now(m.id)]}` : 'Give it a score', hint: 'From 1 to 10. Shows up in your tier list', run: () => rateSheet(m) },
      { icon: 'checks', label: 'Select', hint: 'Pick several titles to download, delete or move', run: () => startSelect(m.id) },
      ...SHELVES.filter(s => s.id !== m.shelf).map(s => ({ icon: 'folder', label: 'Move to ' + s.label, run: async () => { await library.patch(m.id, { shelf: s.id }); toast('Moved to ' + s.label); } })),
      { icon: 'trash', label: 'Remove from library', danger: true, run: async () => { const old = await library.get(m.id); await library.remove(m.id); toast('Removed', { label: 'Undo', run: () => db.put('library', old).then(() => bus.emit('library')) }); } }]);
  }
  /* ---- your own shelves ---- */
  const custom = () => settings.get('customShelves') || [];
  async function newShelf() {
    const name = await prompt('New shelf', '', 'e.g. Weekly, Favourites, Isekai');
    if (!name) return;
    if (SHELVES.some(s => s.label.toLowerCase() === name.toLowerCase())) return toast('You already have a shelf called that');
    const id = 'c-' + Date.now().toString(36);
    settings.set('customShelves', [...custom(), { id, label: name.slice(0, 30) }]);
    shelf = id; haptic(); paint();
    toast(`Made “${name.slice(0, 30)}”. Long-press a cover to move it here.`);
  }
  async function renameShelf(id) {
    const s = custom().find(x => x.id === id); if (!s) return;
    const name = await prompt('Rename shelf', s.label); if (!name || name === s.label) return;
    settings.set('customShelves', custom().map(x => x.id === id ? { ...x, label: name.slice(0, 30) } : x)); paint();
  }
  async function deleteShelf(id) {
    const s = custom().find(x => x.id === id); if (!s) return;
    const on = items.filter(i => i.shelf === id);
    if (!(await ask(`Delete “${s.label}”?`, on.length ? `${plural(on.length, 'title')} on it will move to Plan to read.` : 'It is empty.', 'Delete', true))) return;
    for (const i of on) await library.patch(i.id, { shelf: 'plan' });
    settings.set('customShelves', custom().filter(x => x.id !== id)); shelf = 'all'; paint(); toast('Shelf deleted');
  }
  function options() {
    const cur = SHELVES.find(x => x.id === shelf);
    menu('Sort and view', [
      ...(isCustomShelf(shelf) ? [{ icon: 'edit', label: `Rename “${cur.label}”`, run: () => renameShelf(shelf) }, { icon: 'trash', label: `Delete “${cur.label}”`, danger: true, run: () => deleteShelf(shelf) }] : []),
      { icon: 'plus', label: 'New shelf', hint: 'Make your own, like Weekly or Favourites', run: newShelf },...SORTS.map(([v, l]) => ({ icon: settings.get('libSort') === v ? 'check' : 'sort', label: l, run: () => { settings.set('libSort', v); paint(); } })),
      { icon: settings.get('libView') === 'list' ? 'grid' : 'list', label: settings.get('libView') === 'list' ? 'Show as covers' : 'Show as a list', run: () => { settings.set('libView', settings.get('libView') === 'list' ? 'grid' : 'list'); paint(); } },
      { icon: onlyUnread ? 'check' : 'eye', label: 'Only titles with unread chapters', run: () => { onlyUnread = !onlyUnread; paint(); } },
      { icon: onlyDl ? 'check' : 'download', label: 'Only downloaded titles', run: () => { onlyDl = !onlyDl; paint(); } }]);
  }
  async function check(manual) {
    if (updates.running()) return;
    spin(true); if (manual) toast('Checking your library for new chapters…');
    try { const n = await updates.check(); if (manual) toast(n ? `${n} new chapter${n === 1 ? '' : 's'}!` : 'No new chapters yet', n ? { label: 'See', run: () => nav.go('/updates') } : null); }
    catch (e) { toast(e.message); }
    spin(false); paint();
  }
  const offs = [bus.on('library', paint), bus.on('scores', paint), bus.on('checking', spin), bus.on('downloads', pillsSoon)];
  await paint(); ctx.restore();
  return () => { offs.forEach(f => f()); clearTimeout(pillT); bar._off && bar._off(); };
}
void esc;

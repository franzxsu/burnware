/* The chapter list on a manga's page: read/unread, progress, downloads, long-press menu, multi-select. */
import { h, icon, esc, btn, menu, haptic, toast, timeAgo } from '../lib/dom.js';
import { chLabel } from '../lib/md.js';
import { progress, bus, settings } from '../lib/store.js';
import { dl } from '../lib/offline.js';
import { ascending, byNumber } from '../lib/order.js';
import { nav } from '../lib/nav.js';

export function chapterList({ m, chs, prog, downloaded, onChange }) {
  let sort = settings.get('chapterSort'), filter = 'all', selecting = false; const sel = new Set(), open = new Set();
  let groupOf = new Map();   // chapter id -> its entry in the list
  const wrap = h('section.chapters'), list = h('div.chlist'), bar = h('div.selbar');
  const head = h('div.ch-head');
  /* one entry per chapter number (other groups' versions tucked behind a +N button), or one per upload */
  const oneRow = () => settings.get('oneRow') !== false;
  const entries = () => {
    const list = oneRow() ? byNumber(chs, prog) : ascending(chs).map(c => ({ key: c.id, rep: c, alts: [], all: [c], read: !!(prog.get(c.id) || {}).read }));
    return sort === 'asc' ? list : list.reverse();
  };
  const visible = () => entries().filter(g => filter === 'all' ? true : filter === 'unread' ? !g.read : g.all.some(c => downloaded.has(c.id)));
  function paintHead() {
    const all = entries(), unread = all.filter(g => !g.read).length;
    head.replaceChildren(h('h2', `${all.length} chapter${all.length === 1 ? '' : 's'}`, unread && unread < all.length ? h('small', ` · ${unread} unread`) : null),
      h('div.ch-tools',
        btn('icon-btn', icon('filter', 20), () => menu('Show', [...[['all', 'All chapters'], ['unread', 'Unread only'], ['dl', 'Downloaded only']].map(([v, l]) => ({ label: l + (filter === v ? '  ✓' : ''), run: () => { filter = v; paint(); } })),
          { icon: 'layers', label: oneRow() ? 'Show every group’s version' : 'One row per chapter', hint: oneRow() ? 'Now: one row per chapter, other versions behind +N' : 'Now: every upload gets its own row', run: () => { settings.set('oneRow', !oneRow()); open.clear(); paint(); } }]), { 'aria-label': 'Filter chapters', class: filter !== 'all' ? 'on' : '' }),
        btn('icon-btn', icon('sort', 20), () => { sort = sort === 'desc' ? 'asc' : 'desc'; settings.set('chapterSort', sort); paint(); }, { 'aria-label': 'Reverse order' }),
        btn('icon-btn', icon('checks', 20), () => { selecting = !selecting; sel.clear(); paint(); }, { 'aria-label': 'Select chapters', class: selecting ? 'on' : '' })));
  }
  function rowFor(c, g = groupOf.get(c.id)) {
    const p = prog.get(c.id) || {}, st = dl.state.get(c.id), has = downloaded.has(c.id), alt = g && g.rep !== c;
    const more = g && !alt && g.alts.length ? h('button.vers' + (open.has(g.key) ? '.on' : ''), { type: 'button', text: '+' + g.alts.length, 'aria-label': `${g.alts.length} other version${g.alts.length === 1 ? '' : 's'}`, on: { click: (e) => { e.stopPropagation(); open.has(g.key) ? open.delete(g.key) : open.add(g.key); haptic(); paint(); } } }) : null;
    const meta = [c.groups.map(g => g.name).join(', ') || (c.user ? c.user : 'No group'), timeAgo(c.at), settings.get('langs').length > 1 ? c.lang.toUpperCase() : null].filter(Boolean).join(' · ');
    const right = st ? h('span.dlstate', { html: st.status === 'error' ? icon('info', 18) : `<i style="--p:${st.total ? st.done / st.total : 0}"></i>` }) : has ? h('span.dlstate.done', { html: icon('download', 16) }) : c.ext ? h('span.dlstate', { html: icon('external', 16) }) : null;
    const el = h('div.ch' + (p.read || (g && !alt && g.read) ? '.read' : '') + (sel.has(c.id) ? '.sel' : '') + (alt ? '.alt' : ''), { role: 'button', tabindex: 0, dataset: { id: c.id } },
      selecting ? h('span.check', { html: sel.has(c.id) ? icon('check', 16) : '' }) : null,
      h('div.ch-text', h('b', alt ? (c.groups.map(x => x.name).join(', ') || 'No group') : chLabel(c, true) + (c.title ? ' · ' + c.title : '')), h('small', (alt ? [timeAgo(c.at), c.title].filter(Boolean).join(' · ') : meta) + (!p.read && p.page > 0 && p.pages ? ` · page ${p.page + 1}/${p.pages}` : ''))), more, right);
    let timer = null, long = false;
    el.addEventListener('pointerdown', () => { long = false; timer = setTimeout(() => { long = true; haptic(15); more(c); }, 480); });
    ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(e => el.addEventListener(e, (ev) => { if (e === 'pointermove' && Math.abs(ev.movementY) < 4) return; clearTimeout(timer); }));
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!long) more(c); });
    el.addEventListener('click', () => {
      if (long) return;
      if (selecting) { sel.has(c.id) ? sel.delete(c.id) : sel.add(c.id); haptic(); paint(); return; }
      if (c.ext && !has) { window.open(c.ext, '_blank', 'noopener'); return; }
      nav.go('/read/' + c.id);
    });
    return el;
  }
  function more(c) {
    const p = prog.get(c.id) || {}, has = downloaded.has(c.id), st = dl.state.get(c.id), asc = ascending(chs), before = asc.slice(0, asc.indexOf(c));
    menu(chLabel(c), [
      { icon: 'book', label: 'Read', run: () => nav.go('/read/' + c.id), hidden: !!c.ext && !has },
      { icon: 'external', label: 'Open on publisher site', run: () => window.open(c.ext, '_blank', 'noopener'), hidden: !c.ext },
      { icon: p.read ? 'eyeOff' : 'check', label: p.read ? 'Mark as unread' : 'Mark as read', run: () => mark([c], !p.read) },
      { icon: 'checks', label: `Mark all before this as read (${before.length})`, run: () => mark(before, true), hidden: !before.length },
      { icon: 'download', label: st ? 'Try the download again' : 'Download', run: () => { dl.add([c], m); toast('Downloading ' + chLabel(c, true)); }, hidden: has || !!c.ext || (st && st.status !== 'error') },
      { icon: 'x', label: st && st.status === 'error' ? 'Forget the failed download' : 'Cancel download', run: () => dl.cancel(c.id), hidden: !st },
      { icon: 'trash', label: 'Delete download', run: async () => { await dl.remove(c.id); downloaded.delete(c.id); paint(); }, hidden: !has, danger: true },
      { icon: 'globe', label: 'Open on MangaDex', run: () => window.open('https://mangadex.org/chapter/' + c.id, '_blank', 'noopener') },
    ]);
  }
  async function mark(list, read) { await progress.mark(list, read); list.forEach(c => prog.set(c.id, { ...(prog.get(c.id) || {}), id: c.id, read })); haptic(); paint(); onChange && onChange(); }
  function paintBar() {
    bar.classList.toggle('on', selecting);
    if (!selecting) return;
    const chosen = chs.filter(c => sel.has(c.id));
    bar.replaceChildren(h('span', `${sel.size} selected`),
      btn('btn ghost sm', 'All', () => { visible().forEach(g => sel.add(g.rep.id)); paint(); }),
      btn('icon-btn', icon('check'), () => { mark(chosen, true); selecting = false; sel.clear(); paint(); }, { 'aria-label': 'Mark read' }),
      btn('icon-btn', icon('eyeOff'), () => { mark(chosen, false); selecting = false; sel.clear(); paint(); }, { 'aria-label': 'Mark unread' }),
      btn('icon-btn', icon('download'), () => { const n = dl.add(chosen.filter(c => !downloaded.has(c.id)), m); toast(n ? `Downloading ${n} chapter${n === 1 ? '' : 's'}` : 'Those are already saved or downloading'); selecting = false; sel.clear(); paint(); }, { 'aria-label': 'Download' }),
      btn('icon-btn', icon('x'), () => { selecting = false; sel.clear(); paint(); }, { 'aria-label': 'Cancel' }));
  }
  let shown = 0; const PAGE = 120;
  function paint() {
    paintHead(); paintBar();
    const v = visible(); shown = Math.min(v.length, Math.max(shown, PAGE));
    groupOf = new Map(); v.forEach(g => g.all.forEach(c => groupOf.set(c.id, g)));
    list.replaceChildren(...v.slice(0, shown).flatMap(g => [rowFor(g.rep, g), ...(open.has(g.key) ? g.alts.map(c => rowFor(c, g)) : [])]));
    if (v.length > shown) list.append(btn('btn ghost wide', `Show ${Math.min(PAGE, v.length - shown)} more`, () => { shown += PAGE; paint(); }));
    if (!v.length) list.append(h('p.mini.pad', chs.length ? 'No chapters match this filter.' : `No chapters in ${settings.get('langs').join(', ').toUpperCase()} yet. You can add languages in Settings.`));
  }
  const off = bus.on('downloads', async () => {
    /* match what is really saved now: downloads finish, and get deleted */
    const now = new Set((await dl.forManga(m.id)).map(d => d.id)); downloaded.clear(); now.forEach(id => downloaded.add(id));
    for (const c of chs) { const el = list.querySelector(`[data-id="${c.id}"]`); if (el) el.replaceWith(rowFor(c)); }
  });
  wrap.append(head, list, bar); paint();
  wrap._off = off; wrap.repaint = paint;
  return wrap;
}
void esc;

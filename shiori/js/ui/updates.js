/* Updates: new chapters found in your library, newest first, grouped by day.
   The Upcoming tab guesses when the next ones come. */
let tab = 'new';   // remembered while the app is open
import { h, icon, btn, toast, menu, segmented } from '../lib/dom.js';
import { updates } from '../lib/update.js';
import { bus, library } from '../lib/store.js';
import { dl } from '../lib/offline.js';
import { nav } from '../lib/nav.js';
import { topbar, action, row, empty, when } from './parts.js';
import { upcoming } from './upcoming.js';

const dayName = (t) => { const d = new Date(t), today = new Date(); const diff = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 864e5); return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }); };
export async function render(ctx) {
  const { root } = ctx;
  const refresh = action('refresh', 'Check now', async () => { refresh.classList.add('spin'); try { const n = await updates.check(); toast(n ? `${n} new chapter${n === 1 ? '' : 's'}` : 'No new chapters yet'); } catch (e) { toast(e.message); } refresh.classList.remove('spin'); });
  const bar = topbar({ title: 'Updates', large: true, actions: [refresh, action('kebab', 'More', () => menu('Updates', [{ icon: 'checks', label: 'Mark all as seen', run: () => updates.markSeen() }, { icon: 'trash', label: 'Clear the list', danger: true, run: () => updates.clear() }]))] });
  const body = h('div');
  let stopUp = null;
  const tabs = h('div.uptabs', segmented([{ value: 'new', label: 'New chapters' }, { value: 'up', label: 'Upcoming', icon: 'calendar' }], tab, (v) => { tab = v; paint(); }));
  root.append(bar, tabs, body);
  /* pull down: check for new chapters (or redo the guesses) */
  ctx.onRefresh(async () => { if (tab === 'new') { try { const n = await updates.check(); toast(n ? `${n} new chapter${n === 1 ? '' : 's'}` : 'No new chapters yet'); } catch (e) { toast(e.message); } } else paint(); });
  async function paint() {
    if (stopUp) { stopUp(); stopUp = null; }
    if (tab === 'up') { stopUp = upcoming(body); return; }
    const list = await updates.list();
    if (!list.length) { const n = (await library.list()).length; body.replaceChildren(empty('bell', 'No updates yet', n ? 'New chapters from your library show up here. Shiori checks every few hours while the app is open, or tap ↻.' : 'Add manga to your library and their new chapters will show up here.', n ? null : btn('btn primary', 'Find manga', () => nav.go('/search')))); return; }
    const groups = new Map(); list.forEach(u => { const k = dayName(u.at); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(u); });
    body.replaceChildren(...[...groups].map(([day, us]) => h('section.sec', h('div.sec-head', h('h2', day)), h('div.rows', us.map(u => row({
      m: { id: u.mangaId, title: u.title, cover: u.cover }, href: u.ext ? null : `#/read/${u.id}`, on: u.ext ? () => window.open(u.ext, '_blank', 'noopener') : null, title: u.title,
      line1: u.label, line2: `${(u.groups || []).map(g => g.name).join(', ') || 'No group'} · ${when(u.at)}`, dim: u.seen,
      trail: u.ext ? h('span.dlstate', { html: icon('external', 16) }) : btn('icon-btn', icon('download', 18), (e) => { e.preventDefault(); e.stopPropagation(); dl.add([{ id: u.id, ch: u.ch, vol: u.vol, title: u.chTitle, groups: u.groups || [], lang: u.lang, pages: u.pages }], { id: u.mangaId, title: u.title, cover: u.cover }); toast('Downloading'); }, { 'aria-label': 'Download' }),
    }))))));
  }
  const off = bus.on('updates', () => { if (tab === 'new') paint(); });
  await paint(); ctx.restore();
  setTimeout(() => updates.markSeen(), 1500);
  return () => { off(); if (stopUp) stopUp(); bar._off && bar._off(); };
}

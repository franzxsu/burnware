/* Downloads: what is saved on the phone, what is still downloading, and how much room it takes. */
import { h, icon, btn, ask, toast, fmtBytes } from '../lib/dom.js';
import { db, bus } from '../lib/store.js';
import { dl } from '../lib/offline.js';
import { topbar, action, row, empty } from './parts.js';

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'Downloads', back: '/more', actions: [action('trash', 'Delete all', async () => { const all = await db.all('downloads'); if (!all.length) return; if (await ask('Delete all downloads?', `${all.length} chapters will be removed from this phone.`, 'Delete all', true)) { for (const d of all) await dl.remove(d.id); toast('Deleted'); } })] });
  const usage = h('div.usage'), queue = h('div'), body = h('div');
  root.append(bar, usage, queue, body);
  async function paint() {
    const all = (await db.all('downloads')).sort((a, b) => b.at - a.at), est = await dl.usage(), mine = all.reduce((s, d) => s + (d.bytes || 0), 0);
    usage.replaceChildren(h('div.meter', h('i', { style: { width: est && est.quota ? Math.min(100, est.usage / est.quota * 100).toFixed(1) + '%' : '0%' } })), h('small', `${all.length} chapters · ${fmtBytes(mine)}` + (est && est.quota ? ` · ${fmtBytes(est.quota - est.usage)} free for Shiori` : '')));
    const jobs = [...dl.state.entries()];
    queue.replaceChildren(jobs.length ? h('section.sec', h('div.sec-head', h('h2', 'Downloading')), h('div.rows', jobs.map(([id, st]) => h('div.lrow.job', h('div.lrow-text', h('b', st.status === 'error' ? 'Failed: ' + (st.error || '') : st.status === 'queued' ? 'Waiting…' : `Saving page ${st.done} of ${st.total || '?'}`), h('div.meter', h('i', { style: { width: (st.total ? st.done / st.total * 100 : 0) + '%' } }))), btn('icon-btn', icon('x', 18), () => dl.cancel(id), { 'aria-label': 'Cancel' }))))) : '');
    if (!all.length) { body.replaceChildren(jobs.length ? '' : empty('download', 'No downloads', 'On a manga page, tap Download to save chapters for reading without signal.')); return; }
    const by = new Map(); all.forEach(d => { if (!by.has(d.mangaId)) by.set(d.mangaId, []); by.get(d.mangaId).push(d); });
    body.replaceChildren(...[...by].map(([mid, ds]) => h('section.sec', h('div.sec-head', h('h2', ds[0].title), h('a.more', { href: `#/manga/${mid}`, html: 'Open' + icon('chevR', 16) })), h('div.rows', ds.sort((a, b) => (parseFloat(a.ch) || 0) - (parseFloat(b.ch) || 0)).map(d => row({
      m: { id: mid, title: d.title, cover: d.cover }, href: `#/read/${d.id}`, title: d.label, line1: `${d.count} pages · ${fmtBytes(d.bytes || 0)}${d.saver ? ' · data saver' : ''}`,
      trail: btn('icon-btn', icon('trash', 18), async (e) => { e.preventDefault(); e.stopPropagation(); await dl.remove(d.id); }, { 'aria-label': 'Delete' }),
    }))))));
  }
  const off = bus.on('downloads', paint);
  await paint(); ctx.restore();
  return () => off();
}

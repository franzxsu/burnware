/* Downloads: what is saved on the phone (one row per series, tap to see its chapters),
   what is still downloading (one row per series too), and how much room it takes. */
import { h, icon, btn, ask, toast, fmtBytes } from '../lib/dom.js';
import { db, bus } from '../lib/store.js';
import { dl } from '../lib/offline.js';
import { chLabel } from '../lib/md.js';
import { cover } from '../lib/img.js';
import { topbar, action, empty } from './parts.js';
import { flightPack } from './flight.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export async function render(ctx) {
  const { root } = ctx, open = new Set();   // series you have opened up
  /* delete everything: what is saved, and what is still downloading */
  const deleteAll = async () => {
    const all = await db.all('downloads'), left = dl.pending();
    if (!all.length && !left) return toast('Nothing to delete');
    const msg = [all.length ? `${plural(all.length, 'saved chapter')} will be removed from this phone.` : '', left ? `${left} still downloading will stop.` : ''].filter(Boolean).join(' ');
    if (!(await ask('Delete all downloads?', msg, 'Delete all', true))) return;
    dl.stop(); for (const d of await db.all('downloads')) await dl.remove(d.id); toast('Deleted all downloads');
  };
  async function deleteSeries(mid, ds) {
    const bytes = ds.reduce((s, d) => s + (d.bytes || 0), 0);
    if (!(await ask(`Delete ${ds[0].title}?`, `${plural(ds.length, 'saved chapter')} (${fmtBytes(bytes)}) will be removed from this phone.`, 'Delete', true))) return;
    dl.stop(mid); for (const d of ds) await dl.remove(d.id); toast('Deleted');
  }
  const bar = topbar({ title: 'Downloads', back: '/more', actions: [action('plane', 'Flight pack', flightPack), action('trash', 'Delete all', deleteAll)] });
  const usage = h('div.usage'), queue = h('div'), body = h('div');
  /* the flight pack: enough reading for a trip without signal */
  const fl = h('button.flcard', { type: 'button', on: { click: flightPack }, html: icon('plane', 24) + '<span><b>Flight pack</b><small>Going offline for a while? Download enough reading for the trip.</small></span>' + icon('chevR', 18) });
  root.append(bar, fl, usage, queue, body);

  /* what is downloading: one row per series, showing the chapter being saved now */
  function paintQueue() {
    const groups = new Map();
    for (const st of dl.state.values()) { if (!groups.has(st.m.id)) groups.set(st.m.id, { m: st.m, list: [] }); groups.get(st.m.id).list.push(st); }
    const qrow = ({ m, list }) => {
      const cur = list.find(st => st.status === 'saving'), failed = list.filter(st => st.status === 'error'), waiting = list.filter(st => st.status === 'queued').length;
      const line = cur ? `Saving ${chLabel(cur.c, true)} · page ${cur.done} of ${cur.total || '?'}` : '';
      const more = [waiting ? (cur ? `${waiting} more waiting` : `${waiting} waiting`) : '', failed.length ? `${failed.length} failed` : ''].filter(Boolean).join(' · ');
      return h('div.lrow.job', h('div.lrow-text', h('b', m.title), h('small', [line, more].filter(Boolean).join(' · ') || 'Waiting…'),
        h('div.meter', h('i', { style: { width: (cur && cur.total ? cur.done / cur.total * 100 : 0) + '%' } }))),
        failed.length ? btn('icon-btn', icon('refresh', 18), () => dl.add(failed.map(st => st.c), m), { 'aria-label': 'Try the failed ones again' }) : null,
        btn('icon-btn', icon('x', 18), () => { dl.stop(m.id); toast('Stopped ' + m.title); }, { 'aria-label': 'Stop this series' }));
    };
    queue.replaceChildren(groups.size ? h('section.sec', h('div.sec-head', h('h2', `Downloading (${dl.pending()})`), btn('more', 'Stop all', () => { dl.stop(); toast('Stopped all downloads'); })), h('div.rows', [...groups.values()].map(qrow))) : '');
    return groups.size;
  }

  async function paint() {
    const all = (await db.all('downloads')).sort((a, b) => b.at - a.at), est = await dl.usage(), mine = all.reduce((s, d) => s + (d.bytes || 0), 0);
    usage.replaceChildren(h('div.meter', h('i', { style: { width: est && est.quota ? Math.min(100, est.usage / est.quota * 100).toFixed(1) + '%' : '0%' } })), h('small', `${plural(all.length, 'chapter')} · ${fmtBytes(mine)}` + (est && est.quota ? ` · ${fmtBytes(est.quota - est.usage)} free for Shiori` : '')));
    const busy = paintQueue();
    if (!all.length) { body.replaceChildren(busy ? '' : empty('download', 'No downloads', 'On a manga page, or by long-pressing a title in your library, tap Download to save chapters for reading without signal.')); return; }
    /* saved: most recently downloaded series first, one row each; tap one to see and delete its chapters */
    const by = new Map(); all.forEach(d => { if (!by.has(d.mangaId)) by.set(d.mangaId, []); by.get(d.mangaId).push(d); });
    const rows = [];
    for (const [mid, ds] of by) {
      ds.sort((a, b) => (parseFloat(a.ch) || 0) - (parseFloat(b.ch) || 0));
      const bytes = ds.reduce((s, d) => s + (d.bytes || 0), 0), isOpen = open.has(mid), nums = ds.map(d => d.ch).filter(Boolean);
      const range = !nums.length ? '' : nums[0] === nums[nums.length - 1] ? `Ch. ${nums[0]}` : `Ch. ${nums[0]}–${nums[nums.length - 1]}`;
      rows.push(h('div.lrow.dlseries' + (isOpen ? '.open' : ''), { role: 'button', tabindex: 0, 'aria-expanded': String(isOpen), on: { click: () => { isOpen ? open.delete(mid) : open.add(mid); paint(); } } },
        h('div.lrow-img', cover({ id: mid, title: ds[0].title, cover: ds[0].cover }, 256)),
        h('div.lrow-text', h('b', ds[0].title), h('span', `${plural(ds.length, 'chapter')} · ${fmtBytes(bytes)}`), range ? h('small', range) : null),
        btn('icon-btn', icon('trash', 18), (e) => { e.stopPropagation(); deleteSeries(mid, ds); }, { 'aria-label': 'Delete this series' }),
        h('span.chev', { html: icon(isOpen ? 'chevU' : 'chevD', 18) })));
      if (isOpen) rows.push(h('div.dlchs', ...ds.map(d => h('a.dlch', { href: `#/read/${d.id}` },
        h('span.dlch-text', h('b', d.label), h('small', `${d.count} pages · ${fmtBytes(d.bytes || 0)}${d.saver ? ' · data saver' : ''}`)),
        btn('icon-btn', icon('trash', 16), async (e) => { e.preventDefault(); e.stopPropagation(); await dl.remove(d.id); }, { 'aria-label': 'Delete this chapter' }))),
        h('a.dlopen', { href: `#/manga/${mid}`, html: 'Open the manga page' + icon('chevR', 16) })));
    }
    body.replaceChildren(h('section.sec', h('div.sec-head', h('h2', `Saved · ${by.size} series`)), h('div.rows.dlbody', rows)));
  }
  /* downloads report every page: repaint a few times a second at most */
  let t = null; const soon = () => { if (!t) t = setTimeout(() => { t = null; if (root.isConnected) paint(); }, 250); };
  const off = bus.on('downloads', soon);
  await paint(); ctx.restore();
  return () => { off(); clearTimeout(t); };
}

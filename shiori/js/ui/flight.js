/* Flight pack: going somewhere with no signal? Pick how long, and Shiori downloads that much
   reading from your Reading shelf (the next chapters of each, taking turns), sized by how fast
   you usually read. The screen stays on until it is done, since downloads stop when the app sleeps. */
import { h, icon, btn, sheet, toast, segmented, fmtBytes } from '../lib/dom.js';
import { library, history, db, shelfOf, settings, bus } from '../lib/store.js';
import { dl } from '../lib/offline.js';
import { stats } from '../lib/stats.js';
import { cover } from '../lib/img.js';
import { nav } from '../lib/nav.js';

const HOURS = [2, 5, 10, 24];

/* minutes per chapter from your stats (5 until there is enough to go on) */
async function pace() {
  const { tot } = await stats.summary();
  if (tot.chapters < 5 || tot.ms < 30 * 60e3) return 5;
  return Math.min(20, Math.max(2, tot.ms / tot.chapters / 60e3));
}
/* bytes per chapter, from what is already downloaded */
async function chapterSize() {
  const sized = (await db.all('downloads')).filter(d => d.bytes);
  if (sized.length >= 3) return sized.reduce((a, d) => a + d.bytes, 0) / sized.length;
  return settings.get('dataSaver') ? 3e6 : 9e6;
}
/* the Reading shelf, most recently read first; your recent history if the shelf is empty */
async function candidates() {
  const [lib, hist] = await Promise.all([library.list(), history.list()]);
  const last = new Map(hist.map(e => [e.mangaId, e.at]));
  let pick = lib.filter(e => shelfOf(e) === 'reading').sort((a, b) => (last.get(b.id) || b.addedAt || 0) - (last.get(a.id) || a.addedAt || 0));
  if (!pick.length) pick = hist.slice(0, 8).map(e => ({ id: e.mangaId, title: e.title, cover: e.cover }));
  return pick.slice(0, 12);
}
/* chapters already on the phone that you have not read */
async function unreadSaved() {
  const [dls, prog] = await Promise.all([db.all('downloads'), db.all('progress')]);
  const read = new Set(prog.filter(p => p.read).map(p => p.id));
  return dls.filter(d => !read.has(d.id)).length;
}
/* share out n chapters: each title takes one in turn, most recent first */
export function allot(plans, n) {
  const take = plans.map(() => 0); let left = n, moved = true;
  while (left > 0 && moved) { moved = false; plans.forEach((p, i) => { if (left > 0 && take[i] < p.list.length) { take[i]++; left--; moved = true; } }); }
  return plans.map((p, i) => ({ ...p, n: take[i] })).filter(p => p.n);
}

/* keep the screen on while the pack downloads (iPhone stops downloads when it locks) */
let lock = null, watching = false;
async function holdAwake() { try { if (!lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { /* not allowed here */ } }
function watch() {
  if (watching) return; watching = true; holdAwake();
  const vis = () => { if (!document.hidden && dl.pending()) holdAwake(); };
  document.addEventListener('visibilitychange', vis);
  const off = bus.on('downloads', () => {
    if (dl.pending()) return;
    off(); document.removeEventListener('visibilitychange', vis); watching = false;
    if (lock) lock.release().catch(() => {}); lock = null;
    toast('Flight pack ready. Everything is on your phone.', { label: 'See', run: () => nav.go('/downloads') });
  });
}

export async function flightPack() {
  const body = h('div.flight');
  const s = sheet({ title: 'Flight pack', body });
  if (!navigator.onLine) { body.append(h('p.fl-text', 'You are offline right now. Connect to Wi-Fi first, then open this again.')); return; }
  const wait = h('div.fl-wait', { html: icon('refresh', 18) }, h('span', 'Looking at your Reading shelf…'));
  body.append(h('p.fl-text', 'Going somewhere with no signal? Pick how long. Shiori downloads that much reading from your Reading shelf, the next chapters of each.'), wait);
  const [mins, size, picks, have] = await Promise.all([pace(), chapterSize(), candidates(), unreadSaved()]);
  if (!picks.length) { wait.replaceWith(h('p.fl-text', 'Your Reading shelf is empty. Add a few titles to it (or read a little), then come back.')); return; }
  const plans = [];
  for (const m of picks) {
    try { const p = await dl.plan(m, 0); if (p.list.length) plans.push({ m, list: p.list }); } catch (e) { /* skip that title */ }
    if (!s.el.isConnected) return;
  }
  if (!plans.length) { wait.replaceWith(h('p.fl-text', 'Everything on your Reading shelf is already downloaded. You are set.')); return; }

  let hours = 5, cur = [];
  const sum = h('div.fl-sum'), rows = h('div.fl-rows');
  const go = btn('btn primary wide', 'Download', () => {
    let added = 0; for (const p of cur) added += dl.add(p.list.slice(0, p.n), p.m);
    s.close();
    if (!added) return toast('Nothing new to download');
    watch();
    toast(`Downloading ${added} chapters. Keep Shiori open until it finishes.`, { label: 'Watch', run: () => nav.go('/downloads') });
  });
  const max = plans.reduce((a, p) => a + p.list.length, 0);
  const coming = [...dl.state.values()].filter(st => st.status !== 'error').length;   // already on their way
  function paint() {
    const need = Math.ceil(hours * 60 / mins), more = Math.max(0, need - have - coming);
    cur = allot(plans, more); const n = cur.reduce((a, p) => a + p.n, 0);
    sum.replaceChildren(
      h('b', n ? `${n} chapter${n === 1 ? '' : 's'} · about ${fmtBytes(n * size)}` : 'You already have enough saved'),
      h('small', `You read a chapter in about ${Math.round(mins)} min, so ${hours === 24 ? 'a day' : hours + ' hours'} is roughly ${need} chapters.`
        + (have ? ` ${have} unread ${have === 1 ? 'chapter is' : 'chapters are'} already saved.` : '')
        + (coming ? ` ${coming} ${coming === 1 ? 'is' : 'are'} downloading now.` : '')
        + (more > max ? ` Your shelf only has ${max} left to download.` : '')));
    rows.replaceChildren(...cur.map(p => h('div.fl-row', cover(p.m, 256), h('span', p.m.title), h('b', '+' + p.n))));
    go.disabled = !n; go.textContent = n ? `Download ${n} chapter${n === 1 ? '' : 's'}` : 'Nothing to download';
  }
  wait.replaceWith(segmented(HOURS.map(x => ({ value: x, label: x === 24 ? '1 day' : x + ' h' })), hours, (v) => { hours = v; paint(); }), sum, rows,
    h('p.fl-note', { html: icon('info', 16) + '<span>Downloads only run while Shiori is open, so leave it on screen until it says it is done. Shiori keeps the screen awake meanwhile.</span>' }), go);
  paint();
}

/* The reader: loads a chapter (from the phone if downloaded), picks the mode,
   saves your place, marks chapters read, and moves on to the next one. */
import { h, icon, esc, btn, toast, haptic } from '../lib/dom.js';
import { MD, chLabel } from '../lib/md.js';
import { pageUrl } from '../lib/img.js';
import { settings, progress, history, library, cache, db, bus } from '../lib/store.js';
import { dl } from '../lib/offline.js';
import { stats } from '../lib/stats.js';
import { AL } from '../lib/track.js';
import { neighbors } from '../lib/order.js';
import { nav } from '../lib/nav.js';
import { ScrollMode } from './scroll.js';
import { PagedMode } from './paged.js';
import { titleMode, autoMode, readerSettings, chapterSheet } from './rmenu.js';

export async function render(ctx) {
  const id = ctx.params[0], { root } = ctx;
  const el = h('div.reader.ui', { dataset: { bg: settings.get('bg') } });
  const stage = h('div.rd-stage'), loading = h('div.rd-loading', { html: '<i></i>' }, h('span', 'Opening chapter…'));
  el.append(stage, loading); root.append(el);
  const R = { el, stage, c: null, m: null, chs: [], prog: new Map(), srcs: [], mode: 'rtl', view: null, page: 0, n: 0, finished: false, seen: new Set(), lastMove: Date.now(), offline: false };
  let alive = true, wakeLock = null, timer = null;
  const cleanups = [];

  /* ---- load everything ---- */
  try {
    const rec = await db.get('downloads', id);
    try { R.c = await MD.chapter(id); }
    catch (e) { if (!rec) throw e; R.c = { id, mangaId: rec.mangaId, ch: rec.ch, vol: rec.vol, title: rec.chTitle || '', groups: rec.groups || [], lang: rec.lang, pages: rec.count, at: rec.at }; R.offline = true; }
    /* the manga, its chapter list and the pages, all at once */
    const [mm, chs, pagesErr] = await Promise.all([
      MD.manga(R.c.mangaId).catch(async () => (await cache.manga(R.c.mangaId)) || { id: R.c.mangaId, title: (rec && rec.title) || R.c.mangaTitle || 'Manga', cover: rec && rec.cover, tags: [], lang: 'ja', links: {} }),
      MD.feed(R.c.mangaId).catch(async () => { const cm = await cache.manga(R.c.mangaId); return (cm && cm.chapters) || []; }),
      R.c.ext && !rec ? null : loadPages(rec).then(() => null, (e) => e)]);
    R.m = mm; R.chs = chs;
    if (!R.chs.some(c => c.id === R.c.id)) R.chs.push(R.c);
    R.prog = await progress.forManga(R.c.mangaId);
    if (R.c.ext && !rec) return external();
    if (pagesErr) throw pagesErr;
  } catch (e) {
    loading.remove();
    el.append(h('div.rd-error', { html: icon('offline', 40) }, h('h3', 'Could not open this chapter'), h('p', e.message || String(e)), h('div.row-btns', btn('btn ghost', 'Back', () => nav.back('/')), btn('btn primary', 'Try again', () => nav.go('/read/' + id, { replace: true })))));
    return () => {};
  }
  /* you left while it was loading: build nothing */
  if (!root.isConnected) return () => {};
  async function loadPages(rec) {
    if (rec) { const local = await dl.pages(id); if (local) { R.srcs = local; R.offline = true; cleanups.push(() => local.forEach(u => URL.revokeObjectURL(u))); return; } }
    const saver = settings.get('dataSaver');
    R.at = await MD.atHome(id);
    const files = saver ? R.at.saver : R.at.data;
    if (!files.length) throw new Error('This chapter has no pages on MangaDex.');
    R.srcs = files.map(f => pageUrl(R.at, f, saver));
    R.saver = saver;
  }
  /* a page failed: ask MangaDex for another image server, then rebuild that page's address */
  const retry = async (i) => {
    if (R.offline) return null;
    R.at = await MD.atHome(id, true); const files = R.saver ? R.at.saver : R.at.data;
    R.srcs = files.map(f => pageUrl(R.at, f, R.saver)); return R.srcs[i];
  };

  const { prev, next } = neighbors(R.chs, R.c);
  R.n = R.srcs.length;
  const old = R.prog.get(id);
  const startPage = ctx.query.p != null ? +ctx.query.p : old && !old.read && old.page < R.n ? old.page : 0;

  /* ---- the bars ---- */
  const label = h('div.rd-label', h('b', R.m.title), h('span', chLabel(R.c) + (R.c.groups.length ? ' · ' + R.c.groups.map(g => g.name).join(', ') : '') + (R.offline ? ' · saved' : '')));
  const top = h('div.rd-top', btn('icon-btn', icon('back'), () => nav.back('/manga/' + R.m.id), { 'aria-label': 'Close reader' }), label,
    btn('icon-btn', icon('list'), () => chapterSheet(R), { 'aria-label': 'Chapters' }), btn('icon-btn', icon('sliders'), () => readerSettings(R), { 'aria-label': 'Reader settings' }));
  const range = h('input.range', { type: 'range', min: 1, max: Math.max(1, R.n), value: startPage + 1, 'aria-label': 'Page' });
  const pnum = h('span.rd-num'), pill = h('div.rd-pill');
  const autoBtn = btn('icon-btn', icon('play'), () => toggleAuto(), { 'aria-label': 'Auto-scroll' });
  const bottom = h('div.rd-bottom', btn('icon-btn', icon('skipB'), () => go(prev, -1), { 'aria-label': 'Previous chapter', disabled: !prev }), h('div.rd-range', range, pnum), autoBtn, btn('icon-btn', icon('skipF'), () => go(next, 1), { 'aria-label': 'Next chapter', disabled: !next }));
  el.append(top, bottom, pill);
  el.classList.toggle('nopage', !settings.get('showPage'));
  range.addEventListener('input', () => R.view && R.view.goTo(+range.value - 1));

  const endCard = () => h('div.endcard',
    h('p.mini', `End of ${chLabel(R.c, true)}`),
    next ? h('div', h('small', 'Next'), h('b', chLabel(next)), btn('btn primary', icon('skipF', 18) + 'Read next chapter', () => go(next, 1))) : h('div', h('b', 'You are all caught up'), h('p.mini', 'No newer chapter in your languages yet.')),
    btn('btn ghost', 'Back to ' + esc(R.m.title), () => nav.go('/manga/' + R.m.id, { replace: true })));

  /* ---- build the view for the current mode ---- */
  R.rebuild = () => {
    const keep = R.page;
    if (R.view) R.view.destroy();
    R.mode = titleMode(R.m.id) || (settings.get('mode') === 'auto' ? autoMode(R.m) : settings.get('mode'));
    el.dataset.mode = R.mode; autoBtn.hidden = R.mode !== 'vertical';
    const o = { start: keep, preload: settings.get('preload'), fit: settings.get('fit'), retry, crop: settings.get('crop'), endCard: endCard(), onPage, onTap, onEdge, gap: settings.get('gap'), tapInvert: settings.get('tapInvert') };
    if (R.mode === 'vertical') R.view = new ScrollMode(stage, R.srcs, o);
    else R.view = new PagedMode(stage, R.srcs, { ...o, dir: R.mode, spread: settings.get('dbl') !== 'never' && innerWidth > innerHeight && innerWidth > 700 });
    R.bright(settings.get('brightness'));
  };
  R.reload = () => nav.go(`/read/${id}?p=${R.page}`, { replace: true });
  R.bright = (v) => { stage.style.filter = v < 100 ? `brightness(${v / 100})` : ''; };
  R.wake = async (on) => { try { if (on && 'wakeLock' in navigator && !document.hidden) { wakeLock = await navigator.wakeLock.request('screen'); } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; } } catch (e) { /* refused */ } };
  R.open = (c) => go(c, 0);
  R.autoRestart = () => { if (R.view && R.view.autoOn) R.view.auto(settings.get('autoScroll')); };
  function toggleAuto() { if (!R.view || !R.view.auto) return; const on = !R.view.autoOn; R.view.auto(on ? settings.get('autoScroll') : 0); autoBtn.innerHTML = icon(on ? 'pause' : 'play'); if (on) ui(false); }

  function go(c, dir) {
    if (!c) { toast(dir > 0 ? 'No next chapter yet' : 'This is the first chapter'); return; }
    if (c.ext) { window.open(c.ext, '_blank', 'noopener'); toast('That chapter is on the publisher’s site'); return; }
    haptic(); nav.go('/read/' + c.id, { replace: true });
  }
  function ui(show) { el.classList.toggle('ui', show == null ? !el.classList.contains('ui') : show); }
  function onTap(zone) { if (zone === 'center') ui(); }
  function onEdge(d) { if (d > 0) go(next, 1); else go(prev, -1); }
  let saveT = null;
  function onPage(i, atEnd) {
    R.page = Math.max(0, Math.min(R.n - 1, i)); R.lastMove = Date.now();
    range.value = R.page + 1; pnum.textContent = `${R.page + 1} / ${R.n}`; pill.textContent = atEnd ? 'End' : `${R.page + 1} / ${R.n}`;
    if (!R.seen.has(R.page)) { R.seen.add(R.page); if (R.seen.size > 1) stats.page(); }
    clearTimeout(saveT); saveT = setTimeout(save, 500);
    if ((R.page >= R.n - 1 || atEnd) && !R.finished) finish();
  }
  function save() {
    if (!alive && !R.dirty) return;
    progress.save(R.c, R.page, R.n, R.finished && settings.get('markOnFinish'));
    history.touch({ mangaId: R.m.id, chapterId: R.c.id, title: R.m.title, cover: R.m.cover, label: chLabel(R.c, true), page: R.page, pages: R.n });
  }
  async function finish() {
    R.finished = true; const was = R.prog.get(id); save();
    if (was && was.read) return;
    stats.chapter(R.m);
    const lib = await library.get(R.m.id); if (lib && lib.unread > 0) library.patch(R.m.id, { unread: lib.unread - 1 });
    const u = await db.get('updates', id); if (u && !u.seen) { await db.put('updates', { ...u, seen: true }); bus.emit('updates'); }
    AL.finished(R.m, R.c).then(r => { if (r) toast(`AniList: chapter ${r.n} saved`); }).catch(e => toast('AniList: ' + e.message));
  }

  /* ---- keys, wake lock, time spent ---- */
  const keys = (e) => {
    if (e.target.closest('input, textarea')) return;
    const k = e.key, rtl = R.mode === 'rtl';
    if (k === 'ArrowRight') { e.preventDefault(); rtl ? R.view.prev() : R.view.next(); }
    else if (k === 'ArrowLeft') { e.preventDefault(); rtl ? R.view.next() : R.view.prev(); }
    else if (k === 'ArrowDown' || k === ' ' || k === 'PageDown') { e.preventDefault(); R.view.next(); }
    else if (k === 'ArrowUp' || k === 'PageUp') { e.preventDefault(); R.view.prev(); }
    else if (k === 'm' || k === 'Enter') ui();
    else if (k === 'n') go(next, 1); else if (k === 'p') go(prev, -1);
    else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen && el.requestFullscreen().catch(() => {});
  };
  addEventListener('keydown', keys);
  const vis = () => { if (!document.hidden && settings.get('keepAwake')) R.wake(true); if (document.hidden) save(); };
  document.addEventListener('visibilitychange', vis);
  timer = setInterval(() => { if (!document.hidden && Date.now() - R.lastMove < 90000) stats.time(15000); }, 15000);
  const onResize = () => { if (R.mode !== 'vertical' && settings.get('dbl') !== 'never') { const want = innerWidth > innerHeight && innerWidth > 700; if (want !== R.spread) { R.spread = want; R.rebuild(); } } };
  addEventListener('resize', onResize);
  const meta = document.querySelector('meta[name="theme-color"]'), oldTheme = meta && meta.content; if (meta) meta.content = '#000000';

  loading.remove();
  R.page = Math.max(0, Math.min(R.n - 1, startPage)); R.spread = innerWidth > innerHeight && innerWidth > 700;
  R.rebuild(); onPage(R.page);
  if (settings.get('keepAwake')) R.wake(true);
  setTimeout(() => ui(false), 1800);
  if (R.offline) toast('Reading from your downloads');

  function external() {
    loading.remove();
    el.append(h('div.rd-error', { html: icon('external', 40) }, h('h3', 'This chapter is on the publisher’s site'), h('p', 'MangaDex links to the official release for this one.'), h('div.row-btns', btn('btn ghost', 'Back', () => nav.back('/manga/' + R.c.mangaId)), h('a.btn.primary', { href: R.c.ext, target: '_blank', rel: 'noopener', text: 'Open it' }))));
    return () => {};
  }
  return () => {
    alive = false; R.dirty = true; clearTimeout(saveT); save();
    if (R.view) R.view.destroy(); clearInterval(timer);
    removeEventListener('keydown', keys); removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', vis);
    if (wakeLock) wakeLock.release().catch(() => {}); if (meta && oldTheme) meta.content = oldTheme;
    cleanups.forEach(f => f());
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
}

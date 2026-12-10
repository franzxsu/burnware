/* The reader: loads a chapter (from the phone if downloaded), picks the mode,
   saves your place, marks chapters read, and moves on to the next one.
   Webtoon mode reads non-stop: the next chapter is added below as you near the
   end, and the bars, progress and address follow the chapter you are in. */
import { h, icon, esc, btn, toast, haptic, menu } from '../lib/dom.js';
import { MD, chLabel } from '../lib/md.js';
import { pageUrl } from '../lib/img.js';
import { settings, progress, history, library, cache, db, bus, SHELVES } from '../lib/store.js';
import { dl } from '../lib/offline.js';
import { stats } from '../lib/stats.js';
import { pageTools } from './pagehold.js';
import { AL } from '../lib/track.js';
import { neighbors, unreadCount } from '../lib/order.js';
import { nav } from '../lib/nav.js';
import { ScrollMode } from './scroll.js';
import { PagedMode } from './paged.js';
import { titleMode, autoMode, readerSettings, chapterSheet } from './rmenu.js';

export async function render(ctx) {
  const id = ctx.params[0], { root } = ctx;
  const el = h('div.reader.ui', { dataset: { bg: settings.get('bg'), filter: settings.get('pageFilter') || 'none' } });
  let stage = h('div.rd-stage'); const loading = h('div.rd-loading', { html: '<i></i>' }, h('span', 'Opening chapter…'));
  el.append(stage, loading); root.append(el);
  /* R.seg is the chapter you are on. R.order lists the chapters in the view, top to bottom
     (more than one only in non-stop webtoon mode). R.c, R.n and R.page mirror R.seg. */
  const R = { el, stage, c: null, m: null, chs: [], prog: new Map(), mode: 'rtl', view: null, page: 0, n: 0, lastMove: Date.now(), seg: null, order: [], segs: new Map() };
  let alive = true, wakeLock = null, timer = null, appending = null, prev = null, next = null;
  const continuous = () => R.mode === 'vertical' && settings.get('continuous') !== false;

  /* one chapter's pages and reading state */
  async function loadSeg(c) {
    const fresh = { c, page: 0, seen: new Set(), finished: false };
    if (await db.get('downloads', c.id)) {
      const local = await dl.pages(c.id);
      if (local) return { ...fresh, srcs: local, n: local.length, offline: true, revoke: () => local.forEach(u => URL.revokeObjectURL(u)) };
    }
    const saver = settings.get('dataSaver'), at = await MD.atHome(c.id), files = saver ? at.saver : at.data;
    if (!files.length) throw new Error('This chapter has no pages on MangaDex.');
    return { ...fresh, srcs: files.map(f => pageUrl(at, f, saver)), n: files.length, at, saver, offline: false };
  }
  /* a page failed: ask MangaDex for another image server (once every few seconds at most)
     and fix the page addresses in place, so pages not loaded yet use it too */
  const retryFor = (seg) => async (i, tries) => {
    if (seg.offline) return null;
    if (!seg.freshT || Date.now() - seg.freshT > 8000) {
      seg.freshT = Date.now(); seg.at = await MD.atHome(seg.c.id, true);
      const files = seg.saver ? seg.at.saver : seg.at.data;
      seg.srcs.splice(0, seg.srcs.length, ...files.map(f => pageUrl(seg.at, f, seg.saver)));
    }
    const u = seg.srcs[i]; return u ? u + (u.includes('?') ? '&' : '?') + 'r=' + (tries || 1) : null;
  };

  /* ---- load the chapter you opened ---- */
  try {
    const rec = await db.get('downloads', id);
    let c;
    try { c = await MD.chapter(id); }
    catch (e) { if (!rec) throw e; c = { id, mangaId: rec.mangaId, ch: rec.ch, vol: rec.vol, title: rec.chTitle || '', groups: rec.groups || [], lang: rec.lang, pages: rec.count, at: rec.at }; }
    R.c = c;
    /* the manga, its chapter list and the pages, all at once */
    const [mm, chs, first] = await Promise.all([
      MD.manga(c.mangaId).catch(async () => (await cache.manga(c.mangaId)) || { id: c.mangaId, title: (rec && rec.title) || c.mangaTitle || 'Manga', cover: rec && rec.cover, tags: [], lang: 'ja', links: {} }),
      MD.feed(c.mangaId).catch(async () => { const cm = await cache.manga(c.mangaId); return (cm && cm.chapters) || []; }),
      c.ext && !rec ? null : loadSeg(c).catch(e => e)]);
    R.m = mm; R.chs = chs;
    if (!R.chs.some(x => x.id === c.id)) R.chs.push(c);
    R.prog = await progress.forManga(c.mangaId);
    if (c.ext && !rec) return external();
    if (first instanceof Error) throw first;
    R.seg = first; R.order = [first]; R.segs.set(c.id, first);
  } catch (e) {
    loading.remove();
    el.append(h('div.rd-error', { html: icon('offline', 40) }, h('h3', 'Could not open this chapter'), h('p', e.message || String(e)), h('div.row-btns', btn('btn ghost', 'Back', () => nav.back('/')), btn('btn primary', 'Try again', () => nav.go('/read/' + id, { replace: true })))));
    return () => {};
  }
  /* you left while it was loading: build nothing */
  if (!root.isConnected) { if (R.seg.revoke) R.seg.revoke(); return () => {}; }

  const old = R.prog.get(id);
  R.seg.page = Math.max(0, Math.min(R.seg.n - 1, ctx.query.p != null ? +ctx.query.p : old && !old.read && old.page < R.seg.n ? old.page : 0));

  /* ---- the bars ---- */
  const sub = h('span'), label = h('div.rd-label', h('b', R.m.title), sub);
  /* bookmark: save this title to your library (Reading shelf) without leaving the chapter */
  const libBtn = btn('icon-btn.libmark', icon('bookmark'), () => saveToLibrary(), { 'aria-label': 'Save to library' });
  const top = h('div.rd-top', btn('icon-btn', icon('back'), () => nav.back('/manga/' + R.m.id), { 'aria-label': 'Close reader' }), label, libBtn,
    btn('icon-btn', icon('list'), () => chapterSheet(R), { 'aria-label': 'Chapters' }), btn('icon-btn', icon('sliders'), () => readerSettings(R), { 'aria-label': 'Reader settings' }));
  const shelfName = (id) => (SHELVES.find(s => s.id === id) || SHELVES[0]).label;
  const paintLib = async () => { const e = await library.get(R.m.id); libBtn.classList.toggle('on', !!e); libBtn.setAttribute('aria-label', e ? 'In your library: ' + shelfName(e.shelf) : 'Save to library'); };
  const addTo = async (shelf) => { await library.add(R.m, shelf); await library.patch(R.m.id, { unread: unreadCount(R.chs, R.prog), latest: R.m.latest }); };
  async function saveToLibrary() {
    haptic();
    if (await library.get(R.m.id)) return shelfMenu();
    await addTo('reading'); paintLib();
    toast('Saved to your library: Reading', { label: 'Change', run: shelfMenu });
  }
  async function shelfMenu() {
    const e = await library.get(R.m.id);
    menu(e ? 'In your library: ' + shelfName(e.shelf) : 'Save to library', [...SHELVES.map(s => ({ icon: e && e.shelf === s.id ? 'check' : 'folder', label: s.label,
      run: async () => { if (e) await library.patch(R.m.id, { shelf: s.id }); else await addTo(s.id); paintLib(); toast('In ' + s.label); } })),
      { icon: 'trash', label: 'Remove from library', danger: true, hidden: !e, run: async () => { await library.remove(R.m.id); paintLib(); toast('Removed from library', { label: 'Undo', run: async () => { await db.put('library', e); bus.emit('library', e.id); paintLib(); } }); } }]);
  }
  paintLib();
  const range = h('input.range', { type: 'range', min: 1, max: 1, value: 1, 'aria-label': 'Page' });
  const pnum = h('span.rd-num'), pill = h('div.rd-pill');
  const autoBtn = btn('icon-btn', icon('play'), () => toggleAuto(), { 'aria-label': 'Auto-scroll' });
  const prevBtn = btn('icon-btn', icon('skipB'), () => go(prev, -1), { 'aria-label': 'Previous chapter' });
  const nextBtn = btn('icon-btn', icon('skipF'), () => go(next, 1), { 'aria-label': 'Next chapter' });
  const pt = pageTools(R, el);   // hold a page to save or share it; the heart saves the page you are on
  el.append(top, h('div.rd-bottom', prevBtn, h('div.rd-range', range, pnum), pt.heart, autoBtn, nextBtn), pill);
  el.classList.toggle('nopage', !settings.get('showPage'));
  range.addEventListener('input', () => R.view && R.view.goTo(+range.value - 1));
  /* the bars show the chapter you are on */
  function paintBars() {
    const s = R.seg; R.c = s.c; R.n = s.n; R.srcs = s.srcs; R.offline = s.offline; R.page = s.page;
    ({ prev, next } = neighbors(R.chs, s.c));
    sub.textContent = chLabel(s.c) + (s.c.groups.length ? ' · ' + s.c.groups.map(g => g.name).join(', ') : '') + (s.offline ? ' · saved' : '');
    range.max = Math.max(1, s.n); prevBtn.disabled = !prev; nextBtn.disabled = !next;
  }

  /* ---- the card after the last page ---- */
  const endEl = h('div.endcard');
  function paintEnd(state, err) {
    const last = R.order[R.order.length - 1] || R.seg, nc = neighbors(R.chs, last.c).next;
    const kids = [h('p.mini', `End of ${chLabel(last.c, true)}`)];
    if (state === 'loading' && nc) kids.push(h('div', h('i.rd-spin'), h('small', 'Up next'), h('b', chLabel(nc))));
    else if (state === 'error' && nc) kids.push(h('div', h('b', 'Could not load the next chapter'), h('p.mini', (err && err.message) || ''), btn('btn primary', icon('refresh', 18) + 'Try again', () => append(true))));
    else if (nc) kids.push(h('div', h('small', 'Next'), h('b', chLabel(nc)), btn('btn primary', icon('skipF', 18) + 'Read next chapter', () => go(nc, 1))));
    else kids.push(h('div', h('b', 'You are all caught up'), h('p.mini', 'No newer chapter in your languages yet.')));
    kids.push(btn('btn ghost', 'Back to ' + esc(R.m.title), () => nav.go('/manga/' + R.m.id, { replace: true })));
    endEl.replaceChildren(...kids);
  }
  const divider = (s) => h('div.chsep', h('small', 'Next chapter'), h('b', chLabel(s.c) + (s.c.title ? ' · ' + s.c.title : '')), s.c.groups.length ? h('span', s.c.groups.map(g => g.name).join(', ')) : null);

  /* ---- non-stop: add the next chapter below when you get near the end of the last one ---- */
  function append(force) {
    if (!continuous() || appending || !alive) return;
    const last = R.order[R.order.length - 1]; if (!last || (!force && R.seg !== last)) return;
    const nc = neighbors(R.chs, last.c).next; if (!nc || R.segs.has(nc.id)) return;
    const v = R.view;
    paintEnd('loading');
    appending = loadSeg(nc).then((s) => {
      if (!alive || R.view !== v) { if (s.revoke) s.revoke(); return; }
      R.segs.set(nc.id, s); R.order.push(s);
      v.append(nc.id, s.srcs, { retry: retryFor(s), header: divider(s) });
      paintEnd(); v.track();   // no longer at the bottom: the page pill should say so
    }, (e) => { if (alive && R.view === v) paintEnd('error', e); }).finally(() => { appending = null; });
  }
  /* page by page modes: near the end, get the next chapter ready so it opens at once */
  function prefetch(seg) {
    if (seg.prefetched || continuous()) return; seg.prefetched = true;
    const nc = neighbors(R.chs, seg.c).next; if (!nc) return;
    MD.chapter(nc.id).catch(() => {});
    db.get('downloads', nc.id).then((rec) => {
      if (rec) return;
      return MD.atHome(nc.id).then((at) => { const saver = settings.get('dataSaver'); (saver ? at.saver : at.data).slice(0, 3).forEach(f => { const im = new Image(); im.decoding = 'async'; im.src = pageUrl(at, f, saver); }); });
    }).catch(() => {});
  }
  /* you scrolled into another chapter of the strip */
  function enter(seg) {
    const was = R.seg; if (was === seg) return;
    if (was) { saveSeg(was); if (R.order.indexOf(seg) > R.order.indexOf(was) && !was.finished) finish(was); }
    R.seg = seg; paintBars();
    try { window.history.replaceState(window.history.state, '', '#/read/' + seg.c.id); } catch (e) { /* fine */ }   // (history here is the reading history)
    /* keep the chapter before this one; older ones leave the strip once they are well above you */
    const k = R.order.indexOf(seg);
    for (let j = 0; j < k - 1; j++) if (R.view.drop) R.view.drop(R.order[j].c.id);
  }
  const onDrop = (key) => { const s = R.segs.get(key); if (!s) return; R.segs.delete(key); R.order.splice(R.order.indexOf(s), 1); if (s.revoke) s.revoke(); };

  /* ---- build the view for the current mode ---- */
  R.rebuild = () => {
    const keep = R.seg.page;
    if (R.view) {
      R.view.destroy();
      /* a fresh stage: the old mode's tap, swipe and pinch handlers leave with the old element.
         (Kept, they doubled every tap, so tapping could not hide the bars after switching modes.) */
      const fresh = stage.cloneNode(false); stage.replaceWith(fresh); stage = R.stage = fresh;
    }
    R.mode = titleMode(R.m.id) || (settings.get('mode') === 'auto' ? autoMode(R.m) : settings.get('mode'));
    el.dataset.mode = R.mode; autoBtn.hidden = R.mode !== 'vertical'; autoBtn.innerHTML = icon('play');
    /* start again with just the chapter you are on */
    for (const s of R.order) if (s !== R.seg) { if (s.revoke) s.revoke(); R.segs.delete(s.c.id); }
    R.order = [R.seg]; appending = null; paintEnd();
    const s = R.seg;
    const o = { key: s.c.id, start: keep, preload: settings.get('preload'), fit: settings.get('fit'), retry: retryFor(s), crop: settings.get('crop'), endCard: endEl, onPage, onTap, onEdge, onDrop,
      gap: settings.get('gap'), tapInvert: settings.get('tapInvert'), more: () => !!appending, onAutoStop: () => { autoBtn.innerHTML = icon('play'); } };
    if (R.mode === 'vertical') R.view = new ScrollMode(stage, s.srcs, o);
    else R.view = new PagedMode(stage, s.srcs, { ...o, dir: R.mode, spread: settings.get('dbl') !== 'never' && innerWidth > innerHeight && innerWidth > 700 });
    R.bright(settings.get('brightness'));
  };
  R.reload = () => nav.go(`/read/${R.seg.c.id}?p=${R.seg.page}`, { replace: true });
  R.bright = (v) => { stage.style.filter = v < 100 ? `brightness(${v / 100})` : ''; };
  /* night reading: warm, sepia, dark (white pages turn black) or gray; on the pages only */
  R.filter = (v) => { el.dataset.filter = v || 'none'; };
  R.wake = async (on) => { try { if (on && 'wakeLock' in navigator && !document.hidden) { wakeLock = await navigator.wakeLock.request('screen'); } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; } } catch (e) { /* refused */ } };
  R.open = (c) => go(c, 0);
  R.autoRestart = () => { if (R.view && R.view.autoOn) R.view.auto(settings.get('autoScroll')); };
  function toggleAuto() { if (!R.view || !R.view.auto) return; const on = !R.view.autoOn; R.view.auto(on ? settings.get('autoScroll') : 0); autoBtn.innerHTML = icon(on ? 'pause' : 'play'); if (on) ui(false); }

  function go(c, dir) {
    if (!c) { toast(dir > 0 ? 'No next chapter yet' : 'This is the first chapter'); return; }
    if (c.ext) { window.open(c.ext, '_blank', 'noopener'); toast('That chapter is on the publisher’s site'); return; }
    haptic();
    if (R.view && R.view.has && R.view.has(c.id)) { R.view.goTo(0, true, c.id); ui(false); return; }   // already in the strip
    nav.go('/read/' + c.id, { replace: true });
  }
  function ui(show) { el.classList.toggle('ui', show == null ? !el.classList.contains('ui') : show); }
  function onTap(zone) { if (zone === 'center') ui(); }
  function onEdge(d) { if (d > 0) go(next, 1); else go(prev, -1); }
  let saveT = null;
  function onPage(i, atEnd, key) {
    const seg = (key != null && R.segs.get(key)) || R.seg; if (!seg) return;
    if (seg !== R.seg) enter(seg);
    seg.page = Math.max(0, Math.min(seg.n - 1, i)); R.page = seg.page; R.lastMove = Date.now();
    range.value = seg.page + 1; pnum.textContent = `${seg.page + 1} / ${seg.n}`; pill.textContent = atEnd ? 'End' : `${seg.page + 1} / ${seg.n}`; pt.paint();
    if (!seg.seen.has(seg.page)) { seg.seen.add(seg.page); if (seg.seen.size > 1) stats.page(); }
    clearTimeout(saveT); saveT = setTimeout(() => saveSeg(seg), 500);
    if ((seg.page >= seg.n - 1 || atEnd) && !seg.finished) finish(seg);
    if (seg.page >= seg.n - 5) append();
    if (seg.page >= seg.n - 3) prefetch(seg);
  }
  function saveSeg(seg) {
    if (!seg) return;
    progress.save(seg.c, seg.page, seg.n, seg.finished && settings.get('markOnFinish'));
    if (seg === R.seg) history.touch({ mangaId: R.m.id, chapterId: seg.c.id, title: R.m.title, cover: R.m.cover, label: chLabel(seg.c, true), page: seg.page, pages: seg.n });
  }
  async function finish(seg) {
    seg.finished = true; const was = R.prog.get(seg.c.id); saveSeg(seg);
    if (settings.get('markOnFinish')) R.prog.set(seg.c.id, { ...(was || {}), id: seg.c.id, read: true });
    if (was && was.read) return;
    stats.chapter(R.m);
    const lib = await library.get(R.m.id); if (lib && lib.unread > 0) library.patch(R.m.id, { unread: lib.unread - 1 });
    const u = await db.get('updates', seg.c.id); if (u && !u.seen) { await db.put('updates', { ...u, seen: true }); bus.emit('updates'); }
    AL.finished(R.m, seg.c).then(r => { if (r) toast(`AniList: chapter ${r.n} saved`); }).catch(e => toast('AniList: ' + e.message));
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
  const vis = () => { if (!document.hidden && settings.get('keepAwake')) R.wake(true); if (document.hidden) saveSeg(R.seg); };
  document.addEventListener('visibilitychange', vis);
  timer = setInterval(() => { if (!document.hidden && Date.now() - R.lastMove < 90000) stats.time(15000); }, 15000);
  const onResize = () => { if (R.mode !== 'vertical' && settings.get('dbl') !== 'never') { const want = innerWidth > innerHeight && innerWidth > 700; if (want !== R.spread) { R.spread = want; R.rebuild(); } } };
  addEventListener('resize', onResize);
  const meta = document.querySelector('meta[name="theme-color"]'), oldTheme = meta && meta.content; if (meta) meta.content = '#000000';

  loading.remove();
  R.spread = innerWidth > innerHeight && innerWidth > 700;
  paintBars(); R.rebuild(); onPage(R.seg.page);
  if (settings.get('keepAwake')) R.wake(true);
  setTimeout(() => ui(false), 1800);
  if (R.seg.offline) toast('Reading from your downloads');

  function external() {
    loading.remove();
    el.append(h('div.rd-error', { html: icon('external', 40) }, h('h3', 'This chapter is on the publisher’s site'), h('p', 'MangaDex links to the official release for this one.'), h('div.row-btns', btn('btn ghost', 'Back', () => nav.back('/manga/' + R.c.mangaId)), h('a.btn.primary', { href: R.c.ext, target: '_blank', rel: 'noopener', text: 'Open it' }))));
    return () => {};
  }
  return () => {
    alive = false; clearTimeout(saveT); saveSeg(R.seg); pt.off();
    if (R.view) R.view.destroy(); clearInterval(timer);
    removeEventListener('keydown', keys); removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', vis);
    if (wakeLock) wakeLock.release().catch(() => {}); if (meta && oldTheme) meta.content = oldTheme;
    R.order.forEach(s => { if (s.revoke) s.revoke(); });
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
}

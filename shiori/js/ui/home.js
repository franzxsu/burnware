/* Home: what's new and popular, what you were reading, and what just came out. */
import { h, icon, esc, btn, toast, haptic, sheet, toggle } from '../lib/dom.js';
import { keep, isHidden } from '../lib/hide.js';
import { MD, chLabel } from '../lib/md.js';
import { history, settings, bus } from '../lib/store.js';
import { similar, seeds, known, mangaFor, trending } from '../lib/recs.js';
import { coverUrl, cover } from '../lib/img.js';
import { updates } from '../lib/update.js';
import { nav } from '../lib/nav.js';
import { topbar, action, rail, row, skeleton, section, errorBox, when, card } from './parts.js';

const GENRES = ['Action', 'Romance', 'Comedy', 'Fantasy', 'Isekai', 'Slice of Life', 'Drama', 'Horror', 'Mystery', 'Sci-Fi', 'Sports', 'Psychological', 'Thriller', 'Adventure', 'Historical', 'Mecha'];

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'Shiori', large: true, actions: [action('dice', 'Random manga', randomManga), action('search', 'Search', () => nav.go('/search'))] });
  const hero = h('div.hero', h('div.hero-track', h('div.hero-slide.sk')));
  const cont = h('div'), news = h('div'), latest = h('div'), trend = h('div'), because = h('div'), pop = h('div'), top = h('div'), fresh = h('div');
  const genres = section('Genres', null, h('div.chips.wrap.gpad', GENRES.map(g => h('a.chip', { href: `#/search?genre=${encodeURIComponent(g)}`, text: g }))), 'tag');
  const off = h('div'), incog = h('div');
  /* incognito: a reminder that it is on, with a way out */
  const paintIncog = () => incog.replaceChildren(settings.get('incognito') ? h('div.incogbar', { html: icon('eye', 18) }, h('span', 'Incognito is on. What you read stays out of History, Stats and AniList.'), btn('btn ghost sm', 'Turn off', () => settings.set('incognito', false))) : '');
  paintIncog();
  root.append(bar, incog, off, hero, cont, news, latest, trend, because, pop, genres, top, fresh, h('p.foot', { html: 'Manga and covers come from <a href="https://mangadex.org" target="_blank" rel="noopener">MangaDex</a>. Thank the scanlation groups credited on each chapter.' }));

  /* continue reading, from your history */
  const showContinue = async () => {
    const hist = (await history.list()).slice(0, 14);
    cont.replaceChildren(hist.length ? section('Continue reading', '#/history', h('div.rail', hist.map(e => {
      const c = card({ id: e.mangaId, title: e.title, cover: e.cover }, { sub: `${e.label}${e.pages ? ` · ${Math.min(e.pages, e.page + 1)}/${e.pages}` : ''}`, progress: e.pages ? (e.page + 1) / e.pages : null });
      c.href = `#/read/${e.chapterId}`; return c;
    })), 'book') : '');
  };
  const showNews = async () => {
    const list = (await updates.list()).filter(u => !u.seen).slice(0, 4);
    news.replaceChildren(list.length ? section('New in your library', '#/updates', h('div.rows', list.map(u => row({ m: { id: u.mangaId, title: u.title, cover: u.cover }, href: `#/read/${u.id}`, line1: u.label, line2: when(u.at) }))), 'bell') : '');
  };
  showContinue(); showNews();
  const offs = [bus.on('history', showContinue), bus.on('updates', showNews), bus.on('settings', (k) => { if (k === 'incognito' || k === '*') paintIncog(); })];

  /* everything below needs the internet. gen goes up when the screen switches between online and offline,
     so answers that arrive late do not land in the wrong state */
  let heroTimer = null, gen = 0, onOnline = null, retryT = null, tries = 0;
  const fill = async (el, title, href, ic, load, make) => {
    const g = gen; el.replaceChildren(section(title, href, skeleton(6, 'rail'), ic));
    try { const r = await load(); if (g === gen) el.replaceChildren(section(title, href, make(r), ic)); }
    catch (e) { if (g !== gen) return; if (e && e.status === 0) return goOffline(); el.replaceChildren(section(title, href, h('div.inline-err', h('span', (e && e.message) || String(e)), btn('btn ghost sm', 'Retry', () => fill(el, title, href, ic, load, make))), ic)); }
  };
  const loadHero = () => {
    const g = gen; clearInterval(heroTimer); hero.replaceChildren(h('div.hero-track', h('div.hero-slide.sk')));
    MD.popularNew().then(r => { tries = 0; if (g === gen && root.isConnected) heroTimer = showHero(hero, r.items); })
      .catch(e => { if (g !== gen) return; if (e && e.status === 0) return goOffline(); hero.replaceChildren(errorBox(e, loadHero)); });
  };
  const loadNet = () => {
    gen++; clearTimeout(retryT); off.replaceChildren(); hero.hidden = false; genres.hidden = false;
    if (onOnline) { removeEventListener('online', onOnline); onOnline = null; }
    loadHero();
    fill(latest, 'Latest updates', '#/list/latest', 'zap', () => MD.latest(0, 40), (r) => h('div.rows', keep(r.items).slice(0, 12).map(({ manga: m, chapter: c }) => row({ m, href: `#/manga/${m.id}`, line1: chLabel(c, true) + (c.title ? ' · ' + c.title : ''), line2: `${c.groups.map(g => g.name).join(', ') || 'No group'} · ${when(c.at)}` }))));
    fill(pop, 'Popular', '#/list/popular', 'flame', () => MD.popular(0, 18), (r) => rail(r.items));
    fill(top, 'Top rated', '#/list/top', 'trophy', () => MD.top(0, 18), (r) => rail(r.items));
    fill(fresh, 'Recently added', '#/list/new', 'sparkle', () => MD.fresh(0, 18), (r) => rail(r.items));
    loadTrending(); loadBecause();
  };
  /* Trending this week, from AniList, filled in when ready */
  async function loadTrending() {
    const g = gen;
    trend.replaceChildren(section('Trending this week', '#/list/trending', skeleton(6, 'rail'), 'chart'));
    try {
      const ids = await trending(); if (g !== gen) return;
      const map = ids.length ? await MD.byIds(ids) : new Map(), items = keep(ids.map(x => map.get(x)).filter(Boolean));
      if (g === gen) trend.replaceChildren(items.length >= 3 ? section('Trending this week', '#/list/trending', rail(items), 'chart') : '');
    } catch (e) { if (g === gen) trend.replaceChildren(); }
  }
  /* "Because you read X": suggestions from what you read, filled in when ready */
  const becauseSec = (m, body) => h('section.sec', h('div.sec-head', h('h2.because', { html: icon('sparkle', 18) }, h('span', h('small', 'Because you read'), h('b', m.title))),
    h('a.more', { href: `#/list/similar/${m.id}?name=${encodeURIComponent(m.title)}`, html: 'See all' + icon('chevR', 16) })), body);
  async function loadBecause() {
    const g = gen;
    try {
      const ids = await seeds(); if (!ids.length || g !== gen) return;
      const skip = await known(), parts = ids.map(() => h('div'));
      because.replaceChildren(...parts);
      for (let k = 0; k < ids.length; k++) {
        const m = await mangaFor(ids[k]).catch(() => null); if (g !== gen) return; if (!m) continue;
        parts[k].replaceChildren(becauseSec(m, skeleton(6, 'rail')));
        const recIds = await similar(m, { exclude: skip, max: 14 });
        const map = recIds.length ? await MD.byIds(recIds) : new Map(), items = recIds.map(x => map.get(x)).filter(Boolean);
        if (g !== gen) return;
        if (items.length < 3) { parts[k].replaceChildren(); continue; }
        items.forEach(x => skip.add(x.id));   // the second list does not repeat the first
        parts[k].replaceChildren(becauseSec(m, rail(items)));
      }
    } catch (e) { if (g === gen) because.replaceChildren(); }
  }
  /* offline (or the internet stopped answering): show what still works, and fill in the rest when you are back */
  function goOffline() {
    gen++; clearInterval(heroTimer); hero.hidden = true; genres.hidden = true; [latest, trend, because, pop, top, fresh].forEach(x => x.replaceChildren());
    off.replaceChildren(h('div.offcard', h('span.offic', { html: icon('offline', 26) }), h('div', h('b', 'You are offline'), h('p', 'Your library, history and downloads still work. The rest comes back when you are online.')),
      h('div.row-btns', btn('btn primary sm', 'Try again', loadNet), h('a.btn.ghost.sm', { href: '#/downloads', text: 'Downloads' }), h('a.btn.ghost.sm', { href: '#/library', text: 'Library' }))));
    if (!onOnline) { onOnline = () => { removeEventListener('online', onOnline); onOnline = null; loadNet(); }; addEventListener('online', onOnline); }
    /* the phone says it is online but nothing gets through (weak signal, or the connection just came back): try again by itself, waiting longer each time */
    clearTimeout(retryT); if (navigator.onLine) retryT = setTimeout(() => { if (root.isConnected) loadNet(); }, Math.min(30000, 2000 * 2 ** tries++));
  }
  if (navigator.onLine) loadNet(); else goOffline();
  ctx.restore();
  return () => { offs.forEach(f => f()); clearInterval(heroTimer); clearTimeout(retryT); bar._off && bar._off(); if (onOnline) removeEventListener('online', onOnline); };
}

/* the big swipeable banner of new, popular titles */
function showHero(hero, items) {
  items = keep(items);
  const track = h('div.hero-track'), dots = h('div.hero-dots');
  items.slice(0, 8).forEach((m, i) => {
    const bg = m.cover ? coverUrl(m.id, m.cover, 512) : '';
    track.append(h('a.hero-slide', { href: `#/manga/${m.id}`, style: bg ? { '--img': `url("${bg}")` } : null },
      h('div.hero-in', cover(m, 256, 'hero-cover'), h('div.hero-text', h('small', { html: icon('flame', 14) + ' New & popular' }), h('h2', m.title), h('p', m.tags.filter(t => t.group === 'genre').slice(0, 3).map(t => t.name).join(' · ')), h('span.btn.primary.sm', { html: icon('book', 16) + 'Read' })))));
    dots.append(h('i', { class: i ? '' : 'on' }));
  });
  hero.replaceChildren(track, dots);
  const n = track.children.length; let cur = 0, paused = false;
  track.addEventListener('scroll', () => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== cur) { cur = i; [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i)); } }, { passive: true });
  track.addEventListener('pointerdown', () => { paused = true; });
  return setInterval(() => { if (paused || document.hidden || !n) return; cur = (cur + 1) % n; track.scrollTo({ left: cur * track.clientWidth, behavior: 'smooth' }); }, 6000);
}
/* the dice: pick genres (or none), and get a random title among the most-followed that match */
let genreTags = null;
async function randomManga() {
  haptic();
  const pick = { tags: [], strip: false, done: false, ...(settings.get('randomPick') || {}) }, chosen = new Set(pick.tags);
  const chips = h('div.chips.wrap'), go = btn('btn primary wide', icon('dice', 18) + 'Surprise me', roll);
  const s = sheet({ title: 'Random manga', body: h('div.randpick', h('p.hint', 'Pick genres to narrow it down, or none for anything. It picks from the 1,000 most-followed titles that match, in your languages.'), chips,
    toggle('Webtoons only', pick.strip, (v) => { pick.strip = v; }), toggle('Finished series only', pick.done, (v) => { pick.done = v; }), go) });
  const paint = () => chips.replaceChildren(h('button.chip' + (chosen.size ? '' : '.on'), { type: 'button', text: 'Any genre', on: { click: () => { chosen.clear(); paint(); } } }),
    ...(genreTags || []).filter(t => t.group === 'genre').map(t => h('button.chip' + (chosen.has(t.id) ? '.on' : ''), { type: 'button', text: t.name, on: { click: () => { chosen.has(t.id) ? chosen.delete(t.id) : chosen.add(t.id); haptic(); paint(); } } })));
  paint();
  if (!genreTags) MD.tags().then(t => { genreTags = t; paint(); }).catch(() => { /* offline: any genre only */ });
  async function roll() {
    settings.set('randomPick', { tags: [...chosen], strip: pick.strip, done: pick.done });
    const strip = pick.strip && (genreTags || []).find(t => /long strip/i.test(t.name));
    go.disabled = true; go.innerHTML = icon('dice', 18) + 'Rolling…';
    try {
      let m = null;
      for (let i = 0; i < 3 && (!m || isHidden(m.id)); i++) m = await MD.randomFrom({ tags: [...chosen, ...(strip ? [strip.id] : [])], status: pick.done ? ['completed'] : [] });
      if (!m || isHidden(m.id)) { toast('Nothing matches all of that. Try fewer genres.'); go.disabled = false; go.innerHTML = icon('dice', 18) + 'Surprise me'; return; }
      s.close(); nav.go('/manga/' + m.id);
    } catch (e) { toast(e.message); go.disabled = false; go.innerHTML = icon('dice', 18) + 'Surprise me'; }
  }
}
export { randomManga };
void settings; void esc; void btn;

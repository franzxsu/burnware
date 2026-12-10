/* A manga's page: cover, info, your shelf, continue button, downloads, and every chapter. */
import { h, icon, esc, btn, menu, sheet, toast, haptic, fmtNum } from '../lib/dom.js';
import { MD, chLabel } from '../lib/md.js';
import { library, progress, history, cache, SHELVES, settings, bus } from '../lib/store.js';
import { coverUrl, cover } from '../lib/img.js';
import { dl } from '../lib/offline.js';
import { AL } from '../lib/track.js';
import { resumePoint, unreadCount } from '../lib/order.js';
import { nav } from '../lib/nav.js';
import { topbar, action, rail, errorBox, skeleton, section } from './parts.js';
import { chapterList } from './chapters.js';
import { similar } from '../lib/recs.js';
import { downloadMenu } from './dlmenu.js';
import { scores } from '../lib/scores.js';
import { rateSheet } from './rate.js';
import { estimate, everyText, nextText } from '../lib/cadence.js';

const STATUS = { ongoing: 'Ongoing', completed: 'Completed', hiatus: 'On hiatus', cancelled: 'Cancelled' };
const REL = { sequel: 'Sequel', prequel: 'Prequel', side_story: 'Side story', spin_off: 'Spin-off', main_story: 'Main story', adapted_from: 'Adapted from', alternate_story: 'Alternate story', doujinshi: 'Doujinshi', colored: 'Coloured', monochrome: 'Black & white', shared_universe: 'Same universe', same_franchise: 'Same franchise', based_on: 'Based on', preserialization: 'Pre-serialisation', serialization: 'Serialisation', alternate_version: 'Other version' };

export async function render(ctx) {
  const id = ctx.params[0], { root } = ctx;
  const bar = topbar({ back: '/', actions: [] }); bar.classList.add('clear');
  root.append(bar, h('div.mhead.sk', h('div.mhead-in', h('div.mcover'), h('div.mtext', h('h1', ' '), h('p', ' ')))), skeleton(8, 'rows'));
  let m, offline = false;
  try { m = await MD.manga(id); cache.putManga(m); }
  catch (e) { m = await cache.manga(id); offline = true; if (!m) { root.replaceChildren(bar, errorBox(e, () => nav.go('/manga/' + id, { replace: true }))); return; } }
  let chs = [];
  try { chs = await MD.feed(id); cache.putManga({ ...m, chapters: chs }); }
  catch (e) { const c = await cache.manga(id); chs = (c && c.chapters) || []; offline = true; }
  const prog = await progress.forManga(id), hist = (await history.list()).find(x => x.mangaId === id), downloaded = new Set((await dl.forManga(id)).map(d => d.id));
  let lib = await library.get(id);

  const bg = m.cover ? coverUrl(m.id, m.cover, 512) : '';
  const libBtn = h('button.btn.lib', { type: 'button' }), readBtn = h('a.btn.primary.read'), alBtn = h('button.btn.ghost.al', { type: 'button', hidden: !AL.connected() });
  const paintLib = () => { libBtn.innerHTML = icon('bookmark', 18) + `<span>${lib ? esc((SHELVES.find(s => s.id === lib.shelf) || SHELVES[0]).label) : 'Add to library'}</span>`; libBtn.classList.toggle('in', !!lib); };
  const paintRead = () => {
    const r = resumePoint(chs, prog, hist);
    readBtn.innerHTML = icon('play', 16) + `<span>${r ? `${r.label} · ${esc(chLabel(r.c, true))}` : 'No chapters yet'}</span>`;
    readBtn.href = r ? `#/read/${r.c.id}` : '#'; readBtn.classList.toggle('off', !r);
    if (lib) { const u = unreadCount(chs, prog); if (u !== lib.unread) library.patch(id, { unread: u }); }
  };
  libBtn.onclick = () => { haptic(); menu(lib ? 'Move to shelf' : 'Add to a shelf', [...SHELVES.map(s => ({ icon: lib && lib.shelf === s.id ? 'check' : 'folder', label: s.label, run: async () => { lib = lib ? await library.patch(id, { shelf: s.id }) : await library.add(m, s.id); if (!lib.unread) await library.patch(id, { unread: unreadCount(chs, prog), latest: m.latest }); paintLib(); toast(`In ${s.label}`); } })), { icon: 'trash', label: 'Remove from library', danger: true, hidden: !lib, run: async () => { await library.remove(id); lib = null; paintLib(); toast('Removed from library', { label: 'Undo', run: async () => { lib = await library.add(m); paintLib(); } }); } }]); };
  alBtn.onclick = async () => {
    alBtn.innerHTML = icon('refresh', 16) + '<span>AniList…</span>';
    try {
      const e = await AL.entry(m); if (!e) { toast('Could not find this on AniList'); return paintAL(); }
      menu('AniList' + (e.mediaListEntry ? ` · ${e.mediaListEntry.status.toLowerCase()} · ch. ${e.mediaListEntry.progress}` : ''), [
        ...[['CURRENT', 'Reading'], ['PLANNING', 'Plan to read'], ['COMPLETED', 'Completed'], ['PAUSED', 'Paused'], ['DROPPED', 'Dropped']].map(([s, l]) => ({ icon: 'bookmark', label: l, run: async () => { try { await AL.setStatus(m, s); toast('AniList: ' + l); } catch (er) { toast(er.message); } } })),
        { icon: 'external', label: 'Open on AniList', run: () => window.open(e.siteUrl, '_blank', 'noopener') }]);
    } catch (er) { toast(er.message); }
    paintAL();
  };
  const paintAL = () => { alBtn.innerHTML = icon('sync', 16) + '<span>AniList</span>'; };
  paintLib(); paintRead(); paintAL();

  const st = h('div.mstats');
  const people = [...m.authors, ...m.artists.filter(a => !m.authors.some(b => b.id === a.id))];
  const head = h('div.mhead', { style: bg ? { '--img': `url("${bg}")` } : null },
    h('div.mhead-in',
      h('button.mcover', { type: 'button', 'aria-label': 'All covers', on: { click: () => covers(m) } }, cover(m, 512)),
      h('div.mtext', h('h1', m.title),
        h('p.people', people.length ? people.map((p, i) => [i ? ', ' : '', h('a', { href: `#/list/author/${p.id}?name=${encodeURIComponent(p.name)}`, text: p.name })]) : 'Unknown author'),
        h('p.facts', [STATUS[m.status], m.year, m.demo && m.demo !== 'none' ? m.demo[0].toUpperCase() + m.demo.slice(1) : null, { ja: 'Manga', ko: 'Manhwa', zh: 'Manhua', 'zh-hk': 'Manhua' }[m.lang], m.rating !== 'safe' ? m.rating : null].filter(Boolean).join(' · ')), st)));
  MD.stats([id]).then(s => { const x = s[id]; if (!x) return; st.replaceChildren(x.rating && x.rating.bayesian ? h('span', { html: icon('star', 14) + (x.rating.bayesian).toFixed(2) }) : '', h('span', { html: icon('bookmark', 14) + fmtNum(x.follows) })); }).catch(() => {});

  const desc = h('div.desc.clamp', { html: md(m.desc) || '<p class="mini">No description.</p>' });
  const descBtn = btn('more-btn', 'More', () => { const open = desc.classList.toggle('clamp'); descBtn.textContent = open ? 'More' : 'Less'; });
  const tags = h('div.chips.wrap', m.tags.filter(t => t.group !== 'content').map(t => h('a.chip', { href: `#/search?inc=${t.id}`, text: t.name })));
  const L = m.links || {}, linkDefs = [['al', 'AniList', (v) => `https://anilist.co/manga/${v}`], ['mal', 'MyAnimeList', (v) => `https://myanimelist.net/manga/${v}`], ['mu', 'MangaUpdates', (v) => /^\d+$/.test(v) ? `https://www.mangaupdates.com/series.html?id=${v}` : `https://www.mangaupdates.com/series/${v}`], ['raw', 'Official (raw)', (v) => v], ['engtl', 'Official (English)', (v) => v], ['amz', 'Amazon', (v) => v], ['bw', 'BookWalker', (v) => `https://bookwalker.jp/${v}`]];
  const links = h('div.chips.wrap.links', h('a.chip', { href: `https://mangadex.org/title/${m.id}`, target: '_blank', rel: 'noopener', html: icon('external', 14) + 'MangaDex' }), linkDefs.filter(([k]) => L[k]).map(([k, label, f]) => h('a.chip', { href: f(L[k]), target: '_blank', rel: 'noopener', html: icon('external', 14) + label })));
  const alts = m.alts.length ? h('details.alts', h('summary', `Other titles (${m.alts.length})`), h('p', m.alts.join(' · '))) : null;
  const dlBtn = btn('btn ghost dlbtn', icon('download', 18) + '<span>Download</span>', () => downloadMenu(m, { chs, prog }));
  /* the button says what is on the phone: "12 saved", or "3 left" while downloading */
  const paintDl = async () => {
    const x = (await dl.info()).get(m.id) || { saved: 0, left: 0, err: 0 };
    dlBtn.classList.toggle('saved', !x.left && x.saved > 0); dlBtn.classList.toggle('busy', x.left > 0);
    dlBtn.innerHTML = x.left ? icon('download', 18) + `<span>Downloading · ${x.left} left</span>` : x.saved ? icon('check', 18) + `<span>${x.saved} saved</span>` : icon('download', 18) + '<span>Download</span>';
  };
  let dlT = null; const dlSoon = () => { if (!dlT) dlT = setTimeout(() => { dlT = null; if (root.isConnected) paintDl(); }, 300); };
  paintDl();
  /* your score, 1 to 10: the star fills in and shows the number */
  const scoreBtn = btn('icon-btn scorebtn', icon('star', 20), () => rateSheet(m));
  const paintScore = async () => { const x = await scores.get(id); scoreBtn.classList.toggle('on', !!x); scoreBtn.innerHTML = icon('star', 20) + (x ? `<span>${x.s}</span>` : ''); scoreBtn.setAttribute('aria-label', x ? `Your score: ${x.s}. Change it` : 'Give it a score'); };
  paintScore();
  const actions = h('div.mactions', readBtn, h('div.mrow', libBtn, dlBtn, alBtn, scoreBtn, btn('icon-btn', icon('share'), () => share(m), { 'aria-label': 'Share' })));
  /* when the next chapter is likely, for titles still coming out */
  const est = m.status !== 'completed' && m.status !== 'cancelled' ? estimate(chs) : null;
  const nextLine = est ? h('p.nextch', { html: icon('calendar', 16) }, h('span', `${nextText(est)} · new chapters ${everyText(est)}`)) : '';
  const related = h('div'), also = h('div');
  const list = chapterList({ m, chs, prog, downloaded, onChange: paintRead });
  root.replaceChildren(bar, head, offline ? h('p.banner', { html: icon('offline', 16) + 'Offline: showing what was saved on this phone.' }) : '', actions, nextLine, h('div.pad', desc, descBtn, alts, tags, links), related, list, also);
  if (m.related.length && !offline) {
    MD.byIds(m.related.map(r => r.id)).then(map => { const items = m.related.map(r => { const x = map.get(r.id); return x ? { ...x, _rel: r.rel } : null; }).filter(Boolean); if (items.length) related.replaceChildren(section('Related', null, rail(items, (x) => ({ sub: REL[x._rel] || x._rel })), 'link')); }).catch(() => {});
  }
  /* "You might also like", under the chapters: AniList readers' picks and same-genre titles */
  if (!offline) setTimeout(async () => {
    try {
      const ids = await similar(m, { exclude: new Set((await library.list()).map(x => x.id)), max: 14 });
      const map = ids.length >= 3 ? await MD.byIds(ids) : new Map(), items = ids.map(x => map.get(x)).filter(Boolean);
      if (items.length >= 3 && root.isConnected) also.replaceChildren(section('You might also like', `#/list/similar/${m.id}?name=${encodeURIComponent(m.title)}`, rail(items), 'sparkle'));
    } catch (e) { /* a bonus: stay quiet */ }
  }, 600);
  const offs = [bus.on('scores', (mid) => { if (mid === id) paintScore(); }), bus.on('downloads', dlSoon), bus.on('progress', async (mid) => { if (mid !== id) return; const p = await progress.forManga(id); p.forEach((v, k) => prog.set(k, v)); paintRead(); list.repaint(); }), list._off];
  ctx.restore();
  return () => offs.forEach(f => f && f());
}
/* MangaDex descriptions are a little Markdown: links, bold, italics, paragraphs, horizontal rules */
function md(s) {
  if (!s) return '';
  let t = esc(s).replace(/\r/g, '');
  t = t.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>').replace(/^---+$/gm, '<hr>');
  return t.split(/\n{2,}/).map(p => p.trim() ? `<p>${p.replace(/\n/g, '<br>')}</p>` : '').join('');
}
async function covers(m) {
  const body = h('div.covers', h('p.mini', 'Loading covers…'));
  sheet({ title: 'Covers', body, tall: true });
  try { const list = await MD.covers(m.id); body.replaceChildren(...list.map(c => h('a.cv', { href: coverUrl(m.id, c.file, 0), target: '_blank', rel: 'noopener' }, h('img', { src: coverUrl(m.id, c.file, 512), loading: 'lazy', alt: '' }), h('small', c.vol ? 'Vol. ' + c.vol : 'Cover')))); }
  catch (e) { body.replaceChildren(errorBox(e)); }
}
async function share(m) {
  const url = location.href.split('#')[0] + '#/manga/' + m.id;
  try { if (navigator.share) await navigator.share({ title: m.title, text: m.title, url }); else { await navigator.clipboard.writeText(url); toast('Link copied'); } } catch (e) { /* cancelled */ }
}
void settings;

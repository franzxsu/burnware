/* Search: type, or filter by genre (tap once to include, twice to exclude), status, audience, language, sort. */
import { h, icon, btn, sheet, debounce, haptic, esc } from '../lib/dom.js';
import { keep } from '../lib/hide.js';
import { MD } from '../lib/md.js';
import { kv } from '../lib/store.js';
import { nav } from '../lib/nav.js';
import { grid, skeleton, errorBox, empty, infinite, card } from './parts.js';

const SORTS = [['relevance', 'Best match'], ['followedCount', 'Most followed'], ['rating', 'Top rated'], ['latestUploadedChapter', 'Latest chapter'], ['createdAt', 'Newest added'], ['year', 'Year'], ['title', 'Title A–Z']];
const STATUS = [['ongoing', 'Ongoing'], ['completed', 'Completed'], ['hiatus', 'Hiatus'], ['cancelled', 'Cancelled']];
const DEMO = [['shounen', 'Shōnen'], ['shoujo', 'Shōjo'], ['seinen', 'Seinen'], ['josei', 'Josei'], ['none', 'None']];
const ORIG = [['ja', 'Japanese (manga)'], ['ko', 'Korean (manhwa)'], ['zh', 'Chinese (manhua)'], ['zh-hk', 'Hong Kong'], ['en', 'English (comics)']];
const RATE = [['safe', 'Safe'], ['suggestive', 'Suggestive'], ['erotica', 'Erotica'], ['pornographic', 'Adult']];
const split = (s) => (s ? String(s).split(',').filter(Boolean) : []);

export async function render(ctx) {
  const { root, query } = ctx;
  const f = { q: query.q || '', tags: split(query.inc), exTags: split(query.exc), status: split(query.st), demo: split(query.demo), orig: split(query.orig), ratings: split(query.rat), order: query.sort || '', year: query.year || '' };
  let tags = [];
  const input = h('input.search-in', { type: 'search', placeholder: 'Search titles…', value: f.q, enterkeyhint: 'search', autocomplete: 'off', 'aria-label': 'Search' });
  const fbtn = btn('icon-btn', icon('filter'), () => openFilters(), { 'aria-label': 'Filters' });
  const head = h('header.topbar.searchbar', h('div.tb-row', h('label.search-box', { html: icon('search', 18) }, input, btn('clear', icon('x', 16), () => { input.value = ''; f.q = ''; go(); input.focus(); }, { 'aria-label': 'Clear' })), fbtn));
  const active = h('div.chips.active-f'), out = h('div.results'), more = h('div.more-sentinel');
  root.append(head, active, out, more);

  if (query.genre) {
    try { tags = await MD.tags(); const t = tags.find(x => x.name.toLowerCase() === query.genre.toLowerCase()); if (t && !f.tags.includes(t.id)) f.tags.push(t.id); } catch (e) { /* offline */ }
  }
  let offset = 0, total = 0, loading = false, token = 0;
  const count = () => f.tags.length + f.exTags.length + f.status.length + f.demo.length + f.orig.length + f.ratings.length + (f.year ? 1 : 0) + (f.order ? 1 : 0);
  const syncUrl = () => {
    const p = new URLSearchParams(); if (f.q) p.set('q', f.q); if (f.tags.length) p.set('inc', f.tags.join()); if (f.exTags.length) p.set('exc', f.exTags.join());
    if (f.status.length) p.set('st', f.status.join()); if (f.demo.length) p.set('demo', f.demo.join()); if (f.orig.length) p.set('orig', f.orig.join()); if (f.ratings.length) p.set('rat', f.ratings.join()); if (f.order) p.set('sort', f.order); if (f.year) p.set('year', f.year);
    const s = p.toString(); history.replaceState(history.state, '', '#/search' + (s ? '?' + s : ''));
  };
  const showActive = async () => {
    fbtn.dataset.count = count() || ''; active.innerHTML = '';
    if (!count()) return;
    if (!tags.length && (f.tags.length || f.exTags.length)) { try { tags = await MD.tags(); } catch (e) { /* offline */ } }
    const name = (id) => (tags.find(t => t.id === id) || { name: 'tag' }).name;
    const chip = (label, rm, cls = '') => h('button.chip.on' + cls, { type: 'button', html: esc(label) + icon('x', 14), on: { click: () => { rm(); go(); } } });
    f.tags.forEach(id => active.append(chip(name(id), () => f.tags.splice(f.tags.indexOf(id), 1))));
    f.exTags.forEach(id => active.append(chip('not ' + name(id), () => f.exTags.splice(f.exTags.indexOf(id), 1), '.ex')));
    for (const [arr, list] of [[f.status, STATUS], [f.demo, DEMO], [f.orig, ORIG], [f.ratings, RATE]]) arr.forEach(v => active.append(chip((list.find(x => x[0] === v) || [, v])[1], () => arr.splice(arr.indexOf(v), 1))));
    if (f.year) active.append(chip(String(f.year), () => { f.year = ''; }));
    if (f.order) active.append(chip('Sort: ' + SORTS.find(s => s[0] === f.order)[1], () => { f.order = ''; }));
  };
  async function load(reset) {
    if (loading && !reset) return;
    const my = ++token;
    if (reset) { offset = 0; total = 0; out.replaceChildren(skeleton(12)); }
    if (!reset && offset >= total) return;
    loading = true;
    try {
      const r = await MD.search(f, offset, 30);
      if (my !== token) return;
      if (reset) out.replaceChildren(r.items.length ? grid(r.items) : empty('search', 'Nothing found', f.q ? `No titles match “${f.q}” with these filters.` : 'Try fewer filters.'));
      else keep(r.items).forEach(m => out.querySelector('.grid') && out.querySelector('.grid').append(card(m)));
      total = r.total; offset += r.items.length;
      if (reset && f.q) remember(f.q);
    } catch (e) { if (my === token) out.replaceChildren(errorBox(e, () => load(true))); }
    finally { if (my === token) loading = false; }
  }
  const go = () => { syncUrl(); showActive(); if (!f.q && !count()) showStart(); else load(true); };
  async function showStart() {
    token++; const recent = await kv.get('searches', []);
    out.replaceChildren(h('div.start', recent.length ? h('div', h('h3.mini', 'Recent searches'), h('div.chips.wrap', recent.map(q => h('button.chip', { type: 'button', html: icon('clock', 14) + esc(q), on: { click: () => { input.value = q; f.q = q; go(); } } })), h('button.chip.ghost', { type: 'button', text: 'Clear', on: { click: async () => { await kv.set('searches', []); showStart(); } } }))) : null,
      h('h3.mini', 'Popular right now'), skeleton(9)));
    try { const r = await MD.popular(0, 18); const g = out.querySelector('.start .grid'); if (g) g.replaceWith(grid(r.items)); } catch (e) { /* fine */ }
  }
  async function remember(q) { const r = (await kv.get('searches', [])).filter(x => x.toLowerCase() !== q.toLowerCase()); r.unshift(q); await kv.set('searches', r.slice(0, 12)); }
  input.addEventListener('input', debounce(() => { f.q = input.value.trim(); go(); }, 450));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { input.blur(); } });

  async function openFilters() {
    haptic();
    const body = h('div.filters', h('p.mini', 'Loading genres…'));
    const s = sheet({ title: 'Filters', body, tall: true });
    if (!tags.length) { try { tags = await MD.tags(); } catch (e) { body.replaceChildren(errorBox(e)); return; } }
    const pick = (title, list, arr) => h('div.fgroup', h('h4', title), h('div.chips.wrap', list.map(([v, label]) => { const b = h('button.chip', { type: 'button', text: label, class: arr.includes(v) ? 'on' : '', on: { click: () => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); b.classList.toggle('on', i < 0); haptic(); } } }); return b; })));
    const sortRow = h('div.fgroup', h('h4', 'Sort by'), h('div.chips.wrap', SORTS.map(([v, label]) => { const b = h('button.chip', { type: 'button', text: label, class: (f.order || (f.q ? 'relevance' : 'followedCount')) === v ? 'on' : '', on: { click: () => { f.order = v; sortRow.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); haptic(); } } }); return b; })));
    const groups = {}; tags.forEach(t => (groups[t.group] = groups[t.group] || []).push(t));
    const tri = (t) => { const b = h('button.chip.tri', { type: 'button', text: t.name }); const paint = () => { b.classList.toggle('on', f.tags.includes(t.id)); b.classList.toggle('ex', f.exTags.includes(t.id)); }; paint(); b.onclick = () => { haptic(); if (f.tags.includes(t.id)) { f.tags.splice(f.tags.indexOf(t.id), 1); f.exTags.push(t.id); } else if (f.exTags.includes(t.id)) f.exTags.splice(f.exTags.indexOf(t.id), 1); else f.tags.push(t.id); paint(); }; return b; };
    const year = h('input.field', { type: 'number', inputmode: 'numeric', placeholder: 'Any year', value: f.year, min: 1900, max: 2100 });
    body.replaceChildren(sortRow, pick('Status', STATUS, f.status), pick('Audience', DEMO, f.demo), pick('Original language', ORIG, f.orig), pick('Content rating', RATE, f.ratings),
      h('div.fgroup', h('h4', 'Year'), year),
      h('p.mini', 'Genres and themes: tap once to include, twice to exclude.'),
      ...['genre', 'theme', 'format', 'content'].filter(g => groups[g]).map(g => h('div.fgroup', h('h4', { genre: 'Genres', theme: 'Themes', format: 'Format', content: 'Content' }[g]), h('div.chips.wrap', groups[g].map(tri)))),
      h('div.sheet-foot', btn('btn ghost', 'Reset', () => { Object.assign(f, { tags: [], exTags: [], status: [], demo: [], orig: [], ratings: [], order: '', year: '' }); s.close(); go(); }), btn('btn primary', 'Show results', () => { f.year = year.value ? +year.value : ''; s.close(); go(); })));
  }
  const stop = infinite(more, () => { if (f.q || count()) load(false); });
  go();
  if (!f.q && !count() && !ctx.pop) setTimeout(() => input.focus(), 300);
  ctx.restore();
  return () => stop();
}
void nav;

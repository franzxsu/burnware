/* Settings: how it looks, how the reader behaves, which languages, backups, AniList, credits. */
import { h, icon, esc, btn, toggle, segmented, slider, ask, toast, fmtBytes, sheet, haptic, timeAgo } from '../lib/dom.js';
import { unhide } from '../lib/hide.js';
import { MD } from '../lib/md.js';
import { settings, db, bus } from '../lib/store.js';
import { AL } from '../lib/track.js';
import { dl } from '../lib/offline.js';
import { topbar } from './parts.js';

export const ACCENTS = [['#f2542d', 'Vermilion'], ['#ff6fa3', 'Sakura'], ['#7bc47f', 'Matcha'], ['#5b8cff', 'Indigo'], ['#f5b544', 'Gold'], ['#a77bff', 'Wisteria'], ['#25c2c2', 'Teal']];
const LANGS = [['en', 'English'], ['tl', 'Filipino'], ['es-la', 'Spanish (LatAm)'], ['es', 'Spanish'], ['pt-br', 'Portuguese (BR)'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'], ['id', 'Indonesian'], ['vi', 'Vietnamese'], ['th', 'Thai'], ['ru', 'Russian'], ['pl', 'Polish'], ['tr', 'Turkish'], ['ar', 'Arabic'], ['ms', 'Malay'], ['uk', 'Ukrainian'], ['ja', 'Japanese (raw)'], ['ko', 'Korean (raw)'], ['zh', 'Chinese (simplified)'], ['zh-hk', 'Chinese (traditional)']];
const S = (k) => settings.get(k), set = (k) => (v) => settings.set(k, v);

export async function render(ctx) {
  const { root, query } = ctx;
  const group = (id, title, ...kids) => h('section.sgroup', { id: 's-' + id }, h('h3', title), h('div.scard', kids));
  const choice = (label, opts, k) => h('div.row.col', h('span.row-text', h('span', label)), segmented(opts.map(([value, l, ic]) => ({ value, label: l, icon: ic })), S(k), set(k)));
  const accent = h('div.swatches', ACCENTS.map(([c, n]) => h('button.sw-c', { type: 'button', title: n, 'aria-label': n, style: { background: c }, class: S('accent') === c ? 'on' : '', on: { click: (e) => { settings.set('accent', c); accent.querySelectorAll('.sw-c').forEach(b => b.classList.toggle('on', b === e.currentTarget)); } } })));
  const langs = h('div.chips.wrap', LANGS.map(([code, name]) => { const b = h('button.chip', { type: 'button', text: name, class: S('langs').includes(code) ? 'on' : '', on: { click: () => { let L = S('langs').slice(); L = L.includes(code) ? L.filter(x => x !== code) : [...L, code]; if (!L.length) return toast('Keep at least one language'); settings.set('langs', L); b.classList.toggle('on'); } } }); return b; }));
  const ratings = h('div.chips.wrap', [['safe', 'Safe'], ['suggestive', 'Suggestive'], ['erotica', 'Erotica'], ['pornographic', 'Adult (18+)']].map(([v, n]) => { const b = h('button.chip', { type: 'button', text: n, class: S('ratings').includes(v) ? 'on' : '', on: { click: () => { let R = S('ratings').slice(); R = R.includes(v) ? R.filter(x => x !== v) : [...R, v]; if (!R.length) return; settings.set('ratings', R); b.classList.toggle('on'); } } }); return b; }));
  const al = h('div'); paintAL();
  function paintAL() {
    const u = S('alUser');
    if (u) { al.replaceChildren(h('div.row', h('span.row-text', h('span', 'Signed in as ' + u.name), h('small', 'Finishing a chapter moves your AniList progress forward.')), btn('btn ghost sm', 'Sign out', () => { AL.disconnect(); paintAL(); })), toggle('Sync progress automatically', S('alSync'), set('alSync'))); return; }
    const cid = h('input.field', { placeholder: 'Your AniList Client ID (a number)', value: S('alClient'), inputmode: 'numeric' }), tok = h('textarea.field', { rows: 3, placeholder: 'Paste the token AniList shows you' });
    al.replaceChildren(h('ol.steps',
      h('li', { html: 'On a computer or phone browser, open <a href="https://anilist.co/settings/developer" target="_blank" rel="noopener">anilist.co/settings/developer</a> and tap <b>Create New Client</b>.' }),
      h('li', { html: 'Name it <b>Shiori</b>. For <b>Redirect URL</b> type exactly: <code>https://anilist.co/api/v2/oauth/pin</code> and save.' }),
      h('li', 'Copy the Client ID it shows, paste it below, and tap Get token.'),
      h('li', 'Approve, copy the long token AniList shows, paste it below, and tap Connect.')),
      cid, h('div.row-btns', btn('btn ghost', 'Get token', () => { if (!cid.value.trim()) return toast('Paste your Client ID first'); settings.set('alClient', cid.value.trim()); window.open(AL.authUrl(cid.value.trim()), '_blank', 'noopener'); })),
      tok, h('div.row-btns', btn('btn primary', 'Connect', async () => { if (!tok.value.trim()) return toast('Paste the token first'); try { const v = await AL.connect(tok.value); toast('Connected as ' + v.name); paintAL(); } catch (e) { toast('AniList said: ' + e.message); } })));
  }
  /* tags you never want to see: hidden from browsing, search and suggestions (not from your library) */
  const hiddenHint = h('small'), paintHidden = () => { const n = (S('blockedTags') || []).length; hiddenHint.textContent = n ? `${n} hidden` : 'None. Tap to choose genres or themes you never want to see'; };
  const hiddenRow = h('div.row.tap', { role: 'button', tabindex: 0, on: { click: hiddenTags } }, h('span.row-text', h('span', 'Hidden tags'), hiddenHint), h('span.chev', { html: icon('chevR', 18) }));
  paintHidden();
  async function hiddenTags() {
    const body = h('div.tagpick', h('p.mini', 'Loading tags…'));
    sheet({ title: 'Hidden tags', body, tall: true, onClose: paintHidden });
    try {
      const tags = await MD.tags(), hidden = new Set(S('blockedTags') || []);
      const chip = (t) => { const b = h('button.chip', { type: 'button', text: t.name, class: hidden.has(t.id) ? 'ex' : '', on: { click: () => { hidden.has(t.id) ? hidden.delete(t.id) : hidden.add(t.id); b.classList.toggle('ex', hidden.has(t.id)); settings.set('blockedTags', [...hidden]); haptic(); } } }); return b; };
      body.replaceChildren(h('p.hint', 'Tap a tag to hide every title that has it, everywhere you browse, search or get suggestions. Your library stays as it is. Tap again to show it.'),
        ...[['genre', 'Genres'], ['theme', 'Themes'], ['format', 'Format'], ['content', 'Content']].map(([g, label]) => { const list = tags.filter(t => t.group === g); return list.length ? h('div.fgroup', h('h4', label), h('div.chips.wrap', list.map(chip))) : null; }));
    } catch (e) { body.replaceChildren(h('p.mini', 'Could not load the tag list: ' + e.message)); }
  }
  /* titles you said you are not interested in: see them, and show any of them again */
  const hiddenTitlesHint = h('small'), paintHiddenTitles = () => { const n = (S('hiddenTitles') || []).length; hiddenTitlesHint.textContent = n ? `${n} hidden from browsing` : 'None yet. Long-press any cover and tap Not interested'; };
  const hiddenTitlesRow = h('div.row.tap', { role: 'button', tabindex: 0, on: { click: hiddenTitles } }, h('span.row-text', h('span', 'Not interested'), hiddenTitlesHint), h('span.chev', { html: icon('chevR', 18) }));
  paintHiddenTitles();
  function hiddenTitles() {
    const body = h('div.hidlist');
    const paint = () => { const list = S('hiddenTitles') || []; body.replaceChildren(list.length ? h('div.rows', list.map(x => h('div.lrow', h('div.lrow-text', h('b', x.title), h('small', 'Hidden ' + timeAgo(x.at))), btn('btn ghost sm', 'Show again', () => { unhide(x.id); paint(); })))) : h('p.mini', 'Nothing hidden. Long-press any cover while browsing and tap Not interested to hide it.')); };
    paint(); sheet({ title: 'Not interested', body, tall: true, onClose: paintHiddenTitles });
  }
  const store = h('small', '…'), verEl = h('p.mini', 'Version'); dl.usage().then(e => { if (e && e.quota) store.textContent = `${fmtBytes(e.usage)} used of ${fmtBytes(e.quota)} available`; });
  root.append(topbar({ title: 'Settings', back: '/more' }),
    group('look', 'Look',
      choice('Theme', [['dark', 'Dark', 'moon'], ['black', 'Black'], ['light', 'Light', 'sun'], ['sepia', 'Paper']], 'theme'),
      h('div.row.col', h('span.row-text', h('span', 'Accent colour')), accent),
      slider('Covers per row', 2, 5, 1, S('cols'), set('cols')),
      toggle('Swipe from the left edge to go back', S('edgeBack'), set('edgeBack'), 'In the installed app. Safari has its own.'),
      toggle('Pull down to refresh', S('pullRefresh'), set('pullRefresh'))),
    group('reader', 'Reader',
      choice('Default reading mode', [['auto', 'Auto'], ['rtl', 'Manga ←'], ['ltr', 'Comic →'], ['vertical', 'Webtoon ↓']], 'mode'),
      h('p.hint', 'Auto: webtoons scroll down, Japanese manga read right to left, the rest left to right. You can change it per title in the reader.'),
      choice('Fit pages', [['width', 'Width'], ['height', 'Height'], ['screen', 'Screen']], 'fit'),
      choice('Two pages side by side', [['auto', 'In landscape'], ['never', 'Never']], 'dbl'),
      choice('Background', [['black', 'Black'], ['gray', 'Grey'], ['white', 'White']], 'bg'),
      choice('Page filter (night reading)', [['none', 'Off'], ['warm', 'Warm'], ['sepia', 'Sepia'], ['dark', 'Dark'], ['gray', 'Gray']], 'pageFilter'),
      toggle('Non-stop chapters (webtoon mode)', S('continuous') !== false, set('continuous'), 'The next chapter keeps going below the one you are reading'),
      toggle('Gap between pages (webtoon mode)', S('gap'), set('gap')),
      toggle('Trim white borders', S('crop'), set('crop'), 'Cuts plain margins off scanned pages'),
      toggle('Keep the screen on while reading', S('keepAwake'), set('keepAwake')),
      toggle('Show page number', S('showPage'), set('showPage')),
      toggle('Swap tap sides', S('tapInvert'), set('tapInvert'), 'Left tap goes forward'),
      slider('Pages to load ahead', 1, 8, 1, S('preload'), set('preload'))),
    group('content', 'Languages and content',
      h('div.row.col', h('span.row-text', h('span', 'Chapter languages'), h('small', 'Only chapters in these show up')), langs),
      toggle('Hide titles with no chapters in your languages', S('hideNoChapters'), set('hideNoChapters')),
      hiddenRow, hiddenTitlesRow,
      h('div.row.col', h('span.row-text', h('span', 'Content shown'), h('small', 'Applies to browsing and search')), ratings),
      toggle('Data saver', S('dataSaver'), set('dataSaver'), 'Smaller, compressed pages: faster on mobile data')),
    group('library', 'Library and updates',
      toggle('Check for new chapters automatically', S('autoUpdate'), set('autoUpdate'), 'While Shiori is open, every few hours'),
      slider('Check every', 1, 24, 1, S('updateHours'), set('updateHours'), (v) => v + (v === 1 ? ' hour' : ' hours')),
      toggle('Mark chapters read when finished', S('markOnFinish'), set('markOnFinish')),
      toggle('One row per chapter', S('oneRow') !== false, set('oneRow'), 'When several groups translated the same chapter, show one and keep the others behind a +2 button'),
      choice('Download new chapters by itself', [['off', 'Off'], ['reading', 'Reading shelf'], ['all', 'Whole library']], 'autoDl'),
      toggle('Only on Wi-Fi', S('autoDlWifi'), set('autoDlWifi'), 'Works on Android. iPhone does not tell apps if it is on Wi-Fi, so there it always downloads.')),
    group('tracking', 'AniList', al),
    group('data', 'Backup and storage',
      h('div.row', h('span.row-text', h('span', 'Storage'), store)),
      h('div.row-btns.wrap', btn('btn ghost', icon('download', 18) + 'Back up', backup), btn('btn ghost', icon('folder', 18) + 'Restore', restore), btn('btn ghost', icon('refresh', 18) + 'Clear picture cache', clearCache)),
      h('p.hint', 'Everything (library, progress, history) lives only on this phone. Back up before switching phones or clearing Safari data.')),
    group('about', 'About',
      h('div.about', h('p', { html: '<b>Shiori</b> 栞 means “bookmark”. A manga reader and tracker made for your phone.' }),
        h('p', { html: 'Manga, chapters and covers come from <a href="https://mangadex.org" target="_blank" rel="noopener">MangaDex</a> through its public API. Chapters are translated and uploaded by scanlation groups, credited on every chapter; support them and the official releases when you can.' }),
        h('p', 'Shiori has no accounts, no ads and no tracking. Nothing leaves your phone except requests for manga (and AniList, if you connect it).'),
        h('div.row-btns.wrap', btn('btn ghost', icon('refresh', 18) + 'Check for updates', checkUpdate)), verEl)));
  /* the version is the number on the saved app files; checking asks the server for a newer Shiori and switches to it */
  caches.keys().then(ks => { const v = ks.map(k => +((/^shiori-v(\d+)$/.exec(k) || [])[1] || 0)).sort((a, b) => b - a)[0]; verEl.textContent = v ? 'Version ' + v : 'Version 1'; }).catch(() => {});
  async function checkUpdate() {
    const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration();
    if (!reg) return location.reload();
    toast('Checking for a new version…');
    try { await reg.update(); } catch (e) { return toast(navigator.onLine ? 'Could not check right now' : 'You are offline'); }
    const w = reg.installing || reg.waiting;
    if (!w) return toast('You have the latest version');
    toast('Updating…');
    const go = () => location.reload();
    if (w.state === 'activated') go(); else w.addEventListener('statechange', () => { if (w.state === 'activated') go(); });
  }
  if (query.s) setTimeout(() => { const el = document.getElementById('s-' + query.s); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 150);
  else ctx.restore();
}
async function backup() {
  const out = { app: 'shiori', v: 1, at: new Date().toISOString(), settings: { ...settings.all(), alToken: '' } };
  for (const s of ['library', 'progress', 'history', 'updates', 'stats', 'kv']) out[s] = await db.all(s);
  const blob = new Blob([JSON.stringify(out)], { type: 'application/json' }), name = `shiori-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Shiori backup' }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
  toast('Backup saved');
}
function restore() {
  const inp = h('input', { type: 'file', accept: 'application/json,.json' });
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    let data; try { data = JSON.parse(await f.text()); } catch (e) { return toast('That is not a Shiori backup'); }
    if (data.app !== 'shiori') return toast('That is not a Shiori backup');
    if (!(await ask('Restore this backup?', `From ${new Date(data.at).toLocaleString()}: ${(data.library || []).length} in library. It is merged with what is on this phone.`, 'Restore'))) return;
    for (const s of ['library', 'progress', 'history', 'updates', 'stats', 'kv']) if (Array.isArray(data[s]) && data[s].length) await db.putAll(s, data[s]);
    if (data.settings) settings.replace({ ...data.settings, alToken: settings.get('alToken'), alUser: settings.get('alUser') });
    bus.emit('library'); toast('Restored'); setTimeout(() => location.reload(), 900);
  };
  inp.click();
}
async function clearCache() {
  if (!('caches' in window)) return;
  for (const k of await caches.keys()) if (k === 'shiori-covers' || k === 'shiori-api') await caches.delete(k);
  toast('Picture cache cleared (downloads kept)');
}
void esc; void sheet;

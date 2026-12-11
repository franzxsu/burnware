/* Settings: Japanese text, voice, speaking, your dates (N3 exam, trip), daily plan, looks, backup, about.
   (Built on Shiori's settings screen, including its "Check for updates".) */
import { h, icon, btn, toggle, segmented, slider, ask, toast, fmtBytes, esc } from '../lib/dom.js';
import { settings, db, bus } from '../lib/store.js';
import { voices, tts, sr } from '../lib/speech.js';
import { recs } from '../lib/recorder.js';
import { topbar } from './parts.js';

export const ACCENTS = [['#6c7dff', 'Indigo'], ['#f2542d', 'Vermilion'], ['#ff6fa3', 'Sakura'], ['#7bc47f', 'Matcha'], ['#f5b544', 'Gold'], ['#a77bff', 'Wisteria'], ['#25c2c2', 'Teal']];
const S = (k) => settings.get(k), set = (k) => (v) => settings.set(k, v);

export async function render(ctx) {
  const { root, query } = ctx;
  const group = (id, title, ...kids) => h('section.sgroup', { id: 's-' + id }, h('h3', title), h('div.scard', kids));
  const choice = (label, opts, k, hint) => h('div.row.col', h('span.row-text', h('span', label), hint ? h('small', hint) : null), segmented(opts.map(([value, l, ic]) => ({ value, label: l, icon: ic })), S(k), set(k)));
  const accent = h('div.swatches', ACCENTS.map(([c, n]) => h('button.sw-c', { type: 'button', title: n, 'aria-label': n, style: { background: c }, class: S('accent') === c ? 'on' : '', on: { click: (e) => { settings.set('accent', c); accent.querySelectorAll('.sw-c').forEach(b => b.classList.toggle('on', b === e.currentTarget)); } } })));

  /* voices: the phone's Japanese voices, best first */
  const vlist = await voices();
  const vpick = (k, label) => {
    const sel = h('select.field', { on: { change: () => { settings.set(k, sel.value); tts.speak(k === 'voice2' ? 'いらっしゃいませ。' : 'すみません、これをください。', { who: k === 'voice2' ? 'staff' : 'me' }); } } },
      h('option', { value: '' }, 'Automatic'), vlist.map(v => h('option', { value: v.name, selected: S(k) === v.name }, `${v.name}${v.localService ? '' : ' (online)'}`)));
    return h('div.row.col', h('span.row-text', h('span', label)), sel);
  };
  const voiceHelp = h('div.about',
    h('p', { html: vlist.length ? `This phone has <b>${vlist.length}</b> Japanese voice${vlist.length > 1 ? 's' : ''}. Voices marked (online) need data; the others work offline, on the plane too.` : '<b>No Japanese voice found.</b> Add one (it works offline afterwards):' }),
    h('p', { html: '<b>iPhone:</b> open the Settings app → <b>Accessibility</b> → <b>Read &amp; Speak</b> → <b>Voices</b> → <b>Japanese</b>. Tap a voice (for example <b>Kyoko</b>; an <b>Enhanced</b> or <b>Premium</b> one sounds best) and wait for the download to finish. On iOS 17 and older the menu is called <b>Spoken Content</b> instead of Read &amp; Speak. Then close Hanasou completely and open it again.' }),
    h('p', { html: '<b>Android:</b> Settings → <b>System</b> → <b>Languages</b> (or Languages &amp; input) → <b>Text-to-speech output</b> → the ⚙ next to <b>Speech Services by Google</b> → <b>Install voice data</b> → <b>Japanese</b> → download. Names differ a little between phone brands.' }));

  const verEl = h('p.mini', 'Version'), store = h('small', '…');
  try { navigator.storage && navigator.storage.estimate().then(e => { if (e && e.quota) store.textContent = `${fmtBytes(e.usage)} used on this phone`; }); } catch (e) { /* fine */ }
  const recCount = h('small', '…'); recs.count().then(n => { recCount.textContent = n ? `${n} recording${n === 1 ? '' : 's'} kept` : 'None yet'; });
  const me = S('me') || {}, meField = (k, ph) => h('input.field', { value: me[k] || '', placeholder: ph, on: { change: (e) => { settings.set('me', { ...S('me'), [k]: e.target.value.trim() }); toast('Saved'); } } });
  const date = (k) => h('input.field', { type: 'date', value: S(k) || '', on: { change: (e) => { settings.set(k, e.target.value); bus.emit('trip'); toast('Date saved'); } } });

  root.append(topbar({ title: 'Settings', back: '/more' }),
    group('text', 'Japanese text',
      choice('Furigana (readings over kanji)', [['all', 'Everywhere'], ['n4', 'N4 & harder'], ['off', 'Off']], 'furi', '“N4 & harder”: words that use only the 79 N5 kanji stay bare. Tap any line to see all of its readings.'),
      toggle('Romaji under Japanese', S('romaji'), set('romaji'), 'Off is better for learning. Handy for a word you can’t read yet.')),
    group('voice', 'Voice',
      vpick('voice', 'Voice for your lines'), vpick('voice2', 'Voice for staff (role-play)'),
      slider('Normal speed', 0.6, 1.3, 0.05, S('rate'), set('rate'), v => '×' + v.toFixed(2)),
      slider('Slow speed', 0.4, 0.9, 0.05, S('slowRate'), set('slowRate'), v => '×' + v.toFixed(2)),
      toggle('Play lines automatically', S('autoPlay'), set('autoPlay'), 'In role-plays and drills'),
      h('div.row-btns.wrap', btn('btn ghost', icon('volume', 18) + 'Test voice', () => tts.speak('お会計は三千五百円です。')), btn('btn ghost', icon('slow', 18) + 'Test slow', () => tts.speak('お会計は三千五百円です。', { slow: true }))),
      voiceHelp),
    group('speaking', 'Speaking',
      choice('Answer out loud with speech recognition', [['auto', 'When the phone allows'], ['off', 'Never (pick answers)']], 'sr', sr.exists() ? (sr.blocked() ? 'This phone blocked it last time (normal for iPhone Home Screen apps). Hanasou will offer typing, the keyboard mic and picking instead.' : 'This browser has speech recognition.') : 'This browser has no speech recognition: answer by picking, typing, or the keyboard mic.'),
      choice('In role-play, what staff say is…', [['tap', 'Hidden until tapped'], ['after', 'Shown after I answer'], ['show', 'Always shown']], 'rpText', 'Hidden makes you listen first, like the real thing.'),
      sr.exists() && sr.blocked() ? h('div.row-btns.wrap', btn('btn ghost', 'Try speech recognition again', () => { sr.unblock(); toast('OK, Hanasou will try the mic again'); })) : null),
    group('trip', 'Your dates, and you',
      h('div.row.col', h('span.row-text', h('span', 'JLPT N3 exam date'), h('small', 'For the countdown on Today. The JLPT is held in early July and early December.')), date('examDate')),
      h('div.row.col', h('span.row-text', h('span', 'First day in Japan (if you have a trip)'), h('small', 'Optional')), date('tripStart')),
      h('div.row.col', h('span.row-text', h('span', 'Last day')), date('tripEnd')),
      h('div.row.col', h('span.row-text', h('span', 'About you (for small-talk practice)'), h('small', 'Write them in katakana or hiragana, e.g. マリア, フィリピン')), meField('name', 'Your name'), meField('from', 'Where you are from'), meField('job', 'Your job (e.g. エンジニア)'))),
    group('goal', 'Daily plan',
      choice('Minutes a day', [[10, '10'], [15, '15'], [20, '20'], [30, '30']], 'goal'),
      choice('New grammar points a day', [[1, '1'], [2, '2'], [3, '3']], 'newGrammar', 'Reviews of the ones you’ve learned are always in the plan too.'),
      choice('New words a day', [[5, '5'], [10, '10'], [15, '15'], [20, '20']], 'newWords'),
      choice('New kanji a day', [[3, '3'], [5, '5'], [10, '10']], 'newKanji')),
    group('gestures', 'Gestures',
      toggle('Swipe from the left edge to go back', S('edgeBack'), set('edgeBack'), 'In the installed app (Safari has its own).'),
      toggle('Pull down to reload a screen', S('pullRefresh'), set('pullRefresh'))),
    group('look', 'Look',
      choice('Theme', [['dark', 'Dark', 'moon'], ['black', 'Black'], ['light', 'Light', 'sun']], 'theme'),
      h('div.row.col', h('span.row-text', h('span', 'Accent colour')), accent)),
    group('data', 'Backup and storage',
      h('div.row', h('span.row-text', h('span', 'Storage'), store)),
      h('div.row', h('span.row-text', h('span', 'Your recordings'), recCount), btn('btn ghost sm', 'Delete all', async () => { if (await ask('Delete all recordings?', 'Your progress stays. Only the audio you recorded is removed.', 'Delete', true)) { await db.clear('rec'); recCount.textContent = 'None yet'; toast('Recordings deleted'); } })),
      h('div.row-btns.wrap', btn('btn ghost', icon('download', 18) + 'Back up', backup), btn('btn ghost', icon('folder', 18) + 'Restore', restore), btn('btn ghost', icon('trash', 18) + 'Reset progress', reset)),
      h('p.hint', 'Everything lives only on this phone. Back up before switching phones or clearing Safari data. Recordings are not in backups.')),
    group('about', 'About',
      h('div.about', h('p', { html: '<b>Hanasou</b> 話そう means “let’s talk”. JLPT N3 and everyday spoken Japanese, made for your phone, working offline.' }),
        h('p', { html: 'Japanese lines are written for real use in Japan today: polite (です・ます) unless marked <b>casual</b>; what staff say is marked <b>keigo</b>. Every reading was checked against the UniDic dictionary, and every difference was checked by hand.' }),
        h('p', { html: 'No official JLPT word or kanji lists exist: the JLPT stopped publishing them in 2010. Level labels and the N3 word list come from <a href="http://www.tanos.co.uk/jlpt/" target="_blank" rel="noopener">Jonathan Waller’s unofficial lists</a> (CC BY), as cleaned up in <a href="https://github.com/jamsinclair/open-anki-jlpt-decks" target="_blank" rel="noopener">open-anki-jlpt-decks</a> (MIT). Words are ordered by how common they are, using <a href="https://github.com/rspeer/wordfreq" target="_blank" rel="noopener">wordfreq</a> (CC BY-SA 4.0). Reviews are scheduled with <a href="https://github.com/open-spaced-repetition/py-fsrs" target="_blank" rel="noopener">FSRS</a> (MIT).' }),
        h('p', { html: 'Stroke order: <a href="https://kanjivg.tagaini.net" target="_blank" rel="noopener">KanjiVG</a> © Ulrich Apel, CC BY-SA 3.0. Kanji meanings and readings: KANJIDIC2 (via <a href="https://github.com/davidluzgouveia/kanji-data" target="_blank" rel="noopener">kanji-data</a>) and JMdict, © the <a href="https://www.edrdg.org/edrdg/licence.html" target="_blank" rel="noopener">Electronic Dictionary Research and Development Group</a>, CC BY-SA 4.0. Voices are your phone’s own.' }),
        h('p', 'No accounts, no ads, no tracking: nothing leaves your phone.'),
        h('div.row-btns.wrap', btn('btn ghost', icon('refresh', 18) + 'Check for updates', checkUpdate)), verEl)));
  /* the version is the number on the saved app files; checking asks the server for a newer Hanasou and switches to it */
  caches.keys().then(ks => { const v = ks.map(k => +((/^hanasou-v(\d+)$/.exec(k) || [])[1] || 0)).sort((a, b) => b - a)[0]; verEl.textContent = v ? 'Version ' + v : 'Version 1'; }).catch(() => {});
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
const STORES = ['kv', 'stats', 'marks', 'srs', 'log'];
async function backup() {
  const out = { app: 'hanasou', v: 1, at: new Date().toISOString(), settings: settings.all() };
  for (const s of STORES) out[s] = await db.all(s);
  const blob = new Blob([JSON.stringify(out)], { type: 'application/json' }), name = `hanasou-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([blob], name, { type: 'application/json' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Hanasou backup' }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
  toast('Backup saved');
}
function restore() {
  const inp = h('input', { type: 'file', accept: 'application/json,.json' });
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    let data; try { data = JSON.parse(await f.text()); } catch (e) { return toast('That is not a Hanasou backup'); }
    if (data.app !== 'hanasou') return toast('That is not a Hanasou backup');
    if (!(await ask('Restore this backup?', `From ${new Date(data.at).toLocaleString()}. It is merged with what is on this phone.`, 'Restore'))) return;
    for (const s of STORES) if (Array.isArray(data[s]) && data[s].length) await db.putAll(s, data[s]);
    if (data.settings) settings.replace(data.settings);
    toast('Restored'); setTimeout(() => location.reload(), 900);
  };
  inp.click();
}
async function reset() {
  if (!(await ask('Reset all progress?', 'Streaks, stats, reviews and saved phrases are deleted from this phone. Settings stay. Back up first if you might want them.', 'Reset', true))) return;
  for (const s of STORES) if (s !== 'kv') await db.clear(s);
  toast('Progress reset'); setTimeout(() => location.reload(), 700);
}
void esc;

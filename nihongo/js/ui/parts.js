/* Pieces most screens share: the top bar and empty states (from Shiori), plus Hanasou's own:
   Japanese lines with furigana, play buttons, phrase cards, recording, and the big card you show to staff. */
import { h, icon, esc, btn, toast, haptic } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { rubyHTML, speakText, plain } from '../lib/ruby.js';
import { tts, sr, best, PASS } from '../lib/speech.js';
import { canRecord, start as startRec, recs, play as playBlob } from '../lib/recorder.js';
import { marks, log, settings } from '../lib/store.js';
import { activity } from '../lib/activity.js';

export function topbar({ title = '', back = false, actions = [], sub = '', large = false } = {}) {
  const left = back ? btn('icon-btn', icon('back'), () => (typeof back === 'function' ? back() : nav.back(typeof back === 'string' ? back : '/')), { 'aria-label': 'Back' }) : null;
  const bar = h('header.topbar' + (large ? '.large' : ''), h('div.tb-row', left, h('div.tb-title', h('h1', title), sub ? h('small', sub) : null), h('div.tb-actions', actions)));
  if (large) {
    const on = () => bar.classList.toggle('scrolled', scrollY > 24);
    addEventListener('scroll', on, { passive: true }); on();
    bar._off = () => removeEventListener('scroll', on);
  }
  return bar;
}
export const action = (name, label, run, extra = {}) => btn('icon-btn', icon(name), run, { 'aria-label': label, title: label, ...extra });
export function empty(ic, title, text = '', act = null) { return h('div.empty', { html: icon(ic, 40) }, h('h3', title), text ? h('p', text) : null, act); }
export function section(title, href, body, ic) {
  return h('section.sec', h('div.sec-head', h('h2', { html: (ic ? icon(ic, 18) : '') + esc(title) }), href ? h('a.more', { href, html: 'See all' + icon('chevR', 16) }) : null), body);
}

/* ---- Japanese text ---- */
export const jtext = (m, cls = '') => h('div.jp' + (cls ? '.' + cls : ''), { lang: 'ja', html: rubyHTML(m) });
export const jspan = (m, cls = '') => h('span.jp' + (cls ? '.' + cls : ''), { lang: 'ja', html: rubyHTML(m) });
/* English (or notes) that may hold bits of Japanese markup */
export const mixed = (s, cls = 'note') => h('div.' + cls + '.jpn', { html: rubyHTML(s) });
const TAGS = { casual: 'casual', polite: 'polite', keigo: 'keigo', humble: 'humble', formal: 'formal', written: 'written' };
export const badges = (tags = []) => tags.some(t => TAGS[t]) ? h('span.tags', tags.filter(t => TAGS[t]).map(t => h('span.tagb.' + t, TAGS[t]))) : null;

/* say a line; the button lights up while it plays */
export function say(item, o = {}) { return tts.speak(speakText(item.j, item.t), o); }
export function playBtn(item, { slow = false, who = 'me', sm = false, label = '' } = {}) {
  const b = btn('play' + (sm ? '.sm' : ''), icon(slow ? 'slow' : 'volume', sm ? 20 : 22), async (e) => {
    e.stopPropagation(); haptic();
    if (b.classList.contains('on')) { tts.stop(); b.classList.remove('on'); return; }
    document.querySelectorAll('.play.on').forEach(x => x.classList.remove('on'));
    b.classList.add('on'); activity.touch();
    if (!tts.ok()) toast('This browser has no voices. Settings → Voice explains how to add one.');
    await say(item, { slow, who }); b.classList.remove('on');
  }, { 'aria-label': label || (slow ? 'Play slowly' : 'Play') });
  return b;
}

/* ---- recording yourself, then hearing the model and you back to back ---- */
export function recorder(item, { compact = false } = {}) {
  const wrap = h('div.recrow' + (compact ? '.compact' : ''));
  if (!canRecord()) { wrap.append(h('small.mini', 'Recording needs a microphone (and a browser that allows it).')); return wrap; }
  const lvl = h('div.lvl', h('i')), mine = btn('btn ghost sm', icon('headphones', 16) + 'Mine', () => playMine(), { disabled: true });
  const both = btn('btn ghost sm', icon('swap', 16) + 'Model → me', async () => { await say(item); await new Promise(r => setTimeout(r, 300)); await playMine(); }, { disabled: true });
  const recB = btn('btn primary sm', icon('record', 16) + 'Record', toggle);
  let live = null;
  recs.get(item.id).then(r => { if (r) { mine.disabled = false; both.disabled = false; } }).catch(() => {});
  async function playMine() { const r = await recs.get(item.id); if (r) await playBlob(r.blob); }
  async function toggle() {
    if (live) { live.stop(); return; }
    tts.stop();
    try {
      recB.innerHTML = icon('stop', 16) + 'Stop'; recB.classList.add('danger');
      live = await startRec({ onLevel: (v) => { lvl.firstChild.style.width = Math.round(v * 100) + '%'; } });
      const { blob, ms } = await live.done;
      if (blob.size > 800) { await recs.save(item.id, blob, ms); mine.disabled = false; both.disabled = false; activity.add('speak', 1); await marks.patch(item.id, m => { m.said = (m.said || 0) + 1; }); }
      else toast('Nothing recorded. Check the microphone permission.');
    } catch (e) { toast(e && e.name === 'NotAllowedError' ? 'Microphone blocked. Allow it for this site in your phone settings.' : 'Could not record: ' + (e.message || e)); }
    live = null; recB.innerHTML = icon('record', 16) + 'Record'; recB.classList.remove('danger'); lvl.firstChild.style.width = '0';
  }
  wrap.append(h('div.acts', recB, mine, both), lvl);
  return wrap;
}

/* ---- "say it and let the phone listen" ---- */
export async function checkSaying(item, out) {
  if (!sr.ok()) { toast(sr.exists() ? 'Speech recognition is blocked here. Try Record instead.' : 'This phone has no speech recognition here. Use Record instead.'); return null; }
  out.innerHTML = '<span class="mini">Listening… say it now</span>';
  try {
    const r = await sr.listen({ onInterim: (t) => { out.innerHTML = `<span class="jp">${esc(t)}</span>`; } });
    if (!r.text) { out.innerHTML = '<span class="mini">I didn’t hear anything. Tap and try again.</span>'; return null; }
    const top = best(r.alts, [{ plain: plain(item.j), k: item.k, kw: item.kw }]);
    const good = top.s >= PASS;
    out.innerHTML = `${good ? '✓ ' : ''}Heard: <span class="jp">${esc(r.text)}</span> ${good ? '' : '<br><small class="mini">Not quite. Listen again and retry.</small>'}`;
    log.add({ item: item.id, kind: 'say', ok: good }); activity.add('speak', 1);
    return good;
  } catch (e) {
    out.innerHTML = `<span class="mini">${esc(srError(e))}</span>`; return null;
  }
}
export function srError(e) {
  const c = e && e.code;
  if (c === 'not-allowed' || c === 'service-not-allowed') return 'The phone blocked speech recognition here (iPhone Home Screen apps often do). Use Record, or the keyboard mic.';
  if (c === 'network') return 'Speech recognition needs a connection right now.';
  if (c === 'audio-capture') return 'No microphone found.';
  if (c === 'language-not-supported') return 'This phone cannot recognise Japanese speech.';
  return 'Speech recognition stopped (' + (c || 'error') + ').';
}

/* ---- a phrase card: tap to open (shows every reading, the note and the tools) ---- */
export function pcard(item, { replies = null, kind = 'trip', who = 'me' } = {}) {
  const starB = btn('btn ghost sm', icon('star', 16) + 'Save', async (e) => { e.stopPropagation(); const m = await marks.get(item.id); const on = !(m && m.star); await marks.star(item.id, on, kind); paintStar(on); toast(on ? 'Saved to My phrases' : 'Removed from My phrases'); });
  const paintStar = (on) => { starB.classList.toggle('star-on', on); starB.innerHTML = icon('star', 16) + (on ? 'Saved' : 'Save'); };
  marks.get(item.id).then(m => { if (m && m.star) paintStar(true); if (m && m.bad > m.ok) el.classList.add('bad'); }).catch(() => {});
  const heard = h('div.heard');
  const more = h('div.pc-more',
    item.n ? mixed(item.n) : null,
    replies ? h('div.replies', replies.map(a => h('div.reply.' + (a.ok ? 'ok' : 'no'), h('span.mk', a.ok ? '✓' : '✗'), h('div', jtext(a.j, 'm'), h('div.ro', a.r || ''), h('div.en', a.e), a.n ? mixed(a.n) : null), playBtn(a, { sm: true })))) : null,
    h('div.acts', playBtn(item, { slow: true, who, label: 'Play slowly' }), btn('btn ghost sm', icon('mic', 16) + 'Check me', (e) => { e.stopPropagation(); checkSaying(item, heard); }), starB, btn('btn ghost sm', icon('show', 16) + 'Show', (e) => { e.stopPropagation(); showBig(item); })),
    heard, recorder(item));
  const el = h('div.pc', { dataset: { id: item.id } },
    h('div.pc-main', { on: { click: () => { el.classList.toggle('open'); el.classList.toggle('peek'); marks.patch(item.id, m => { m.seen++; }, kind); } } },
      jtext(item.j, 'm'), h('div.ro', item.r || ''), h('div.en', item.e, badges(item.tags))),
    h('div.pc-side', playBtn(item, { who })), more);
  return el;
}

/* ---- the big white card to show a shop assistant ---- */
export function showBig(item) {
  const close = () => { el.remove(); document.removeEventListener('keydown', esc_); };
  const esc_ = (e) => { if (e.key === 'Escape') close(); };
  const el = h('div.bigcard', { role: 'dialog', 'aria-label': 'Show this to staff' },
    h('div.bc-top', h('span', 'Show this to the staff'), btn('icon-btn', icon('x'), close, { 'aria-label': 'Close' })),
    h('div.bc-text', h('div.jp.peek', { lang: 'ja', html: rubyHTML(item.j) }), h('div.en', item.e)),
    h('div.bc-acts', btn('btn', icon('volume', 18) + 'Play', () => say(item)), btn('btn', icon('slow', 18) + 'Slow', () => say(item, { slow: true }))));
  document.body.append(el); document.addEventListener('keydown', esc_);
}

/* a small list of words (vocabulary) */
export function wordList(words) {
  return h('div.wlist2', words.map(w => h('div.wrow', h('div', jtext(w.j), h('div.ro', w.r || ''), h('div.en', w.e)), playBtn(w, { sm: true }))));
}
export { settings };

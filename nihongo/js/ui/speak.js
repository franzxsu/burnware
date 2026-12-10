/* Speak: conversation is the weak spot, so it gets its own tab.
   Drills for everyday talk (quick response, answering questions, saying it from English),
   shadowing and repeat-after-me with recording, everyday situations ("Out and about"),
   and a check of what this phone can do (voice, speech recognition, microphone). */
import { h, icon, btn, esc, frag } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { trip, allTrip, shuffle } from '../lib/data.js';
import { sr, tts, voices as getVoices } from '../lib/speech.js';
import { canRecord } from '../lib/recorder.js';
import { standalone, ios } from '../install.js';
import { topbar, section, jtext, mixed, playBtn, recorder, checkSaying, srError } from './parts.js';

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'Speak', large: true, sub: 'Everyday Japanese, out loud' });
  const mode = (href, ic, t, d, on) => h(href ? 'a.mode' : 'button.mode', { href, type: href ? null : 'button', on: on ? { click: on } : null, html: `${icon(ic)}<span>${t}<small>${esc(d)}</small></span>${icon('chevR', 18)}` });
  const idx = await trip.index();
  root.append(bar,
    section('Conversation drills', null, h('div.modes',
      mode('#/quick', 'bolt', 'Quick response', 'Someone says a line, you pick the natural reply. Like JLPT N3 listening part 5'),
      mode('#/qa', 'mic', 'Answer the question', 'Real questions about you. Your own words first, then model answers'),
      mode('#/sayit', 'swap', 'Say it in Japanese', 'See the English, say the Japanese, check yourself')), 'chat'),
    section('Out and about', '#/trip', h('div.modes',
      mode('#/trip', 'store', 'Everyday situations', `${idx.length} places: konbini, restaurants, trains, shops… what you say and what staff say to you`),
      mode(null, 'chat', 'Role-play a random situation', 'Staff talk, you answer', async () => { const s = idx[Math.floor(Math.random() * idx.length)]; const d = await trip.get(s.id); nav.go(`/rp/${s.id}/${Math.floor(Math.random() * d.rp.length)}`); })), 'store'),
    section('Shadowing', null, h('div.modes',
      mode('#/shadow/all', 'repeat', 'Shadow mixed lines', 'Hands-free: listen, then repeat or speak along'),
      mode('#/shadow/saved', 'star', 'Shadow my phrases', 'The lines you saved with ☆')), 'repeat'));
  /* repeat after me: one line at a time, record yourself, compare */
  const rep = h('div');
  root.append(section('Repeat after me', null, rep, 'record'));
  const lines = shuffle((await allTrip()).filter(x => x.kind === 'say'));
  let k = 0;
  const paint = () => {
    const x = lines[k % lines.length], heard = h('div.heard');
    rep.replaceChildren(h('div.qcard', h('div.prompt', 'Listen, say it, record, compare.'), jtext(x.j, 'l'), h('div.ro', x.r), h('div.en', x.e), x.n ? mixed(x.n) : null,
      h('div.row-btns', playBtn(x), playBtn(x, { slow: true }), sr.ok() ? btn('btn ghost sm', icon('mic', 16) + 'Check me', () => checkSaying(x, heard)) : null), heard, recorder(x)),
      h('div.cta-row', btn('btn primary', 'Next line', () => { k++; paint(); })));
  };
  paint();
  /* what this phone can do */
  const status = h('div.scard');
  root.append(section('Your phone', null, status, 'gear'));
  const voices = await getVoices();
  const row = (t, d, ok) => h('div.row', h('span.row-text', h('span', t), h('small', d)), h('span.pill.' + (ok ? 'good' : 'warn'), ok ? 'OK' : 'Check'));
  const srText = !sr.exists() ? 'Not in this browser. Use the keyboard mic (type box) or recording instead.' : sr.blocked() ? 'Blocked here last time. In iPhone Home Screen apps this is normal: answer by picking, typing or the keyboard mic.' : 'Available: tap a mic to answer out loud.';
  const test = h('div.heard');
  status.append(frag(row('Japanese voice', voices.length ? `${voices.length} Japanese voice${voices.length > 1 ? 's' : ''}: ${voices.slice(0, 3).map(v => v.name).join(', ')}` : 'No Japanese voice found. See Settings → Voice for how to add one.', voices.length > 0),
    row('Speech recognition', srText, sr.ok()), row('Recording', canRecord() ? 'Available' : 'Not available in this browser', canRecord()),
    h('div.row-btns.wrap', btn('btn ghost sm', icon('volume', 16) + 'Test voice', () => tts.speak('こんにちは。はなそうへようこそ。')), sr.exists() ? btn('btn ghost sm', icon('mic', 16) + 'Test listening', async () => { if (sr.blocked()) sr.unblock(); test.textContent = 'Say: こんにちは'; try { const r = await sr.listen({ onInterim: t => { test.textContent = t; } }); test.textContent = r.text ? 'Heard: ' + r.text : 'Heard nothing.'; } catch (e) { test.textContent = srError(e); } }) : null), test,
    ios() && standalone() ? h('p.hint', 'Installed on iPhone: if listening is blocked, the keyboard mic still works. In any answer box, switch to the Japanese keyboard and tap its mic.') : null));
  ctx.restore();
  return () => bar._off && bar._off();
}

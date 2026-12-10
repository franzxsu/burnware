/* The phone's own voices (Web Speech API).
   tts: Japanese text-to-speech with the voice and speeds you pick in Settings.
   sr:  speech recognition, where the phone allows it. On iPhone it works in Safari but is often
        blocked in apps added to the Home Screen; when the phone says no, Hanasou remembers and
        offers the other ways to answer (pick an answer, dictate with the keyboard mic, or record yourself). */
import { settings, kv } from './store.js';
import { norm } from './ruby.js';

const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
let cache = [];
function jaVoices() { return synth ? synth.getVoices().filter(v => /^ja([-_]|$)/i.test(v.lang)) : []; }
/* the voices load late on some phones: wait up to ~2 s for them */
export async function voices() {
  if (!synth) return [];
  for (let i = 0; i < 20 && !(cache = jaVoices()).length; i++) await new Promise(r => setTimeout(r, 100));
  return rank(cache);
}
if (synth) { synth.addEventListener?.('voiceschanged', () => { cache = jaVoices(); }); }
/* better voices first: enhanced/premium/natural ones, then the phone's own (they work offline) */
function rank(list) {
  const q = (v) => (/premium|enhanced|natural|neural|プレミアム|拡張/i.test(v.name) ? 4 : 0) + (v.localService ? 2 : 0) + (/kyoko|o-ren|otoya|hattori|nanami|google/i.test(v.name) ? 1 : 0);
  return list.slice().sort((a, b) => q(b) - q(a));
}
function pick(which) {
  const list = rank(cache.length ? cache : jaVoices()); if (!list.length) return null;
  const want = settings.get(which === 'staff' ? 'voice2' : 'voice');
  const main = list.find(v => v.name === settings.get('voice')) || list[0];
  if (which !== 'staff') return list.find(v => v.name === want) || main;
  return list.find(v => v.name === want) || list.find(v => v.name !== main.name) || main;
}
let current = null;   // keep a reference: some phones drop the 'end' event of an utterance nobody holds
export const tts = {
  ok: () => !!synth,
  stop() { if (synth) synth.cancel(); current = null; },
  /* speak(text, { slow, who: 'staff'|'me', rate }) resolves when the line has been said (or could not be) */
  speak(text, o = {}) {
    if (!synth || !text) return Promise.resolve(false);
    return new Promise(async (res) => {
      if (synth.speaking || synth.pending) { synth.cancel(); await new Promise(r => setTimeout(r, 60)); }
      if (!cache.length) await voices();
      const u = new SpeechSynthesisUtterance(text), v = pick(o.who === 'staff' ? 'staff' : 'me');
      u.lang = (v && v.lang) || 'ja-JP'; if (v) u.voice = v;
      u.rate = o.rate || (o.slow ? settings.get('slowRate') : settings.get('rate'));
      u.pitch = o.who === 'staff' && v && v.name === (pick('me') || {}).name ? 0.92 : 1;
      let done = false, started = false; const fin = (ok) => { if (done) return; done = true; clearTimeout(t); clearTimeout(t0); if (current === u) current = null; res(ok); };
      const t = setTimeout(() => fin(true), 2500 + text.length * 260 / u.rate);   // in case 'end' never comes
      const t0 = setTimeout(() => { if (!started && !synth.speaking) { synth.cancel(); fin(false); } }, 1800);   // the voice never started: don't keep anyone waiting
      u.onstart = () => { started = true; };
      u.onend = () => fin(true); u.onerror = () => fin(false);
      current = u; synth.speak(u);
    });
  },
  /* about how long a line takes, for pauses in shadowing */
  estimate(text, slow) { const r = slow ? settings.get('slowRate') : settings.get('rate'); return (500 + String(text).length * 170) / r; },
  busy: () => !!(synth && synth.speaking),
};

/* ---- speech recognition ---- */
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
let blocked = false;   // the phone said "not allowed" this session
kv.get('srBlocked').then(v => { if (v && Date.now() - v < 3 * 864e5) blocked = true; }).catch(() => {});
let live = null;
export const sr = {
  /* can we try? (we only know it really works after the first try) */
  ok: () => !!SR && !blocked && settings.get('sr') !== 'off',
  exists: () => !!SR,
  blocked: () => blocked,
  unblock() { blocked = false; kv.set('srBlocked', 0); },
  stop() { try { live && live.stop(); } catch (e) { /* fine */ } },
  abort() { try { live && live.abort(); } catch (e) { /* fine */ } live = null; },
  /* listen once: resolves { text, alts } (text '' if nothing was heard); rejects with an Error whose .code is the phone's reason */
  listen({ onInterim, ms = 9000 } = {}) {
    return new Promise((res, rej) => {
      if (!SR) { const e = new Error('Speech recognition is not available on this phone'); e.code = 'unsupported'; return rej(e); }
      tts.stop();
      const r = new SR(); live = r;
      r.lang = 'ja-JP'; r.interimResults = true; r.maxAlternatives = 5; r.continuous = false;
      let finals = [], alts = [], interim = '', failed = null;
      const t = setTimeout(() => { try { r.stop(); } catch (e) { /* fine */ } }, ms);
      r.onresult = (e) => {
        interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const x = e.results[i];
          if (x.isFinal) { finals.push(x[0].transcript); for (let j = 0; j < x.length; j++) alts.push(x[j].transcript); }
          else interim += x[0].transcript;
        }
        onInterim && onInterim((finals.join('') + interim).trim());
      };
      r.onerror = (e) => { failed = e.error || 'error'; };
      r.onend = () => {
        clearTimeout(t); if (live === r) live = null;
        if (failed && failed !== 'no-speech' && failed !== 'aborted') {
          if (failed === 'not-allowed' || failed === 'service-not-allowed') { blocked = true; kv.set('srBlocked', Date.now()).catch(() => {}); }
          const err = new Error(failed); err.code = failed; return rej(err);
        }
        const text = (finals.join('') || interim).trim();
        res({ text, alts: [...new Set([text, ...alts].filter(Boolean))] });
      };
      try { r.start(); } catch (e) { clearTimeout(t); const err = new Error(e.message); err.code = 'start'; rej(err); }
    });
  },
};

/* ---- how close is what you said to what we expected? ----
   Compares letter pairs of the heard text with the written answer and with its kana reading
   (the phone may write a word in kanji or in kana), and checks that the key words are there. */
function pairs(s) { const a = []; for (let i = 0; i < s.length - 1; i++) a.push(s.slice(i, i + 2)); return a; }
export function dice(a, b) {
  if (!a || !b) return 0; if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return a.includes(b) || b.includes(a) ? 0.8 : 0;
  const A = pairs(a), B = pairs(b), m = new Map(); B.forEach(x => m.set(x, (m.get(x) || 0) + 1));
  let hit = 0; for (const x of A) { const n = m.get(x); if (n) { hit++; m.set(x, n - 1); } }
  return 2 * hit / (A.length + B.length);
}
/* target: { plain, k (kana), kw: [[written, kana], …] } → 0..1 */
export function score(heard, target) {
  const h = norm(heard); if (!h) return 0;
  let s = Math.max(dice(h, norm(target.plain)), dice(h, norm(target.k)));
  if (target.kw && target.kw.length && target.kw.every(([w, k]) => h.includes(norm(w)) || h.includes(norm(k)))) s = Math.max(s, 0.82);
  return s;
}
/* the best of several acceptable answers for several heard versions */
export function best(heardList, targets) {
  let top = { i: -1, s: 0 };
  for (const heard of heardList) targets.forEach((t, i) => { const s = score(heard, t); if (s > top.s) top = { i, s }; });
  return top;
}
export const PASS = 0.6;

/* keep the screen on while something plays by itself (shadowing); quietly does nothing where unsupported */
let lock = null;
export const awake = {
  async on() { try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { /* not allowed now */ } },
  off() { try { lock && lock.release(); } catch (e) { /* fine */ } lock = null; },
};

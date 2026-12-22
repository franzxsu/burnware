// YouTube's own player, and the part that jumps over what you don't want to see. Nothing is ever drawn on top of the player,
// and YouTube's own ads are left alone: that's what YouTube asks of everyone who shows its videos.
import { at, plan } from './cuts.js';

const HOST = 'https://www.youtube-nocookie.com'; // YouTube's mode without cookies
export const P = { v: '', state: 'idle', t: 0, len: 0, cuts: [], error: 0, rate: 1 }; // state: idle, loading, ready (waits for a tap), playing, paused, ended, error
let yt = null, ready = false, first = '', tell = () => {}, beat = 0, soon = 0, slow = 0, muted = false;
let extra = null, wanted = {}, off = new Set(), known = 0, odd = 0, aim = null, want = 1, rated = 0;
export const onPlayer = (f) => { tell = f; };

let loading = null;
const script = () => (loading ??= new Promise((ok, no) => {
  if (window.YT?.Player) { ok(window.YT); return; }
  const s = document.createElement('script'), fail = () => { loading = null; s.remove(); no(new Error('script')); }, t = setTimeout(fail, 20000);
  window.onYouTubeIframeAPIReady = () => { clearTimeout(t); ok(window.YT); }; s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { clearTimeout(t); fail(); }; document.head.append(s);
}));
/** Gets the player's code early, so the first video starts sooner. */
export const warm = () => { script().catch(() => {}); };
const state = (s) => { P.state = s; clearInterval(beat); if (s === 'playing') beat = setInterval(tick, 200); tell('state'); };

/** Starts a video. Call it from inside a tap: iPhones only allow sound right after one. `length` is what's known about its length. */
export async function open(v, { start = 0, length = 0, speed = 1 } = {}) {
  Object.assign(P, { v, t: start, len: 0, cuts: [], error: 0, rate: speed }); off = new Set(); extra = null; known = length; odd = 0; aim = null; want = speed; rated = 0; unmute(); clearTimeout(slow); state('loading');
  if (yt && ready) { yt.loadVideoById({ videoId: v, startSeconds: start }); watchdog(v); return; }
  let YT = window.YT?.Player ? window.YT : null; if (!YT) try { YT = await script(); } catch { if (P.v === v) { P.error = 'script'; state('error'); } return; }
  if (P.v !== v || yt) return; // another one was opened meanwhile; the player picks it up when it's ready
  first = v; yt = new YT.Player('yt', {
    host: HOST, videoId: v, width: '100%', height: '100%', playerVars: { autoplay: 1, playsinline: 1, rel: 0, iv_load_policy: 3, start: Math.floor(start), origin: location.origin, hl: 'en' },
    events: {
      onReady() { ready = true; if (P.v && P.v !== first) yt.loadVideoById({ videoId: P.v, startSeconds: P.t }); if (!P.v) yt.stopVideo?.(); },
      onStateChange({ data }) {
        if (!P.v || P.state === 'ended') return;
        if (data === 1) { clearTimeout(slow); if (!rated) { rated = Date.now(); if (want !== 1) yt.setPlaybackRate?.(want); } measure(); state('playing'); tick(); }
        else if (data === 2) { if (!aim) P.t = now(); state('paused'); } else if (data === 0) { measure(); if (sure()) finish(); } else if (data === 5) state('ready');
      },
      onAutoplayBlocked() { if (P.state === 'loading') state('ready'); },
      onError({ data }) { P.error = data; state('error'); },
    },
  });
  watchdog(v);
}
/** If nothing plays after a few seconds, the phone is probably waiting for a tap on the video itself. */
const watchdog = (v) => { clearTimeout(slow); slow = setTimeout(() => { if (P.v === v && P.state === 'loading') state('ready'); }, 4000); };
const now = () => yt?.getCurrentTime?.() ?? 0;
function measure() { const n = yt?.getDuration?.() ?? 0; if (n > 0 && Math.abs(n - P.len) > 0.5) { P.len = n; odd = known && Math.abs(n - known) > 4 ? Date.now() : 0; recut(); } if (odd && Date.now() - odd > 120e3) { known = P.len; odd = 0; } }
/** While YouTube shows one of its own ads, the time and the length can be the ad's. Then nothing is skipped, saved or called finished. */
export const sure = () => !odd;
/** What the crowd knows can arrive while the video is already playing. */
export function cut(x, w, length) { extra = x; wanted = w; if (length && !known) { known = length; odd = P.len && Math.abs(P.len - known) > 4 ? Date.now() : 0; } recut(); }
function recut() { P.cuts = plan(extra, wanted, P.len); for (const c of P.cuts) c.off = off.has(c.a); tell('cuts'); }

function tick() {
  if (P.state !== 'playing') return; measure(); const t = now();
  if (aim) { if (Math.abs(t - aim.t) < 1.5 || Date.now() > aim.until) aim = null; else return; } // it was just sent somewhere and isn't there yet
  P.t = t; if (rated && Date.now() - rated > 1500) P.rate = yt.getPlaybackRate?.() || 1;
  if (!sure()) { tell('time'); return; } if (known && P.t > P.len - 0.35) { finish(); return; }
  const w = at(P.cuts, P.t, P.rate); if (w.skip) { jump(w.skip); return; }
  if (w.mute && !muted && !yt.isMuted?.()) { muted = true; yt.mute(); } else if (!w.mute) unmute();
  clearTimeout(soon); if (w.next < 0.35) soon = setTimeout(tick, Math.max(0, w.next * 1000)); // be there on time, not up to a beat late
  tell('time');
}
const unmute = () => { if (muted) { muted = false; yt?.unMute?.(); } }, send = (t, ahead = true) => { P.t = t; aim = { t, until: Date.now() + 1200 }; if (ready) yt.seekTo(t, ahead); };
function jump(c) {
  c.n = (c.n ?? 0) + 1; if (c.n > 4) { off.add(c.a); recut(); return; } // the player won't go there, so let it play
  if (c.b > P.len - 1.5) { tell('skip', c); finish(); return; }
  send(c.b); if (c.n === 1) tell('skip', c); tell('time');
}
/** Stops just before the end, so YouTube's wall of other videos never shows up. */
function finish() { if (P.state === 'ended') return; unmute(); clearTimeout(soon); yt?.stopVideo?.(); P.t = P.len; state('ended'); }

/** Somebody wants to see a part after all. */
export function show(c) { off.add(c.a); recut(); if (P.state === 'ended') { const { v, len } = P, o = off, x = extra, w = wanted; open(v, { start: c.a, length: len, speed: P.rate }); off = o; cut(x, w); return; } send(c.a); yt?.playVideo?.(); tell('time'); }
export function seek(t, still = false) { send(Math.max(0, Math.min(t, P.len || t)), !still); for (const c of P.cuts) c.n = 0; tell('time'); }
export const toggle = () => { if (!ready) return; if (P.state === 'playing') yt.pauseVideo(); else yt.playVideo(); };
export function rate(r) { P.rate = want = r; rated = Date.now(); if (ready) yt.setPlaybackRate?.(r); }
export function close() { clearTimeout(slow); clearTimeout(soon); unmute(); if (ready && (P.state === 'playing' || P.state === 'loading')) yt.pauseVideo?.(); Object.assign(P, { v: '', cuts: [], error: 0 }); state('idle'); }

// Wakes up the camera and the motion sensors, and says plainly why when that fails.
import { cam, close as camOff, open as camOn, stuck } from './camera.js';
import { Feel } from './feel.js';
import { html, open } from './ui.js';

const seconds = (e) => (e.timeStamp > 0 ? e.timeStamp : performance.now()) / 1000;
/** Has to be called straight from a tap. Calls `each` after every reading. Returns { feel, stop } or null, after telling the person why. */
export async function wake(video, each, alive = () => true) {
  const O = window.DeviceOrientationEvent, M = window.DeviceMotionEvent, ask = Promise.all([O?.requestPermission ? O.requestPermission().catch(() => 'denied') : 'granted', M?.requestPermission ? M.requestPermission().catch(() => 'denied') : 'granted']);
  const got = await ask; if (!alive()) return null; if (got[0] !== 'granted' || !O) { refused(!O || !matchMedia('(pointer: coarse)').matches); return null; }
  const feel = new Feel(); let clock = 0, lock = null;
  const turn = (e) => { if (feel.turn(e, seconds(e))) each(feel); }, move = (e) => {
    const n = e.interval > 1 ? e.interval / 1000 : e.interval || 1 / 60, s = seconds(e), g = clock + n;
    // readings come at an even pace but arrive a little early or late, so an even clock follows the real one
    clock = !clock || Math.abs(s - g) > 0.25 ? s : g + 0.04 * (s - g); feel.move(e, clock); each(feel);
  }, back = () => { feel.gap = true; if (!document.hidden) setTimeout(() => { if (alive() && stuck(video)) camOn(video); }, 700); };
  const stop = () => { removeEventListener('deviceorientation', turn); removeEventListener('devicemotion', move); document.removeEventListener('visibilitychange', back); camOff(video); lock?.release().catch(() => {}); };
  addEventListener('deviceorientation', turn); addEventListener('devicemotion', move); document.addEventListener('visibilitychange', back);
  const pic = await camOn(video); if (!alive()) { stop(); return null; }
  await new Promise((r) => { const t = performance.now(), look = () => (feel.q || !alive() || performance.now() - t > 1600 ? r() : setTimeout(look, 60)); look(); }); if (!alive()) { stop(); return null; }
  if (!feel.q) { stop(); refused(true); return null; }
  if (!pic) { const why = cam.why; stop(); open(html`<div class="sh"><h2>${why === 'denied' ? 'The camera is off for this page' : 'The camera didn’t start'}</h2><p>${why === 'denied' ? 'Without it you can’t aim. Close the app completely, open it again, and allow the camera when it asks.' : 'Another app may be using it. Close other apps that use the camera and try again.'}</p><button data-do="type" class="go wide">Type a room’s sizes instead</button></div>`); return null; }
  navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {}); return { feel, stop };
}
/** Says why it can't be done here: this device has no sensors, or it wasn't allowed to use them. */
export function refused(none) { open(html`<div class="sh"><h2>${none ? 'This needs a phone' : 'Motion is off for this page'}</h2><p>${none ? html`It only works on a phone that feels how it’s held. Open <b>${location.host}${location.pathname.replace(/\/$/, '')}</b> on your phone, or type the room’s sizes here.` : 'The phone can’t feel how you hold it without that. Close the app completely, open it again, and allow motion when it asks.'}</p><button data-do="type" class="go wide">Type a room’s sizes instead</button></div>`); }

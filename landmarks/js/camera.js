// The camera picture behind the labels. It is only shown, never sent anywhere.
export const cam = { on: false, track: null, label: '', why: null };

export async function open(video) {
  if (!navigator.mediaDevices?.getUserMedia) { cam.why = 'none'; return false; }
  close(video);
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    const t = s.getVideoTracks()[0], z = t.getCapabilities?.().zoom;
    // phones with several lenses can start on the very wide one, which would make every label miss
    if (z && z.min < 1 && (t.getSettings().zoom ?? 1) !== 1) await t.applyConstraints({ advanced: [{ zoom: 1 }] }).catch(() => {});
    Object.assign(cam, { on: true, track: t, label: t.label, why: null });
    video.srcObject = s; video.hidden = false;
    t.addEventListener('ended', () => { if (cam.track === t) { cam.on = false; video.hidden = true; } });
    await video.play().catch(() => {});
    return true;
  } catch (e) { cam.why = e.name === 'NotAllowedError' ? 'denied' : e.name === 'NotFoundError' ? 'none' : 'busy'; cam.on = false; return false; }
}
export function close(video) { video.srcObject?.getTracks().forEach((t) => t.stop()); video.srcObject = null; video.hidden = true; cam.on = false; cam.track = null; }
/** After coming back to the app the picture can be frozen. Then it has to be started again. */
export const stuck = (video) => cam.on && (!cam.track || cam.track.readyState === 'ended' || cam.track.muted || video.paused);
const half = (video, w, h) => { const vw = video.videoWidth || (h > w ? 1080 : 1920), vh = video.videoHeight || (h > w ? 1920 : 1080); return Math.max(vw, vh) / 2 * Math.max(w / vw, h / vh); };
/** Focal length in screen pixels, for a picture that fills the view. `fov` is the angle along the long side. */
export const focal = (video, w, h, fov) => half(video, w, h) / Math.tan(fov * Math.PI / 360);
/** The other way around: the angle that belongs to a focal length. */
export const angle = (video, w, h, f) => Math.atan(half(video, w, h) / f) * 360 / Math.PI;

let small = null, pen = null;
/** A small copy of the picture for the skyline search: { w, h, data } with the long side `most` dots. */
export function grab(video, most = 200) {
  const vw = video.videoWidth, vh = video.videoHeight; if (!vw || !vh || video.paused) return null; const k = most / Math.max(vw, vh), w = Math.round(vw * k), h = Math.round(vh * k);
  small ??= document.createElement('canvas'); if (small.width !== w || small.height !== h) { small.width = w; small.height = h; pen = null; } pen ??= small.getContext('2d', { willReadFrequently: true });
  try { pen.drawImage(video, 0, 0, w, h); return { w, h, data: pen.getImageData(0, 0, w, h).data }; } catch { return null; }
}

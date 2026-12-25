// Where the picture comes from: the phone's camera in front of the TV, or a shared game window on a PC. Only read here, never sent anywhere.
export const phone = matchMedia('(pointer: coarse)').matches && !matchMedia('(min-width: 1100px)').matches;
export const canShare = !!navigator.mediaDevices?.getDisplayMedia && !phone;
const WANT = { width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 12, max: 30 } };
const why = (e) => (e?.name === 'NotAllowedError' ? 'denied' : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'none' : 'busy');

/** Starts the camera at the back. lens: a deviceId, or null for the normal one. Gives { track, lenses } or { why }. */
export async function camera(video, lens = null) {
  if (!navigator.mediaDevices?.getUserMedia) return { why: 'none' };
  stop(video); let s;
  try { s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...WANT, ...(lens ? { deviceId: { exact: lens } } : { facingMode: { ideal: 'environment' } }) } }); } catch (e) { if (lens) return camera(video); return { why: why(e) }; }
  const track = s.getVideoTracks()[0], z = track.getCapabilities?.().zoom; if (z && z.min < 1 && (track.getSettings().zoom ?? 1) !== 1) await track.applyConstraints({ advanced: [{ zoom: 1 }] }).catch(() => {});
  video.srcObject = s; await video.play().catch(() => {});
  const all = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'videoinput' && !/front|user|face|selfie/i.test(d.label)), id = track.getSettings().deviceId;
  return { track, id, lenses: all.map((d) => ({ id: d.deviceId, name: d.label })) };
}
/** The window he shares, for every part of the app that wants to look at it: use a clone of the track. */
export const shared = { track: null };
/** Asks for the game's window. */
export async function share(video) {
  stop(video); let s; try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 8, max: 12 }, width: { max: 3840 } }, audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'include', monitorTypeSurfaces: 'include' }); } catch (e) { return { why: why(e) }; }
  const track = shared.track = s.getVideoTracks()[0]; try { track.contentHint = 'detail'; } catch { /* not everywhere */ } video.srcObject = s; await video.play().catch(() => {}); return { track };
}
export function stop(video) { video.srcObject?.getTracks().forEach((t) => t.stop()); video.srcObject = null; }
/** After coming back to the app the picture can be frozen. Then it has to be started again. */
export const stuck = (video, track) => !track || track.readyState === 'ended' || track.muted || video.paused;

/** Looks closer with the camera itself, when the small map is tiny in the picture and the phone can do it. Gives the new pose, or null. */
export async function closer(track, video, pose) {
  const z = track?.getCapabilities?.().zoom; if (!z || !(z.max > 1)) return null; const W = video.videoWidth, H = video.videoHeight, r = Math.sqrt(Math.abs(pose.S[0] * pose.S[3] - pose.S[1] * pose.S[2])), now = track.getSettings().zoom ?? 1;
  const room = Math.min((W / 2) / (Math.abs(pose.x - W / 2) + r * 1.5), (H / 2) / (Math.abs(pose.y - H / 2) + r * 1.5)), f = Math.min(z.max / now, room, 105 / r, 4); if (f < 1.3) return null;
  try { await track.applyConstraints({ advanced: [{ zoom: now * f }] }); } catch { return null; } const real = (track.getSettings().zoom ?? now) / now; if (!(real > 1.1)) return null;
  return { x: (pose.x - W / 2) * real + W / 2, y: (pose.y - H / 2) * real + H / 2, S: pose.S.map((v) => v * real) };
}
/** Where the small map can be in a shared game window. The first ones fit a 16:9 picture, then with a title bar above, then smaller menus. */
export function guesses(W, H) {
  const u = Math.min(W / 1920, H / 1080), out = []; for (const [x, y, r] of [[168, 125, 106], [108, 79, 64]]) for (const top of [0, 32, 60]) out.push([x * u, y * u + top, r * u, true]); const f = (H - 32) / 1080; out.push([168 * f, 125 * f + 32, 106 * f, true]); return out;
}

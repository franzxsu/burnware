/* Recording yourself: the microphone (MediaRecorder), saved on this phone so you can play
   your version right after the model. Stops by itself after a short silence. */
import { db } from './store.js';

export const canRecord = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
const TYPES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];

/* start({ onLevel, maxMs, silenceMs }) → { stop(): Promise<{ blob, ms }>, done: Promise<{ blob, ms }> } */
export async function start({ onLevel, maxMs = 12000, silenceMs = 1400 } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = TYPES.find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [], t0 = Date.now();
  let ac = null, raf = 0, heard = false, quietSince = 0;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const src = ac.createMediaStreamSource(stream), an = ac.createAnalyser(); an.fftSize = 512; src.connect(an);
    const buf = new Uint8Array(an.fftSize);
    const tick = () => {
      an.getByteTimeDomainData(buf); let sum = 0; for (const v of buf) sum += (v - 128) * (v - 128);
      const lvl = Math.min(1, Math.sqrt(sum / buf.length) / 40); onLevel && onLevel(lvl);
      const now = Date.now();
      if (lvl > 0.18) { heard = true; quietSince = 0; } else if (heard) { quietSince = quietSince || now; if (now - quietSince > silenceMs) return finish(); }
      if (now - t0 > maxMs) return finish();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  } catch (e) { setTimeout(() => finish(), maxMs); }
  let resolveDone; const done = new Promise(r => { resolveDone = r; });
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  mr.onstop = () => {
    cancelAnimationFrame(raf); try { ac && ac.close(); } catch (e) { /* fine */ }
    stream.getTracks().forEach(t => t.stop());   // let go of the mic at once (on iPhone this also brings the speaker volume back)
    resolveDone({ blob: new Blob(chunks, { type: mr.mimeType || type || 'audio/mp4' }), ms: Date.now() - t0 });
  };
  mr.start();
  function finish() { if (mr.state === 'recording') mr.stop(); return done; }
  return { stop: finish, done };
}

/* your last recording for each line */
export const recs = {
  save: (id, blob, ms) => db.put('rec', { id, blob, ms, at: Date.now() }),
  get: (id) => db.get('rec', id),
  del: (id) => db.del('rec', id),
  count: () => db.count('rec'),
};
let audio = null;
export function play(blob) {
  return new Promise((res) => {
    try { audio && audio.pause(); } catch (e) { /* fine */ }
    const url = URL.createObjectURL(blob); audio = new Audio(url); audio.playsInline = true;
    const end = () => { URL.revokeObjectURL(url); res(true); };
    audio.onended = end; audio.onerror = () => { URL.revokeObjectURL(url); res(false); };
    audio.play().catch(() => { URL.revokeObjectURL(url); res(false); });
  });
}
export const stopPlay = () => { try { audio && audio.pause(); } catch (e) { /* fine */ } };

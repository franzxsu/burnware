// The page's side of the reading: starts the worker, gives it pictures or the game window, and hears what it read.
import { share, shared, stop } from '../map/source.js';

/** hear(event): { do: 'loading' | 'ready' | 'card' | 'read' | 'ended' | 'broken' | 'trouble', ... }. lists: { sets, characters }. */
export function reader(lists, hear) {
  let w = null, waiting = new Map(), n = 0, video = null, track = null, timer = 0;
  const fail = (why) => { w?.terminate(); w = null; for (const f of waiting.values()) f({ got: null, why }); waiting.clear(); hear({ do: 'broken', why }); };
  const worker = () => {
    if (w) return w; w = new Worker(new URL('./work.js', import.meta.url), { type: 'module' }); w.onerror = (e) => fail(e.message || 'The reader did not start.');
    w.onmessage = ({ data: d }) => { if (d.do === 'read' && !d.live) { waiting.get(d.id)?.(d); waiting.delete(d.id); } else if (d.do === 'broken') fail(d.why); else if (d.do !== 'next') hear(d); else busy = false; }; w.postMessage({ do: 'start', ...lists }); return w;
  };
  let busy = false;
  return {
    /** One picture file: { got } or { got: null, why }. */
    async picture(file) { let pic; try { pic = await createImageBitmap(file); } catch { return { got: null, why: 'open' }; } return new Promise((ok) => { waiting.set(++n, ok); worker().postMessage({ do: 'picture', id: n, pic }, [pic]); }); },
    /** Starts looking at the game window. The map's window is used if there is one. Gives { ok } or { why }. */
    async live() {
      video ??= Object.assign(document.createElement('video'), { muted: true, playsInline: true }); let t = shared.track?.readyState === 'live' ? shared.track.clone() : null;
      if (!t) { const r = await share(video); if (!r.track) return r; t = r.track.clone(); r.track.addEventListener('ended', () => hear({ do: 'ended' }), { once: true }); }
      track = t; track.addEventListener('ended', () => hear({ do: 'ended' }), { once: true }); worker();
      if ('MediaStreamTrackProcessor' in window) { const { readable } = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }); w.postMessage({ do: 'stream', readable, every: 170 }, [readable]); return { ok: true }; }
      video.srcObject = new MediaStream([track]); await video.play().catch(() => {}); busy = false; clearInterval(timer);
      timer = setInterval(async () => { if (busy || !w || !video.videoWidth) return; busy = true; try { const pic = await createImageBitmap(video); w.postMessage({ do: 'frame', pic }, [pic]); } catch { busy = false; } }, 200); return { ok: true };
    },
    /** Stops looking. The shared window itself stays, the map may need it. */
    rest() { clearInterval(timer); w?.postMessage({ do: 'stop' }); track?.stop(); track = null; if (video) video.srcObject = null; },
    /** Ends the sharing for all parts. */
    end() { this.rest(); shared.track?.stop(); if (video) stop(video); },
  };
}

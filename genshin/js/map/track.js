// The link between the picture (camera or shared window), the worker that reads it, and the map.
import { piece, cut } from './crop.js';
const EVERY = 210; // ms between two looks

export function tracker(on) {
  const w = new Worker(new URL('./work.js', import.meta.url), { type: 'module' }), c = document.createElement('canvas'), pen = c.getContext('2d', { willReadFrequently: true });
  let pose = null, room = 1.55, video = null, timer = 0, busy = 0, hold = false, streaming = false; const have = new Set();
  function send() {
    clearTimeout(timer); timer = setTimeout(send, EVERY); if (!video || !pose || hold || streaming || (busy && performance.now() - busy < 8000)) return;
    const W = video.videoWidth, H = video.videoHeight; if (!W || video.readyState < 2) return; const p = piece(pose, W, H, room); if (c.width !== p.w) c.width = c.height = p.w;
    let f; try { f = cut(pen, video, p, performance.now()); } catch { return; } if (!f) return;
    busy = performance.now(); w.postMessage({ do: 'frame', f }, [f.data.buffer]);
  }
  w.onmessage = ({ data: d }) => {
    if (d.do === 'seen') { busy = 0; room = d.room; if (d.pose && !hold) pose = d.pose; on.seen?.(d.r, d.pose, d.ms); } else if (d.do === 'loading') on.loading?.(d); else if (d.do === 'map') { have.add(d.id); on.map?.(d.id); } else if (d.do === 'trouble') on.trouble?.(d); else if (d.do === 'size') on.size?.(d.W, d.H); else if (d.do === 'ended') { streaming = false; on.ended?.(); }
  };
  w.onerror = (e) => { e.preventDefault?.(); on.broken?.(e.message ?? 'The map reader did not start'); };
  return {
    start(maps) { w.postMessage({ do: 'start', maps }); }, have,
    floors(id, floors) { w.postMessage({ do: 'floors', id, floors }); },
    /** The circle he put around the small map, in pixels of the whole picture. */
    ring(x, y, r) { pose = { x, y, S: [r, 0, 0, r] }; room = 2.3; w.postMessage({ do: 'ring', x, y, r }); },
    get pose() { return pose; }, set pose(p) { pose = p; if (p) w.postMessage({ do: 'pose', pose: p }); },
    guess(g) { w.postMessage({ do: 'guess', ...g }); },
    watch(v) { video = v; send(); }, set hold(v) { hold = v; if (!v) busy = 0; },
    /** PC: the shared window's track goes to the worker. Gives false where the browser can't do that (then watch() is used). */
    stream(track) { if (typeof MediaStreamTrackProcessor !== 'function') return false; try { const { readable } = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }); w.postMessage({ do: 'stream', readable, every: 180 }, [readable]); streaming = true; return true; } catch { return false; } },
    stop() { video = null; streaming = false; clearTimeout(timer); timer = 0; }, end() { this.stop(); w.terminate(); },
  };
}

// Works beside the page: loads the map for the eye, and says for every picture where the player is.
import { wake, fast } from './eye.js';
import { atlas } from './atlas.js';
import { finder } from './find.js';
import { tiles } from './tiles.js';
import { piece, cut } from './crop.js';
import { spots, judge } from './spot.js';

const say = (o, move) => postMessage(o, move ?? []), maps = [];
let eye, fd, ready, room = 1.55, scan = false, every = 180, no = 0; // every: ms between two looks at a shared window, no: which circle this is, so the page can tell old answers from new ones
const store = tiles((u) => fetch(u), (got) => say({ do: 'loading', got }));

async function start(infos) {
  const r = await fetch(new URL(fast() ? './eye.wasm' : './eye-plain.wasm', import.meta.url)); eye = await wake(await r.arrayBuffer());
  const at = atlas(eye, store.pixels); fd = finder(eye, at, maps);
  for (const i of infos) {
    for (let again = 0; ; again++) try { const m = await at.rough(i, (part) => i === infos[0] && say({ do: 'loading', part })); maps.push(m); say({ do: 'map', id: m.id }); break; } catch (e) { if (i !== infos[0] && again > 1) break; say({ do: 'trouble', id: i.id, why: String(e?.message ?? e) }); await new Promise((ok) => setTimeout(ok, 3000 * (again + 1))); }
  }
}
async function look(f) {
  const t = performance.now(), n = no, back = (o) => say({ do: 'seen', pose: fd.pose, no: n, room, ...o }); if (!maps.length) { back({ r: { state: 'wait' } }); return; }
  try { const r = await fd.look(f); if (n === no) { room = r.state === 'found' ? 1.55 : 2.3; every = r.state === 'found' ? 180 : r.none ? 220 : 110; } back({ r, room, ms: performance.now() - t }); } catch (e) { back({ r: { state: 'look' }, why: String(e?.message ?? e) }); }
}

/** Where in the whole picture the small map could be. k: how much smaller this picture is than the real one, W x H. */
let once = 0; function places(data, w, h, k, W, H) { once ||= eye.floats(64 * 64); say({ do: 'spots', W, H, list: judge(eye, once, data, w, h, spots(data, w, h, 16)).slice(0, 8).map((q) => ({ x: q.x / k, y: q.y / k, r: q.r / k, sure: q.sure })) }); }

/** On a PC the shared window's frames come straight here, so a hidden browser tab doesn't slow anything down. */
async function stream(readable) {
  const c = new OffscreenCanvas(16, 16), pen = c.getContext('2d', { willReadFrequently: true }); let last = 0;
  for (const rd = readable.getReader(); ;) {
    const { done, value: v } = await rd.read(); if (done) break; const now = performance.now(), W = v.displayWidth, H = v.displayHeight;
    if (scan) { // look over the whole picture for the small map
      scan = false; const k = Math.min(1, 1920 / W), a = new OffscreenCanvas(Math.round(W * k), Math.round(H * k)), g = a.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, a.width, a.height);
      places(g.getImageData(0, 0, a.width, a.height).data, a.width, a.height, k, W, H);
    }
    if (now - last < every || !fd?.pose || !maps.length) { v.close(); continue; }
    last = now; const p = piece(fd.pose, W, H, room); if (c.width !== p.w) c.width = c.height = p.w; const f = cut(pen, v, p, now); v.close(); if (!f) continue;
    await look(f);
  }
  say({ do: 'ended' });
}

onmessage = async ({ data: d }) => {
  if (d.do === 'start') { ready = start(d.maps); return; }
  if (d.do === 'floors') { await ready; const m = maps.find((q) => q.id === d.id); if (m) m.floors = d.floors; return; }
  if (!fd) await new Promise((ok) => { const i = setInterval(() => { if (fd) { clearInterval(i); ok(); } }, 30); });
  if (d.do === 'ring') { no = d.no; room = 2.3; fd.ring(d.x, d.y, d.r, d.rough); }
  else if (d.do === 'scan') scan = true;
  else if (d.do === 'places') places(d.data, d.w, d.h, d.k, d.W, d.H);
  else if (d.do === 'rest') fd.rest();
  else if (d.do === 'pose') { no = d.no; fd.pose = d.pose; }
  else if (d.do === 'guess') { const m = maps.find((q) => q.id === d.id); if (m) fd.guess(m, d.x, d.y, d.units, m.floors.find((o) => o.id === d.floor) ?? null); }
  else if (d.do === 'stream') stream(d.readable);
  else if (d.do === 'frame') { if (d.no === no) await look(d.f); else say({ do: 'seen', no: d.no }); }
};

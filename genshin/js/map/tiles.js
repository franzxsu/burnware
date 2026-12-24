// The pictures of the map as plain colours, for the eye (runs in the worker). They come in packs and are kept on the device.
const BLOCK = { 3: 18, 2: 6 }, DARK = 0.72; // in a cave the game shows the land above this much darker
export const url = (o) => `/api/genshin?${new URLSearchParams(o)}`;

/** ask(url) gives a Response. told(bytes): how much of the first big pack is here. */
export function tiles(ask, told = () => {}) {
  const packs = new Map(), pics = new Map(), caves = new Map();
  const old = (map, most, bye) => { while (map.size > most) { const [k, v] = map.entries().next().value; map.delete(k); Promise.resolve(v).then(bye).catch(() => {}); } };
  const again = (map, key, make) => { let v = map.get(key); if (v) { map.delete(key); map.set(key, v); return v; } v = make(); map.set(key, v); v.catch(() => map.delete(key)); return v; };
  /** One answer of the server with many tiles in it: Map of "x_y" to Blob. */
  async function pack(m, k, bx, by) {
    const n = BLOCK[k], last = (i) => Math.ceil(m.total[i] / 2 ** k / 256) - 1, r = await ask(url({ do: 'pack', s: m.from, id: m.id, v: m.v, k, x0: bx * n, y0: by * n, x1: Math.min(last(0), bx * n + n - 1), y1: Math.min(last(1), by * n + n - 1) }));
    if (!r.ok) throw new Error(`map pictures: ${r.status}`);
    let b; if (k === 3 && r.body?.getReader) { const parts = []; let got = 0; for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; told(got); } b = await new Blob(parts).arrayBuffer(); } else b = await r.arrayBuffer();
    const head = new DataView(b).getUint32(0), list = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, head))), out = new Map(); let o = 4 + head;
    for (const [x, y, len] of list) { out.set(`${x}_${y}`, new Blob([new Uint8Array(b, o, len)], { type: 'image/webp' })); o += len; }
    return out;
  }
  const tile = (m, k, x, y) => {
    if (x < 0 || y < 0 || x * 256 * 2 ** k >= m.total[0] || y * 256 * 2 ** k >= m.total[1]) return null;
    const p = again(pics, `${m.id} ${k} ${x} ${y}`, async () => { const n = BLOCK[k], bx = Math.floor(x / n), by = Math.floor(y / n), b = (await again(packs, `${m.id} ${m.v} ${k} ${bx} ${by}`, () => pack(m, k, bx, by))).get(`${x}_${y}`); return b ? createImageBitmap(b) : null; });
    old(pics, 70, (b) => b?.close?.()); old(packs, 9); return p;
  };
  const cave = (f) => { const p = again(caves, f.id, async () => { const r = await ask(url({ do: 'floor', u: f.url })); if (!r.ok) throw new Error(`cave picture: ${r.status}`); return createImageBitmap(await r.blob()); }); old(caves, 6, (b) => b?.close?.()); return p; };
  return {
    async pixels(m, k, x, y, w, h, floor) {
      const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }), jobs = []; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      for (let ty = Math.floor(y / 256); ty * 256 < y + h; ty++) for (let tx = Math.floor(x / 256); tx * 256 < x + w; tx++) { const t = tile(m, k, tx, ty); if (t) jobs.push(t.then((b) => b && [b, tx * 256 - x, ty * 256 - y])); }
      for (const j of await Promise.all(jobs)) if (j) g.drawImage(...j);
      if (floor) { const b = await cave(floor), z = 2 ** k, [l, t, r, u] = floor.box; g.fillStyle = `rgba(0,0,0,${DARK})`; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(b, l / z - x, t / z - y, (r - l) / z, (u - t) / z); }
      return g.getImageData(0, 0, w, h).data;
    },
  };
}

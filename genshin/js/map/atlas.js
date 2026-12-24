// The big map, prepared for the eye: rough features of the whole world, fine ones around the player.
// `pixels(map, k, x, y, w, h, floor)` must give the colours (rgba) of a piece of the map at 1/2^k size, or a promise of them.
const BLOCK = 512, EDGE = 16, WIN = 320;
/** Which blur goes with how much ground the small map shows (in pixels of 4 units each). */
export const blurOf = (units) => (units > 250 ? 8 : units > 140 ? 5 : 3);

export function atlas(eye, pixels) {
  // fine pieces around the player, one for every blur, and the same again for caves
  const near = Object.fromEntries([8, 5, 3].flatMap((b) => [[b, { ...eye.plane(WIN, WIN) }], [`cave${b}`, { ...eye.plane(WIN, WIN) }]]));
  return {
    /** Prepares a whole map. info: { id, pad: [x, y], size: [w, h] } in map units from the corner of the first tile. */
    async rough(info, step = () => {}) {
      const x0 = Math.floor(info.pad[0] / 16) * 16, y0 = Math.floor(info.pad[1] / 16) * 16, w = Math.ceil((info.pad[0] + info.size[0] - x0) / 16) * 2, h = Math.ceil((info.pad[1] + info.size[1] - y0) / 16) * 2;
      const m = { scale: 1, floors: [], ...info, x0, y0, p8: eye.plane(w, h), p16: eye.plane(w / 2, h / 2) }, jobs = [];
      for (let y = 0; y < h; y += BLOCK) for (let x = 0; x < w; x += BLOCK) jobs.push([x, y]);
      let done = 0;
      for (const [x, y] of jobs) {
        const bw = Math.min(BLOCK, w - x), bh = Math.min(BLOCK, h - y), W = bw + 2 * EDGE, H = bh + 2 * EDGE, a = await pixels(m, 3, x0 / 8 + x - EDGE, y0 / 8 + y - EDGE, W, H);
        eye.boil(a, W, H, 4, EDGE, EDGE, bw, bh, m.p8, x, y);
        const W2 = W / 2, H2 = H / 2, b = new Uint8Array(4 * W2 * H2);
        for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) for (let c = 0; c < 3; c++) { const s = 4 * (2 * j * W + 2 * i) + c; b[4 * (j * W2 + i) + c] = (a[s] + a[s + 4] + a[s + 4 * W] + a[s + 4 * W + 4] + 2) >> 2; }
        eye.boil(b, W2, H2, 2, EDGE / 2, EDGE / 2, bw / 2, bh / 2, m.p16, x / 2, y / 2);
        step(++done / jobs.length);
      }
      return m;
    },
    /** Fine features around x,y (4 units per pixel): { p, w, h, x0, y0 }. `reach`: how far from there it will be used. floor: one of m.floors, or null outside. */
    async close(m, x, y, units, reach, floor = null) {
      const blur = blurOf(units), key = floor ? `cave${blur}` : blur, old = near[key], half = units / 2 + reach + 8;
      if (old.m === m && old.floor === floor && x - half >= old.x0 && y - half >= old.y0 && x + half <= old.x0 + 4 * WIN && y + half <= old.y0 + 4 * WIN) return old;
      const e = 3 * blur + 2, X = Math.round(x / 4 - WIN / 2), Y = Math.round(y / 4 - WIN / 2), W = WIN + 2 * e, a = await pixels(m, 2, X - e, Y - e, W, W, floor);
      eye.boil(a, W, W, blur, e, e, WIN, WIN, old, 0, 0);
      return Object.assign(old, { m, floor, x0: 4 * X, y0: 4 * Y });
    },
  };
}

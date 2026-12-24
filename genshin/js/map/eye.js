// Talks to eye.wasm (tools/eye.c): turns pictures into "features" and compares them.
const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
export const fast = () => { try { return WebAssembly.validate(SIMD); } catch { return false; } };

/** `bytes` is eye.wasm, or eye-plain.wasm for phones without SIMD. */
export async function wake(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {}), e = instance.exports, mem = e.memory;
  const need = (n) => { const p = e.grab(n); if (!p) throw new Error('Not enough memory'); return p; };
  const u8 = () => new Uint8Array(mem.buffer), i8 = () => new Int8Array(mem.buffer), f32 = (p, n) => new Float32Array(mem.buffer, p, n);
  const eye = {
    get size() { return mem.buffer.byteLength; },
    /** Everything taken inside `job` is given back afterwards. */
    job(work) { const m = e.mark(); try { return work(); } finally { e.release(m); } },
    /** Features that stay: three layers of w x h. */
    plane: (w, h) => { const p = need(3 * w * h + 16); u8().fill(0, p, p + 3 * w * h + 16); return { p, w, h }; },
    /** Colours in, features out. Only the inner part (from x,y, w wide, h high) is copied to `to` at tx,ty, because the edge isn't exact. */
    boil(rgba, W, H, blur, x, y, w, h, to, tx, ty) {
      eye.job(() => {
        const a = need(4 * W * H); u8().set(rgba, a); const f = need(3 * W * H + 16); e.feats(a, W, H, blur, 0, f); const m = i8();
        for (let c = 0; c < 3; c++) for (let j = 0; j < h; j++) { const s = f + c * W * H + (y + j) * W + x; m.copyWithin(to.p + c * to.w * to.h + (ty + j) * to.w + tx, s, s + w); }
      });
    },
    /** Puts a camera picture into memory. Use inside a job. */
    picture(rgba, w, h) { const p = need(4 * w * h); u8().set(rgba, p); return { p, w, h }; },
    /** The small map cut out and made flat: d x d, where S (4 numbers, picture pixels) is its half width across and down. */
    cut(img, cx, cy, S, d, grow = 1) { const p = need(4 * d * d); e.cut(img.p, img.w, img.h, cx, cy, S[0], S[1], S[2], S[3], d, grow, p); return { p, d }; },
    feats(cut, blur) { const p = need(3 * cut.d * cut.d + 16); e.feats(cut.p, cut.d, cut.d, blur, 0.96, p); return { p, d: cut.d }; },
    /** The best k places for the cut's corner in a box of the map: [score, x, y] each. */
    search(map, f, box, apart, k) {
      const out = need(12 * k + 12), n = e.search(map.p, map.w, map.h, f.p, f.d, 0.15, 0.8, box ? box[0] : 0, box ? box[1] : 0, box ? box[2] : 1e6, box ? box[3] : 1e6, apart, k, out), v = f32(out, 3 * n), r = [];
      for (let i = 0; i < n; i++) r.push([v[3 * i], v[3 * i + 1], v[3 * i + 2]]); return r;
    },
    /** How the cut must be stretched to lie on the map around x,y (its corner). Gives { s: likeness, w: 6 numbers }. */
    align(map, x, y, f, soft = 0.02, rounds = 15) {
      const d = f.d, q = need(3 * d * d + 16), m = i8(), w = need(24); if (x < 0 || y < 0 || x + d > map.w || y + d > map.h) return null;
      for (let c = 0; c < 3; c++) for (let j = 0; j < d; j++) { const s = map.p + c * map.w * map.h + (y + j) * map.w + x; m.copyWithin(q + c * d * d + j * d, s, s + d); }
      f32(w, 6).set([1, 0, 0, 0, 1, 0]); const s = e.align(f.p, q, d, 0.14, 0.84, rounds, soft, w); return { s, w: [...f32(w, 6)] };
    },
    /** How many of eight slices around the small map look like the map, and how many of them are too plain to tell. */
    slices(map, x, y, f) {
      const d = f.d, q = need(3 * d * d + 16), m = i8(), o = need(32); if (x < 0 || y < 0 || x + d > map.w || y + d > map.h) return null;
      for (let c = 0; c < 3; c++) for (let j = 0; j < d; j++) { const s = map.p + c * map.w * map.h + (y + j) * map.w + x; m.copyWithin(q + c * d * d + j * d, s, s + d); }
      e.slices(f.p, q, d, 0.15, 0.8, o); const v = [...f32(o, 8)]; return { good: v.filter((a) => a > 0.2).length, plain: v.filter((a) => a === -1).length };
    },
    /** The cyan arrow of a cut, averaged over many pictures in `acc` (from eye.floats). hint: { x, y } where it should be. */
    arrow(cut, acc, keep, hint, reach) { const o = need(20); if (!e.arrow(cut.p, cut.d, keep, hint.x, hint.y, reach, acc, o)) return null; const v = f32(o, 5); return { x: v[0], y: v[1], clear: v[2], spread: v[3], area: v[4] }; },
    /** Numbers that stay. */
    floats: (n) => { const p = need(4 * n); f32(p, n).fill(0); return p; },
  };
  return eye;
}

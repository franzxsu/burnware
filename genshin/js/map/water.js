// Where deep water is, read from the colours of the map, so that a route doesn't lead across the sea.
import { tiles } from './tiles.js';
const WIDE = 5; // pixels of 8 units each: narrower water can be crossed anyway
let store = null; const near = new Map();

/** Around x,y (map units from the map's origin), up to r away. Gives water(x0, y0, x1, y1) = share of deep water on that line. */
export async function waterAround(m, x, y, r) {
  const key = `${m.id} ${Math.round(x / 1200)} ${Math.round(y / 1200)}`; if (near.has(key)) return near.get(key);
  store ??= tiles((u) => fetch(u)); const X = Math.floor((x + m.origin[0] - r) / 8) - 80, Y = Math.floor((y + m.origin[1] - r) / 8) - 80, n = Math.ceil(r / 4) + 160, px = await store.pixels(m, 3, X, Y, n, n), wet = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) { const R = px[4 * i], G = px[4 * i + 1], B = px[4 * i + 2]; if (B > 1.75 * R && G > 1.6 * R && B > 0.93 * G && B > 55 && B < 185) wet[i] = 1; }
  const f = (x0, y0, x1, y1) => {
    const ax = (x0 + m.origin[0]) / 8 - X, ay = (y0 + m.origin[1]) / 8 - Y, bx = (x1 + m.origin[0]) / 8 - X, by = (y1 + m.origin[1]) / 8 - Y, l = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay))); let run = 0, sum = 0;
    for (let i = 0; i <= l; i++) { const u = Math.round(ax + (bx - ax) * i / l), v = Math.round(ay + (by - ay) * i / l); if (u >= 0 && v >= 0 && u < n && v < n && wet[v * n + u]) run++; else { if (run >= WIDE) sum += run; run = 0; } }
    if (run >= WIDE) sum += run; return Math.min(1, sum / (l + 1));
  };
  if (near.size > 6) near.clear(); near.set(key, f); return f;
}

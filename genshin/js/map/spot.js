// Finds places in a whole screen picture where the game's small map could be: its middle always holds a bright cyan arrow, and the
// arrow is always as big in proportion. So nothing has to be set by hand, wherever the game's picture sits (a window, a Discord tab).
const SHARE = 0.027; // area of the arrow in parts of the small map's half width squared

/** rgba: the whole picture. Gives up to `most` places [{ x, y, r }], the likeliest first. */
export function spots(rgba, w, h, most = 8) {
  const n = w * h, on = new Uint8Array(n), stack = new Int32Array(n >> 2), out = [];
  for (let i = 0, p = 0; i < n; i++, p += 4) { const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2]; if (b > 160 && b - r > 85 && g - r > 58 && g - b < 14) on[i] = 1; }
  for (let i = 0; i < n; i++) {
    if (on[i] !== 1) continue; let top = 0, area = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; stack[top++] = i; on[i] = 2;
    while (top) { const q = stack[--top], x = q % w, y = (q - x) / w; area++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (top > stack.length - 5) break; if (x > 0 && on[q - 1] === 1) { on[q - 1] = 2; stack[top++] = q - 1; } if (x < w - 1 && on[q + 1] === 1) { on[q + 1] = 2; stack[top++] = q + 1; } if (y > 0 && on[q - w] === 1) { on[q - w] = 2; stack[top++] = q - w; } if (y < h - 1 && on[q + w] === 1) { on[q + w] = 2; stack[top++] = q + w; } }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, r = Math.sqrt(area / SHARE); if (area < 16 || r > h * 0.24 || bw > bh * 1.9 || bh > bw * 1.9 || area < bw * bh * 0.3) continue;
    const x = sx / area, y = sy / area; if (x < r * 0.7 || y < r * 0.7 || x > w - r * 0.7 || y > h - r * 0.7) continue;
    out.push({ x, y, r, rank: x / w + 1.4 * y / h + Math.max(0, 26 - r) * 0.02 }); // it sits in the top left corner of the game
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, most).map(({ x, y, r }) => ({ x, y, r }));
}

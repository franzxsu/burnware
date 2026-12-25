// Finds places in a whole screen picture where the game's small map could be: its middle always holds a bright cyan arrow, and the
// arrow is always as big in proportion. So nothing has to be set by hand, wherever the game's picture sits (a window, a Discord tab).
const SHARE = 0.027; // area of the arrow in parts of the small map's half width squared

/** rgba: the whole picture. Gives up to `most` places [{ x, y, r }], the likeliest first. */
export function spots(rgba, w, h, most = 8) {
  // 2: the arrow's own colour, 1: paler. Both are tried, because the pale coasts on the map would grow together with the arrow, and in a pale picture the arrow is pale too.
  const n = w * h, on = new Uint8Array(n), stack = new Int32Array(n >> 2), out = [];
  for (let i = 0, p = 0; i < n; i++, p += 4) { const b = rgba[p + 2]; if (b < 161) continue; const r = rgba[p], g = rgba[p + 1]; if (b - r > 85 && g - r > 58 && g - b < 14) on[i] = b > 190 && b - r > 145 && g - r > 105 ? 2 : 1; }
  for (const [least, done] of [[2, 3], [1, 4]]) for (let i = 0; i < n; i++) {
    const ok = (q) => on[q] >= least && on[q] < done; if (!on[i] || !ok(i)) continue; let top = 0, area = 0, sx = 0, sy = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; stack[top++] = i; on[i] = done;
    while (top) { const q = stack[--top], x = q % w, y = (q - x) / w; area++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (top > stack.length - 5) break; if (x > 0 && ok(q - 1)) { on[q - 1] = done; stack[top++] = q - 1; } if (x < w - 1 && ok(q + 1)) { on[q + 1] = done; stack[top++] = q + 1; } if (y > 0 && ok(q - w)) { on[q - w] = done; stack[top++] = q - w; } if (y < h - 1 && ok(q + w)) { on[q + w] = done; stack[top++] = q + w; } }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, r = Math.sqrt(area / SHARE); if (area < 14 || r > h * 0.24 || bw > bh * 1.9 || bh > bw * 1.9 || area < bw * bh * 0.3) continue;
    const x = sx / area, y = sy / area; if (x < r * 0.7 || y < r * 0.7 || x > w - r * 0.7 || y > h - r * 0.7 || out.some((q) => Math.hypot(q.x - x, q.y - y) < Math.max(q.r, r) * 0.15)) continue;
    out.push({ x, y, r, rank: x / w + 1.4 * y / h + Math.max(0, 26 - r) * 0.02 }); // it sits in the top left corner of the game
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, most).map(({ x, y, r }) => ({ x, y, r }));
}

/** Looks closer at each of those places with the eye. The arrow always has the same shape (measured on real pictures of the game), so other blue things drop out,
    and its size says how big the small map is. acc: 64 x 64 numbers from eye.floats. Gives the same list, sure ones first: [{ x, y, r, sure }]. */
export function judge(eye, acc, rgba, w, h, list) {
  const see = (x, y, r) => { // a piece just big enough around x,y
    const n = 2 * Math.ceil(r * 0.55) + 4, X = Math.round(x - n / 2), Y = Math.round(y - n / 2), a = new Uint8Array(4 * n * n), from = Math.max(0, X), to = Math.min(w, X + n); if (to <= from) return null;
    for (let j = 0; j < n; j++) if (Y + j >= 0 && Y + j < h) a.set(rgba.subarray(4 * ((Y + j) * w + from), 4 * ((Y + j) * w + to)), 4 * (j * n + from - X));
    return eye.job(() => eye.arrow(eye.cut(eye.picture(a, n, n), x - X, y - Y, [r / 2, 0, 0, r / 2], 64), acc, 0, { x: 0, y: 0 }, 0.6));
  };
  const lively = (x, y, r) => { // the small map is never one plain colour: there is land, and the light cone in front of the player
    let n = 0, a = 0, b = 0; for (const k of [0.35, 0.55, 0.75]) for (let t = 0; t < 24; t++) { const X = Math.round(x + Math.cos(t / 12 * Math.PI) * r * k), Y = Math.round(y + Math.sin(t / 12 * Math.PI) * r * k); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const p = 4 * (Y * w + X), v = rgba[p] * 0.3 + rgba[p + 1] * 0.6 + rgba[p + 2] * 0.1; n++; a += v; b += v * v; }
    return n > 40 && b / n - (a / n) ** 2 > 9;
  };
  const all = [];
  list.forEach((q, i) => {
    let { x, y, r } = q, m = see(x, y, r), form = 0, change = 1;
    for (let k = 0; m && k < 5 && change > 0.02; k++) {
      form = m.area / m.spread ** 2; const soft = Math.min(1, Math.max(0, (form - 1.5) / 0.35)), f = Math.min(1.5, Math.max(0.6, (Math.sqrt(m.area / (0.0207 - 0.0022 * soft)) + m.spread / (0.118 - 0.016 * soft)) / 2)); // a video stream blurs colours, then the arrow looks a little smaller
      x += m.x * r / 2; y += m.y * r / 2; r *= f; change = Math.abs(f - 1); m = see(x, y, r);
    }
    const sure = !!m && m.clear > 0.42 && change < 0.08 && form > 1.3 && form < 2.15 && r > 14 && lively(x, y, r); if (sure && all.some((o) => o.sure && Math.hypot(o.x - x, o.y - y) < r * 0.3)) return;
    all.push({ ...(sure ? { x, y, r } : q), sure, i });
  });
  for (const a of all) if (a.sure && all.some((b) => b.sure && b.r > a.r * 1.4 && Math.hypot(a.x - b.x, a.y - b.y) < b.r * 1.1)) a.i += 50; // a sign on the small map, not its middle
  return all.sort((a, b) => b.sure - a.sure || a.i - b.i).map(({ i, ...q }) => q);
}

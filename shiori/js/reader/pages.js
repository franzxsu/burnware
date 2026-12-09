/* Loading page pictures: retry with a fresh MangaDex@Home server when one fails,
   and (optionally) trim plain white or black margins off scans. */
export function loadInto(img, i, src, opts) {
  let tries = 0;
  const go = (u) => { img.src = u; };
  img.onload = async () => {
    img.classList.add('in'); img.parentElement && img.parentElement.classList.add('ok');
    if (opts.crop && !img.dataset.cropped) { img.dataset.cropped = '1'; const u = await trim(img).catch(() => null); if (u) { img.onload = () => img.classList.add('in'); img.src = u; } }
    opts.onLoad && opts.onLoad(i, img);
  };
  img.onerror = async () => {
    tries++;
    if (tries <= 2 && opts.retry) { const u = await opts.retry(i, tries).catch(() => null); if (u) return go(u); }
    const box = img.parentElement; if (!box) return;
    box.classList.add('fail');
    if (!box.querySelector('.retry')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'retry'; b.textContent = `Page ${i + 1} did not load. Tap to retry.`;
      b.onclick = async (e) => { e.stopPropagation(); b.remove(); box.classList.remove('fail'); tries = 0; const u = opts.retry ? await opts.retry(i, 3).catch(() => null) : null; go(u || src + (src.includes('?') ? '&' : '?') + 'r=' + Date.now()); };
      box.append(b);
    }
  };
  go(src);
}
/* find the box that isn't plain margin, by looking at a small copy of the page */
async function trim(img) {
  const W = img.naturalWidth, H = img.naturalHeight; if (!W || !H || W * H > 16e6 || H > W * 2.2) return null;
  const k = Math.min(1, 240 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
  const lum = (x, y) => { const o = (y * w + x) * 4; return (d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11); };
  const corner = (lum(0, 0) + lum(w - 1, 0) + lum(0, h - 1) + lum(w - 1, h - 1)) / 4;
  if (corner > 60 && corner < 200) return null;   // not a plain white or black margin
  const plain = (v) => Math.abs(v - corner) < 28;
  const rowPlain = (y) => { let n = 0; for (let x = 0; x < w; x++) if (!plain(lum(x, y))) n++; return n < w * 0.01; };
  const colPlain = (x, y0, y1) => { let n = 0; for (let y = y0; y <= y1; y++) if (!plain(lum(x, y))) n++; return n < (y1 - y0 + 1) * 0.01; };
  let t = 0, b = h - 1; while (t < b && rowPlain(t)) t++; while (b > t && rowPlain(b)) b--;
  let l = 0, r = w - 1; while (l < r && colPlain(l, t, b)) l++; while (r > l && colPlain(r, t, b)) r--;
  const pad = 2; t = Math.max(0, t - pad); l = Math.max(0, l - pad); b = Math.min(h - 1, b + pad); r = Math.min(w - 1, r + pad);
  const cw = (r - l + 1) / w, ch = (b - t + 1) / h;
  if (cw > 0.97 && ch > 0.97) return null; if (cw < 0.4 || ch < 0.4) return null;
  const sx = Math.round(l / k), sy = Math.round(t / k), sw = Math.round((r - l + 1) / k), sh = Math.round((b - t + 1) / k);
  const out = document.createElement('canvas'); out.width = sw; out.height = sh; out.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  const blob = await new Promise(res => out.toBlob(res, 'image/jpeg', 0.92));
  return blob ? URL.createObjectURL(blob) : null;
}

/* Pictures: covers and pages also go through our proxy (MangaDex blocks images
   shown straight from their servers on other sites). */
import { API } from './md.js';
import { h, esc } from './dom.js';

export const proxied = (u) => `${API()}/img?u=${encodeURIComponent(u)}`;
export const coverUrl = (mangaId, file, size = 256) => file ? proxied(`https://uploads.mangadex.org/covers/${mangaId}/${file}${size ? '.' + size + '.jpg' : ''}`) : placeholder(mangaId);
export const pageUrl = (at, file, saver) => proxied(`${at.base}/${saver ? 'data-saver' : 'data'}/${at.hash}/${file}`);

/* a stand-in cover: two colours from the title, and its initials */
const hue = (s) => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x % 360; };
export function placeholder(seed, title = '') {
  const a = hue(seed), b = (a + 50) % 360, ini = esc((title || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${a},45%,32%)"/><stop offset="1" stop-color="hsl(${b},55%,18%)"/></linearGradient></defs><rect width="200" height="300" fill="url(#g)"/><text x="100" y="170" font-family="system-ui,sans-serif" font-size="64" font-weight="800" fill="rgba(255,255,255,.55)" text-anchor="middle">${ini}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
export function cover(m, size = 256, cls = '') {
  const img = h('img.cover' + (cls ? '.' + cls : ''), { alt: '', loading: 'lazy', decoding: 'async', src: m.cover ? coverUrl(m.id, m.cover, size) : placeholder(m.id, m.title) });
  img.addEventListener('error', () => { if (!img.dataset.failed) { img.dataset.failed = '1'; img.src = placeholder(m.id, m.title); } }, { once: false });
  img.addEventListener('load', () => img.classList.add('in'));
  return img;
}

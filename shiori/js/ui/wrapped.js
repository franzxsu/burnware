/* Shiori Wrapped: your year in reading (chapters, hours, streaks, genres, titles)
   as big cards, and one picture you can share or save. */
import { h, icon, btn, toast, fmtNum } from '../lib/dom.js';
import { stats } from '../lib/stats.js';
import { library, history, cache, settings } from '../lib/store.js';
import { coverUrl } from '../lib/img.js';
import { topbar, empty } from './parts.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/* in January you still get last year's */
export const wrappedYear = () => { const d = new Date(); return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); };
const hoursText = (ms) => { const x = ms / 36e5; return x >= 10 ? String(Math.round(x)) : x.toFixed(1); };
const dayText = (d) => { const [, m, day] = d.split('-'); return `${MONTHS[+m - 1]} ${+day}`; };

/* names and covers for the titles you read, from whatever the phone knows */
async function titleInfo(ids) {
  const out = new Map();
  for (const x of await library.list()) out.set(x.id, { id: x.id, title: x.title, cover: x.cover });
  for (const x of await history.list()) if (!out.has(x.mangaId)) out.set(x.mangaId, { id: x.mangaId, title: x.title, cover: x.cover });
  for (const id of ids) if (!out.has(id)) { const m = await cache.manga(id); if (m) out.set(id, { id, title: m.title, cover: m.cover }); }
  return out;
}

export async function render(ctx) {
  const { root, params } = ctx, y = +(params[0] || wrappedYear());
  root.append(topbar({ title: `${y} Wrapped`, back: '/stats' }));
  const Y = await stats.year(y);
  if (!Y.chapters && !Y.pages) { root.append(empty('sparkle', `Nothing read in ${y} yet`, 'Read a few chapters and come back: your year fills in as you go.')); return; }
  const info = await titleInfo(Object.keys(Y.titles));
  const titles = Object.entries(Y.titles).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ ...(info.get(id) || { id, title: 'A manga' }), n }));
  const genres = Object.entries(Y.tags).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const month = Y.months.indexOf(Math.max(...Y.months));
  const slide = (cls, ...kids) => h('section.wslide.' + cls, kids);
  root.append(h('div.wrapped',
    slide('w1', h('small', 'Shiori Wrapped'), h('h2', String(y)), h('p', 'Your year in manga, page by page.')),
    slide('w2', h('small', 'You read'), h('h2', fmtNum(Y.chapters)), h('p', `chapter${Y.chapters === 1 ? '' : 's'} · ${fmtNum(Y.pages)} pages`)),
    slide('w3', h('small', 'Time well spent'), h('h2', hoursText(Y.ms)), h('p', 'hours of reading')),
    slide('w4', h('small', 'Longest streak'), h('h2', String(Y.best)), h('p', `day${Y.best === 1 ? '' : 's'} in a row · ${Y.days} day${Y.days === 1 ? '' : 's'} with reading`)),
    genres.length ? slide('w5', h('small', 'Your genres'), h('ol.wlist', genres.map(([t, n]) => h('li', h('span', t), h('b', n))))) : null,
    titles.length ? slide('w6', h('small', 'Your top titles'), h('ol.wlist.wcovers', titles.map(t => h('li', t.cover ? h('img', { src: coverUrl(t.id, t.cover, 256), alt: '', loading: 'lazy' }) : h('i.nocov'), h('span', t.title), h('b', t.n))))) : null,
    slide('w7', h('small', 'Your biggest month'), h('h2.month', MONTHS[month]), h('p', `${Y.months[month]} chapter${Y.months[month] === 1 ? '' : 's'}` + (Y.top && Y.top.pages ? ` · best day ${dayText(Y.top.d)}, ${Y.top.pages} pages` : '')))),
    h('div.pad.wshare', btn('btn primary wide', icon('share', 18) + 'Share my year', () => share(y, Y, genres, titles).catch(e => toast('Could not make the picture: ' + e.message))), h('p.mini', 'Makes one picture with your year on it.')));
  ctx.restore();
}

/* ---- the picture: 1080×1920, drawn on a canvas ---- */
const font = (w, px) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const rgba = (hex, a) => { const n = parseInt(hex.replace('#', ''), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
function clip(g, text, max) { if (g.measureText(text).width <= max) return text; let t = text; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
function rounded(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
function drawCover(g, img, x, y, w, h) {
  const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k;
  g.save(); rounded(g, x, y, w, h, 22); g.clip(); g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h); g.restore();
}
async function share(y, Y, genres, titles) {
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), acc = settings.get('accent') || '#f2542d';
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#17181f'); bg.addColorStop(1, '#0a0a0d'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * 0.9, 120, 0, W * 0.9, 120, 900); glow.addColorStop(0, rgba(acc, 0.55)); glow.addColorStop(1, rgba(acc, 0)); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#fff'; g.font = font(800, 60); g.fillText('Shiori Wrapped', 80, 170);
  g.fillStyle = acc; g.font = font(900, 230); g.fillText(String(y), 64, 400);
  const stat = (x, yy, num, label) => { g.fillStyle = '#fff'; g.font = font(850, 128); g.fillText(num, x, yy); g.fillStyle = 'rgba(255,255,255,.62)'; g.font = font(600, 40); g.fillText(label, x + 4, yy + 58); };
  stat(80, 620, fmtNum(Y.chapters), Y.chapters === 1 ? 'chapter' : 'chapters'); stat(570, 620, fmtNum(Y.pages), 'pages');
  stat(80, 860, hoursText(Y.ms), 'hours'); stat(570, 860, String(Y.best), 'day streak');
  if (genres.length) {
    g.fillStyle = acc; g.font = font(800, 40); g.fillText('TOP GENRES', 80, 1030);
    g.fillStyle = '#fff'; g.font = font(700, 56); genres.slice(0, 3).forEach(([t], i) => g.fillText(clip(g, `${i + 1}. ${t}`, W - 160), 80, 1110 + i * 76));
  }
  if (titles.length) {
    g.fillStyle = acc; g.font = font(800, 40); g.fillText('TOP TITLES', 80, 1340);
    const pics = await Promise.all(titles.slice(0, 3).map(t => t.cover ? loadImg(coverUrl(t.id, t.cover, 256)).catch(() => null) : null));
    titles.slice(0, 3).forEach((t, i) => {
      const x = 80 + i * 320, yy = 1372;
      if (pics[i]) drawCover(g, pics[i], x, yy, 280, 380); else { g.fillStyle = 'rgba(255,255,255,.08)'; rounded(g, x, yy, 280, 380, 22); g.fill(); }
      g.fillStyle = '#fff'; g.font = font(700, 30); g.fillText(clip(g, t.title, 280), x, yy + 425);
    });
  }
  g.fillStyle = 'rgba(255,255,255,.5)'; g.font = font(600, 34); g.fillText('Read with Shiori 栞', 80, H - 48);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  if (!blob) throw new Error('the picture came out empty');
  const file = new File([blob], `shiori-wrapped-${y}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: `My ${y} in Shiori` }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = h('a', { href: URL.createObjectURL(blob), download: file.name }); document.body.append(a); a.click(); a.remove();
  toast('Saved the picture');
}

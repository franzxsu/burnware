/* Your tier list: every title you scored, sorted S to D, and a picture of it to share.
   S = 9-10, A = 8, B = 7, C = 5-6, D = 1-4. */
import { h, icon, btn, menu, toast } from '../lib/dom.js';
import { scores, WORDS } from '../lib/scores.js';
import { bus, library, settings } from '../lib/store.js';
import { cover, coverUrl } from '../lib/img.js';
import { nav } from '../lib/nav.js';
import { topbar, action, empty } from './parts.js';
import { rateSheet, rateMany } from './rate.js';
import { font, clip, rounded, loadImg, drawCover, shareCanvas } from '../lib/canvas.js';

export const TIERS = [['S', '#ff7a7a', (s) => s >= 9], ['A', '#ffb36b', (s) => s === 8], ['B', '#ffd966', (s) => s === 7], ['C', '#9be07a', (s) => s === 5 || s === 6], ['D', '#7ab8ff', (s) => s <= 4]];
const ranked = (all) => Object.entries(all).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.s - a.s || b.at - a.at);

export async function render(ctx) {
  const { root } = ctx;
  const body = h('div.tierbody');
  root.append(topbar({ title: 'Tier list', back: '/more', actions: [action('share', 'Share as a picture', () => sharePic().catch(e => toast('Could not make the picture: ' + e.message)))] }), body);
  async function paint() {
    const list = ranked(await scores.all()), lib = await library.list();
    const unrated = lib.filter(e => !list.some(x => x.id === e.id)).length;
    const more = unrated ? btn('btn ghost wide', icon('star', 18) + `Rate ${unrated} more from your library`, rateMany) : null;
    if (!list.length) { body.replaceChildren(empty('layers', 'No scores yet', 'Give titles a score from 1 to 10 and they line up here, S to D. Tap the star on any manga’s page, or go through your library in one go.', unrated ? btn('btn primary', icon('star', 18) + 'Rate my library', rateMany) : null)); return; }
    body.replaceChildren(h('div.tiers', TIERS.map(([t, col, f]) => {
      const xs = list.filter(x => f(x.s));
      return h('div.tier', h('div.tier-l', { style: { background: col } }, t),
        h('div.tier-c', xs.length ? xs.map(x => h('button.tier-it', { type: 'button', 'aria-label': `${x.title}: ${x.s}`, on: { click: () => itemMenu(x) } }, cover({ id: x.id, title: x.title, cover: x.cover }, 256), h('b', String(x.s)))) : h('span.tier-none', 'Nothing here yet')));
    })), more);
  }
  function itemMenu(x) {
    const m = { id: x.id, title: x.title, cover: x.cover };
    menu(x.title, [
      { icon: 'book', label: 'Open', run: () => nav.go('/manga/' + x.id) },
      { icon: 'star', label: 'Change score', hint: `Now ${x.s} · ${WORDS[x.s]}`, run: () => rateSheet(m) },
      { icon: 'x', label: 'Remove from the tier list', hint: 'Clears your score', danger: true, run: () => scores.set(m, 0) },
    ]);
  }
  const off = bus.on('scores', paint);
  await paint(); ctx.restore();
  return () => off();
}

/* the picture: 1080 wide, as tall as the list needs; up to 24 covers per tier */
async function sharePic() {
  const list = ranked(await scores.all()); if (!list.length) return toast('Score a few titles first');
  toast('Drawing your tier list…');
  const W = 1080, P = 40, LW = 130, CW = 112, CH = 160, G = 10, per = Math.floor((W - P * 2 - LW - 16 + G) / (CW + G)), MAX = per * 4;
  const rows = TIERS.map(([t, col, f]) => ({ t, col, xs: list.filter(x => f(x.s)) }));
  const lines = (n) => Math.max(1, Math.ceil(Math.min(n, MAX) / per));
  const rowH = (r) => r.xs.length ? lines(r.xs.length) * (CH + G) + G : 110;
  const H = 210 + rows.reduce((a, r) => a + rowH(r) + 10, 0) + 80;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const acc = settings.get('accent') || '#f2542d';
  g.fillStyle = '#111217'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.font = font(850, 64); g.fillText('My manga tier list', P, 110);
  g.fillStyle = acc; g.font = font(650, 32); g.fillText(`${list.length} title${list.length === 1 ? '' : 's'}, ranked`, P, 160);
  const pics = new Map(await Promise.all(list.map(async x => [x.id, x.cover ? await loadImg(coverUrl(x.id, x.cover, 256)).catch(() => null) : null])));
  let y = 210;
  for (const r of rows) {
    const rh = rowH(r);
    g.fillStyle = r.col; rounded(g, P, y, LW, rh, 14); g.fill();
    g.fillStyle = '#16171c'; g.font = font(900, 72); g.textAlign = 'center'; g.fillText(r.t, P + LW / 2, y + rh / 2 + 26); g.textAlign = 'left';
    g.fillStyle = '#1b1c23'; rounded(g, P + LW + 8, y, W - P * 2 - LW - 8, rh, 14); g.fill();
    r.xs.slice(0, MAX).forEach((x, i) => {
      const cx = P + LW + 16 + (i % per) * (CW + G), cy = y + G + Math.floor(i / per) * (CH + G), img = pics.get(x.id);
      if (img) drawCover(g, img, cx, cy, CW, CH, 10);
      else { g.fillStyle = '#2a2c35'; rounded(g, cx, cy, CW, CH, 10); g.fill(); g.fillStyle = '#ccc'; g.font = font(700, 18); g.fillText(clip(g, x.title, CW - 12), cx + 6, cy + CH / 2); }
    });
    if (r.xs.length > MAX) { g.fillStyle = 'rgba(255,255,255,.7)'; g.font = font(700, 26); g.textAlign = 'right'; g.fillText(`+${r.xs.length - MAX} more`, W - P - 14, y + rh - 14); g.textAlign = 'left'; }
    y += rh + 10;
  }
  g.fillStyle = 'rgba(255,255,255,.5)'; g.font = font(600, 30); g.fillText('Made with Shiori 栞', P, H - 32);
  await shareCanvas(c, 'shiori-tier-list.png', 'My manga tier list');
}

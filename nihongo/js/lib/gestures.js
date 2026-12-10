/* Phone gestures (copied from Shiori).
   - Swipe in from the left edge to go back. Installed iPhone web apps have no back
     gesture of their own, so this only runs in the installed app (Safari has its own).
   - Pull down at the top of a screen to refresh it.
   Both decide early whether you meant them; anything else is left to normal scrolling. */
import { h, icon, haptic } from './dom.js';
import { settings } from './store.js';

const installed = () => window.__gestures || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const busy = () => document.body.classList.contains('reading') || document.querySelector('.scrim');
const EDGE = 24, BACK_AT = 90, PULL_AT = 64, PULL_MAX = 96;

export function installGestures({ canBack, back, refresh }) {
  const arrow = h('div.edgeback', { 'aria-hidden': 'true', html: icon('back', 22) });
  const spin = h('div.ptr', { 'aria-hidden': 'true', html: icon('refresh', 22) });
  document.body.append(arrow, spin);
  let g = null, refreshing = false;
  const view = () => document.getElementById('view');
  /* the rest of a touch is sent to the element it started on, even if that element has been
     replaced meanwhile (a list repainting under your finger). So listen there, not on the page */
  let tgt = null;
  const unhook = () => { if (!tgt) return; tgt.removeEventListener('touchmove', move); tgt.removeEventListener('touchend', end); tgt.removeEventListener('touchcancel', end); tgt = null; };

  document.addEventListener('touchstart', (e) => {
    unhook(); g = null;
    if (e.touches.length !== 1 || busy() || refreshing) return;
    const t = e.touches[0];
    const edge = t.clientX <= EDGE && settings.get('edgeBack') && installed() && canBack();
    const top = (document.scrollingElement || document.documentElement).scrollTop <= 0 && settings.get('pullRefresh');
    if (!edge && !top) return;
    g = { x: t.clientX, y: t.clientY, t: Date.now(), edge, top, mode: null, d: 0 };
    tgt = e.target; tgt.addEventListener('touchmove', move, { passive: false }); tgt.addEventListener('touchend', end); tgt.addEventListener('touchcancel', end);
  }, { passive: true });
  /* a page-wide listener that may cancel moves, so the phone waits for us before scrolling */
  document.addEventListener('touchmove', (e) => { if (g && g.mode) e.preventDefault(); }, { passive: false });

  function move(e) {
    if (!g || e.touches.length !== 1) return;
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.mode) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (g.edge && dx > 0 && dx > Math.abs(dy) * 1.2) g.mode = 'back';
      else if (g.top && dy > 0 && dy > Math.abs(dx) * 1.2 && (document.scrollingElement || document.documentElement).scrollTop <= 0) g.mode = 'pull';
      else { g = null; return; }
    }
    e.preventDefault();
    if (g.mode === 'back') {
      g.d = Math.max(0, dx);
      const armed = g.d >= BACK_AT;
      if (armed !== arrow.classList.contains('armed')) { arrow.classList.toggle('armed', armed); if (armed) haptic(); }
      arrow.style.top = Math.min(innerHeight - 90, Math.max(60, g.y - 26)) + 'px';
      arrow.style.transform = `translateX(${Math.min(g.d, 140) * 0.55 - 56}px)`;
      arrow.classList.add('on');
      const v = view(); if (v) { v.style.transition = 'none'; v.style.transform = `translateX(${Math.min(g.d, 200) * 0.18}px)`; }
    } else {
      g.d = Math.min(PULL_MAX, Math.max(0, dy) * 0.5);
      const armed = g.d >= PULL_AT;
      if (armed !== spin.classList.contains('armed')) { spin.classList.toggle('armed', armed); if (armed) haptic(); }
      spin.classList.add('on');
      spin.style.transform = `translate(-50%, ${g.d - 50}px) rotate(${g.d * 4}deg)`;
      const v = view(); if (v) { v.style.transition = 'none'; v.style.transform = `translateY(${g.d * 0.6}px)`; }
    }
  }

  const settle = () => { const v = view(); if (v) { v.style.transition = 'transform .22s'; v.style.transform = ''; setTimeout(() => { v.style.transition = ''; }, 240); } };
  async function end() {
    unhook();
    if (!g || !g.mode) { g = null; return; }
    const { mode, d, t } = g; g = null;
    if (mode === 'back') {
      const go = d >= BACK_AT || (d > 50 && Date.now() - t < 220);
      arrow.classList.remove('on', 'armed'); arrow.style.transform = '';
      settle();
      if (go) back();
      return;
    }
    if (d < PULL_AT) { spin.classList.remove('on', 'armed'); spin.style.transform = ''; settle(); return; }
    refreshing = true;
    spin.classList.add('spinning'); spin.style.transform = 'translate(-50%, 14px)';
    const v = view(); if (v) { v.style.transition = 'transform .2s'; v.style.transform = 'translateY(40px)'; }
    try { await Promise.all([refresh(), new Promise(r => setTimeout(r, 600))]); } catch (e) { console.error(e); }
    refreshing = false;
    spin.classList.remove('on', 'armed', 'spinning'); spin.style.transform = '';
    settle();
  }
}

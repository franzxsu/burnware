/* Page-by-page mode: swipe or tap the sides to turn (right to left for manga),
   pinch or double-tap to zoom, two pages side by side in landscape. */
import { loadInto } from './pages.js';

const EASE = 'transform .3s cubic-bezier(.2,.8,.2,1)';
export class PagedMode {
  constructor(stage, srcs, o) {
    Object.assign(this, { stage, srcs, o, z: { s: 1, x: 0, y: 0 } });
    stage.className = 'rd-stage paged fit-' + (o.fit === 'width' ? 'width' : 'screen');
    stage.innerHTML = '';
    this.slides = PagedMode.group(srcs.length, o.spread);
    this.track = document.createElement('div'); this.track.className = 'track';
    this.els = this.slides.map((pgs, k) => {
      const s = document.createElement('div'); s.className = 'slide' + (pgs.length > 1 ? ' two' : ''); s.dataset.k = k;
      const w = document.createElement('div'); w.className = 'zoom';
      (o.dir === 'rtl' ? pgs.slice().reverse() : pgs).forEach(i => { const img = document.createElement('img'); img.className = 'page'; img.alt = `Page ${i + 1}`; img.dataset.i = i; img.decoding = 'async'; w.append(img); });
      s.append(w); this.track.append(s); return s;
    });
    if (o.endCard) { const s = document.createElement('div'); s.className = 'slide end'; s.append(o.endCard); this.track.append(s); this.els.push(s); }
    stage.append(this.track);
    this.i = this.slideOf(o.start || 0);
    this.ro = new ResizeObserver(() => this.layout()); this.ro.observe(stage);
    this.layout(); this.gestures();
  }
  /* which pages share a screen: the first page alone (it is usually the cover), then pairs */
  static group(n, spread) { const out = []; if (!spread) { for (let i = 0; i < n; i++) out.push([i]); return out; } out.push([0]); for (let i = 1; i < n; i += 2) out.push(i + 1 < n ? [i, i + 1] : [i]); return out; }
  slideOf(page) { const k = this.slides.findIndex(p => p.includes(page)); return k < 0 ? 0 : k; }
  pos(k) { return (this.o.dir === 'rtl' ? -k : k) * this.W; }
  layout() {
    this.W = this.stage.clientWidth || innerWidth;
    this.els.forEach((s, k) => { s.style.transform = `translate3d(${this.pos(k)}px,0,0)`; });
    this.show(this.i, false);
  }
  show(k, anim = true) {
    k = Math.max(0, Math.min(this.els.length - 1, k));
    if (k !== this.i) this.unzoom(false);
    this.i = k; this.track.style.transition = anim ? EASE : 'none'; this.track.style.transform = `translate3d(${-this.pos(k)}px,0,0)`;
    for (let j = k - 1; j <= k + this.o.preload; j++) this.loadSlide(j);
    const pgs = this.slides[k]; this.o.onPage(pgs ? pgs[pgs.length - 1] : this.srcs.length - 1, !pgs);
    const s = this.els[k]; if (s && this.o.fit === 'width') s.scrollTop = 0;
  }
  loadSlide(k) {
    const s = this.els[k]; if (!s || s.dataset.l || !this.slides[k]) return; s.dataset.l = '1';
    s.querySelectorAll('img').forEach(img => loadInto(img, +img.dataset.i, this.srcs[+img.dataset.i], { retry: this.o.retry, crop: this.o.crop }));
  }
  goTo(page) { this.show(this.slideOf(page)); }
  next() { if (this.i >= this.els.length - 1) return this.o.onEdge(1); this.show(this.i + 1); }
  prev() { if (this.i <= 0) return this.o.onEdge(-1); this.show(this.i - 1); }
  /* zoom */
  get zw() { return this.els[this.i] && this.els[this.i].querySelector('.zoom'); }
  setZoom(s, x, y, anim) {
    const w = this.zw; if (!w) return; const W = w.clientWidth, H = w.clientHeight;
    s = Math.max(1, Math.min(4, s)); x = Math.min(0, Math.max(W - W * s, x)); y = Math.min(0, Math.max(H - H * s, y));
    this.z = { s, x, y }; w.style.transition = anim ? EASE : 'none'; w.style.transform = s > 1.001 ? `translate3d(${x}px,${y}px,0) scale(${s})` : '';
    this.stage.classList.toggle('zoomed', s > 1.01);
  }
  zoomAt(s, px, py, anim) { s = Math.max(1, Math.min(4, s)); const z = this.z, lx = (px - z.x) / z.s, ly = (py - z.y) / z.s; this.setZoom(s, px - lx * s, py - ly * s, anim); }
  unzoom(anim = true) { if (this.z.s > 1) this.setZoom(1, 0, 0, anim); }
  gestures() {
    const st = this.stage, pts = new Map(); let g = null, lastTap = 0, tapT = null;
    const local = (e) => { const r = st.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    st.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a')) return;
      pts.set(e.pointerId, local(e)); try { st.setPointerCapture(e.pointerId); } catch (er) { /* fine */ }
      const p = local(e);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; g = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: this.z.s, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, z: { ...this.z } }; this.track.style.transition = 'none'; this.track.style.transform = `translate3d(${-this.pos(this.i)}px,0,0)`; return; }
      g = { kind: 'maybe', x0: p.x, y0: p.y, t0: performance.now(), z: { ...this.z } };
    });
    st.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId) || !g) return; pts.set(e.pointerId, local(e));
      if (g.kind === 'pinch' && pts.size === 2) { const [a, b] = [...pts.values()], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, s = Math.max(1, Math.min(4, g.s * Math.hypot(a.x - b.x, a.y - b.y) / g.d)); const lx = (g.m.x - g.z.x) / g.z.s, ly = (g.m.y - g.z.y) / g.z.s; this.setZoom(s, m.x - lx * s, m.y - ly * s, false); return; }
      const p = local(e), dx = p.x - g.x0, dy = p.y - g.y0;
      if (g.kind === 'maybe' && Math.hypot(dx, dy) > 8) g.kind = this.z.s > 1.01 ? 'pan' : Math.abs(dx) > Math.abs(dy) ? 'swipe' : (this.o.fit === 'width' ? 'none' : 'swipe');
      if (g.kind === 'pan') this.setZoom(this.z.s, g.z.x + dx, g.z.y + dy, false);
      else if (g.kind === 'swipe') { const edge = (this.i === 0 && (this.o.dir === 'rtl' ? dx < 0 : dx > 0)) || (this.i === this.els.length - 1 && (this.o.dir === 'rtl' ? dx > 0 : dx < 0)); this.track.style.transition = 'none'; this.track.style.transform = `translate3d(${-this.pos(this.i) + dx * (edge ? 0.3 : 1)}px,0,0)`; g.dx = dx; g.v = dx / Math.max(1, performance.now() - g.t0); }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (!g) return;
      if (g.kind === 'pinch') { if (pts.size === 0) { if (this.z.s < 1.05) this.unzoom(); g = null; } else { const p = [...pts.values()][0]; g = { kind: 'pan', x0: p.x, y0: p.y, z: { ...this.z } }; } return; }
      if (g.kind === 'swipe') {
        const dx = g.dx || 0, go = Math.abs(dx) > this.W * 0.18 || Math.abs(g.v || 0) > 0.5;
        if (go) { const forward = this.o.dir === 'rtl' ? dx > 0 : dx < 0; forward ? this.next() : this.prev(); if ((forward && this.i === this.els.length - 1 && dx) || (!forward && this.i === 0)) this.show(this.i); }
        else this.show(this.i);
      } else if (g.kind === 'maybe' && e.type === 'pointerup' && performance.now() - g.t0 < 350) this.tap(local(e));
      g = null;
    };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    this.tap = (p) => {
      const W = st.clientWidth, zone = p.x < W * 0.3 ? 'left' : p.x > W * 0.7 ? 'right' : 'center';
      if (zone !== 'center' && this.z.s <= 1.01) {
        const fwdSide = (this.o.dir === 'rtl') !== !!this.o.tapInvert ? 'left' : 'right';
        return zone === fwdSide ? this.next() : this.prev();
      }
      const now = Date.now();
      if (now - lastTap < 300) { clearTimeout(tapT); lastTap = 0; if (this.z.s > 1.01) this.unzoom(); else this.zoomAt(2.4, p.x, p.y, true); return; }
      lastTap = now; tapT = setTimeout(() => this.o.onTap(zone), 260);
    };
    st.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); const p = local(e); this.zoomAt(this.z.s * (1 - e.deltaY * 0.01), p.x, p.y, false); return; } if (Math.abs(e.deltaY) > 30 && !this.wheelT) { this.wheelT = setTimeout(() => (this.wheelT = null), 250); e.deltaY > 0 ? this.next() : this.prev(); } }, { passive: false });
  }
  destroy() { this.ro.disconnect(); }
}

/* Webtoon mode: one long strip you scroll down. Pinch to zoom, double-tap to zoom in, tap to show the menu. */
import { loadInto } from './pages.js';

export class ScrollMode {
  constructor(stage, srcs, o) {
    Object.assign(this, { stage, srcs, o, cur: -1, scale: 1, timers: [] });
    stage.className = 'rd-stage scroll' + (o.gap ? ' gap' : '') + (o.fit !== 'width' ? ' narrow' : '');
    stage.innerHTML = '';
    this.strip = document.createElement('div'); this.strip.className = 'strip';
    this.boxes = srcs.map((s, i) => { const b = document.createElement('div'); b.className = 'pg'; b.dataset.i = i; const img = document.createElement('img'); img.className = 'page'; img.alt = `Page ${i + 1}`; img.decoding = 'async'; b.append(img); this.strip.append(b); return b; });
    if (o.endCard) this.strip.append(o.endCard);
    stage.append(this.strip);
    this.io = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) this.load(+e.target.dataset.i); }), { root: stage, rootMargin: '150% 0px' });
    this.boxes.forEach(b => this.io.observe(b));
    this.onScroll = () => { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.track(); }); };
    stage.addEventListener('scroll', this.onScroll, { passive: true });
    this.gestures();
    this.goTo(o.start || 0, false);
  }
  load(i) {
    for (let k = Math.max(0, i - 1); k <= Math.min(this.srcs.length - 1, i + this.o.preload); k++) {
      const b = this.boxes[k]; if (b.dataset.l) continue; b.dataset.l = '1';
      const before = b.offsetHeight;
      loadInto(b.firstChild, k, this.srcs[k], { retry: this.o.retry, crop: false, onLoad: () => {
        b.classList.add('ok');
        const after = b.offsetHeight;   // keep what you are looking at still when a page above it finishes loading
        if (b.offsetTop + before <= this.stage.scrollTop + 2 && after !== before) this.stage.scrollTop += after - before;
      } });
    }
  }
  track() {
    const st = this.stage, mid = st.scrollTop + st.clientHeight * 0.35;
    let lo = 0, hi = this.boxes.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.boxes[m].offsetTop <= mid) lo = m; else hi = m - 1; }
    if (st.scrollTop + st.clientHeight >= st.scrollHeight - 40) lo = this.boxes.length - 1;
    if (lo !== this.cur) { this.cur = lo; this.o.onPage(lo); }
  }
  goTo(i, smooth = true) {
    i = Math.max(0, Math.min(this.boxes.length - 1, i)); this.load(i);
    const go = () => this.stage.scrollTo({ top: this.boxes[i].offsetTop, behavior: smooth ? 'smooth' : 'auto' });
    go(); if (!smooth && i > 0) { this.timers.push(setTimeout(go, 400), setTimeout(go, 1200)); }
    this.cur = -1; setTimeout(() => this.track(), smooth ? 400 : 50);
  }
  step(dir) { this.stage.scrollBy({ top: dir * this.stage.clientHeight * 0.8, behavior: 'smooth' }); }
  next() { this.step(1); } prev() { this.step(-1); }
  /* auto-scroll: pixels per second */
  auto(speed) {
    cancelAnimationFrame(this.ar); this.autoOn = !!speed; if (!speed) return;
    let last = performance.now(), acc = 0;
    const tick = (t) => { const dt = Math.min(0.1, (t - last) / 1000); last = t; acc += speed * dt; const px = Math.floor(acc); if (px) { this.stage.scrollTop += px; acc -= px; } if (this.stage.scrollTop + this.stage.clientHeight < this.stage.scrollHeight - 2) this.ar = requestAnimationFrame(tick); else this.autoOn = false; };
    this.ar = requestAnimationFrame(tick);
  }
  setScale(s, mx, my) {
    const st = this.stage, old = this.scale; s = Math.max(1, Math.min(3.5, s)); if (Math.abs(s - old) < 0.001) return;
    const cx = (st.scrollLeft + mx) / old, cy = (st.scrollTop + my) / old;
    this.scale = s; this.strip.style.width = (s * 100) + '%'; st.classList.toggle('zoomed', s > 1.01);
    st.scrollLeft = cx * s - mx; st.scrollTop = cy * s - my;
  }
  gestures() {
    const st = this.stage; let pinch = null, lastTap = 0, tapT = null;
    const local = (x, y) => { const r = st.getBoundingClientRect(); return { x: x - r.left, y: y - r.top }; };
    const two = (e) => { const [a, b] = [e.touches[0], e.touches[1]]; const m = local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, m }; };
    /* pinch with two fingers (the page itself must not zoom, so we take the gesture) */
    st.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { const t = two(e); pinch = { d: t.d, s: this.scale }; } }, { passive: true });
    st.addEventListener('touchmove', (e) => { if (e.touches.length === 2 && pinch) { e.preventDefault(); const t = two(e); this.setScale(pinch.s * t.d / pinch.d, t.m.x, t.m.y); } }, { passive: false });
    st.addEventListener('touchend', (e) => { if (e.touches.length < 2) pinch = null; });
    st.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); const p = local(e.clientX, e.clientY); this.setScale(this.scale * (1 - e.deltaY * 0.01), p.x, p.y); }, { passive: false });
    st.addEventListener('click', (e) => {
      if (e.target.closest('button, a')) return;
      const now = Date.now(), p = local(e.clientX, e.clientY);
      if (now - lastTap < 300) { clearTimeout(tapT); lastTap = 0; this.setScale(this.scale > 1.05 ? 1 : 2, p.x, p.y); return; }
      lastTap = now; tapT = setTimeout(() => this.o.onTap('center'), 280);
    });
  }
  destroy() { this.io.disconnect(); cancelAnimationFrame(this.ar); cancelAnimationFrame(this.raf); this.timers.forEach(clearTimeout); this.stage.removeEventListener('scroll', this.onScroll); }
}

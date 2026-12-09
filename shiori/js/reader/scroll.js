/* Webtoon mode: one long strip you scroll down. With non-stop reading, the next
   chapter is added below while you read, and chapters far behind are taken off
   the top to save memory. Pinch or double-tap to zoom, tap for the menu. */
import { loadInto } from './pages.js';

export class ScrollMode {
  /* o: { key, start, preload, fit, gap, retry, endCard, onPage(i, atEnd, key), onTap, more(), onAutoStop, onDrop(key) } */
  constructor(stage, srcs, o) {
    Object.assign(this, { stage, o, scale: 1, timers: [], segs: [], boxes: [], cur: null, curBox: null, atBottom: false, pendingDrops: [] });
    stage.className = 'rd-stage scroll' + (o.gap ? ' gap' : '') + (o.fit !== 'width' ? ' narrow' : '');
    stage.innerHTML = '';
    this.strip = document.createElement('div'); this.strip.className = 'strip';
    stage.append(this.strip);
    if (o.endCard) { this.end = o.endCard; this.strip.append(this.end); }
    this.io = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) this.load(e.target); }), { root: stage, rootMargin: '150% 0px' });
    this.append(o.key, srcs, { retry: o.retry });
    this.onScroll = () => {
      if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.track(); });
      if (this.autoOn && this.pendingDrops.length) this.flushDrops();
      clearTimeout(this.idleT); this.idleT = setTimeout(() => this.flushDrops(), 450);
    };
    stage.addEventListener('scroll', this.onScroll, { passive: true });
    this.gestures();
    this.goTo(o.start || 0, false);
  }
  /* add a chapter at the bottom; header is shown above its first page */
  append(key, srcs, { retry, header } = {}) {
    const seg = { key, srcs, retry, header: header || null, boxes: [] }, frag = document.createDocumentFragment();
    if (header) frag.append(header);
    srcs.forEach((s, i) => {
      const b = document.createElement('div'); b.className = 'pg'; b._seg = seg; b._i = i;
      const img = document.createElement('img'); img.className = 'page'; img.alt = `Page ${i + 1}`; img.decoding = 'async';
      b.append(img); frag.append(b); seg.boxes.push(b);
    });
    if (this.end && this.end.parentNode === this.strip) this.strip.insertBefore(frag, this.end); else this.strip.append(frag);
    this.segs.push(seg); this.reindex();
    seg.boxes.forEach(b => this.io.observe(b));
    return seg;
  }
  has(key) { return this.segs.some(s => s.key === key); }
  reindex() { this.boxes = this.segs.flatMap(s => s.boxes); this.boxes.forEach((b, k) => { b._k = k; }); }
  /* take a chapter off the top, once scrolling has stopped, without moving what you are looking at */
  drop(key) { if (!this.pendingDrops.includes(key)) this.pendingDrops.push(key); this.idleT || (this.idleT = setTimeout(() => this.flushDrops(), 450)); }
  flushDrops() {
    this.idleT = 0; const keep = [];
    for (const key of this.pendingDrops) {
      const seg = this.segs.find(s => s.key === key); if (!seg) continue;
      const first = seg.header || seg.boxes[0], last = seg.boxes[seg.boxes.length - 1], after = last.nextElementSibling;
      const top = first.offsetTop, h = (after ? after.offsetTop : this.strip.offsetHeight) - top;
      /* only when it is the chapter you are not in, and all of it is well above the screen */
      if (seg === this.cur || top + h > this.stage.scrollTop - 200) { keep.push(key); continue; }
      /* work out where to stand before removing anything: once the strip is shorter, the browser would clamp scrollTop */
      const target = this.stage.scrollTop - h;
      seg.boxes.forEach(b => { this.io.unobserve(b); b.remove(); }); if (seg.header) seg.header.remove();
      this.segs.splice(this.segs.indexOf(seg), 1); this.reindex();
      this.stage.scrollTop = target;
      this.o.onDrop && this.o.onDrop(key);
    }
    this.pendingDrops = keep;
  }
  load(b) {
    const k0 = b._k; if (k0 == null) return;
    for (let k = Math.max(0, k0 - 1); k <= Math.min(this.boxes.length - 1, k0 + this.o.preload); k++) {
      const x = this.boxes[k]; if (x.dataset.l) continue; x.dataset.l = '1';
      const before = x.offsetHeight, seg = x._seg;
      loadInto(x.firstChild, x._i, seg.srcs[x._i], { retry: seg.retry, crop: false, onLoad: () => {
        x.classList.add('ok');
        const now = x.offsetHeight;   // keep what you are looking at still when a page above it finishes loading
        if (x.isConnected && x.offsetTop + before <= this.stage.scrollTop + 2 && now !== before) this.stage.scrollTop += now - before;
      } });
    }
  }
  track() {
    const st = this.stage, B = this.boxes; if (!B.length) return;
    const mid = st.scrollTop + st.clientHeight * 0.35;
    let lo = 0, hi = B.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (B[m].offsetTop <= mid) lo = m; else hi = m - 1; }
    const bottom = st.scrollTop + st.clientHeight >= st.scrollHeight - 40;
    if (bottom) lo = B.length - 1;
    const b = B[lo];
    if (b !== this.curBox || bottom !== this.atBottom) { this.curBox = b; this.atBottom = bottom; this.cur = b._seg; this.o.onPage(b._i, bottom, b._seg.key); }
  }
  /* jump to page i of a chapter (the one you are in, unless key says another) */
  goTo(i, smooth = true, key) {
    const seg = (key != null && this.segs.find(s => s.key === key)) || this.cur || this.segs[0]; if (!seg) return;
    i = Math.max(0, Math.min(seg.boxes.length - 1, i)); const b = seg.boxes[i]; this.load(b);
    const go = () => { if (b.isConnected) this.stage.scrollTo({ top: b.offsetTop, behavior: smooth ? 'smooth' : 'auto' }); };
    go(); if (!smooth && (i > 0 || seg !== this.segs[0])) this.timers.push(setTimeout(go, 400), setTimeout(go, 1200));
    this.curBox = null; this.timers.push(setTimeout(() => this.track(), smooth ? 400 : 50));
  }
  step(dir) { this.stage.scrollBy({ top: dir * this.stage.clientHeight * 0.8, behavior: 'smooth' }); }
  next() { this.step(1); } prev() { this.step(-1); }
  /* auto-scroll: pixels per second. At the bottom it waits while the next chapter is on its way. */
  auto(speed) {
    cancelAnimationFrame(this.ar); this.autoOn = !!speed; if (!speed) return;
    let last = performance.now(), acc = 0;
    const tick = (t) => {
      const dt = Math.min(0.1, (t - last) / 1000); last = t; acc += speed * dt; const px = Math.floor(acc);
      if (px) { this.stage.scrollTop += px; acc -= px; }
      const atEnd = this.stage.scrollTop + this.stage.clientHeight >= this.stage.scrollHeight - 2;
      if (!atEnd || (this.o.more && this.o.more())) this.ar = requestAnimationFrame(tick);
      else { this.autoOn = false; this.o.onAutoStop && this.o.onAutoStop(); }
    };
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
  destroy() { this.io.disconnect(); cancelAnimationFrame(this.ar); cancelAnimationFrame(this.raf); clearTimeout(this.idleT); this.timers.forEach(clearTimeout); this.stage.removeEventListener('scroll', this.onScroll); }
}

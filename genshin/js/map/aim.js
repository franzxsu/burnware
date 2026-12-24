// "Put the small map in the circle": the picture can be moved and pinched under a fixed circle, and the search runs all the while.
import { el, icon } from '../ui.js';

/** o: { video, title, hint, lens (a function, or null), onring(x, y, r), onhold(bool), onclose() }. Gives { say, close, found }. */
export function aim(host, o) {
  const video = o.video, line = el('p', { role: 'status' }), ring = el('div.aimring'), box = el('div.aim', video, ring,
    el('div.aimtop', el('h2', o.title), line), el('div.aimfoot', o.lens && el('button.btn', { onclick: o.lens }, icon('lens'), 'Other lens'), el('button.btn', { onclick: () => close(true) }, 'Cancel')));
  video.classList.add('aimpic'); video.hidden = false; host.append(box);
  let s = 0, x = 0, y = 0, W = 0, H = 0, sent = 0; const touch = new Map(), rect = () => box.getBoundingClientRect(), R = () => ring.offsetWidth / 2;
  const mid = () => { const b = rect(); return [b.width / 2, b.height * 0.5]; };
  const place = () => { video.style.transform = `translate(${x}px, ${y}px) scale(${s})`; };
  const send = (ms = 260) => { clearTimeout(sent); sent = setTimeout(() => { if (!s) return; const [cx, cy] = mid(); o.onhold(false); o.onring((cx - x) / s, (cy - y) / s, R() / s); }, ms); };
  /** The whole picture fits the screen at first, or sits where it was the last time (pose). */
  function fit(pose) {
    W = video.videoWidth; H = video.videoHeight; if (!W) return; video.style.width = `${W}px`; video.style.height = `${H}px`; const b = rect(), [cx, cy] = mid();
    if (pose) { const r = Math.sqrt(Math.abs(pose.S[0] * pose.S[3] - pose.S[1] * pose.S[2])); s = R() / r; x = cx - pose.x * s; y = cy - pose.y * s; } else { s = Math.max(b.width / W, b.height / H); x = (b.width - W * s) / 2; y = (b.height - H * s) / 2; }
    place(); send();
  }
  const zoom = (f, px, py) => { const b = rect(), least = Math.min(b.width / W, b.height / H), n = Math.min(14, Math.max(least, s * f)); x = px - (px - x) * n / s; y = py - (py - y) * n / s; s = n; };
  const down = (e) => { if (e.target.closest('button')) return; box.setPointerCapture(e.pointerId); const b = rect(); touch.set(e.pointerId, [e.clientX - b.left, e.clientY - b.top]); o.onhold(true); clearTimeout(sent); };
  const move = (e) => {
    if (!touch.has(e.pointerId) || !s) return; const b = rect(), p = [e.clientX - b.left, e.clientY - b.top], old = touch.get(e.pointerId);
    if (touch.size === 1) { x += p[0] - old[0]; y += p[1] - old[1]; } else { const q = [...touch].find(([id]) => id !== e.pointerId)[1], d0 = Math.hypot(old[0] - q[0], old[1] - q[1]), d1 = Math.hypot(p[0] - q[0], p[1] - q[1]); x += (p[0] - old[0]) / 2; y += (p[1] - old[1]) / 2; if (d0 > 8) zoom(d1 / d0, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    touch.set(e.pointerId, p); place();
  };
  const up = (e) => { if (!touch.delete(e.pointerId)) return; if (!touch.size) send(); };
  box.addEventListener('pointerdown', down); box.addEventListener('pointermove', move); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  box.addEventListener('wheel', (e) => { e.preventDefault(); if (!s) return; const b = rect(); zoom(Math.exp(-e.deltaY * 0.0016), e.clientX - b.left, e.clientY - b.top); place(); o.onhold(true); send(400); }, { passive: false });
  const keys = (e) => { const d = { ArrowLeft: [6, 0], ArrowRight: [-6, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key]; if (d && s) { x += d[0]; y += d[1]; place(); send(300); e.preventDefault(); } else if ((e.key === '+' || e.key === '-') && s) { zoom(e.key === '+' ? 1.06 : 1 / 1.06, ...mid()); place(); send(300); } else if (e.key === 'Escape') close(true); };
  addEventListener('keydown', keys); const size = () => { if (video.videoWidth && (video.videoWidth !== W || video.videoHeight !== H)) fit(); }; video.addEventListener('resize', size); video.addEventListener('loadedmetadata', size); addEventListener('resize', size);
  function close(byHand) { clearTimeout(sent); removeEventListener('keydown', keys); removeEventListener('resize', size); video.removeEventListener('resize', size); video.removeEventListener('loadedmetadata', size); video.classList.remove('aimpic'); video.removeAttribute('style'); video.hidden = true; o.keep.append(video); box.remove(); o.onhold(false); if (byHand) o.onclose(); }
  return { fit, close, say(text) { if (line.textContent !== text) line.textContent = text; }, get radius() { return s ? R() / s : 0; }, get open() { return box.isConnected; }, found() { ring.classList.add('found'); } };
}

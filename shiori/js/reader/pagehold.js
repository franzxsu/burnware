/* In the reader: hold a page to save or share it; the heart in the bottom bar saves the page you are on. */
import { icon, btn, menu, toast, haptic } from '../lib/dom.js';
import { saved } from '../lib/saved.js';
import { nav } from '../lib/nav.js';
import { chLabel } from '../lib/md.js';
import { bus } from '../lib/store.js';

export function pageTools(R, el) {
  /* which chapter and page an <img> belongs to (webtoon boxes carry it, paged slides use the open chapter) */
  const where = (img) => {
    const box = img.closest('.pg');
    if (box && box._seg) return { seg: R.segs.get(box._seg.key) || R.seg, i: box._i };
    return { seg: R.seg, i: +img.dataset.i || 0 };
  };
  const entry = (seg, i) => ({ mangaId: R.m.id, title: R.m.title, cover: R.m.cover, chId: seg.c.id, label: chLabel(seg.c), page: i, pages: seg.n });
  const imgFor = (seg, i) => [...el.querySelectorAll('img.page')].find(img => { if (!img.naturalWidth) return false; const w = where(img); return w.seg === seg && w.i === i; });
  const idOf = (seg, i) => saved.id(seg.c.id, i);

  async function save(seg, i, img) {
    img = img || imgFor(seg, i);
    if (!img) return toast('Wait for the page to load first');
    try { const ok = await saved.add(entry(seg, i), img); haptic(); toast(ok ? 'Page saved' : 'Already saved', { label: 'See all', run: () => nav.go('/saved') }); }
    catch (e) { toast(e.message || 'Could not save that page'); }
    paint();
  }
  async function unsave(seg, i) { await saved.remove(idOf(seg, i)); toast('Removed from saved pages'); paint(); }
  async function share(seg, i, img) {
    img = img || imgFor(seg, i); if (!img) return toast('Wait for the page to load first');
    try { await saved.share({ ...entry(seg, i), id: idOf(seg, i) }, await saved.grab(img)); } catch (e) { toast(e.message || 'Could not share that page'); }
  }
  function open(img) {
    const { seg, i } = where(img); haptic();
    const on = saved.hasNow(idOf(seg, i));
    menu(`Page ${i + 1} of ${seg.n}`, [
      on ? { icon: 'heart', label: 'Remove from saved pages', run: () => unsave(seg, i) }
        : { icon: 'heart', label: 'Save this page', hint: 'Find it in More → Saved pages', run: () => save(seg, i, img) },
      { icon: 'share', label: 'Share this page', hint: 'Send it, or save it to your photos', run: () => share(seg, i, img) },
    ]);
  }

  /* hold still on a page for a moment */
  let t = null, x0 = 0, y0 = 0, holding = false, held = 0, swallow = 0;
  const cancel = () => { clearTimeout(t); t = null; };
  const fire = (img) => { cancel(); holding = true; held = Date.now(); open(img); };
  el.addEventListener('touchstart', (e) => {
    cancel(); if (e.touches.length !== 1) return;
    const img = e.target.closest && e.target.closest('img.page'); if (!img || !img.naturalWidth) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    t = setTimeout(() => fire(img), 550);
  }, { passive: true });
  el.addEventListener('touchmove', (e) => { if (t && Math.hypot(e.touches[0].clientX - x0, e.touches[0].clientY - y0) > 10) cancel(); }, { passive: true });
  /* lifting the finger after a hold can still send a tap. It must not turn the page, toggle the bars,
     or land on the menu's backdrop (which would close the menu straight away), so the next one is dropped */
  const lift = () => { cancel(); if (holding) { holding = false; swallow = Date.now(); } };
  el.addEventListener('touchend', lift); el.addEventListener('touchcancel', lift);
  const eat = (e) => { if (swallow && Date.now() - swallow < 450) { swallow = 0; e.stopPropagation(); e.preventDefault(); } };
  document.addEventListener('click', eat, true);
  /* Android's long-press and a mouse right-click arrive here */
  el.addEventListener('contextmenu', (e) => {
    const img = e.target.closest && e.target.closest('img.page'); if (!img) return;
    e.preventDefault(); if (Date.now() - held < 900 || !img.naturalWidth) return;
    fire(img); if (!e.sourceCapabilities || !e.sourceCapabilities.firesTouchEvents) holding = false;   // a mouse: no lift to wait for
  });

  const heart = btn('icon-btn.savepg', icon('heart'), () => { const s = R.seg, i = s.page; saved.hasNow(idOf(s, i)) ? unsave(s, i) : save(s, i); }, { 'aria-label': 'Save this page' });
  function paint() {
    if (!R.seg) return;
    const on = saved.hasNow(idOf(R.seg, R.seg.page));
    heart.classList.toggle('on', on); heart.setAttribute('aria-label', on ? 'Page saved. Tap to remove it.' : 'Save this page');
  }
  saved.has('').then(paint);   // loads the list once
  const offSaved = bus.on('saved', paint);
  return { heart, paint, off: () => { offSaved(); document.removeEventListener('click', eat, true); } };
}

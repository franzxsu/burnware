/* Long-press any cover (outside your library) for quick actions: open it, put it on a
   shelf, or say you are not interested so it stops showing up. Right-click works too. */
import { menu, toast, haptic } from '../lib/dom.js';
import { MD } from '../lib/md.js';
import { library, SHELVES, cache } from '../lib/store.js';
import { hide, unhide } from '../lib/hide.js';
import { nav } from '../lib/nav.js';
import { scores, WORDS } from '../lib/scores.js';
import { rateSheet } from './rate.js';

const idOf = (a) => { const m = /^#\/manga\/([^/?#]+)/.exec(a.getAttribute('href') || ''); return m && m[1]; };
const shelfName = (id) => (SHELVES.find(s => s.id === id) || { label: 'your library' }).label;

export function installQuick() {
  let lp = null;
  const target = (e) => { const a = e.target.closest && e.target.closest('a.card, a.lrow, a.hero-slide'); return a && !a.closest('.libbody, .dlbody') && idOf(a) ? a : null; };
  const open = (a) => { haptic(15); quickMenu(idOf(a), a); };
  document.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return; const a = target(e); if (!a) { lp = null; return; }
    lp = { a, x: e.clientX, y: e.clientY, fired: false };
    lp.t = setTimeout(() => { lp.fired = true; open(a); }, 520);
  }, { passive: true });
  const cancel = () => { if (lp) clearTimeout(lp.t); };
  document.addEventListener('pointermove', (e) => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) cancel(); }, { passive: true });
  ['pointerup', 'pointercancel'].forEach(n => document.addEventListener(n, cancel, { passive: true }));
  /* scrolling the page, or the row the cover is in, cancels it (not the hero carousel turning by itself) */
  document.addEventListener('scroll', (e) => { if (lp && (e.target === document || (e.target.contains && e.target.contains(lp.a)))) cancel(); }, { passive: true, capture: true });
  /* the tap that ends a long-press must not open the title */
  document.addEventListener('click', (e) => { if (lp && lp.fired && e.target.closest && e.target.closest('a') === lp.a) { e.preventDefault(); e.stopImmediatePropagation(); } lp = null; }, true);
  /* Android also sends this on a long-press, and computers on right-click: whichever comes first opens the menu */
  document.addEventListener('contextmenu', (e) => {
    const a = target(e); if (!a) return; e.preventDefault();
    if (lp && lp.a === a) { if (lp.fired) return; clearTimeout(lp.t); lp.fired = true; } else lp = { a, fired: true };
    open(a);
  });
}

async function quickMenu(id, a) {
  const title = ((a.querySelector('.card-title, .lrow-text b, h2') || {}).textContent || 'Manga').trim();
  const lib = await library.get(id), sc = await scores.get(id);
  menu(title, [
    { icon: 'book', label: 'Open', run: () => nav.go('/manga/' + id) },
    { icon: 'bookmark', label: lib ? 'In your library: ' + shelfName(lib.shelf) : 'Add to library', hint: lib ? 'Move it to another shelf' : 'Pick a shelf', run: () => shelfPick(id, lib) },
    { icon: 'star', label: sc ? `Your score: ${sc.s} · ${WORDS[sc.s]}` : 'Give it a score', hint: 'From 1 to 10. Shows up in your tier list', run: async () => rateSheet(lib || (await cache.manga(id)) || (await MD.manga(id).catch(() => null)) || { id, title }) },
    { icon: 'eyeOff', label: 'Not interested', hint: 'Stop showing it on Home, in search and in suggestions', hidden: !!lib, run: () => notInterested(id, title) },
  ]);
}
function shelfPick(id, lib) {
  menu(lib ? 'Move to' : 'Add to', SHELVES.map(s => ({ icon: lib && lib.shelf === s.id ? 'check' : 'folder', label: s.label, run: async () => {
    if (lib) { await library.patch(id, { shelf: s.id }); return toast('Moved to ' + s.label); }
    try { const m = (await cache.manga(id)) || await MD.manga(id); await library.add(m, s.id); toast('Added to ' + s.label); }
    catch (e) { toast('Could not add it: ' + e.message); }
  } })));
}
function notInterested(id, title) {
  hide({ id, title });
  document.querySelectorAll(`a.card[href="#/manga/${id}"], a.lrow[href="#/manga/${id}"]`).forEach(x => { if (!x.closest('.libbody, .dlbody')) x.remove(); });
  toast('Hidden. It won’t show up while you browse.', { label: 'Undo', run: () => { unhide(id); toast('It will show up again'); } });
}

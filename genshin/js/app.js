// The frame around the parts: tabs, updates, and what parts tell each other.
import { el, icon, toast, hush, spare } from './ui.js';

const PARTS = [
  { id: 'map', name: 'Map', open: () => import('./map/view.js') },
  { id: 'artifacts', name: 'Artifacts', open: () => import('./artifacts/view.js') },
  { id: 'characters', name: 'Characters', open: () => import('./characters/view.js') },
  { id: 'today', name: 'Today', open: () => import('./today/view.js') },
];
const views = document.getElementById('views'), tabs = document.getElementById('tabs'), open = new Map(), ready = new Map(); let now = null;
const app = {
  /** Opens a part. args go to its show(). */
  async go(id, args) {
    const part = PARTS.find((p) => p.id === id) ?? PARTS[0]; if (now && now !== part.id) { hush(); ready.get(now)?.hide?.(); }
    const first = !now; now = part.id; if (location.hash.slice(1) !== now) history[first || spare() ? 'replaceState' : 'pushState'](null, '', `#${now}`);
    for (const b of tabs.children) if (b.dataset.id === now) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    let box = document.getElementById(`view-${now}`); if (!box) { box = el('section.view', { id: `view-${now}`, 'aria-label': part.name }); views.append(box); }
    for (const v of views.children) if (v !== away) v.hidden = v !== box;
    if (!open.has(now)) open.set(now, part.open().then((m) => m.open(box, app)).catch((e) => { open.delete(part.id); box.replaceChildren(el('div.empty', el('h2', 'This part did not load'), el('p.soft', 'Check the internet and try again.'), el('button.btn', { onclick: () => app.go(part.id) }, 'Try again'))); throw e; }));
    const v = await open.get(part.id); ready.set(part.id, v); if (now === part.id) v.show?.(args); return v;
  },
  /** While the map floats in its own window. */
  away(text, run, tip) { away?.remove(); away = el('div.empty.away', el('h2', text), tip && el('p.soft', tip), el('button.btn', { onclick: run }, 'Bring it back here')); views.append(away); }, home() { away?.remove(); away = null; },
};
let away = null;
if (PARTS.length > 1) { tabs.hidden = false; tabs.append(...PARTS.map((p) => el('button', { 'data-id': p.id, onclick: () => app.go(p.id) }, icon(p.id), p.name))); }
// As a program with its own window (Chrome and Edge on a PC say when that is possible)
let ask = null; const install = el('button.install', { hidden: true, onclick: async () => { install.hidden = true; await ask?.prompt(); ask = null; } }, icon('install'), 'Install'); tabs.append(install);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; install.hidden = false; }); addEventListener('appinstalled', () => { install.hidden = true; });
addEventListener('hashchange', () => app.go(location.hash.slice(1)));
app.go(location.hash.slice(1) || 'map').catch((e) => console.error(e));
window.companion = { app, open };

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.controller?.postMessage('check')).catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'updated') toast('There is a new version.', { text: 'Load it', run: () => location.reload() }, 15000).stay = true; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) navigator.serviceWorker.controller?.postMessage('check'); });
}

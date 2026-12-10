/* Installing (copied from Shiori): Android/Chrome offers a real Install button; on iPhone it is Share → Add to Home Screen. */
import { h, icon, sheet, btn, toast } from './lib/dom.js';

let deferred = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
addEventListener('appinstalled', () => { deferred = null; toast('Installed! Open Hanasou from your home screen.'); });
export const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
export const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export async function installHelp() {
  if (deferred) { deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null; if (r && r.outcome === 'accepted') return; }
  const steps = ios()
    ? [['share', 'Open the Share menu', 'Safari on iOS 26: tap ⋯ (three dots) next to the address bar, then Share. Older iPhones: tap the Share button (a square with an arrow) at the bottom. Chrome on iPhone: Share is at the top right.'], ['plus', 'Choose “Add to Home Screen”', 'Scroll the list down if you do not see it.'], ['check', 'Keep “Open as Web App” on, then tap Add', 'Hanasou gets its own icon and opens without the browser bars, like an app.']]
    : [['dots', 'Open the browser menu', 'The ⋮ at the top right in Chrome.'], ['plus', 'Tap “Install app” or “Add to Home screen”', ''], ['check', 'Confirm', 'Hanasou opens full screen with its own icon.']];
  sheet({ title: 'Install Hanasou', body: h('div.install', h('ol', steps.map(([ic, t, d]) => h('li', { html: icon(ic, 22) }, h('div', h('b', t), d ? h('p', d) : null)))), h('p.mini', 'Installed, it opens full screen from its own icon, works with no signal (on the plane, in the subway), and keeps your progress on this phone.')) });
}
export function maybeNudge() {
  if (standalone()) return;
  let n = 0; try { n = +localStorage.getItem('hanasou.nudged') || 0; } catch (e) { /* private */ }
  if (n >= 3) return;
  try { localStorage.setItem('hanasou.nudged', String(n + 1)); } catch (e) { /* private */ }
  setTimeout(() => toast('Tip: install Hanasou so it works offline', { label: 'How', run: installHelp }), 2500);
}
void btn;

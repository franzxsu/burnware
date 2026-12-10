/* My phrases: every line you saved with ☆ Save, ready for the trip (and for shadowing). */
import { h, icon, btn } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { allTrip } from '../lib/data.js';
import { marks } from '../lib/store.js';
import { topbar, pcard, empty } from './parts.js';

export async function render(ctx) {
  const { root } = ctx;
  root.append(topbar({ title: 'My phrases', back: '/trip' }));
  const st = new Set((await marks.starred()).map(m => m.id));
  const list = (await allTrip()).filter(x => st.has(x.id));
  if (!list.length) { root.append(empty('star', 'Nothing saved yet', 'Open any phrase (tap it) and press ☆ Save. Saved phrases collect here, and you can shadow them all at once.', btn('btn primary', 'Browse situations', () => nav.go('/trip')))); return; }
  root.append(h('div.cta-row', btn('btn primary', icon('repeat', 18) + 'Shadow my phrases', () => nav.go('/shadow/saved'))),
    h('div.plist', list.map(x => pcard(x, { replies: x.kind === 'hear' ? x.a : null, who: x.kind === 'hear' ? 'staff' : 'me' }))));
  ctx.restore();
}

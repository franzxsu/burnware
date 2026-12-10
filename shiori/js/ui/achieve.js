/* Achievements: every badge, what it takes, and how far along you are. */
import { h, icon, fmtNum } from '../lib/dom.js';
import { progressAll } from '../lib/achieve.js';
import { settings } from '../lib/store.js';
import { topbar } from './parts.js';

const TIER = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };
export async function render(ctx) {
  const { root } = ctx;
  const list = await progressAll(), got = list.filter(b => b.got).length;
  const card = (b) => h('div.ach' + (b.got ? '.got' : ''), { dataset: { tier: b.tier } },
    h('div.ach-m', { html: icon(b.icon, 26) }),
    h('div.ach-t', h('b', b.name), h('small', b.desc),
      b.got ? h('span.ach-done', `${TIER[b.tier]} · unlocked`) : h('span.ach-bar', h('i', { style: { width: (b.v / b.goal * 100).toFixed(1) + '%' } }), h('em', `${fmtNum(b.v)} / ${fmtNum(b.goal)}`))));
  root.append(topbar({ title: 'Achievements', back: '/more' }),
    h('div.ach-head', h('b', `${got} of ${list.length}`), h('span', got === list.length ? 'Every one. Impressive.' : 'unlocked')),
    settings.get('incognito') ? h('p.upnote', 'Incognito is on, so reading right now does not count toward these.') : '',
    h('div.achs', [...list.filter(b => b.got), ...list.filter(b => !b.got).sort((a, b) => b.v / b.goal - a.v / a.goal)].map(card)));
  ctx.restore();
}

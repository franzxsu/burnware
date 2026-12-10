/* More: everything that isn't a main tab. (Shaped like Shiori's.) */
import { h, icon, esc } from '../lib/dom.js';
import { activity } from '../lib/activity.js';
import { marks } from '../lib/store.js';
import { installHelp, standalone } from '../install.js';
import { topbar } from './parts.js';

export async function render(ctx) {
  const { root } = ctx;
  const s = await activity.summary(), saved = (await marks.starred()).length;
  const item = (href, ic, label, hint, on) => h(href ? 'a.mrow-item' : 'button.mrow-item', { href, type: href ? null : 'button', on: on ? { click: on } : null, html: `${icon(ic)}<span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span>${icon('chevR', 18, 'chev')}` });
  const bar = topbar({ title: 'More', large: true });
  root.append(bar,
    h('div.hello', h('div.logo', { html: '<span lang="ja" style="font:800 26px var(--jfont)">話</span>' }), h('div', h('h2', 'Hanasou 話そう'), h('p', `${s.streak ? s.streak + '-day streak' : 'Start a streak today'} · ${Math.round(s.tot.ms / 60000)} minutes studied · ${s.tot.speak} lines said`))),
    h('div.mlist',
      item('#/stats', 'chart', 'Stats', 'Streak, minutes, accuracy by area, weak spots'),
      item('#/saved', 'star', 'My phrases', saved ? `${saved} saved` : 'Save lines with ☆ for the trip'),
      item('#/emergency', 'alert', 'Emergency & allergy card', '110 · 119 · show-to-staff cards'),
      item('#/numbers/table', 'hash', 'Counters & dates tables', 'Every sound change, with audio')),
    h('div.mlist',
      item('#/settings', 'gear', 'Settings', 'Furigana, romaji, voice, speed, trip dates'),
      item('#/settings?s=voice', 'volume', 'Japanese voice', 'Pick a voice, download one for offline'),
      standalone() ? null : item(null, 'plus', 'Install on your phone', 'Works offline, full screen', installHelp),
      item('#/settings?s=about', 'refresh', 'About & check for updates', 'Credits, version')));
  ctx.restore();
  return () => bar._off && bar._off();
}

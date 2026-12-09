/* More: everything that isn't a main tab. */
import { h, icon, esc, fmtNum } from '../lib/dom.js';
import { wrappedYear } from './wrapped.js';
import { stats } from '../lib/stats.js';
import { library, db, settings } from '../lib/store.js';
import { randomManga } from './home.js';
import { installHelp, standalone } from '../install.js';
import { topbar } from './parts.js';

export async function render(ctx) {
  const { root } = ctx;
  const s = await stats.summary(), lib = await library.list(), dls = await db.count('downloads');
  const item = (href, ic, label, hint, on) => h(href ? 'a.mrow-item' : 'button.mrow-item', { href, type: href ? null : 'button', on: on ? { click: on } : null, html: `${icon(ic)}<span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span>${icon('chevR', 18, 'chev')}` });
  const al = settings.get('alUser');
  root.append(topbar({ title: 'More', large: true }),
    h('div.hello', h('div.logo', { html: icon('bookmark', 28) }), h('div', h('h2', 'Shiori'), h('p', `${fmtNum(lib.length)} in your library · ${fmtNum(s.tot.chapters)} chapters read · ${s.streak ? s.streak + '-day reading streak' : 'start a reading streak today'}`))),
    h('div.mlist',
      item('#/history', 'clock', 'History', 'Pick up where you left off'),
      item('#/downloads', 'download', 'Downloads', dls ? `${dls} chapters on this phone` : 'Read without signal'),
      item('#/wrapped', 'sparkle', `Your ${wrappedYear()} Wrapped`, 'Your year in Shiori, ready to share'),
      item('#/stats', 'chart', 'Reading stats', `${fmtNum(s.tot.pages)} pages · ${Math.round(s.tot.ms / 3.6e6 * 10) / 10} hours`),
      item(null, 'dice', 'Random manga', 'Feeling lucky', randomManga)),
    h('div.mlist',
      item('#/settings', 'gear', 'Settings', 'Look, reader, languages, backup'),
      item('#/settings?s=tracking', 'sync', 'AniList', al ? `Signed in as ${al.name}` : 'Sync your progress (optional)'),
      standalone() ? null : item(null, 'plus', 'Install on your phone', 'Full screen, with its own icon', installHelp),
      item('#/settings?s=about', 'info', 'About', 'Credits and privacy')));
  ctx.restore();
}

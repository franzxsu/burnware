/* Upcoming (a tab in Updates): when your ongoing titles will probably get their next chapter.
   It is a guess from their recent releases, and says so. */
import { h, icon, timeAgo } from '../lib/dom.js';
import { forLibrary, everyText } from '../lib/cadence.js';
import { row, empty } from './parts.js';

const DAY = 864e5;
const dayFmt = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const when = (e) => e.hiatus ? `No chapter since ${new Date(e.last).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
  : e.due ? 'Due any day' : Math.round((e.next - Date.now()) / DAY) <= 1 ? 'Expected tomorrow' : 'Expected around ' + dayFmt(e.next);

export function upcoming(body) {
  let alive = true;
  const items = [];
  const note = h('p.upnote', 'Guessed from how often each title got chapters lately. Groups do not keep schedules, so take it as a hint.');
  const wait = h('div.fl-wait', { html: icon('refresh', 18) }, h('span', 'Looking at your library…'));
  body.replaceChildren(note, wait);
  function paint(done) {
    const now = Date.now(), groups = [['Any day now', []], ['This week', []], ['Later', []], ['Maybe on a break', []]];
    for (const it of items.slice().sort((a, b) => a.est.next - b.est.next)) {
      const e = it.est; groups[e.hiatus ? 3 : e.due ? 0 : e.next - now < 7 * DAY ? 1 : 2][1].push(it);
    }
    const secs = groups.filter(([, l]) => l.length).map(([t, l]) => h('section.sec', h('div.sec-head', h('h2', t)),
      h('div.rows', l.map(({ m, est }) => row({ m, href: '#/manga/' + m.id, title: m.title, line1: when(est), line2: `New chapters ${everyText(est)} · last ${timeAgo(est.last)}` })))));
    if (done && !items.length) return body.replaceChildren(empty('calendar', 'Nothing to guess yet', 'This needs ongoing titles in your library that have had at least four releases in your languages. Add some, then look again.'));
    body.replaceChildren(note, ...secs, done ? '' : wait);
  }
  let t = null;
  forLibrary((it) => { items.push(it); clearTimeout(t); t = setTimeout(() => alive && paint(false), 120); }, () => alive)
    .catch(() => {}).finally(() => { clearTimeout(t); if (alive) paint(true); });
  return () => { alive = false; clearTimeout(t); };
}

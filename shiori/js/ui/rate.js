/* Scoring titles 1 to 10: one title (a sheet of ten buttons), or your library one after another. */
import { h, btn, sheet, toast, haptic } from '../lib/dom.js';
import { scores, WORDS } from '../lib/scores.js';
import { library } from '../lib/store.js';
import { cover } from '../lib/img.js';

function grid(cur, pick) {
  return h('div.rate-grid', [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(n => h('button.rate-b' + (n === cur ? '.on' : ''), { type: 'button', 'aria-pressed': String(n === cur), on: { click: () => { haptic(); pick(n); } } }, h('b', String(n)), h('small', WORDS[n]))));
}
/* m: { id, title, cover } */
export async function rateSheet(m, onDone) {
  const cur = (await scores.get(m.id) || {}).s || 0;
  const body = h('div.rate',
    grid(cur, async (n) => { await scores.set(m, n); s.close(); toast(`${n} · ${WORDS[n]}`); onDone && onDone(n); }),
    cur ? btn('btn ghost wide', 'Clear my score', async () => { await scores.set(m, 0); s.close(); toast('Score cleared'); onDone && onDone(0); }) : null);
  const s = sheet({ title: cur ? `Your score: ${cur} · ${WORDS[cur]}` : 'Your score', body });
  return s;
}
/* every title in your library without a score, one at a time */
export async function rateMany() {
  const all = await scores.all();
  const todo = (await library.list()).filter(e => !all[e.id]).sort((a, b) => a.title.localeCompare(b.title));
  if (!todo.length) { toast('Everything in your library has a score'); return; }
  let i = 0, done = 0;
  const body = h('div.ratemany');
  const s = sheet({ title: 'Rate your library', body, onClose: () => { if (done) toast(`${done} scored`); } });
  const next = () => {
    if (i >= todo.length) { s.close(); return; }
    const m = todo[i];
    body.replaceChildren(
      h('div.rm-head', cover(m, 256), h('div', h('b', m.title), h('small', `${i + 1} of ${todo.length} · tap a score, or skip`))),
      grid(0, async (n) => { await scores.set(m, n); done++; i++; next(); }),
      h('div.row-btns', btn('btn ghost', 'Skip', () => { i++; next(); }), btn('btn ghost', 'Stop here', () => s.close())));
  };
  next();
}

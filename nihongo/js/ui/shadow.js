/* Shadowing: the app plays line after line, hands-free.
   Repeat after me: each line, then a pause long enough for you to say it.
   Shadow: each line twice; the second time you speak along with it, a split second behind.
   #/shadow/<situation | all | saved>?only=say|hear&rp=<role-play number> */
import { h, icon, btn, segmented, frag } from '../lib/dom.js';
import { trip, allTrip, shuffle } from '../lib/data.js';
import { marks, settings } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { tts, awake } from '../lib/speech.js';
import { topbar, jtext, mixed, say } from './parts.js';

export async function render(ctx) {
  const { root, params, query } = ctx;
  const key = params[0] || 'all';
  let title = 'Shadowing', list = [];
  if (key === 'all') { list = shuffle(await allTrip()).slice(0, 40); title = 'Shadow: mixed trip lines'; }
  else if (key === 'saved') { const st = new Set((await marks.starred()).map(m => m.id)); list = (await allTrip()).filter(x => st.has(x.id)); title = 'Shadow: my phrases'; }
  else {
    const s = await trip.get(key); title = 'Shadow: ' + s.title;
    if (query.rp != null && s.rp[+query.rp]) {
      const rp = s.rp[+query.rp]; title = 'Shadow: ' + rp.title;
      for (const st of rp.steps) { if (st.who === 'S' || st.who === 'A') list.push({ ...st, who: 'staff' }); const a = st.a.find(x => x.ok); if (a) list.push({ ...a, who: 'me' }); }
    } else list = [...(query.only === 'hear' ? [] : s.say), ...(query.only === 'say' ? [] : s.hear.map(x => ({ ...x, who: 'staff' })))];
  }
  const bar = topbar({ title, back: key === 'all' || key === 'saved' ? '/speak' : `/sit/${key}`, sub: `${list.length} lines` });
  root.append(bar);
  if (!list.length) { root.append(h('div.empty', h('h3', 'Nothing to play yet'), h('p', key === 'saved' ? 'Save phrases with the ☆ Save button on any line, then shadow them here.' : 'No lines here.'))); return; }

  let mode = 'repeat', speed = 'normal', show = 'both', i = 0, playing = false, run = 0, said = 0;
  const phase = h('div.phase'), now = h('div.now'), prog = h('div.bar', h('i'));
  const playB = h('button.big', { type: 'button', 'aria-label': 'Play', html: icon('play', 30) });
  playB.addEventListener('click', () => (playing ? stop() : play()));
  const ctrls = h('div.ctrls', btn('icon-btn', icon('skipB'), () => jump(-1), { 'aria-label': 'Previous' }), playB, btn('icon-btn', icon('skipF'), () => jump(1), { 'aria-label': 'Next' }));
  const opts = h('div.opts',
    segmented([{ value: 'repeat', label: 'Repeat after me' }, { value: 'shadow', label: 'Shadow (speak along)' }], mode, v => { mode = v; }),
    segmented([{ value: 'normal', label: 'Normal speed' }, { value: 'slow', label: 'Slow' }], speed, v => { speed = v; }),
    segmented([{ value: 'both', label: 'Japanese + English' }, { value: 'jp', label: 'Japanese only' }, { value: 'none', label: 'No text' }], show, v => { show = v; paint(); }));
  root.append(h('div.player', prog, phase, now, ctrls, opts, h('p.mini', { style: { textAlign: 'center' } }, 'Keep the screen on. In “Shadow”, each line plays twice: listen, then speak along the second time.')));
  paint();

  function paint() {
    const x = list[i];
    prog.firstChild.style.width = Math.round(i / list.length * 100) + '%';
    now.replaceChildren(frag(
      show === 'none' ? h('div.en', { style: { fontSize: '40px' } }, '🎧') : jtext(x.j),
      show === 'none' ? null : h('div.ro', x.r || ''),
      show === 'both' ? h('div.en', x.e) : null,
      x.who === 'staff' ? h('small.mini', 'Staff line') : null));
  }
  const wait = (ms, my) => new Promise(r => setTimeout(r, ms)).then(() => my === run);
  async function play() {
    playing = true; playB.innerHTML = icon('pause', 30); const my = ++run; awake.on();
    while (playing && my === run && i < list.length) {
      const x = list[i], slow = speed === 'slow'; paint();
      phase.className = 'phase'; phase.textContent = 'Listen';
      await say(x, { slow, who: x.who === 'staff' ? 'staff' : 'me' }); if (my !== run) return;
      const len = tts.estimate(x.t || x.j.replace(/\{([^|]+)\|[^}]+\}/g, '$1'), slow);
      if (mode === 'repeat') {
        phase.className = 'phase you'; phase.textContent = 'Your turn: say it';
        if (!(await wait(len * 1.15 + 900, my))) return;
      } else {
        if (!(await wait(500, my))) return;
        phase.className = 'phase you'; phase.textContent = 'Speak along now';
        await say(x, { slow, who: x.who === 'staff' ? 'staff' : 'me' }); if (my !== run) return;
        if (!(await wait(700, my))) return;
      }
      activity.add('speak', 1); marks.patch(x.id, m => { m.shadowed = (m.shadowed || 0) + 1; }, 'trip');
      i++; if (++said === 8) activity.done('shadow');
    }
    if (i >= list.length) { i = 0; paint(); phase.className = 'phase'; phase.textContent = 'Done. Play again?'; prog.firstChild.style.width = '100%'; }
    stop();
  }
  function stop() { playing = false; run++; tts.stop(); playB.innerHTML = icon('play', 30); awake.off(); }
  function jump(d) { const was = playing; stop(); i = Math.max(0, Math.min(list.length - 1, i + d)); paint(); phase.textContent = ''; if (was) play(); }
  return () => { stop(); };
}
void settings; void mixed;

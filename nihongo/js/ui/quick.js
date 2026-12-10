/* Quick response (即時応答): someone says one line, you pick the reply that fits, fast.
   The JLPT N3 listening test has a whole part like this, and it's what real conversation feels like.
   Exam style: the three replies are only spoken (1, 2, 3), like the test. Text style: you can read them.
   #/quick */
import { h, icon, btn, haptic, segmented, frag } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { load, shuffle } from '../lib/data.js';
import { marks, log, kv } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { tts } from '../lib/speech.js';
import { topbar, jtext, mixed, say, playBtn, badges } from './parts.js';

export async function render(ctx) {
  const { root } = ctx;
  const all = await load('speak/quick.json');
  let style = (await kv.get('quickStyle', 'exam')) || 'exam';
  const bar = topbar({ title: 'Quick response', back: '/speak', sub: 'Hear it, answer it, no time to translate' });
  const head = h('div.qhead'), card = h('div.qcard'), opts = h('div.qopts'), after = h('div.cta-row');
  const styleSeg = segmented([{ value: 'exam', label: 'Exam style (listen)' }, { value: 'text', label: 'Show the replies' }], style, (v) => { style = v; kv.set('quickStyle', v); paint(); });
  root.append(bar, h('div.pad-x', { style: { marginBottom: '8px' } }, styleSeg), head, card, opts, after);
  /* weakest first: items you got wrong come back sooner */
  const m = new Map((await marks.all()).map(x => [x.id, x]));
  const weight = (x) => { const r = m.get(x.id); return r ? (r.bad - r.ok) + Math.random() : 0.5 + Math.random(); };
  let queue = [], i = 0, right = 0, answered = false, run = 0;
  const pickRound = () => { queue = all.slice().sort((a, b) => weight(b) - weight(a)).slice(0, 10); queue = shuffle(queue); i = 0; right = 0; };
  pickRound(); paint();

  function paint() {
    run++; tts.stop(); answered = false;
    const x = queue[i]; if (!x) return finish();
    const order = shuffle(x.a);
    head.replaceChildren(h('span', `${i + 1} / ${queue.length}`), h('span', `${right} right`));
    const showLine = btn('btn ghost sm', icon('eye', 16) + 'Show what they said', () => showLine.replaceWith(frag(jtext(x.j, 'l'), h('div.en', x.e))));
    card.replaceChildren(frag(h('div.prompt', 'Someone says to you:'), h('div.row-btns', playBtn(x, { who: 'staff' }), playBtn(x, { who: 'staff', slow: true })), showLine, x.tags && x.tags.includes('casual') ? h('small.mini', 'Casual (friends, family)') : null));
    opts.className = 'qopts';
    opts.replaceChildren(...order.map((a, k) => {
      const b = h('button.ans', { type: 'button', dataset: { id: a.id } }, h('b', { style: { minWidth: '22px' } }, String(k + 1)), style === 'text' ? jtext(a.j) : h('span.mini', 'Reply ' + (k + 1)), playBtn(a, { sm: true }));
      b.addEventListener('click', () => choose(a, b, order));
      return b;
    }));
    after.replaceChildren(btn('btn ghost', icon('refresh', 18) + 'Play all again', () => playAll(x, order)));
    playAll(x, order);
  }
  async function playAll(x, order) {
    const my = ++run;
    await new Promise(r => setTimeout(r, 250)); if (my !== run) return;
    await say(x, { who: 'staff' }); if (my !== run || style !== 'exam') return;
    for (let k = 0; k < order.length; k++) {
      await new Promise(r => setTimeout(r, 450)); if (my !== run || answered) return;
      await tts.speak(['いち', 'に', 'さん', 'よん'][k] + '。'); if (my !== run || answered) return;
      await say(order[k]); if (my !== run || answered) return;
    }
  }
  function choose(a, b, order) {
    if (answered) return; answered = true; run++; tts.stop(); haptic();
    const x = queue[i];
    if (a.ok) right++;
    [...opts.children].forEach((el, k) => {
      const o = order[k];
      el.replaceChildren(h('b', { style: { minWidth: '22px' } }, o.ok ? '✓' : '✗'), h('div', { style: { flex: 1 } }, jtext(o.j), h('div.en', o.e), !o.ok && o.n ? mixed(o.n) : null), playBtn(o, { sm: true }));
      el.classList.add(o.ok ? 'ok' : (o === a ? 'bad' : 'dim'));
    });
    card.replaceChildren(frag(h('div.prompt', a.ok ? '✓ Natural reply!' : 'Not that one.'), jtext(x.j, 'l peek'), h('div.ro', x.r), h('div.en', x.e, badges(x.tags)), x.n ? mixed(x.n) : null));
    log.add({ item: x.id, kind: 'quick', tag: 'quick', ok: a.ok }); marks.patch(x.id, mm => { a.ok ? mm.ok++ : mm.bad++; }, 'quick');
    activity.add('items', 1); activity.add(a.ok ? 'ok' : 'bad', 1);
    const good = x.a.find(o => o.ok); say(good);
    after.replaceChildren(btn('btn primary', i + 1 < queue.length ? 'Next' : 'Finish', () => { i++; paint(); }));
  }
  function finish() {
    const pct = Math.round(right / queue.length * 100);
    head.replaceChildren(); opts.replaceChildren();
    card.replaceChildren(h('div.score', pct + '%'), h('div.prompt', `${right} of ${queue.length} answered naturally`), h('p.mini', 'The ones you missed come back first next round.'));
    after.replaceChildren(btn('btn primary', 'Another round', () => { pickRound(); paint(); }), btn('btn ghost', 'Back to Speak', () => nav.back('/speak')));
    activity.done('quick');
  }
  return () => { run++; tts.stop(); bar._off && bar._off(); };
}

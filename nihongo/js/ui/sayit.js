/* Say it in Japanese: you see the English, you say the Japanese out loud, then check.
   The hardest and most useful drill: it's exactly what happens at a counter in Japan.
   #/sayit   #/sayit/<situation> */
import { h, icon, btn, haptic, esc, frag } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { trip, allTrip, shuffle } from '../lib/data.js';
import { marks, log } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { tts, sr, best, PASS } from '../lib/speech.js';
import { plain } from '../lib/ruby.js';
import { topbar, jtext, mixed, playBtn, say, recorder, srError, badges } from './parts.js';

export async function render(ctx) {
  const { root, params } = ctx;
  const sit = params[0] ? await trip.get(params[0]).catch(() => null) : null;
  const pool = sit ? sit.say.map(x => ({ ...x, sit: sit.id })) : (await allTrip()).filter(x => x.kind === 'say');
  const m = new Map((await marks.all()).map(x => [x.id, x]));
  const due = (x) => { const r = m.get(x.id); return (r ? r.bad * 2 - r.ok : 1) + Math.random() * 2; };
  let list = pool.slice().sort((a, b) => due(b) - due(a)).slice(0, 10), i = 0, got = 0;
  const bar = topbar({ title: 'Say it in Japanese', back: sit ? `/sit/${sit.id}` : '/speak', sub: sit ? sit.title : 'Mixed trip phrases' });
  const head = h('div.qhead'), card = h('div.qcard'), tools = h('div'), after = h('div.cta-row');
  root.append(bar, head, card, tools, after);
  paint();
  function paint() {
    tts.stop();
    const x = list[i];
    head.replaceChildren(h('span', `${i + 1} / ${list.length}`), h('span', `${got} got`));
    card.replaceChildren(frag(h('div.prompt', 'How do you say this in Japanese?'), h('div', { style: { fontSize: '21px', fontWeight: '700' } }, x.e), badges(x.tags), h('small.mini', 'Say it out loud before you look.')));
    const heard = h('div.heard');
    const mic = h('button.mic', { type: 'button', 'aria-label': 'Say it', html: icon('mic', 30) });
    mic.addEventListener('click', async () => {
      mic.classList.add('on'); heard.innerHTML = '<span class="mini">Listening…</span>';
      try {
        const r = await sr.listen({ onInterim: (t) => { heard.innerHTML = `<span class="jp">${esc(t)}</span>`; } });
        mic.classList.remove('on');
        if (!r.text) { heard.innerHTML = '<span class="mini">Didn’t catch that. Try again.</span>'; return; }
        const s = best(r.alts, [{ plain: plain(x.j), k: x.k, kw: x.kw }]).s;
        heard.innerHTML = `${s >= PASS ? '✓ ' : ''}You said: <span class="jp">${esc(r.text)}</span>`;
        activity.add('speak', 1); show(s >= PASS);
      } catch (e) { mic.classList.remove('on'); heard.innerHTML = `<span class="mini">${esc(srError(e))}</span>`; }
    });
    tools.replaceChildren(h('div.turn-tools', sr.ok() ? mic : null, btn('btn primary', icon('eye', 18) + 'Show me', () => show(null))), heard);
    after.replaceChildren();
  }
  function show(auto) {
    haptic();
    const x = list[i];
    card.replaceChildren(frag(h('div.en', x.e), jtext(x.j, 'xl peek'), h('div.ro', x.r), x.n ? mixed(x.n) : null, h('div.row-btns', playBtn(x), playBtn(x, { slow: true }))));
    say(x);
    tools.replaceChildren(recorder(x));
    const grade = (ok) => {
      if (ok) got++;
      log.add({ item: x.id, kind: 'say', tag: x.sit || 'trip', ok }); marks.patch(x.id, mm => { ok ? mm.ok++ : mm.bad++; }, 'trip'); activity.add('items', 1);
      if (i + 1 < list.length) { i++; paint(); } else finish();
    };
    after.replaceChildren(h('p.hint', { style: { width: '100%' } }, auto === true ? 'The phone understood you. Did you also get every word?' : 'Did you say it (more or less) like this?'), btn('btn ghost', 'Not yet', () => grade(false)), btn('btn primary', 'Got it', () => grade(true)));
  }
  function finish() {
    activity.done('sayit');
    tools.replaceChildren();
    card.replaceChildren(h('div.score', `${got}/${list.length}`), h('div.prompt', 'The ones you missed come back first next time.'));
    after.replaceChildren(btn('btn primary', 'Another 10', () => { list = shuffle(pool).slice(0, 10); i = 0; got = 0; paint(); }), btn('btn ghost', 'Back', () => nav.back(sit ? `/sit/${sit.id}` : '/speak')));
  }
  return () => { tts.stop(); sr.abort(); bar._off && bar._off(); };
}

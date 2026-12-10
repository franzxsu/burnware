/* One situation: what you say, what staff say to you (and how to answer), role-plays, words and tips.
   #/sit/<id>?t=say|hear|rp|words|tips      #/sit/<id>/listen  is the "what did they just say?" drill */
import { h, icon, btn, segmented, haptic, toast, frag } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { trip, shuffle, allTrip } from '../lib/data.js';
import { marks, log } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { tts } from '../lib/speech.js';
import { topbar, pcard, wordList, mixed, jtext, playBtn, say, action, badges } from './parts.js';
import { rubyHTML, plain } from '../lib/ruby.js';

export async function render(ctx) {
  const { root, params, query } = ctx;
  const s = await trip.get(params[0]);
  if (params[1] === 'listen') return listen(ctx, s);
  const bar = topbar({ title: s.title, back: '/trip', sub: plain(s.jp), actions: [action('repeat', 'Shadow this situation', () => nav.go(`/shadow/${s.id}`))] });
  const body = h('div');
  const tabs = [['say', 'You say'], ['hear', 'They say'], ['rp', 'Role-play'], ['words', 'Words'], ['tips', 'Tips']];
  let cur = tabs.some(t => t[0] === query.t) ? query.t : 'say';
  const seg = segmented(tabs.map(([value, label]) => ({ value, label })), cur, (v) => { cur = v; nav.go(`/sit/${s.id}?t=${v}`, { replace: true }); });
  root.append(bar, h('p.intro.jpn', { html: rubyHTML(s.blurb || '') }), h('div.stabs', h('div.pad-x', seg)), body);
  paint();
  function paint() {
    body.replaceChildren();
    if (cur === 'say') {
      body.append(h('p.hint', 'Tap a line to see every reading, its note, and to record yourself. Polite form unless marked.'), h('div.plist', s.say.map(x => pcard(x))));
      body.append(h('div.cta-row', btn('btn primary', icon('swap', 18) + 'Say it in Japanese', () => nav.go(`/sayit/${s.id}`)), btn('btn ghost', icon('repeat', 18) + 'Shadow these', () => nav.go(`/shadow/${s.id}?only=say`))));
    } else if (cur === 'hear') {
      body.append(h('p.hint', 'What staff say to you, and how to answer. Tap a line for the good replies (✓) and the classic mistakes (✗).'),
        h('div.cta-row', btn('btn primary', icon('ear', 18) + 'Listening drill', () => nav.go(`/sit/${s.id}/listen`)), btn('btn ghost', icon('repeat', 18) + 'Shadow these', () => nav.go(`/shadow/${s.id}?only=hear`))),
        h('div.plist', s.hear.map(x => pcard(x, { replies: x.a.length ? x.a : null, who: 'staff' }))));
    } else if (cur === 'rp') {
      body.append(h('p.hint', 'The app plays the staff. Answer out loud (the phone listens where it can) or pick an answer. Slow speed and hidden text are in the role-play itself.'),
        h('div.modes', s.rp.map((r, i) => h('a.mode', { href: `#/rp/${s.id}/${i}`, html: `${icon('chat')}<span>${r.title}<small>${r.steps.length} turns · ${r.steps.filter(x => x.who === 'S').length} things staff say</small></span>${icon('chevR', 18)}` }))));
    } else if (cur === 'words') {
      body.append(h('p.hint', 'Key words for this situation.'), wordList(s.words));
    } else {
      body.append(h('ul.tiplist', s.tips.map(t => h('li', { html: icon('bulb', 18) }, h('div.jpn', { html: rubyHTML(t) })))));
    }
  }
  ctx.restore();
}

/* ---- "What did they just say?": hear a staff line (text hidden), pick what it means, then pick your answer ---- */
async function listen(ctx, s) {
  const { root } = ctx;
  const others = (await allTrip()).filter(x => x.kind === 'hear' && x.sit !== s.id);
  const queue = shuffle(s.hear).slice(0, 10);
  let i = 0, right = 0, step = 'meaning';
  const bar = topbar({ title: 'Listening drill', back: `/sit/${s.id}?t=hear`, sub: s.title });
  const head = h('div.qhead'), card = h('div.qcard'), opts = h('div.qopts'), after = h('div.cta-row');
  root.append(bar, head, card, opts, after);
  next();
  function next() {
    after.replaceChildren(); opts.replaceChildren(); step = 'meaning';
    if (i >= queue.length) return finish();
    const x = queue[i];
    head.replaceChildren(h('span', `${i + 1} / ${queue.length}`), h('span', `${right} right`));
    const showBtn = btn('btn ghost sm', icon('eye', 16) + 'Show the Japanese', () => { showBtn.replaceWith(jtext(x.j, 'l')); });
    card.replaceChildren(h('div.prompt', 'Staff say to you:'), h('div.row-btns', playBtn(x, { who: 'staff' }), playBtn(x, { who: 'staff', slow: true })), showBtn);
    setTimeout(() => say(x, { who: 'staff' }), 250);
    const pool = shuffle([...s.hear.filter(y => y.id !== x.id), ...others]).filter((y, k, a) => y.e !== x.e && a.findIndex(z => z.e === y.e) === k).slice(0, 3);
    for (const o of shuffle([x, ...pool])) {
      const b = btn('qopt', '', () => pick(o === x, b), {}); b.textContent = o.e; opts.append(b);
    }
    function pick(ok, b) {
      if (step !== 'meaning') return; step = 'reply'; haptic();
      opts.querySelectorAll('.qopt').forEach(q => { q.disabled = true; if (q.textContent === x.e) q.classList.add('ok'); });
      if (!ok) b.classList.add('bad');
      log.add({ item: x.id, kind: 'hear', tag: s.id, ok }); marks.patch(x.id, m => { ok ? m.ok++ : m.bad++; }, 'trip'); activity.add(ok ? 'ok' : 'bad', 1); activity.add('items', 1);
      const noReply = !x.a.length;
      card.replaceChildren(frag(h('div.prompt', (ok ? '✓ Right.' : 'It means: “' + x.e + '”.') + (noReply ? ' (An announcement: nothing to answer.)' : ' Now: how do you answer?')), jtext(x.j, 'l peek'), h('div.ro', x.r), x.n ? mixed(x.n) : null));
      if (noReply) { if (ok) right += 0.5; step = 'done'; opts.replaceChildren(); after.replaceChildren(btn('btn primary', i + 1 < queue.length ? 'Next' : 'Finish', () => { i++; next(); })); return; }
      opts.replaceChildren(...shuffle(x.a).map(a => { const ab = h('button.ans', { type: 'button', dataset: { id: a.id } }, jtext(a.j), playBtn(a, { sm: true })); ab.addEventListener('click', () => answer(a, ab)); return ab; }));
      if (ok) right += 0.5;
    }
    function answer(a, ab) {
      if (step !== 'reply') return; step = 'done'; haptic();
      opts.querySelectorAll('.ans').forEach(q => q.classList.add('dim'));
      ab.classList.remove('dim'); ab.classList.add(a.ok ? 'ok' : 'bad');
      if (a.ok) { right += 0.5; say(a); }
      const why = h('div.why' + (a.ok ? '.good' : ''), a.ok ? (a.e + (a.n ? '' : '')) : 'Not this one: ' + (a.n || a.e));
      if (a.ok && a.n) why.append(mixed(a.n));
      const good = x.a.filter(y => y.ok);
      if (!a.ok) why.append(h('div', { style: { marginTop: '6px' } }, 'Say instead: ', ...good.map(g => jtext(g.j, 'm'))));
      opts.append(why);
      after.replaceChildren(btn('btn primary', i + 1 < queue.length ? 'Next' : 'Finish', () => { i++; next(); }));
    }
  }
  function finish() {
    const pct = Math.round(right / queue.length * 100);
    head.replaceChildren(); opts.replaceChildren();
    card.replaceChildren(h('div.score', pct + '%'), h('div.prompt', `${Math.round(right * 2) / 2} of ${queue.length} understood and answered right`));
    after.replaceChildren(btn('btn primary', 'Again', () => { i = 0; right = 0; queue.splice(0, queue.length, ...shuffle(s.hear).slice(0, 10)); next(); }), btn('btn ghost', 'Back to the phrases', () => nav.back(`/sit/${s.id}?t=hear`)));
    if (pct >= 80) marks.patch(s.id + '.listen', m => { m.ok++; }, 'drill');
    activity.done('listen');
  }
  return () => tts.stop();
}
void toast; void badges;

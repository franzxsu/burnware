/* Grammar questions: practice a point, do your reviews, or quiz yourself.
   #/gq/learn/<point>   practice one point; afterwards it joins your reviews
   #/gq/review          reviews that are due (scheduled with FSRS)
   #/gq/group/<group>   10 questions from one group
   #/gq/mix             10 questions from the points you've started */
import { h, icon, btn, haptic, sheet, frag } from '../lib/dom.js';
import { nav, parse } from '../lib/nav.js';
import { grammar, cardId, pidOf, questions, practiceSet, reviewQuestion, orderWindow } from '../lib/grammar.js';
import { shuffle } from '../lib/data.js';
import { srs, isDue, untilText } from '../lib/srs.js';
import { AGAIN, HARD, GOOD } from '../lib/fsrs.js';
import { rubyHTML, plain } from '../lib/ruby.js';
import { marks, log, settings } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { tts } from '../lib/speech.js';
import { topbar, empty, say, playBtn, badges } from './parts.js';
import { pointBody, markedHTML, patternText } from './gparts.js';
import { nextNew } from './grammar.js';

export async function render(ctx) {
  const { root, params } = ctx;
  const mode = params[0] || 'mix', arg = params[1];
  const all = await grammar.all();
  const full = async (pid) => { const lite = all.find(x => x.id === pid); return lite ? (await grammar.group(lite.gid)).points.find(x => x.id === pid) : null; };
  let title = 'Grammar quiz', back = '/g', queue = [];
  if (mode === 'learn') {
    const p = await full(arg);
    if (!p) { root.append(topbar({ title, back }), empty('book', 'Not found')); return; }
    title = 'Practice ' + patternText(p); back = '/gp/' + p.id;
    queue = practiceSet(p, all).map(q => ({ q }));
  } else if (mode === 'review') {
    title = 'Grammar review'; back = '/review';
    for (const c of await srs.due('grammar')) { const p = await full(pidOf(c.id)); if (p) queue.push({ p, card: c }); }
  } else if (mode === 'group') {
    const g = await grammar.group(arg).catch(() => null);
    if (!g) { root.append(topbar({ title, back }), empty('book', 'Not found')); return; }
    title = g.title; back = '/g/' + g.id;
    queue = shuffle(g.points).slice(0, 10).map(p => ({ q: shuffle(questions(p, all))[0] }));
  } else {
    const started = (await srs.deck('grammar')).map(c => pidOf(c.id));
    const pids = shuffle(started.length >= 4 ? started : all.map(p => p.id)).slice(0, 10);
    for (const pid of pids) { const p = await full(pid); if (p) queue.push({ q: shuffle(questions(p, all))[0] }); }
    title = 'Mixed grammar quiz';
  }
  queue = queue.filter(it => it.q || it.p);
  const bar = topbar({ title, back });
  const head = h('div.qhead'), card = h('div.qcard'), opts = h('div.qopts'), after = h('div.gafter');
  root.append(bar, head, card, opts, after);
  if (!queue.length) {
    const next = (await srs.deck('grammar')).sort((a, b) => a.due - b.due)[0];
    card.replaceChildren(frag(h('div.score', '✓'), h('div.prompt', mode === 'review' ? 'No grammar reviews due right now.' : 'Nothing to quiz yet.'), next ? h('p.mini', 'Next review ' + untilText(next.due) + '.') : null));
    after.replaceChildren(h('div.cta-row', btn('btn primary', 'Learn a new point', async () => { const n = await nextNew(); nav.go(n ? '/gp/' + n.id : '/g'); }), btn('btn ghost', 'Back', () => nav.back(back))));
    return () => bar._off && bar._off();
  }
  let i = 0, right = 0, done = false;
  const missed = new Map(), repeats = {};
  paint();

  function paint() {
    tts.stop(); done = false;
    const it = queue[i];
    if (!it) return finish();
    const q = it.q || reviewQuestion(it.p, all, it.card ? it.card.reps : 0);
    it.q = q;
    head.replaceChildren(h('span', `${i + 1} / ${queue.length}`), h('span', `${right} right`));
    after.replaceChildren();
    if (q.type === 'fill') fill(q); else if (q.type === 'order') order(q); else meaning(q);
  }
  /* pick what fits the gap */
  function fill(q) {
    const x = q.x, gap = h('span.gap', '？'), en = h('div.en.hide', x.e);
    const line = h('div.jp.gline', { lang: 'ja' });
    line.innerHTML = rubyHTML(x.pre); line.append(gap); line.insertAdjacentHTML('beforeend', rubyHTML(x.post));
    card.replaceChildren(h('div.prompt', 'Pick what fits the gap'), line, en, h('div.row-btns', btn('btn ghost sm', icon('eye', 16) + 'English', () => en.classList.remove('hide'))));
    const choices = shuffle([x.ans, ...x.opts]);
    opts.className = 'qopts';
    opts.replaceChildren(...choices.map(o => { const b = h('button.ans', { type: 'button' }, h('span.jp', { lang: 'ja', html: rubyHTML(o) })); b.addEventListener('click', () => pick(o, b)); return b; }));
    function pick(o, b) {
      if (done) return;
      const ok = o === x.ans;
      [...opts.children].forEach((el, k) => el.classList.add(choices[k] === x.ans ? 'ok' : (el === b ? 'bad' : 'dim')));
      gap.className = 'gapfill'; gap.innerHTML = '<mark class="g">' + rubyHTML(x.ans) + '</mark>';
      en.classList.remove('hide'); line.classList.add('peek');
      answered(q, ok, x);
    }
  }
  /* put the pieces in order */
  function order(q) {
    const x = q.x, w = orderWindow(x), target = w.pieces.map(plain).join('');
    let pool = shuffle(w.pieces.map((m, k) => ({ m, k })));
    for (let t = 0; t < 6 && pool.map(p => p.k).join() === w.pieces.map((_, k) => k).join(); t++) pool = shuffle(pool);
    const slots = w.pieces.map(() => null), en = h('div.en.hide', x.e);
    const line = h('div.jp.gline.order', { lang: 'ja' }), poolEl = h('div.gpool');
    card.replaceChildren(h('div.prompt', 'Put the pieces in order'), line, en, h('div.row-btns', btn('btn ghost sm', icon('eye', 16) + 'English', () => en.classList.remove('hide'))));
    opts.className = ''; opts.replaceChildren(poolEl);
    draw();
    function draw() {
      line.replaceChildren();
      w.before.forEach(m => line.insertAdjacentHTML('beforeend', rubyHTML(m)));
      slots.forEach((s, k) => {
        const el = h('button.slot' + (s ? '.full' : ''), { type: 'button', html: s ? rubyHTML(s.m) : '＿' });
        el.addEventListener('click', () => { if (done || !s) return; slots[k] = null; pool.push(s); draw(); });
        line.append(el);
      });
      w.after.forEach(m => line.insertAdjacentHTML('beforeend', rubyHTML(m)));
      poolEl.replaceChildren(...pool.map(p => { const b = h('button.piece', { type: 'button', lang: 'ja', html: rubyHTML(p.m) }); b.addEventListener('click', () => place(p)); return b; }));
    }
    function place(p) {
      if (done) return;
      const k = slots.indexOf(null); if (k < 0) return;
      slots[k] = p; pool = pool.filter(z => z !== p); haptic(); draw();
      if (slots.every(Boolean)) {
        const ok = slots.map(s => plain(s.m)).join('') === target;
        line.classList.add(ok ? 'right' : 'wrong', 'peek');
        en.classList.remove('hide');
        if (!ok) card.append(h('div.gfix', h('small', 'The right order:'), h('div.jp', { lang: 'ja', html: markedHTML(x) })));
        answered(q, ok, x);
      }
    }
  }
  /* pattern ↔ meaning */
  function meaning(q) {
    const p = q.point, choices = shuffle([p, ...q.pool]);
    card.replaceChildren(h('div.prompt', q.flip ? 'Which one means this?' : 'What does this mean?'), q.flip ? h('div.gbigmean', p.m) : h('div.jp.gpat', { lang: 'ja', html: rubyHTML(p.p) }));
    opts.className = 'qopts';
    opts.replaceChildren(...choices.map(o => { const b = h('button.ans', { type: 'button' }, q.flip ? h('span.jp', { lang: 'ja', html: rubyHTML(o.p) }) : h('span', o.m)); b.addEventListener('click', () => pick(o, b)); return b; }));
    function pick(o, b) {
      if (done) return;
      [...opts.children].forEach((el, k) => el.classList.add(choices[k] === p ? 'ok' : (el === b ? 'bad' : 'dim')));
      answered(q, o === p, p.ex[0]);
    }
  }
  async function answered(q, ok, x) {
    done = true; haptic();
    const p = q.point, it = queue[i];
    if (ok) right++; else missed.set(p.id, p);
    log.add({ item: x ? x.id : p.id, kind: 'grammar', tag: p.id, ok }).catch(() => {});
    marks.patch(p.id, m => { ok ? m.ok++ : m.bad++; }, 'grammar').catch(() => {});
    activity.add('items', 1); activity.add(ok ? 'ok' : 'bad', 1);
    if (mode === 'review') {
      activity.add('reviews', 1);
      const c = await srs.rate(cardId(p.id), ok ? GOOD : AGAIN);
      if (c && isDue(c) && (repeats[p.id] = (repeats[p.id] || 0) + 1) <= 2) queue.push({ p, card: c });
    }
    if (x && settings.get('autoPlay')) say(x);
    after.replaceChildren(
      h('div.gwhy' + (ok ? '.ok' : '.bad'), h('b', ok ? '✓ Right' : '✗ Not quite'), h('div', h('span.jp', { lang: 'ja', html: rubyHTML(p.p) }), ' — ' + p.m),
        x && q.type === 'meaning' ? h('div.gwhy-ex', h('div.jp', { lang: 'ja', html: markedHTML(x) }), h('div.en', x.e, badges(x.tags))) : null,
        h('div.row-btns', x ? playBtn(x, { sm: true }) : null, btn('btn ghost sm', icon('book', 16) + 'Read the point', () => sheet({ title: patternText(p), body: frag(...pointBody(p)), tall: true, cls: 'gsheet' })))),
      h('div.cta-row', btn('btn primary', i + 1 < queue.length ? 'Next' : 'Finish', () => { i++; paint(); scrollTo(0, 0); })));
  }
  async function finish() {
    tts.stop();
    const total = queue.length, pct = Math.round(right / total * 100);
    head.replaceChildren(); opts.replaceChildren(); after.replaceChildren(); card.replaceChildren(h('div.prompt', '…'));
    const lines = [h('div.score', pct + '%'), h('div.prompt', `${right} of ${total} right`)];
    if (mode === 'learn') {
      const id = cardId(arg), had = await srs.get(id);
      if (!had) {
        await srs.add(id, 'grammar');
        const c = await srs.rate(id, pct >= 80 ? GOOD : pct >= 50 ? HARD : AGAIN);
        lines.push(h('p.mini', `Added to your reviews. It comes back ${untilText(c.due)}, then less and less often as it sticks.`));
        activity.add('learned', 1);
        const t = await activity.today();
        if ((t.learned || 0) >= (+settings.get('newGrammar') || 2)) activity.done('grammar');
      } else lines.push(h('p.mini', 'Extra practice doesn’t change your review schedule.'));
    } else if (mode === 'review') activity.done('review');
    else activity.done('gquiz');
    if (missed.size) lines.push(h('div.gmissed', h('small', 'Worth another look:'), ...[...missed.values()].map(p => h('a', { href: '#/gp/' + p.id, lang: 'ja', html: rubyHTML(p.p) }))));
    card.replaceChildren(...lines);
    const nxt = mode === 'learn' || mode === 'review' ? await nextNew() : null;
    after.replaceChildren(h('div.cta-row',
      mode === 'learn' && nxt ? btn('btn primary', 'Next new point', () => nav.go('/gp/' + nxt.id)) : null,
      mode === 'review' ? btn('btn primary', 'Done', () => nav.go('/review')) : null,
      mode === 'group' || mode === 'mix' ? btn('btn primary', 'Another round', () => nav.go(parse().path, { replace: true })) : null,
      btn('btn ghost', 'Back', () => nav.back(back))));
  }
  return () => { tts.stop(); bar._off && bar._off(); };
}

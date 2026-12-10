/* Signs and screen words you'll see in Japan: browse by place, then a quick quiz.
   #/signs   #/signs/quiz?c=<category> */
import { h, icon, btn, haptic, sheet, frag } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { load, shuffle } from '../lib/data.js';
import { marks, log } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { topbar, jtext, mixed, playBtn, say, section } from './parts.js';
import { rubyHTML } from '../lib/ruby.js';

export async function render(ctx) {
  const { root, params, query } = ctx;
  const cats = await load('signs.json');
  if (params[0] === 'quiz') return quiz(ctx, cats, query.c);
  root.append(topbar({ title: 'Signs & kanji', back: '/trip', sub: `${cats.reduce((n, c) => n + c.items.length, 0)} signs and screen words` }),
    h('div.cta-row', btn('btn primary', icon('quiz', 18) + 'Quiz me on all', () => nav.go('/signs/quiz'))),
    h('p.hint', 'Tap a sign for its reading, sound and where you’ll see it.'));
  for (const c of cats) {
    const grid = h('div.signs', c.items.map(x => {
      const card = h('button.signc', { type: 'button' }, h('span.face', { lang: 'ja' }, x.f), h('span.rd', { lang: 'ja' }, x.k), h('span.en', x.e));
      card.addEventListener('click', () => open(x));
      return card;
    }));
    root.append(section(c.cat, null, h('div', grid, h('div.cta-row', btn('btn ghost sm', icon('quiz', 16) + 'Quiz: ' + c.cat, () => nav.go('/signs/quiz?c=' + encodeURIComponent(c.cat)))))));
  }
  root.append(h('p.foot', 'Readings checked against UniDic. Signs can also be written in kana only, e.g. きっぷうりば.'));
  function open(x) {
    sheet({ title: x.f, body: h('div', jtext(x.j, 'xl peek'), h('div.ro', x.r || ''), h('div.en', { style: { fontSize: '16px', margin: '4px 0 8px' } }, x.e), x.n ? mixed(x.n) : null, h('div.row-btns', playBtn(x), playBtn(x, { slow: true }))) });
    say(x); marks.patch(x.id, m => { m.seen++; }, 'sign');
  }
  ctx.restore();
}

async function quiz(ctx, cats, only) {
  const { root } = ctx;
  const all = cats.flatMap(c => c.items.map(x => ({ ...x, cat: c.cat })));
  const pool = only ? all.filter(x => x.cat === only) : all;
  const qs = shuffle(pool).slice(0, 15);
  let i = 0, right = 0;
  const head = h('div.qhead'), card = h('div.qcard'), opts = h('div.qopts'), after = h('div.cta-row');
  root.append(topbar({ title: 'Sign quiz', back: '/signs', sub: only || 'All signs' }), head, card, opts, after);
  next();
  function next() {
    after.replaceChildren(); opts.replaceChildren();
    if (i >= qs.length) return done();
    const x = qs[i];
    head.replaceChildren(h('span', `${i + 1} / ${qs.length}`), h('span', `${right} right`));
    card.replaceChildren(h('div.prompt', 'What does this sign mean?'), h('div.sign', { lang: 'ja' }, x.f));
    const wrong = shuffle(all.filter(y => y.e !== x.e && y.cat === x.cat)).concat(shuffle(all.filter(y => y.e !== x.e))).filter((y, k, a) => a.findIndex(z => z.e === y.e) === k).slice(0, 3);
    for (const o of shuffle([x, ...wrong])) { const b = btn('qopt', '', () => pick(o, b)); b.textContent = o.e; opts.append(b); }
    function pick(o, b) {
      if (opts.dataset.done) return; opts.dataset.done = '1'; haptic();
      const ok = o === x; if (ok) right++;
      opts.querySelectorAll('.qopt').forEach(q => { q.disabled = true; if (q.textContent === x.e) q.classList.add('ok'); });
      if (!ok) b.classList.add('bad');
      log.add({ item: x.id, kind: 'sign', tag: x.cat, ok }); marks.patch(x.id, m => { ok ? m.ok++ : m.bad++; }, 'sign'); activity.add('items', 1); activity.add(ok ? 'ok' : 'bad', 1);
      card.replaceChildren(frag(h('div.sign', { lang: 'ja' }, x.f), jtext(x.j, 'l peek'), h('div.en', x.e), x.n ? mixed(x.n) : null));
      say(x);
      after.replaceChildren(btn('btn primary', i + 1 < qs.length ? 'Next' : 'Finish', () => { delete opts.dataset.done; i++; next(); }));
    }
  }
  function done() {
    head.replaceChildren(); activity.done('signs');
    card.replaceChildren(h('div.score', Math.round(right / qs.length * 100) + '%'), h('div.prompt', `${right} of ${qs.length} signs right`));
    after.replaceChildren(btn('btn primary', 'Another round', () => nav.go('/signs/quiz' + (only ? '?c=' + encodeURIComponent(only) : ''), { replace: true })), btn('btn ghost', 'All signs', () => nav.back('/signs')));
  }
  void rubyHTML;
}

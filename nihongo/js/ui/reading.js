/* Reading: everyday Japanese to read (LINE chats, notices, emails, memos, short essays, flyers), with the
   reading and meaning of any word you tap, then questions like the JLPT N3 reading section.
   #/r          the passages, by kind
   #/r/<id>     one passage and its questions */
import { h, icon, btn, toast, sheet, haptic } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { shuffle } from '../lib/data.js';
import { rubyHTML, plain } from '../lib/ruby.js';
import { marks, log } from '../lib/store.js';
import { activity } from '../lib/activity.js';
import { srs } from '../lib/srs.js';
import { wordCard } from '../lib/vocab.js';
import { grammar } from '../lib/grammar.js';
import { tts } from '../lib/speech.js';
import { reading, KINDS, typeLabel, markId } from '../lib/reading.js';
import { topbar, section, empty, playBtn, say } from './parts.js';

export async function render(ctx) {
  const { root, params } = ctx;
  return params[0] ? one(params[0]) : list();

  async function list() {
    const [idx, done] = await Promise.all([reading.index(), reading.results()]);
    const all = idx.passages;
    const bar = topbar({ title: 'Reading', back: '/n3', sub: `${done.size} of ${all.length} read` });
    root.append(bar, h('p.hint.rd-intro', 'Everyday Japanese: chats, notices, work emails and short essays. Tap any word for its reading and meaning, then answer the questions at the end.'));
    for (const k of KINDS) {
      const ps = all.filter(p => k.types.includes(p.type));
      if (ps.length) root.append(section(k.title, null, h('div.glist', ps.map(p => row(p, done.get(p.id)))), k.ic));
    }
    root.append(h('p.foot', 'Written for Hanasou. Meanings come from JMdict (EDRDG, CC BY-SA 4.0) and words are cut with UniDic, so once in a while a meaning may not fit the sentence. The questions follow the JLPT N3 reading section.'));
    ctx.restore();
    return () => bar._off && bar._off();
  }

  function row(p, m) {
    return h('a.grow.rd-row', { href: '#/r/' + p.id },
      h('span.rd-dot' + (m ? '.done' : ''), { html: m ? icon('check', 14) : '' }),
      h('div', h('div.jp', { lang: 'ja', html: rubyHTML(p.title) }), h('small', `${p.en} · ${typeLabel(p.type)} · ${p.level}`)),
      m ? h('span.rd-score', `${m.best ?? 0}/${m.n ?? p.nq}`) : h('span', { html: icon('chevR', 16) }));
  }

  async function one(id) {
    const [p, idx] = await Promise.all([reading.get(id).catch(() => null), reading.index()]);
    if (!p) { root.append(topbar({ title: 'Reading', back: '/r' }), empty('note', 'Not found')); return; }
    const bar = topbar({ title: p.en, back: '/r', sub: `${typeLabel(p.type)} · ${p.level}` });
    const text = h('div.rd-text.rd-t-' + p.type, { lang: 'ja' }, ...body(p));
    let bare = false, playing = false;
    const furi = btn('chip', icon('eyeOff', 16) + 'Hide readings', () => {
      bare = !bare; text.classList.toggle('rd-bare', bare);
      furi.innerHTML = icon(bare ? 'eye' : 'eyeOff', 16) + (bare ? 'Show readings' : 'Hide readings');
    });
    const listen = btn('chip', icon('volume', 16) + 'Listen', () => playAll());
    root.append(bar, h('div.rd-head', h('div.jp.rd-title', { lang: 'ja', html: rubyHTML(p.title) }), h('p.rd-about', p.about), h('div.rd-tools', listen, furi)), text,
      h('p.hint.rd-tip', 'Tap a word to see its reading and meaning.'));
    text.addEventListener('click', (e) => { const w = e.target.closest('.rw'); if (w) word(p, +w.dataset.b, +w.dataset.w, w); });

    /* the questions, one after another on the page */
    const qbox = h('div.rd-qs'), end = h('div');
    root.append(section('Questions', null, h('div', qbox, end), 'quiz'));
    let res;
    function ask() {
      res = { ok: 0, bad: 0, n: 0 };
      qbox.replaceChildren(...p.q.map((q, qi) => question(q, qi)));
      end.replaceChildren();
    }
    function question(q, qi) {
      const opts = shuffle(q.a.map((a, i) => ({ a, right: i === 0 })));
      const answers = h('div.answers'), after = h('div');
      let done = false;
      opts.forEach((o) => {
        const b = btn('ans', `<span class="jp" lang="ja">${rubyHTML(o.a)}</span>`, () => {
          if (done) return;
          done = true; haptic();
          [...answers.children].forEach((x, i) => x.classList.add(opts[i].right ? 'ok' : x === b ? 'bad' : 'dim'));
          after.append(h('div.gwhy' + (o.right ? '.ok' : '.bad'), h('b', o.right ? '✓ Right' : '✗ Not quite'), h('div', q.why)));
          res.n++; o.right ? res.ok++ : res.bad++;
          log.add({ item: `read:${p.id}:${qi}`, kind: 'reading', tag: p.type, ok: o.right }).catch(() => {});
          activity.add('items'); activity.add(o.right ? 'ok' : 'bad');
          if (res.n === p.q.length) finish();
        });
        answers.append(b);
      });
      return h('div.rd-q', h('div.rd-qq', h('b.rd-qn', `${qi + 1}`), h('span.jp', { lang: 'ja', html: rubyHTML(q.q) })), answers, after);
    }
    async function finish() {
      await marks.patch(markId(p.id), m => { m.seen++; m.ok += res.ok; m.bad += res.bad; m.n = p.q.length; m.best = Math.max(m.best || 0, res.ok); }, 'reading');
      activity.done('reading');
      const done = await reading.results();
      const list = idx.passages, at = list.findIndex(x => x.id === p.id);
      const next = list.slice(at + 1).concat(list.slice(0, at)).find(x => !done.has(x.id)) || list[(at + 1) % list.length];
      const all = res.ok === p.q.length;
      end.replaceChildren(h('div.n3card.rd-done',
        h('b', `${res.ok} of ${p.q.length} right`),
        h('small', all ? 'Nice. Next time, try it with the readings hidden.' : 'Read the explanations, then read the passage once more.'),
        h('div.cta-row',
          btn('btn ghost', icon('repeat', 18) + 'Try again', () => { ask(); text.scrollIntoView({ behavior: 'smooth', block: 'start' }); }),
          next && next.id !== p.id ? btn('btn primary', 'Next: ' + plain(next.title), () => nav.go('/r/' + next.id)) : null)));
    }
    ask();

    /* read it aloud, line by line; in a chat the other people get the second voice */
    async function playAll() {
      if (playing) { playing = false; tts.stop(); listen.classList.remove('on'); return; }
      if (!tts.ok()) { toast('This browser has no voices. Settings → Voice explains how to add one.'); return; }
      playing = true; listen.classList.add('on'); activity.touch();
      for (const b of p.body) {
        if (!playing) break;
        await say({ j: b.w.map(w => typeof w === 'string' ? w : w[0]).join('') }, { who: p.type === 'line' && b.s !== 0 ? 'staff' : 'me' });
      }
      playing = false; listen.classList.remove('on');
    }
    ctx.restore();
    return () => { playing = false; tts.stop(); bar._off && bar._off(); };
  }
}

/* the passage: chat bubbles for LINE, a page for everything else */
function lineHTML(b, bi) {
  return b.w.map((w, wi) => typeof w === 'string' ? rubyHTML(w)
    : `<span class="rw" role="button" data-b="${bi}" data-w="${wi}">${rubyHTML(w[0])}</span>`).join('');
}
function body(p) {
  if (p.type === 'line') {
    let prev = -1;
    return p.body.map((b, bi) => {
      const me = b.s === 0, first = b.s !== prev;
      prev = b.s;
      return h('div.rd-msg' + (me ? '.me' : ''), first && !me ? h('small.rd-name', p.who[b.s].n) : null, h('div.jp.rd-bubble', { html: lineHTML(b, bi) }));
    });
  }
  const top = { notice: 'head', sign: 'head', ad: 'head', email: 'subject' }[p.type];
  return p.body.map((b, bi) => h('div.jp.rd-l' + (b.p ? '.para' : '') + (bi === 0 && top ? '.' + top : ''), { html: lineHTML(b, bi) }));
}

/* the sheet for a tapped word: dictionary form, reading, meaning, the grammar it uses, its N3 word card */
async function word(p, bi, wi, el) {
  haptic();
  const w = p.body[bi].w[wi], g = p.gl[w[1]], note = w[2] || {};
  document.querySelectorAll('.rw.on').forEach(x => x.classList.remove('on'));
  el.classList.add('on');
  const kids = [];
  if (g.d) {
    kids.push(h('div.rd-sw', h('div.jp', { lang: 'ja', html: rubyHTML(g.d) }), playBtn({ j: g.d }, { sm: true })));
    kids.push(h('div.rd-sk', h('span', { lang: 'ja' }, g.k), g.p ? h('small', g.p) : null));
    if (plain(w[0]) !== plain(g.d)) kids.push(h('p.rd-form', 'In the text: ', h('span.jp', { lang: 'ja', html: rubyHTML(w[0]) })));
    kids.push(h('p.rd-se', g.e));
    if (note.f === 'potential') kids.push(h('p.rd-note', 'Here it’s the potential form: “can …”.'));
  }
  const gp = note.g || g.g;
  if (gp) {
    const f = await grammar.find(gp).catch(() => null);
    if (f) kids.push(h('a.rd-gp', { href: '#/gp/' + gp }, h('small', 'Grammar in this word'), h('div.jp', { lang: 'ja', html: rubyHTML(f.point.p) }), h('span', f.point.m), h('b', { html: 'Open the lesson' + icon('chevR', 16) })));
  }
  if (g.v) {
    const box = h('div.rd-vn');
    const paint = async () => {
      const c = await srs.get(wordCard(g.v));
      box.replaceChildren(h('small', 'On the N3 word list'), h('div.cta-row',
        btn('btn ghost', icon('book', 18) + 'Word card', () => nav.go('/v/' + g.v)),
        c ? h('span.rd-in', { html: icon('check', 16) + 'In your reviews' })
          : btn('btn primary', icon('plus', 18) + 'Add to reviews', async () => { await srs.add(wordCard(g.v), 'vocab'); toast('Added. It shows up in Review.'); paint(); })));
    };
    await paint();
    kids.push(box);
  }
  sheet({ title: plain(w[0]), body: h('div.rd-sheet', kids), onClose: () => el.classList.remove('on') });
}

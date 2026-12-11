/* N3 vocabulary: progress, learn new words, review, and the whole list (searchable).
   #/v          the deck
   #/v/<id>     one word */
import { h, icon, btn, toast, ask } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { vocab, wordCard } from '../lib/vocab.js';
import { srs, level, untilText } from '../lib/srs.js';
import { rubyHTML, plain, hira } from '../lib/ruby.js';
import { settings } from '../lib/store.js';
import { topbar, section, empty } from './parts.js';
import { levelDot } from './gparts.js';
import { wordFront, wordBack } from './kparts.js';

export async function render(ctx) {
  const { root, params } = ctx;
  return params[0] ? one(params[0]) : list();

  async function list() {
    const [words, cards, due] = await Promise.all([vocab.words(), srs.deck('vocab'), srs.due('vocab')]);
    const by = new Map(cards.map(c => [c.id, c]));
    const per = +settings.get('newWords') || 10;
    const bar = topbar({ title: 'Vocabulary', back: '/n3', sub: `N3 · ${words.length} words · ${cards.length} started` });
    root.append(bar, h('div.n3card',
      h('div.n3top', h('div', h('b', `${cards.length} of ${words.length}`), h('small', 'Most useful words first')), h('div.gbar.big', h('i', { style: { width: Math.round(cards.length / words.length * 100) + '%' } }))),
      h('div.cta-row', cards.length < words.length ? btn('btn primary', icon('plus', 18) + `Learn ${per} new`, () => nav.go('/cards/vocab/learn')) : null,
        due.length ? btn('btn ghost', icon('cards', 18) + `Review ${due.length}`, () => nav.go('/cards/vocab/review')) : null)));
    const q = h('input.field', { type: 'search', placeholder: 'Search: kanji, kana or English', autocomplete: 'off', on: { input: () => paint() } });
    const out = h('div.glist'), more = h('div.cta-row');
    root.append(section('All words', null, h('div', h('div.vsearch', q), out, more), 'book'));
    let shown = 60;
    function paint() {
      const s = q.value.trim().toLowerCase(), k = hira(s);
      const hits = s ? words.filter(w => plain(w.w).includes(s) || w.k.includes(k) || w.e.toLowerCase().includes(s)) : words;
      out.replaceChildren(...hits.slice(0, shown).map(w => {
        const lv = level(by.get(wordCard(w.id)));
        return h('a.grow', { href: '#/v/' + w.id }, levelDot(lv.key), h('div', h('div.jp', { lang: 'ja', html: rubyHTML(w.w) }), h('small', w.e)), h('span', { html: icon('chevR', 16) }));
      }));
      more.replaceChildren(...(hits.length > shown ? [btn('btn ghost', `Show more (${hits.length - shown})`, () => { shown += 120; paint(); })] : []));
      if (!hits.length) out.append(h('p.hint', { style: { padding: '12px 16px' } }, 'No words match.'));
    }
    paint();
    root.append(h('p.foot', 'Word list: Jonathan Waller’s unofficial JLPT N3 list (tanos.co.uk, CC BY). There is no official list. Order: the most common words first (wordfreq). Readings and parts of speech checked against JMdict (EDRDG, CC BY-SA 4.0).'));
    ctx.restore();
    return () => bar._off && bar._off();
  }

  async function one(id) {
    const w = await vocab.word(id);
    if (!w) { root.append(topbar({ title: 'Vocabulary', back: '/v' }), empty('book', 'Not found')); return; }
    const exs = (await vocab.examples())[id] || [];
    const bar = topbar({ title: plain(w.w), back: '/v', sub: w.e });
    const status = h('div.gstatus');
    root.append(bar, h('div.fcard.flat', ...wordFront(w), h('div.fsep'), ...wordBack(w, exs)), status);
    async function paint() {
      const c = await srs.get(wordCard(id)), lv = level(c);
      status.replaceChildren(h('div.gstate', levelDot(lv.key), h('span', c ? `${lv.label} · next review ${untilText(c.due)}` : 'Not in your reviews yet')),
        h('div.cta-row', c ? btn('btn ghost', icon('x', 18) + 'Remove from reviews', async () => { if (await ask('Remove this word?', 'Its review history goes too.', 'Remove', true)) { await srs.remove(wordCard(id)); paint(); } })
          : btn('btn primary', icon('plus', 18) + 'Add to my reviews', async () => { await srs.add(wordCard(id), 'vocab'); toast('Added. It shows up in Review.'); paint(); })));
    }
    await paint();
    ctx.restore();
    return () => bar._off && bar._off();
  }
}

/* N3: grammar (with the spoken forms people really use), then vocabulary and kanji, reading, listening
   and a mock test as they land. */
import { h, icon, btn } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { grammar, cardId } from '../lib/grammar.js';
import { vocab, kanji, wordCard, kanjiCard } from '../lib/vocab.js';
import { plain } from '../lib/ruby.js';
import { srs } from '../lib/srs.js';
import { rubyHTML } from '../lib/ruby.js';
import { settings } from '../lib/store.js';
import { topbar, section } from './parts.js';
import { reading, typeLabel } from '../lib/reading.js';

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'N3', large: true, sub: 'Grammar · vocab · kanji · reading · listening' });
  const [idx, cards, due, words, kjs, vC, kC, vDue, kDue, ridx, rdone] = await Promise.all([grammar.index(), srs.deck('grammar'), srs.due('grammar'), vocab.words(), kanji.all(),
    srs.deck('vocab'), srs.deck('kanji'), srs.due('vocab'), srs.due('kanji'), reading.index().catch(() => ({ passages: [] })), reading.results()]);
  const have = new Set(cards.map(c => c.id)), pts = idx.groups.flatMap(g => g.points), nxt = pts.find(p => !have.has(cardId(p.id)));
  const spoken = idx.groups.find(g => g.id === 'spoken');
  const exam = settings.get('examDate'), days = exam ? Math.round((Date.parse(exam) - Date.parse(new Date().toISOString().slice(0, 10))) / 864e5) : null;
  root.append(bar);
  root.append(h('div.n3card',
    h('div.n3top', h('div', h('b', 'Grammar'), h('small', `${have.size} of ${pts.length} points started`)), h('div.gbar.big', h('i', { style: { width: Math.round(have.size / pts.length * 100) + '%' } }))),
    nxt ? h('a.gnext.inline', { href: '#/gp/' + nxt.id }, h('small', 'Next new point'), h('div.jp', { lang: 'ja', html: rubyHTML(nxt.p) }), h('span', nxt.m), h('b', { html: 'Learn it' + icon('chevR', 16) })) : null,
    h('div.cta-row', due.length ? btn('btn primary', icon('cards', 18) + `Review ${due.length}`, () => nav.go('/gq/review')) : null, btn('btn ghost', icon('book', 18) + 'All grammar', () => nav.go('/g')))));
  /* vocabulary and kanji: same layout as grammar */
  const vHas = new Set(vC.map(c => c.id)), kHas = new Set(kC.map(c => c.id)), n3k = kjs.filter(k => k.lv === 'N3');
  const nextW = words.filter(w => !vHas.has(wordCard(w.id))).slice(0, 4), nextK = n3k.filter(k => !kHas.has(kanjiCard(k.c))).slice(0, 6);
  const deckCard = (title, have, total, sub, nextLine, learnHref, dueN, reviewHref, allHref, allLabel) => h('div.n3card',
    h('div.n3top', h('div', h('b', title), h('small', `${have} of ${total} ${sub}`)), h('div.gbar.big', h('i', { style: { width: Math.round(have / Math.max(1, total) * 100) + '%' } }))),
    nextLine ? h('a.gnext.inline', { href: learnHref }, h('small', 'Next up'), h('div.jp', { lang: 'ja' }, nextLine), h('span', ''), h('b', { html: 'Learn' + icon('chevR', 16) })) : null,
    h('div.cta-row', dueN ? btn('btn primary', icon('cards', 18) + `Review ${dueN}`, () => nav.go(reviewHref)) : null, btn('btn ghost', icon('book', 18) + allLabel, () => nav.go(allHref))));
  root.append(deckCard('Vocabulary', vHas.size, words.length, 'words started', nextW.map(w => plain(w.w)).join('・'), '#/cards/vocab/learn', vDue.length, '/cards/vocab/review', '/v', 'All words'));
  root.append(deckCard('Kanji', n3k.filter(k => kHas.has(kanjiCard(k.c))).length, n3k.length, 'N3 kanji started', nextK.map(k => k.c).join(' '), '#/cards/kanji/learn', kDue.length, '/cards/kanji/review', '/k', 'All kanji'));
  /* reading: the next passage you haven't read */
  const rp = ridx.passages, nextR = rp.find(x => !rdone.has(x.id));
  if (rp.length) root.append(h('div.n3card',
    h('div.n3top', h('div', h('b', 'Reading'), h('small', `${rdone.size} of ${rp.length} read · tap any word for its meaning`)), h('div.gbar.big', h('i', { style: { width: Math.round(rdone.size / rp.length * 100) + '%' } }))),
    nextR ? h('a.gnext.inline', { href: '#/r/' + nextR.id }, h('small', `Next: ${typeLabel(nextR.type)}`), h('div.jp', { lang: 'ja', html: rubyHTML(nextR.title) }), h('span', nextR.en), h('b', { html: 'Read' + icon('chevR', 16) })) : null,
    h('div.cta-row', btn('btn ghost', icon('note', 18) + 'All reading', () => nav.go('/r')))));
  if (spoken) root.append(section('Real spoken Japanese', '#/g/spoken', h('a.mode', { href: '#/g/spoken', html: `${icon('chat')}<span>How people actually talk<small>${spoken.points.length} short forms: てる・ちゃう・とく・なきゃ・じゃん・っけ…</small></span>${icon('chevR', 18)}` }), 'chat'));
  const item = (ic, t, d) => h('div.mode', { html: `${icon(ic)}<span>${t}<small>${d}</small></span><span class="pill">Coming next</span>` });
  root.append(section('Coming next', null, h('div.modes',
    item('ear', 'Listening', 'Everyday conversations with N3-style questions'),
    item('timer', 'Mock test', 'Laid out like the JLPT N3 sections, with a timer and your weak areas')), 'flag'));
  if (days != null && days >= 0) root.append(h('p.hint', { style: { padding: '0 18px' } }, `${days} days to your N3 exam.`));
  root.append(h('p.foot', 'There are no official JLPT word, kanji or grammar lists: the JLPT stopped publishing them in 2010. Hanasou follows the common N3 prep books and Jonathan Waller’s widely used unofficial lists.'));
  ctx.restore();
  return () => bar._off && bar._off();
}

/* Kanji: the N3 kanji to learn (and the N4 and N5 ones to look up), with stroke order.
   #/k            grid by level
   #/k/<kanji>    one kanji */
import { h, icon, btn, toast, ask, segmented } from '../lib/dom.js';
import { nav } from '../lib/nav.js';
import { kanji, kanjiCard } from '../lib/vocab.js';
import { srs, level, untilText } from '../lib/srs.js';
import { settings, kv } from '../lib/store.js';
import { topbar, section, empty } from './parts.js';
import { levelDot } from './gparts.js';
import { kanjiFront, kanjiBack } from './kparts.js';

export async function render(ctx) {
  const { root, params } = ctx;
  return params[0] ? one(decodeURIComponent(params[0])) : grid();

  async function grid() {
    const [all, cards, due] = await Promise.all([kanji.all(), srs.deck('kanji'), srs.due('kanji')]);
    const by = new Map(cards.map(c => [c.id, c]));
    const n3 = all.filter(k => k.lv === 'N3'), per = +settings.get('newKanji') || 5;
    const bar = topbar({ title: 'Kanji', back: '/n3', sub: `${n3.length} N3 kanji · ${cards.length} started` });
    root.append(bar, h('div.n3card',
      h('div.n3top', h('div', h('b', `${n3.filter(k => by.has(kanjiCard(k.c))).length} of ${n3.length} N3 kanji`), h('small', 'Most common first')), h('div.gbar.big', h('i', { style: { width: Math.round(n3.filter(k => by.has(kanjiCard(k.c))).length / n3.length * 100) + '%' } }))),
      h('div.cta-row', btn('btn primary', icon('plus', 18) + `Learn ${per} new`, () => nav.go('/cards/kanji/learn')), due.length ? btn('btn ghost', icon('cards', 18) + `Review ${due.length}`, () => nav.go('/cards/kanji/review')) : null)));
    const lvl = (await kv.get('kanjiLevel')) || 'N3', box = h('div.kgrid');
    const tabs = segmented(['N3', 'N4', 'N5'].map(v => ({ value: v, label: v })), lvl, (v) => { kv.set('kanjiLevel', v); paint(v); });
    root.append(section('All kanji', null, h('div', h('div.kseg', tabs), box), 'pen'));
    function paint(v) {
      box.replaceChildren(...all.filter(k => k.lv === v).map(k => h('a.kcell.' + level(by.get(kanjiCard(k.c))).key, { href: '#/k/' + encodeURIComponent(k.c), lang: 'ja', title: k.m.join(', ') }, k.c)));
    }
    paint(lvl);
    root.append(h('p.foot', 'Levels follow the common unofficial new-JLPT lists (there is no official one). Meanings and readings: KANJIDIC2 (EDRDG, CC BY-SA 4.0). Stroke order: KanjiVG © Ulrich Apel (CC BY-SA 3.0).'));
    ctx.restore();
    return () => bar._off && bar._off();
  }

  async function one(c) {
    const k = await kanji.get(c);
    if (!k) { root.append(topbar({ title: 'Kanji', back: '/k' }), empty('pen', 'Not found')); return; }
    const st = await kanji.strokes(c);
    const bar = topbar({ title: c, back: '/k', sub: k.m.slice(0, 2).join(', ') });
    const status = h('div.gstatus');
    root.append(bar, h('div.fcard.flat', ...kanjiFront(k), h('div.fsep'), ...kanjiBack(k, st)), status);
    async function paint() {
      const card = await srs.get(kanjiCard(c)), lv = level(card);
      status.replaceChildren(h('div.gstate', levelDot(lv.key), h('span', card ? `${lv.label} · next review ${untilText(card.due)}` : 'Not in your reviews yet')),
        h('div.cta-row', card ? btn('btn ghost', icon('x', 18) + 'Remove from reviews', async () => { if (await ask('Remove this kanji?', 'Its review history goes too.', 'Remove', true)) { await srs.remove(kanjiCard(c)); paint(); } })
          : btn('btn primary', icon('plus', 18) + 'Add to my reviews', async () => { await srs.add(kanjiCard(c), 'kanji'); toast('Added. It shows up in Review.'); paint(); })));
    }
    await paint();
    ctx.restore();
    return () => bar._off && bar._off();
  }
}

/* N3: grammar, vocabulary and kanji with spaced repetition, reading, listening and a mock test.
   (Filled in stage by stage; the trip comes first.) */
import { h, icon } from '../lib/dom.js';
import { topbar } from './parts.js';

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'N3', large: true, sub: 'Grammar · vocab · kanji · reading · listening' });
  const item = (ic, t, d) => h('div.mode', { html: `${icon(ic)}<span>${t}<small>${d}</small></span><span class="pill">Next update</span>` });
  root.append(bar, h('p.intro', 'Trip mode shipped first because the trip is soon. The N3 track lands in the next updates, in this order:'),
    h('div.modes', item('note', 'Grammar', 'Every N3 point: explanation, examples with audio, three kinds of quiz'),
      item('cards', 'Vocabulary & kanji', 'Spaced repetition (FSRS), readings, example sentences, stroke order'),
      item('book', 'Reading', 'Short graded passages: tap a word for its reading and meaning'),
      item('ear', 'Listening', 'Conversations and quick-response questions'),
      item('timer', 'Mock test', 'Laid out like the JLPT N3 sections, with a timer and your weak areas')),
    h('p.foot', 'There are no official JLPT word or kanji lists: the JLPT stopped publishing them in 2010. Hanasou uses Jonathan Waller’s widely used unofficial lists.'));
  return () => bar._off && bar._off();
}

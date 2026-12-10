/* N3: grammar, vocabulary and kanji with spaced repetition, reading, listening and a mock test.
   Each part lands as it's finished. */
import { h, icon } from '../lib/dom.js';
import { topbar } from './parts.js';

export async function render(ctx) {
  const { root } = ctx;
  const bar = topbar({ title: 'N3', large: true, sub: 'Grammar · vocab · kanji · reading · listening' });
  const item = (ic, t, d) => h('div.mode', { html: `${icon(ic)}<span>${t}<small>${d}</small></span><span class="pill">Coming next</span>` });
  root.append(bar, h('p.intro', 'The N3 track lands here part by part, each one built around everyday Japanese: casual and polite example sentences, the way people actually talk.'),
    h('div.modes', item('note', 'Grammar', 'Every N3 point: plain-English explanation, everyday examples (casual and polite) with audio, three kinds of quiz'),
      item('chat', 'Real spoken Japanese', 'てる・ちゃう・とく・なきゃ・じゃん・っけ・って… what textbooks skip'),
      item('cards', 'Vocabulary & kanji', 'Spaced repetition (FSRS), readings, example sentences, stroke order'),
      item('book', 'Reading', 'LINE chats, notices, emails: tap a word for its reading and meaning'),
      item('ear', 'Listening', 'Everyday conversations with N3-style questions'),
      item('timer', 'Mock test', 'Laid out like the JLPT N3 sections, with a timer and your weak areas')),
    h('p.foot', 'There are no official JLPT word or kanji lists: the JLPT stopped publishing them in 2010. Hanasou uses Jonathan Waller’s widely used unofficial lists.'));
  return () => bar._off && bar._off();
}

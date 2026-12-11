/* N3 vocabulary and N5–N3 kanji (built by tools/build_vocab.py and tools/build_kanji.py).
   Words come in study order (most useful first); kanji in N3 → N4 → N5 order, most frequent first.
   Review cards: 'v:<word id>' in the 'vocab' deck, 'k:<kanji>' in the 'kanji' deck. */
import { load } from './data.js';

export const vocab = {
  words: () => load('vocab/words.json'),
  examples: () => load('vocab/ex.json'),
  async word(id) { return (await vocab.words()).find(w => w.id === id) || null; },
};
export const kanji = {
  all: () => load('kanji/kanji.json'),
  async get(c) { return (await kanji.all()).find(k => k.c === c) || null; },
  async strokes(c) {
    const k = await kanji.get(c);
    if (!k) return null;
    const set = await load(`kanji/strokes-${k.lv.toLowerCase()}.json`);
    return set.k[c] || null;
  },
};
export const wordCard = (id) => 'v:' + id;
export const kanjiCard = (c) => 'k:' + c;
export const DECKS = {
  grammar: { name: 'Grammar', icon: 'book' },
  vocab: { name: 'Vocabulary', icon: 'cards' },
  kanji: { name: 'Kanji', icon: 'pen' },
};

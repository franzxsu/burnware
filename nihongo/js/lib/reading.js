/* Reading passages (built by tools/build_reading.py): LINE chats, notices, emails, memos, short essays and flyers.
   Each passage: { id, type, title, en, level, about, who?, body: [{ w, s?, p? }], gl: [glossary], q: [{ q, a, why }] }
   A body line's w is a list of pieces: "text" (nothing to tap), [markup, glossary index] or
   [markup, glossary index, { g: grammar point, f: "potential" }]. */
import { load } from './data.js';
import { marks } from './store.js';

export const KINDS = [
  { key: 'line', types: ['line'], title: 'LINE chats', ic: 'chat', label: 'LINE chat' },
  { key: 'notice', types: ['notice', 'sign'], title: 'Notices & signs', ic: 'sign', label: 'Notice' },
  { key: 'email', types: ['email'], title: 'Emails', ic: 'note', label: 'Email' },
  { key: 'memo', types: ['memo'], title: 'Memos', ic: 'pen', label: 'Memo' },
  { key: 'essay', types: ['essay'], title: 'Short essays', ic: 'book', label: 'Essay' },
  { key: 'ad', types: ['ad'], title: 'Flyers & price lists', ic: 'tag', label: 'Flyer' },
];
export const kindOf = (type) => KINDS.find(k => k.types.includes(type)) || KINDS[0];
export const typeLabel = (type) => type === 'sign' ? 'Sign' : kindOf(type).label;

export const reading = {
  index: () => load('reading/index.json'),
  get: (id) => load(`reading/${id}.json`),
  /* what you have read: passage id → { best, n, seen } */
  async results() {
    const out = new Map();
    for (const m of await marks.all()) if (m.kind === 'reading' && m.seen) out.set(m.id.slice(5), m);
    return out;
  },
};
export const markId = (id) => 'read:' + id;

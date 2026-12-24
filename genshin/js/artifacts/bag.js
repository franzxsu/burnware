// His artifacts. All of them live in IndexedDB; a copy goes into kept('roster').artifacts, so every part of the app sees the same pieces.
import { kept, keep } from '../store.js';
import { samePiece } from '../characters/import.js';

const fresh = () => ({ list: [], copied: [], full: false });
function box(mode, run) {
  return new Promise((ok, no) => {
    const r = indexedDB.open('genshin', 1); r.onupgradeneeded = () => r.result.createObjectStore('bag'); r.onerror = () => no(r.error);
    r.onsuccess = () => { const t = r.result.transaction('bag', mode), q = run(t.objectStore('bag')); t.oncomplete = () => { r.result.close(); ok(q.result); }; t.onerror = t.onabort = () => { r.result.close(); no(t.error); }; };
  });
}

/** Two copies become one. mine: what this part saved; theirs: the pieces inside the roster, where an import or an undo may have changed them. */
export function together(mine, theirs) {
  const other = new Map(theirs.map((a) => [a.id, a])), copied = new Set(mine.copied), list = [];
  for (const a of mine.list) {
    const t = other.get(a.id); other.delete(a.id);
    if (t) list.push(mine.full ? { ...a, ...t } : { ...a, on: t.on, lock: t.lock }); // without room for a full copy only "who wears it" is reliable there
    else if (!(mine.full && copied.has(a.id))) list.push(a); // it was there and is gone: taken away in another part
  }
  return [...other.values(), ...list];
}
const newId = (list) => { for (;;) { const id = Math.random().toString(36).slice(2, 8).padEnd(6, '0'); if (!list.some((a) => a.id === id)) return id; } };
/** Puts one piece in. The same piece as before (maybe levelled up) keeps its id, lock and wearer. how: 'new' | 'known' | 'levelled'. */
export function put(list, a) {
  const old = list.filter((o) => samePiece(o, a)).sort((p, q) => q.level - p.level)[0]; if (a.subs.length > 3) delete a.pending;
  if (!old) { const piece = { lock: false, on: '', ...a, id: newId(list) }; list.unshift(piece); return { piece, how: 'new' }; }
  const how = a.level > old.level ? 'levelled' : 'known'; delete old.pending; delete old.check; Object.assign(old, a, { id: old.id, on: a.on || old.on, lock: !!(a.lock || old.lock) }); return { piece: old, how };
}
/** One piece per slot: whoever wears this takes the old one off. */
export function wear(list, piece, key) { for (const o of list) if (o !== piece && key && o.on === key && o.slot === piece.slot) o.on = ''; piece.on = key; }

/** Opens the collection: { list, sync(), save(), set(list) }. */
export async function bag() {
  let disk = true, rec = fresh(), timer = 0; try { rec = { ...rec, ...(await box('readonly', (s) => s.get('artifacts'))) }; } catch { disk = false; }
  const store = () => { clearTimeout(timer); timer = 0; if (disk) box('readwrite', (s) => s.put({ list: b.list, copied: rec.copied, full: rec.full }, 'artifacts')).catch(() => { disk = false; }); };
  const b = {
    list: rec.list,
    /** Takes over what other parts changed. True if something is different now. */
    sync() { const now = JSON.stringify(b.list), next = together({ ...rec, list: b.list }, kept('roster')?.artifacts ?? []); if (JSON.stringify(next) === now) return false; b.list = next; b.save(); return true; },
    save() {
      const roster = { player: {}, characters: [], weapons: [], ...kept('roster', {}) }; rec.full = keep('roster', { ...roster, artifacts: b.list }); if (!rec.full) keep('roster', { ...roster, artifacts: b.list.filter((a) => a.on) });
      rec.copied = rec.full ? b.list.map((a) => a.id) : []; clearTimeout(timer); timer = setTimeout(store, 250); return rec.full || disk;
    },
    set(list) { b.list = list; return b.save(); },
  };
  addEventListener('pagehide', () => timer && store()); b.sync(); return b;
}

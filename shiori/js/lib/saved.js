/* Saved pages: single pages you keep (a favourite panel, a meme). The picture goes in its own
   cache, the list (title, chapter, page) in the kv store. One entry per chapter page. */
import { kv, bus } from './store.js';

const CACHE = 'shiori-saved';
const keyOf = (id) => `${location.origin}/shiori-saved/${id}`;
let ids = null;   // ids of saved pages, kept in memory so the reader can ask quickly

async function getList() { const l = await kv.get('saved', []); ids = new Set(l.map(x => x.id)); return l; }
async function setList(l) { ids = new Set(l.map(x => x.id)); await kv.set('saved', l); bus.emit('saved'); }

/* the picture as a Blob: from the page's own address first, else redrawn from the <img> */
async function grab(img) {
  const src = img.currentSrc || img.src;
  try { const r = await fetch(src); if (r.ok) { const b = await r.blob(); if (b.size && b.type.startsWith('image/')) return b; } } catch (e) { /* try the canvas */ }
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d').drawImage(img, 0, 0);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not copy the page')), 'image/jpeg', 0.92));
}
const ext = (type) => type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : type === 'image/gif' ? 'gif' : 'jpg';
const fileName = (e, type) => `${(e.title || 'page').replace(/[^\w\- ]+/g, '').trim().slice(0, 40) || 'page'} - ${e.label.replace(/[^\w.\- ]+/g, '')} p${e.page + 1}.${ext(type)}`;

export const saved = {
  id: (chId, page) => `${chId}-${page}`,
  list: getList,
  async has(id) { if (!ids) await getList(); return ids.has(id); },
  hasNow: (id) => !!(ids && ids.has(id)),
  /* e: { mangaId, title, cover, chId, label, page, pages } */
  async add(e, img) {
    const id = saved.id(e.chId, e.page), l = await getList();
    if (l.some(x => x.id === id)) return false;
    const blob = await grab(img);
    const c = await caches.open(CACHE);
    await c.put(keyOf(id), new Response(blob, { headers: { 'content-type': blob.type || 'image/jpeg' } }));
    l.unshift({ ...e, id, w: img.naturalWidth, h: img.naturalHeight, size: blob.size, at: Date.now() });
    await setList(l);
    return true;
  },
  async remove(id) {
    try { await (await caches.open(CACHE)).delete(keyOf(id)); } catch (e) { /* fine */ }
    await setList((await getList()).filter(x => x.id !== id));
  },
  async blob(id) { try { const r = await (await caches.open(CACHE)).match(keyOf(id)); return r ? await r.blob() : null; } catch (e) { return null; } },
  /* the share sheet (Save Image is in there on iPhone); a plain download where sharing files is not possible */
  async share(e, blob) {
    blob = blob || await saved.blob(e.id); if (!blob) throw new Error('That picture is not on this phone');
    const file = new File([blob], fileName(e, blob.type), { type: blob.type || 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: e.title }); return true; } catch (err) { if (err.name === 'AbortError') return false; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  },
  grab,
};

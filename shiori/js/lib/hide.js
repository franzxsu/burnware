/* "Not interested": titles you never want to see while browsing. They are left out of
   Home, search, lists and suggestions; your library and history are not touched. */
import { settings, bus } from './store.js';

let set = new Set();
const load = () => { set = new Set((settings.get('hiddenTitles') || []).map(x => x.id)); };
load();
bus.on('settings', (k) => { if (k === 'hiddenTitles' || k === '*') load(); });

export const isHidden = (id) => set.has(id);
/* the items you have not hidden (items are manga, or { manga } rows) */
export const keep = (items) => (items || []).filter(x => !set.has((x.manga || x).id));
export function hide(m) {
  const list = settings.get('hiddenTitles') || [];
  if (!list.some(x => x.id === m.id)) settings.set('hiddenTitles', [{ id: m.id, title: m.title || 'Manga', at: Date.now() }, ...list]);
}
export function unhide(id) { settings.set('hiddenTitles', (settings.get('hiddenTitles') || []).filter(x => x.id !== id)); }

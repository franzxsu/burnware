/* Your own scores, 1 to 10, for any title (in your library or not). Kept in the kv store under
   'scores' as { [mangaId]: { s, title, cover, at } }, so backups carry them. */
import { kv, bus, settings } from './store.js';
import { AL } from './track.js';

export const WORDS = ['', 'Appalling', 'Horrible', 'Very bad', 'Bad', 'Average', 'Fine', 'Good', 'Very good', 'Great', 'Masterpiece'];
let map = null;
const load = async () => map || (map = await kv.get('scores', {}) || {});
bus.on('settings', (k) => { if (k === '*') map = null; });   // a restored backup: read again

export const scores = {
  load,
  all: async () => ({ ...(await load()) }),
  now: (id) => (map && map[id] ? map[id].s : 0),
  async get(id) { return (await load())[id] || null; },
  /* s = 0 clears it. If AniList is connected (and you are not incognito), the score goes there too */
  async set(m, s) {
    await load();
    if (s) map[m.id] = { s, title: m.title, cover: m.cover, at: Date.now() }; else delete map[m.id];
    await kv.set('scores', map); bus.emit('scores', m.id);
    if (s && AL.connected() && settings.get('alSync') && !settings.get('incognito')) AL.setScore(m, s).catch(() => {});
  },
};

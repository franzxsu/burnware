// What is on the map: kinds of things, where they are, names of places, and what he has already picked up.
import { url } from './tiles.js';
import { kept, keep } from '../store.js';

export const CHESTS = [17, 44, 45, 46, 269], OCULI = [5, 6, 194, 403, 508, 626, 694, 833], WAYS = [2, 3, 154], SHRINES = [8, 9, 212, 411, 509, 577, 703, 835];
/** Names in plain English, also when only the Chinese map answers. */
const NAME = { 17: 'Common Chest', 44: 'Exquisite Chest', 45: 'Precious Chest', 46: 'Luxurious Chest', 269: 'Remarkable Chest', 5: 'Anemoculus', 6: 'Geoculus', 194: 'Electroculus', 403: 'Dendroculus', 508: 'Hydroculus', 626: 'Pyroculus', 694: 'Lunoculus', 833: 'Cryoculus', 2: 'Statue of The Seven', 3: 'Teleport Waypoint', 154: 'Domain', 18: 'Seelie', 64: 'Time Trial', 70: 'Elemental Monument' };
const ONCE = new Set([4, 13, 186, 51, 1]); // groups of things that don't come back once they are taken
const BACK = 2 * 864e5, CELL = 256;

async function get(o) { const r = await fetch(url(o)); const j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error(j?.error ?? 'No connection to the map'); return j; }

export async function world() {
  const { maps } = await get({ do: 'info' }), open = new Map();
  /** One map with everything on it. */
  const load = async (id) => {
    const m = maps.find((q) => q.id === id); if (!m) throw new Error('Unknown map');
    const [land, pts] = await Promise.all([get({ do: 'land', id, s: m.from }), get({ do: 'points', id, s: m.from })]), kinds = new Map(), of = new Map(), floorOf = new Map();
    for (const g of land.kinds) for (const c of g.list) kinds.set(c.id, { id: c.id, name: NAME[c.id] ?? c.name, icon: c.icon, group: g.id, count: (pts.kinds[c.id]?.length ?? 0) / 4, once: ONCE.has(g.id), way: WAYS.includes(c.id) });
    for (const [f, ids] of Object.entries(pts.floors)) for (const p of ids) floorOf.set(p, +f);
    const got = kept(`got.${id}`, {}), list = (k) => { let l = of.get(k); if (l) return l; const a = pts.kinds[k] ?? []; l = []; for (let i = 0; i < a.length; i += 4) l.push({ id: a[i], k, x: a[i + 1], y: a[i + 2], area: a[i + 3] >> 2, sign: a[i + 3] & 3, floor: floorOf.get(a[i]) ?? 0 }); of.set(k, l); return l; };
    let shown = [], grid = new Map(), index = new Map();
    const it = {
      m, id, kinds, groups: land.kinds, floors: land.floors, areas: land.areas, got,
      /** Chooses what is shown (ids of kinds). */
      show(ids) { shown = ids.filter((k) => kinds.has(k)); grid = new Map(); index = new Map(); for (const k of shown) for (const p of list(k)) { index.set(p.id, p); const c = `${Math.floor(p.x / CELL)} ${Math.floor(p.y / CELL)}`; const l = grid.get(c); if (l) l.push(p); else grid.set(c, [p]); } },
      get shown() { return shown; }, list, point: (pid) => index.get(pid),
      /** Everything shown inside a box. */
      *inside(x0, y0, x1, y1) { for (let cy = Math.floor(y0 / CELL); cy * CELL <= y1; cy++) for (let cx = Math.floor(x0 / CELL); cx * CELL <= x1; cx++) for (const p of grid.get(`${cx} ${cy}`) ?? []) if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) yield p; },
      has(p) { const t = got[p.id]; return !!t && (kinds.get(p.k)?.once || Date.now() - t * 1000 < BACK); },
      take(p, on = true) { const ps = Array.isArray(p) ? p : [p]; for (const q of ps) if (on) got[q.id] = Math.round(Date.now() / 1000); else delete got[q.id]; keep(`got.${id}`, got); },
      /** The nearest thing he doesn't have yet. floor: the cave floor he is on, 0 outside. Things in caves only count when he is in that cave. */
      nearest(x, y, floor = 0, skip = new Set(), most = 1500) {
        let best = null, far = Infinity; const group = floor ? land.floors.find((f) => f.id === floor)?.group : null;
        for (let r = 200; r <= most && !best; r *= 2) for (const p of it.inside(x - r, y - r, x + r, y + r)) { if (kinds.get(p.k).way || skip.has(p.id) || it.has(p)) continue; if (p.floor ? !group || land.floors.find((f) => f.id === p.floor)?.group !== group : p.sign === 1 && !floor) continue; const d = Math.hypot(p.x - x, p.y - y); if (d < far && d <= r) { far = d; best = p; } }
        return best && { p: best, d: far };
      },
      /** The name of the place: the smallest named box around it, and the region. */
      place(x, y) {
        let a = null, size = Infinity; for (const p of land.places) { const [l, t, r, b] = p.box; if (x < l || x > r || y < t || y > b) continue; const s = (r - l) * (b - t); if (s < size) { size = s; a = p; } }
        const near = land.areas.filter((q) => q.map === id && x >= q.box[0] && x <= q.box[2] && y >= q.box[1] && y <= q.box[3]).sort((p, q) => (p.box[2] - p.box[0]) - (q.box[2] - q.box[0]))[0], region = (a?.a && land.areas.find((q) => q.id === a.a)) || near;
        return { name: a?.name ?? region?.name ?? m.name, region: region?.name ?? m.name };
      },
    };
    return it;
  };
  return { maps, open: (id) => { let p = open.get(id); if (!p) { p = load(id); open.set(id, p); p.catch(() => open.delete(id)); } return p; }, note: (id, p) => get({ do: 'point', id, p }) };
}
const NAMES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** Direction from here to there: { deg: 0 = north, clockwise, word }. */
export const compass = (dx, dy) => { const deg = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360; return { deg, word: NAMES[Math.round(deg / 45) % 8] }; };

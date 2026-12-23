// Works out what can be seen, away from the screen so nothing stutters. It gets a place and sends back a scene, first a quick
// one with what's near, then better ones as more of the land and the buildings arrive.
import { Ground, RINGS, needed } from './ground.js';
import { BANDS, gather, guess, inside as isIn, local, look, over } from './see.js';
import { each } from './boil.js';
import { R, RAD, metres, mx, my, pieces, wide } from './geo.js';
import * as load from './load.js';
import { around, pack } from './street.js';

const ground = new Ground(), LINES = 1440;
let job = null, sends = 0;
const tell = (m, move) => postMessage(m, move ?? []);

/** How high your eyes are, in metres above the sea. The phone's own height only counts when it clearly says you're not on the ground. */
export function eyes(floor, { up, alt, altAcc }) {
  if (up != null) return { eye: floor + Math.max(1.6, up), up }; const over = alt - floor;
  if (Number.isFinite(alt) && altAcc > 0 && altAcc < 25 && over > Math.max(14, altAcc * 1.6) && over < 900) return { eye: alt + 1, up: Math.round(over), phone: true };
  return { eye: floor + 1.7, up: 0 };
}

async function start(m) {
  const me = job = { ...m, houses: new Map(), names: [], known: [], towers: null, land: null, late: false }, on = () => job === me, { lat, lon } = m;
  // squares from an earlier place are kept, unless there are too many of them
  if (ground.tiles.size > 260) ground.tiles.clear();
  const tiles = needed(lat, lon).filter((t) => !ground.has(t.z, t.x, t.y)), all = tiles.length; let done = 0, bad = 0;
  const progress = () => on() && tell({ is: 'busy', id: m.id, done, all });
  const side = [
    load.names(lat, lon).then((d) => { me.names = d.list; }, () => { me.noNames = true; }),
    load.known(lat, lon).then((d) => { me.known = d.list; }, () => { me.noKnown = true; }),
  ];
  progress();
  const fetchAll = (list) => each(list, 8, async (t) => { if (!on()) return; try { ground.put(t.z, t.x, t.y, await load.land(t.z, t.x, t.y)); } catch { bad++; } done++; progress(); });
  await fetchAll(tiles.filter((t) => t.d < RINGS[1][2])); if (!on()) return;
  const floor = ground.floor(lat, lon, false); if (floor !== floor) { tell({ is: 'fail', id: m.id, why: navigator.onLine === false ? 'offline' : 'land' }); return; }
  me.spot = { lat, lon, floor, ...eyes(floor, m) }; tell({ is: 'here', id: m.id, floor, up: me.spot.up, phone: !!me.spot.phone });
  const town = buildings(me, on);
  await Promise.race([Promise.all(side), new Promise((ok) => setTimeout(ok, 2500))]); if (!on()) return; scene(me, false);
  await fetchAll(tiles.filter((t) => t.d >= RINGS[1][2])); if (!on()) return; me.land = null; me.far = true; scene(me, false);
  await Promise.all([...side, town]); if (!on()) return; me.land = null; scene(me, true, { bad, all }); load.tidy();
}

/** The buildings around: every one of them close by, only tall or well-known ones farther out. */
async function buildings(me, on) {
  const { lat, lon } = me, high = me.spot.up > 25 || me.rise, jobs = pieces(lat, lon, 14, 0, high ? 8200 : 4200).map((t) => ({ ...t, min: t.d < 420 ? 0 : t.d < 2500 ? 22 : high && t.d < 4200 ? 40 : 60 })); let n = 0; const bad = []; me.close = jobs.filter((t) => t.d < 270).length; // how many pieces are right around the spot
  await each(jobs, 6, async (t) => { if (!on()) return; try { const d = await load.houses(t.x, t.y, t.min); me.houses.set(`${t.x}/${t.y}`, { ...t, list: d.b }); } catch { bad.push(t.d); } if (t.d < 270) me.close--; if (on() && (++n === Math.min(4, jobs.length) || (n % 6 === 0 && performance.now() - (me.drawn ?? 0) > 1400))) { me.towers = null; scene(me, false); } });
  me.towers = null; me.noHouses = bad.length > jobs.length / 4 || bad.some((d) => d < 800);
}

function scene(me, final, more = {}) {
  const { spot } = me; if (!spot) return; const t0 = performance.now();
  const had = new Set(), near = me.towers ? null : [...me.houses.values()].sort((a, b) => a.d - b.d).map((t) => [t, local(t.list, t.x, t.y, spot, had)]);
  // between houses the heights are partly roofs, on a mountain they are right as they are
  if (near?.length) { const f = ground.floor(spot.lat, spot.lon, near.reduce((n, [, l]) => n + l.filter((b) => b.near < 130).length, 0) > 3); if (Math.abs(f - spot.floor) > 0.3) { Object.assign(spot, { floor: f, phone: false }, eyes(f, me)); me.land = null; } }
  if (me.rise && near && (me.close === 0 || final)) { me.rise = false; const up = over(near.flatMap(([, l]) => l)); if (up) { me.up = up; me.risen = true; Object.assign(spot, { phone: false }, eyes(spot.floor, me)); me.land = null; } }
  me.land ??= ground.around(spot, LINES, BANDS); const t1 = performance.now();
  if (!me.towers) {
    const out = [], grid = new Map(), k = wide(lat(spot), 0), floor = (e, n) => { const i = Math.round(e / 90), j = Math.round(n / 90), key = i * 1e4 + j; let v = grid.get(key); if (v === undefined) { const la = spot.lat + j * 90 / R / RAD, lo = spot.lon + i * 90 / k * 360; v = ground.floor(la, lo); grid.set(key, v === v ? v : spot.floor); } return grid.get(key); };
    guess(near.flatMap(([, l]) => l)); for (const [t, l] of near) for (const b of l) { if (b.near > 480 && b.h < 20 && !b.name) continue; b.z = b.near < 350 && Math.abs(floor(b.e, b.n) - spot.floor) < 12 ? spot.floor : floor(b.e, b.n); b.px = t.x; b.py = t.y; const roof = me.roofs?.get(b.raw); if (roof != null) b.roof = Math.max(2, roof + spot.eye - b.z); out.push(b); } // right around you the ground is taken as level: the heights aren't exact enough for less
    me.towers = out;
  }
  const skip = me.exact ? 0.8 : Math.min(14, Math.max(4, (me.acc ?? 10) * 0.45)), view = look(spot, me.land, me.towers, skip), t2 = performance.now();
  const things = gather({ spot, ground, land: me.land, view, towers: me.towers, names: me.names, known: me.known, latin: me.latin !== false, skip }), t3 = performance.now();
  me.view = view; me.drawn = performance.now();
  // in a street the camera thread gets the houses too, to find the exact spot. Not again when only the spot has moved
  const street = me.towers.filter((b) => b.near < 120 && b.h > 5).length > 9 && spot.up < 12, nearby = street && me.mine && !me.moved ? around(me.towers, spot.eye) : null, walls = nearby && pack(nearby, spot.eye, me.land.sky); me.moved = false; if (nearby) { me.sent = nearby.map((b) => b.raw); me.no = ++sends; }
  const shown = me.towers.map((b, i) => [b, i]).filter(([b]) => b.seen > 0).sort((a, b) => b[0].seen - a[0].seen).slice(0, 2200).map(([b, i]) => ({ i, p: b.p, z: b.z, h: b.roof ?? (b.tall || b.h), tall: b.tall || b.h, floors: b.floors, sure: b.sure, cls: b.cls, name: b.wiki?.t ?? (me.latin !== false && b.en ? b.en : b.name), near: b.near, e: b.e, n: b.n, seen: b.seen }));
  // famous towers that aren't in the building map (it's only loaded close by) get a simple shape, so the drawn view has them
  let q = -1; for (const t of things) if (t.thin && t.seen && t.tall > 30 && t.kind === 'building') { const w = Math.min(34, t.tall * (/tower|mast|needle/i.test(`${t.wiki?.d} ${t.name}`) && !/skyscraper/i.test(t.wiki?.d) ? 0.045 : 0.07)), e = Math.sin(t.az * RAD) * t.d, n = Math.cos(t.az * RAD) * t.d; shown.push({ i: q--, p: Float32Array.of(e - w, n - w, e + w, n - w, e + w, n + w, e - w, n + w), z: t.top - t.tall, h: t.tall, floors: t.floors, sure: true, cls: '', name: t.name, near: Math.max(1, t.d - w), e, n, seen: 1 }); }
  tell({ is: 'scene', id: me.id, final, spot, risen: !!me.risen && spot.up >= 12, things: things.length > 450 ? things.filter((t, i) => i < 450 || (t.seen && t.area > 0.5)) : things, houses: shown, sky: view.sky, view: { from: view.from, id: view.id, lo: view.lo, hi: view.hi, far: view.far }, land: { n: me.land.n, bands: me.land.bands, layers: me.land.layers, tops: me.land.tops, sky: me.land.sky, away: me.land.away }, street, walls, no: me.no, ready: final || (me.houses.size > 0 && me.close === 0), inIt: me.towers.find((b) => b.near < 60 && isIn(b.p, 0, 0))?.name ?? null, miss: { land: more.bad ?? 0, names: !!me.noNames, known: !!me.noKnown, houses: !!me.noHouses }, ms: [t1 - t0, t2 - t1, t3 - t2].map(Math.round), talk: final ? { ...load.talk, towers: me.towers.length } : undefined }, walls ? Object.values(walls).map((a) => a.buffer) : []); me.done = final;
}
const lat = (s) => s.lat;

/** What's in a building: the shops and offices whose spot lies on its floor plan. */
async function shops(m) {
  const b = job?.towers?.[m.i]; if (!b) return tell({ is: 'inside', ask: m.ask, list: [] });
  const k = wide(job.spot.lat, 14) / 4096, ox = (b.px / 16384 - mx(job.spot.lon)) * wide(job.spot.lat, 0), oy = (my(job.spot.lat) - b.py / 16384) * wide(job.spot.lat, 0), spot = job.spot;
  // a building on the edge of a piece has its middle in the next one
  const e = b.e, n = b.n, X = Math.floor((mx(spot.lon) + e / wide(spot.lat, 0)) * 16384), Y = Math.floor((my(spot.lat) - n / wide(spot.lat, 0)) * 16384);
  try {
    const d = await load.inside(X, Y), sx = ox + (X - b.px) * wide(spot.lat, 14), sy = oy - (Y - b.py) * wide(spot.lat, 14), out = [];
    for (const [name, what, x, y, sure] of d.p) { const px = sx + x * k, py = sy - y * k; if (isIn(b.p, px, py) || (Math.hypot(px - e, py - n) < 9)) out.push({ name, what: what || '', sure }); }
    tell({ is: 'inside', ask: m.ask, list: out.slice(0, 40) });
  } catch { tell({ is: 'inside', ask: m.ask, list: null }); }
}

self.onmessage = ({ data: m }) => {
  if (m.do === 'go') start(m).catch((e) => tell({ is: 'fail', id: m.id, why: String(e?.message ?? e) }));
  else if (m.do === 'up' && job?.spot) { const e = eyes(job.spot.floor, { ...job, up: m.up }); job.up = m.up; job.rise = false; const was = job.spot.up; Object.assign(job.spot, { phone: false }, e); job.land = null; for (const b of job.towers ?? []) { delete b.wiki; delete b.tall; } tell({ is: 'here', id: job.id, floor: job.spot.floor, up: job.spot.up, phone: !!job.spot.phone }); scene(job, true); const me = job; if ((e.up > 25) !== (was > 25)) buildings(me, () => job === me).then(() => { if (job === me) scene(me, true); }); }
  else if (m.do === 'move' && job?.spot && m.id === job.id) { // the camera knows better than the location where you are, and how high the houses are
    if (m.roofs && m.no === job.no) { job.roofs ??= new Map(); for (const [i, t] of m.roofs) job.roofs.set(job.sent[i], t); } Object.assign(job.spot, { lat: m.lat, lon: m.lon }); Object.assign(job, { exact: true, towers: null, moved: true }); scene(job, !!job.done);
  }
  else if (m.do === 'inside') shops(m);
};
export { metres };

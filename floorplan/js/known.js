// Turns what a headset knows about a home into a plan. A Quest reports flat pieces (walls, doors, windows) and boxes (furniture)
// with a name on each. Here they become rooms with corners, holes in the right walls, and furniture that stands where it stands.
// Everything comes in as metres seen from above: x to the right, y up the page, z off the floor.
import { add, area2, box as around, clamp, cross, dist, dotp, inside, mulp, rot, simple, sub, toWall, unit } from './math.js';
import { corners, newId, outline, overlap, snap, swing, walls } from './shape.js';

const DEG = Math.PI / 180, round = (v) => Math.round(v * 1e4) / 1e4, angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
/** The angle between two directions when it doesn't matter which way they point. */
const skew = (a, b) => { const d = Math.abs(a - b) % Math.PI; return Math.min(d, Math.PI - d); };

// ---------- walls ----------
/** The direction that most of the walls run along or across. A slanted wall or a bay has no say in it, so it can't tilt the rest. */
export function grain(list) {
  const q = Math.PI / 2, off = (a, b) => ((((a - b) % q) + 1.5 * q) % q) - q / 2, all = list.map((w) => ({ a: angle(w.a, w.b), l: w.len })), near = 6 * DEG;
  const votes = (x) => all.reduce((s, y) => s + y.l * Math.max(0, 1 - Math.abs(off(y.a, x.a)) / near), 0), first = all.reduce((x, y) => (votes(y) > votes(x) + 1e-9 ? y : x));
  let sum = 0, n = 0; for (const y of all) { const d = off(y.a, first.a); if (Math.abs(d) < near) { sum += d * y.l ** 2; n += y.l ** 2; } } // a long wall tells its direction far better than a short one
  return off(first.a + (n ? sum / n : 0), 0);
}
/** A standing piece seen from above: the line it stands on, and from which to which height it reaches. */
export function stand({ pts }) {
  let a = pts[0], b = pts[0], most = -1;
  for (const p of pts) for (const q of pts) { const d = dist(p, q); if (d > most) { most = d; a = p; b = q; } }
  const z = pts.map((p) => p[2]); return { a: a.slice(0, 2), b: b.slice(0, 2), len: most, z0: Math.min(...z), z1: Math.max(...z) };
}
/**
 * Walls come in any order and either way around. This finds which two ends make each corner, and follows them round until every room is
 * closed. The closest pairs are taken first, and an end that is taken is gone, so rooms with a thin wall between them stay apart.
 */
export function loops(list, reach = 0.32) {
  const W = list.filter((w, i) => w.len > 0.03 && !list.slice(0, i).some((o) => (o.g ?? 0) === (w.g ?? 0) && Math.min(Math.max(dist(o.a, w.a), dist(o.b, w.b)), Math.max(dist(o.a, w.b), dist(o.b, w.a))) < 0.012));
  const turned = (w) => ({ ...w, a: w.b, b: w.a }), ends = W.flatMap((w, i) => [{ i, k: 0, p: w.a, d: unit(sub(w.b, w.a)) }, { i, k: 1, p: w.b, d: unit(sub(w.a, w.b)) }]), pairs = [];
  // two walls that run off side by side in the same direction are the two faces of one wall, not a corner
  ends.forEach((u, x) => { for (const v of ends.slice(x + 1)) { if (u.i === v.i || (W[u.i].g ?? 0) !== (W[v.i].g ?? 0)) continue; const d = dist(u.p, v.p); if (d < reach && dotp(u.d, v.d) < 0.94) pairs.push({ d, u, v }); } });
  for (const { u, v } of pairs.sort((p, q) => p.d - q.d)) if (!u.to && !v.to) { u.to = v; v.to = u; }
  const seen = new Set(), found = [], follow = (i, k) => { const way = []; for (let e = ends[2 * i + k].to; ; e = ends[2 * e.i + 1 - e.k].to) { if (!e || e.i === i) return { way, closed: !!e }; seen.add(e.i); way.push(e.k ? turned(W[e.i]) : W[e.i]); } };
  W.forEach((w, i) => {
    if (seen.has(i)) return; seen.add(i); let { way, closed } = follow(i, 1); way = [w, ...way]; if (!closed) way = [...follow(i, 0).way.map(turned).reverse(), ...way];
    // one wall may be missing, for example where the room opens into the next one
    if (!closed && way.length > 2) { const a = way.at(-1).b, b = way[0].a, gap = dist(a, b); if (gap >= reach && gap < 6) way.push({ a, b, len: gap, z0: w.z0, z1: w.z1, made: true }); closed = gap < 6; }
    if (closed && way.length > 2 && Math.abs(area2(way.map((o) => o.a))) > 0.8) found.push(area2(way.map((o) => o.a)) > 0 ? way : way.reverse().map(turned)); // the rest leads nowhere: a wall that stands free, or a pillar
  });
  return found.sort((p, q) => Math.abs(area2(q.map((o) => o.a))) - Math.abs(area2(p.map((o) => o.a))));
}
/** The corners of a loop: where each wall's line meets the next one's. */
export function cornersOf(way) {
  return way.map((w, i) => { const v = way[(i + way.length - 1) % way.length], p = sub(v.b, v.a), q = sub(w.b, w.a), k = cross(p, q) / (Math.hypot(...p) * Math.hypot(...q) || 1), mid = mulp(add(v.b, w.a), 0.5); if (Math.abs(k) < 0.3) return mid; const t = cross(sub(w.a, v.a), q) / cross(p, q), at = add(v.a, mulp(p, t)); return dist(at, mid) < 0.6 ? at : mid; });
}
/** Turns an outline a little, so that walls which are nearly straight up or across become exactly that, and leaves slanted ones alone. */
export function square(pts, tol = 4 * DEG) {
  const n = pts.length, line = pts.map((a, i) => { const b = pts[(i + 1) % n], t = angle(a, b), up = Math.round(t / (Math.PI / 2)), off = Math.abs(t - up * Math.PI / 2), k = up % 2 ? 0 : 1; return off < tol || off * dist(a, b) < 0.05 || dist(a, b) < 0.25 ? { k, at: (a[k] + b[k]) / 2 } : { a, b }; });
  const out = pts.map((p, i) => { const u = line[(i + n - 1) % n], v = line[i]; if (u.k != null && v.k != null) { if (u.k === v.k) return p; const q = [0, 0]; q[u.k] = u.at; q[v.k] = v.at; return q; } const f = u.k != null ? u : v.k != null ? v : null, s = u.k != null ? v : u; if (!f) return p; const d = sub(s.b, s.a); if (Math.abs(d[f.k]) < 1e-6) return p; const t = (f.at - s.a[f.k]) / d[f.k], q = add(s.a, mulp(d, t)); q[f.k] = f.at; return dist(q, p) < 0.5 ? q : p; });
  return simple(out) || !simple(pts) ? out : pts;
}
/** Takes out corners that aren't any: walls that go straight on, and steps too small to matter. Says which old wall each new one came from. */
export function tidy(pts, least = 0.05) {
  let list = pts.map((p, i) => ({ p, i })), again = true;
  while (again && list.length > 3) {
    again = false; const n = list.length;
    for (let i = 0; i < n; i++) {
      const a = list[(i + n - 1) % n].p, b = list[i].p, c = list[(i + 1) % n].p, l = dist(a, c), off = l ? Math.abs(cross(sub(b, a), sub(c, a))) / l : 0;
      if (dist(b, c) < least || off < 0.012) { list = list.filter((_, k) => k !== i); again = true; break; }
    }
  }
  return list;
}

// ---------- furniture ----------
/** Which piece of the app comes closest to what the headset calls it, going by its size. w is the long side unless it is a bed. */
export function kindOf(label, w, d, h) {
  switch (label) {
    case 'bed': return w < 1.15 ? 'bed90' : w < 1.46 ? 'bed140' : w < 1.68 ? 'bed150' : 'bed180';
    case 'couch': return d > 1.35 && w > 1.6 ? 'cornersofa' : w < 1.2 ? 'armchair' : w < 1.8 ? 'sofa2' : 'sofa3';
    case 'desk': return w < 1.45 ? 'desk' : 'bigdesk';
    case 'table': return h > 1.15 ? 'box' : h < 0.56 ? (Math.max(w, d) < 0.62 ? 'bedside' : 'coffee') : w < 0.62 ? 'box' : w < 1.45 ? 'table4' : 'table6';
    case 'shelf': case 'storage': case 'cabinet': return h > 1.45 ? (d > 0.44 ? 'wardrobe' : 'shelf') : 'drawers';
    case 'screen': return 'tv'; case 'plant': return 'plant'; default: return 'box';
  }
}
const NAMES = { lamp: 'Lamp', other: 'Object', table: 'Table' }, LONG = new Set(['bed']);
/** A box of the headset as a piece of furniture, with its back to the nearest wall. */
function piece(b, room, floor) {
  let { w, d } = b, turn = Math.atan2(b.ax[1], b.ax[0]); const label = b.label, h = b.h, low = b.z0 - floor;
  const sides = room ? walls(room) : [], c = [b.x, b.y], far = (dir, half) => { const p = add(c, mulp(dir, half)); return Math.min(...sides.map((s) => toWall(p, s.a, s.b).d), 99); };
  if (d > w) { [w, d] = [d, w]; turn += Math.PI / 2; }
  if (LONG.has(label)) { [w, d] = [d, w]; turn += Math.PI / 2; } // a bed is deep, with its head at the wall
  // straight along the walls when it nearly is
  if (room) { const near = sides.map((s) => Math.atan2(s.dir[1], s.dir[0])).flatMap((a) => [a, a + Math.PI / 2]).reduce((x, a) => (skew(a, turn) < skew(x, turn) ? a : x)); if (skew(near, turn) < 9 * DEG) turn = near + Math.round((turn - near) / Math.PI) * Math.PI; }
  // a couch that is twice as deep as others is really an L; without a camera picture nobody can tell which way, so the walls decide
  const kind = kindOf(label, w, d, h), back = (t) => far(rot([0, 1], t), d / 2);
  if (sides.length) { const all = [turn, turn + Math.PI], turns = Math.abs(w - d) < 0.12 * w ? [...all, turn + Math.PI / 2, turn - Math.PI / 2] : all; turn = turns.reduce((x, t) => (back(t) < back(x) - 0.02 ? t : x)); }
  const t = { id: newId(), kind, x: round(b.x), y: round(b.y), turn, w: round(w), d: round(d), h: round(Math.max(0.05, label === 'screen' || label === 'plant' || label === 'lamp' ? b.z0 + h - floor : h)), flip: false, real: true };
  if (kind === 'box') t.name = label === 'table' && h > 1.15 ? 'Object' : NAMES[label] ?? 'Object'; if (label === 'screen' && low > 0.25) t.name = 'Screen'; if (/^table\d$/.test(kind)) t.name = 'Table';
  if (kind === 'cornersofa') { const f = far(rot([1, 0], turn), w / 2) < far(rot([-1, 0], turn), w / 2); t.flip = f; }
  return Object.assign(t, { low, of: [b.src] });
}
/** Two couches in an L are one corner sofa. */
function joinSofas(list) {
  for (const a of list) for (const b of list) {
    if (a === b || !/^(sofa|armchair)/.test(a.kind) || !/^(sofa|armchair)/.test(b.kind) || Math.abs(Math.sin(a.turn - b.turn)) < 0.97 || a.w < b.w - 1e-6) continue;
    const own = (t) => corners(t)[0].map((p) => rot(sub(p, [a.x, a.y]), -a.turn)), A = around(own(a)), B = around(own(b)), u = [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[2], B[2]), Math.max(A[3], B[3])];
    // they touch at one end, and the second one sticks out to the front
    const right = Math.abs(B[2] - A[2]) < Math.abs(B[0] - A[0]), touch = Math.min(A[2], B[2]) - Math.max(A[0], B[0]) > -0.18 && Math.min(A[3], B[3]) - Math.max(A[1], B[1]) > -0.18; if (!touch || Math.abs(B[3] - A[3]) > 0.45 || B[1] > A[1] - 0.25) continue;
    const at = add(rot([(u[0] + u[2]) / 2, (u[1] + u[3]) / 2], a.turn), [a.x, a.y]);
    return joinSofas([...list.filter((t) => t !== a && t !== b), { ...a, kind: 'cornersofa', x: round(at[0]), y: round(at[1]), w: round(u[2] - u[0]), d: round(u[3] - u[1]), h: Math.max(a.h, b.h), flip: right, of: [...a.of, ...b.of] }]);
  }
  return list;
}

// ---------- the plan ----------
/**
 * flats: [{ label, pts: [[x, y, z], ...], g }], where g tells rooms apart that were seen one after the other; boxes: [{ label, x, y, z0, w, d, h, ax: [x, y] }] where ax is the direction of w.
 * `turn` keeps an angle from an earlier scan; without it the rooms are turned so that their walls run straight.
 * Returns { rooms, things, turn }, and two lists for showing them in the real room: `seen` has the corners of every room where the
 * headset sees them (and `from`, the corner at which each wall of the plan starts), `shown` has every piece with its boxes.
 */
export function plan(flats, boxes, { turn = null } = {}) {
  const wallish = (l) => /wall/.test(l) && !/art/.test(l), of = (l) => flats.filter((f) => f.label === l), up = flats.filter((f) => wallish(f.label)).map((f) => ({ ...stand(f), g: f.g })).filter((w) => w.z1 - w.z0 > 0.5);
  const mid = (f) => { const b = around(f.pts); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }, level = (f) => f.pts.reduce((s, p) => s + p[2], 0) / f.pts.length;
  let ways = loops(up);
  // a floor whose walls are missing is a room all the same
  const span = (p) => { const b = around(p); return { b, a: (b[2] - b[0]) * (b[3] - b[1]) }; }, shared = (p, q) => Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])) * Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1]));
  const known = (f) => ways.some((w) => { const o = w.map((q) => q.a), x = span(f.pts), y = span(o); return inside(mid(f), o) || shared(x.b, y.b) > 0.5 * Math.min(x.a, y.a); });
  ways = [...ways, ...of('floor').filter((f) => !known(f)).map((f) => { let p = f.pts.map((q) => q.slice(0, 2)); if (dist(p[0], p.at(-1)) < 0.01) p = p.slice(0, -1); if (area2(p) < 0) p.reverse(); return p.map((a, i) => { const b = p[(i + 1) % p.length]; return { a, b, len: dist(a, b), z0: level(f), z1: level(f) + 2.5, bare: true }; }); }).filter((w) => w.length > 2 && area2(w.map((s) => s.a)) > 0.8)];
  if (!ways.length) return { rooms: [], things: [], turn: turn ?? 0, seen: [], shown: [] };
  if (turn == null) { turn = -grain(ways.flat()); const b = around(ways.flat().map((w) => rot(w.a, turn))); if (b[2] - b[0] > (b[3] - b[1]) * 1.05) turn += Math.PI / 2; }
  const T = (p) => rot(p, turn), seen = [];
  const rooms = ways.map((way) => {
    const raw = cornersOf(way), sure = square(raw.map(T)), keep = tidy(sure), pts = keep.map((k) => k.p), b = around(pts), c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], poly = raw;
    const fl = of('floor').find((f) => inside(mid(f), poly)) ?? null, z0 = fl ? level(fl) : Math.min(...way.map((w) => w.z0)), ce = of('ceiling').find((f) => inside(mid(f), poly)), z1 = ce ? level(ce) : Math.max(...way.map((w) => w.z1));
    seen.push({ pts: raw, z0, z1, from: keep.map((k) => k.i) });
    return { id: newId(), name: 'Room', pts: pts.map((p) => sub(p, c).map(round)), x: round(c[0]), y: round(c[1]), turn: 0, roof: way.some((w) => w.bare) && !ce ? null : round(clamp(z1 - z0, 1, 20)), holes: [] };
  });
  // doors and windows go into the wall they are closest to
  for (const f of flats) {
    if (f.label !== 'door' && f.label !== 'window') continue; const s = stand(f), a = T(s.a), b = T(s.b), c = mulp(add(a, b), 0.5); let best = null;
    rooms.forEach((r, k) => { for (const w of walls(r)) { if (skew(angle(a, b), angle(w.a, w.b)) > 16 * DEG || w.len < 0.3) continue; const d = toWall(c, w.a, w.b).d; if (d < 0.3 && d < (best?.d ?? 9)) best = { d, r, w, k }; } }); if (!best) continue;
    const { r, w, k } = best, z0 = seen[k].z0, l = [a, b].map((p) => dotp(sub(p, w.a), w.dir)), lo = clamp(Math.min(...l), 0, w.len), hi = clamp(Math.max(...l), 0, w.len); if (hi - lo < 0.25) continue;
    const h = { id: newId(), kind: f.label, wall: w.i, at: round(lo), w: round(hi - lo), h: round(Math.max(0.2, s.z1 - Math.max(z0, s.z0))), sill: f.label === 'door' ? 0 : round(Math.max(0, s.z0 - z0)), flip: false, away: false };
    const same = r.holes.find((o) => o.wall === h.wall && Math.min(o.at + o.w, h.at + h.w) - Math.max(o.at, h.at) > 0.5 * Math.min(o.w, h.w)); if (same) { if (h.kind === 'door' && same.kind !== 'door') Object.assign(same, h, { id: same.id }); } else r.holes.push(h);
  }
  // furniture
  const homeOf = (p) => rooms.findIndex((r) => inside(p, outline(r)));
  let things = boxes.filter((b) => !/global|mesh|wall|floor|ceiling|door|window/.test(b.label) && Math.max(b.w, b.d) > 0.12).map((b) => { const p = T([b.x, b.y]); let i = homeOf(p); if (i < 0) i = rooms.findIndex((r) => outline(r).some((a, k, all) => toWall(p, a, all[(k + 1) % all.length]).d < 0.25)); return i < 0 ? null : piece({ ...b, x: p[0], y: p[1], ax: T(b.ax), src: b }, rooms[i], seen[i].z0); }).filter(Boolean);
  things = joinSofas(things);
  // what stands on a table isn't part of a floor plan
  const under = (t) => things.some((o) => o !== t && o.low < 0.25 && o.h > 0.2 && corners(o).some((q) => inside([t.x, t.y], q)));
  things = things.filter((t) => t.low < 0.25 || (!under(t) && t.kind === 'tv' && t.w > 0.5));
  // scans are a few centimetres off, so pieces that are nearly at a wall, or a little inside it, end up against it
  for (const t of things) { const i = homeOf([t.x, t.y]); if (i >= 0) { const m = snap({ rooms: [rooms[i]], things: [] }, t, 0.13); t.x = round(t.x + m[0]); t.y = round(t.y + m[1]); } }
  // a real door has room to open; the headset doesn't say how, so this takes the way in which it hits nothing
  for (const r of rooms) for (const h of r.holes) if (h.kind === 'door') { const hits = (o) => { const s = swing(r, { ...h, ...o }); return things.reduce((n, t) => n + corners(t).reduce((m, p) => m + Math.max(0, overlap(p, s) - 0.02), 0), 0) + (o.away ? 0.001 : 0) + (rooms.some((q) => q !== r && s.slice(1).some((p) => inside(p, outline(q)))) ? 0.0005 : 0); }; Object.assign(h, [{ flip: false, away: false }, { flip: true, away: false }, { flip: false, away: true }, { flip: true, away: true }].reduce((x, o) => (hits(o) < hits(x) - 1e-6 ? o : x))); }
  // the same door seen from two rooms swings only once
  rooms.forEach((r, i) => { for (const h of r.holes) if (h.kind === 'door') for (const q of rooms.slice(0, i)) for (const o of q.holes) if (o.kind === 'door') { const at = (x, y) => { const w = walls(x)[y.wall]; return add(w.a, mulp(w.dir, y.at + y.w / 2)); }; if (dist(at(r, h), at(q, o)) < 0.6) h.kind = 'gap'; } });
  // names people would give them
  const count = {}; for (const r of rooms) { const has = (re) => things.some((t) => re.test(t.kind) && inside([t.x, t.y], outline(r))), n = has(/^bed(90|140|150|180)$/) ? 'Bedroom' : has(/sofa/) ? 'Living room' : has(/desk/) ? 'Study' : 'Room'; count[n] = (count[n] ?? 0) + 1; r.name = count[n] > 1 ? `${n} ${count[n]}` : n; }
  const shown = things.map((t) => ({ t, of: t.of })); for (const t of things) { delete t.low; delete t.of; }
  return { rooms, things, turn, seen, shown };
}

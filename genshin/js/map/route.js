// Plans a run through points of the map: what to take, in which order, and where a teleport is quicker than running.
// Pure functions. A run is plain data and can be kept as JSON. Places are map units, one unit is one metre, y grows to the south.
// Points may look like the app's ({ id, k, x, y, area, sign, floor }) or like the official map's ({ labelId, areaId, iconSign, groupId, floorId }).

/** What things cost. Rough averages, not measured; each one can be changed per call. */
export const RULES = {
  speed: 5.5, // metres per second along the straight line: running with the usual climbing and gliding in it
  stop: 20, // seconds at every point: a short fight, opening it. A number, or a function of the point
  hop: 20, // seconds for a teleport: about 12 for choosing it on the map, about 8 for loading
  swim: 60, // metres of deep water he can cross in one go. More than that is only planned if nothing else is left
  cave: 30, // seconds for finding the way into or out of a cave when its entrance isn't known
  floor: 10, // seconds for getting to another floor of the same cave
  near: 15, // a run should stay where he is: while planning, a teleport counts as one second longer for so many metres. Not in the times shown; 0 = doesn't matter
  calm: 20, // a new order has to save so many seconds before he is told about it
};
const WAY = { 2: 'Statue of The Seven', 3: 'waypoint', 154: 'domain' };
const NEVER = 900; // seconds that a way over too much water counts for while planning
const DIVE = 500; // so far from a place under water the sea is no obstacle, he dives there
const WIDE = 1500; // a "cave" wider than this is none: one of the map's is the whole sea of Fontaine
const NEAR = 60, PAST = 30; // a landmark counts so close to the stop, or so close to the way there
const dist = (a, b) => { const x = a.x - b.x, y = a.y - b.y; return Math.sqrt(x * x + y * y); };
/** A list of ids, a Set of ids or a test function: always a test function. */
const test = (v, other = false) => { if (typeof v === 'function') return v; if (!v) return () => other; const s = v instanceof Set ? v : new Set(v); return (p) => s.has(p.id); };
/** What a teleport far away counts for while planning. */
const away = (a, port, { near }) => (near ? dist(a, port) / near : 0);
/** Always the same "random" numbers, so that the same question gets the same answer. */
const dice = (s) => (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor((s / 4294967296) * n); };

/** The same few fields, whichever shape a point has. cave: 0 = outside; the open sea (sign 2) is no cave. */
function place(p, caves) {
  const sign = p.sign ?? p.iconSign ?? 0, floor = p.floor ?? p.floorId ?? 0;
  return { id: p.id, x: p.x, y: p.y, k: p.k ?? p.labelId ?? 0, sign, floor, cave: (sign !== 2 && (p.cave ?? p.groupId ?? caves?.[floor] ?? -floor)) || 0 };
}

/** Seconds on foot from a to b, Infinity if that can't be less than `most`. way: gets the cave entrances on the way, and `extra`: seconds that only count for planning. */
function walker({ speed, swim, cave, floor }, doors, water) {
  let extra = 0; const none = [null], sea = (a, b, m) => { extra = 0; if (!water || ((a.sign === 2 || b.sign === 2) && m < DIVE)) return 0; const w = water(a.x, a.y, b.x, b.y) * m; if (w > swim) extra = NEVER; return w / speed + extra; };
  return (a, b, most = Infinity, way = null) => {
    const m = dist(a, b); if (m / speed >= most) return Infinity;
    if (a.cave === b.cave) { extra = 0; const s = m / speed + (!a.cave ? sea(a, b, m) : a.floor === b.floor ? 0 : floor); if (way) way.extra = extra; return s < most ? s : Infinity; }
    const outs = doors[a.cave] ?? none, ins = doors[b.cave] ?? none, lost = (a.cave && outs === none ? cave : 0) + (b.cave && ins === none ? cave : 0); let best = most;
    for (const d of outs) for (const e of ins) {
      const p = d ?? a, q = e ?? b, r = dist(p, q); let s = lost + ((d ? dist(a, d) : 0) + r + (e ? dist(e, b) : 0)) / speed;
      if (s < best && (s += sea(p, q, r)) < best) { best = s; if (way) { way.out = d; way.into = e; way.extra = extra; } }
    }
    return best < most ? best : Infinity;
  };
}

/** Finds good orders, always beginning with node 0, the start. The points of a cave stay together. Works on what table() gives. */
function solver({ c, n, nodes, check }) {
  const cave = nodes.map((p, i) => (i && p.cave) || 0), price = new Float64Array(n), after = new Int32Array(n), inn = new Uint8Array(n), held = new Map(), roll = dice(7);
  const cost = (t) => { let s = 0; for (let i = 1; i < t.length; i++) s += c[t[i - 1] * n + t[i]]; return s; };
  const same = (a, b) => (b >= 0 && cave[a] && cave[a] === cave[b] ? 1 : 0), leg = (a, b) => (b === undefined ? 0 : c[a * n + b]);
  /** Looks at one gap (between a and b, b = -1: at the end) for point u. */
  function look(u, a, b) {
    const s = b < 0 ? c[a * n + u] : c[a * n + u] + c[u * n + b] - c[a * n + b]; if (s >= price[u]) return;
    const g = cave[u]; if (same(a, b) ? g !== cave[a] : g && held.get(g) && g !== cave[a] && (b < 0 || g !== cave[b])) return; // would enter a cave twice
    price[u] = s; after[u] = a;
  }
  const scan = (t, u) => { price[u] = Infinity; for (let i = 0; i < t.length; i++) look(u, t[i], i + 1 < t.length ? t[i + 1] : -1); };
  /** Adds the cheapest point again and again while the budget lasts. first: a point that has to come in. */
  function fill(t, most, limit, first = 0) {
    for (let i = 1; i < t.length; i++) check(t[i - 1], t[i]);
    const rest = []; let time = cost(t), v = first; inn.fill(0); held.clear(); for (const u of t) { inn[u] = 1; held.set(cave[u], 1); }
    for (let u = 1; u < n; u++) if (!inn[u]) { rest.push(u); scan(t, u); if (!first && (!v || price[u] < price[v])) v = u; }
    while (v && t.length <= most && time + price[v] <= limit) {
      const a = after[v], i = t.indexOf(a) + 1, b = i < t.length ? t[i] : -1, x = check(a, v), y = b >= 0 && check(v, b);
      if (x || y) { scan(t, v); if (!first) for (const u of rest) if (price[u] < price[v]) v = u; continue; }
      const opens = cave[v] && !held.get(cave[v]); let w = 0, k = 0; first = 0; time += price[v]; t.splice(i, 0, v); held.set(cave[v], 1);
      for (const u of rest) { if (u === v) continue; rest[k++] = u; if (after[u] === a || (opens && cave[u] === cave[v])) scan(t, u); else { look(u, a, v); look(u, v, b); } if (!w || price[u] < price[w]) w = u; }
      rest.length = k; v = w;
    }
    return time;
  }
  /** Turns pieces round and moves them elsewhere until nothing gets quicker. In long orders only short pieces are moved, or the end to the front. */
  function improve(t) {
    const m = t.length - 1, F = new Float64Array(m + 1), B = new Float64Array(m + 1), long = m > 90 ? 3 : m; let i = 0, quiet = 0, fresh = true;
    while (quiet < m) {
      if (fresh) for (let k = 2; k <= m; k++) { F[k] = F[k - 1] + leg(t[k - 1], t[k]); B[k] = B[k - 1] + leg(t[k], t[k - 1]); }
      fresh = false; i = (i % m) + 1; let best = -1e-6, move = null; const o = t[i - 1], a = t[i], oa = leg(o, a);
      for (let j = i; j <= m; j++) {
        const b = t[j], e = t[j + 1], fore = F[j] - F[i], back = B[j] - B[i], was = oa + leg(b, e);
        if (j > i) { const d = leg(o, b) + back + leg(a, e) - was - fore; if (d < best && same(o, b) + same(a, e ?? -1) >= same(o, a) + same(b, e ?? -1)) { best = d; move = [j, -1, 1]; } }
        const big = j - i >= long; if (big && j < m) continue; const off = (j < m ? leg(o, e) : 0) - was;
        for (let p = 0; p <= (big ? 0 : m); p++) {
          if (p >= i - 1 && p <= j) continue; const x = t[p], y = t[p + 1], gap = leg(x, y);
          for (let r = 0; r < 2; r++) {
            const u = r ? b : a, v = r ? a : b, d = off + leg(x, u) + leg(v, y) - gap + (r ? back - fore : 0);
            if (d < best && same(o, e ?? -1) + same(x, u) + same(v, y ?? -1) >= same(o, a) + same(b, e ?? -1) + same(x, y ?? -1)) { best = d; move = [j, p, r]; }
          }
        }
      }
      if (!move) { quiet++; continue; } const [j, p, r] = move, b = t[j], e = t[j + 1], x = t[p], y = t[p + 1];
      const news = p < 0 ? [[o, b], [a, e]] : [[o, e], [x, r ? b : a], [r ? a : b, y]]; if (news.map((q) => q[1] !== undefined && check(q[0], q[1])).some(Boolean)) { i--; continue; }
      const s = t.splice(i, j - i + 1); if (r) s.reverse(); t.splice(p < 0 ? i : p < i ? p + 1 : p + 1 - s.length, 0, ...s); quiet = 0; fresh = true;
    }
    return t;
  }
  /** Takes pieces out near each other and puts the cheapest points back in, many times; keeps what is better. */
  function search(t, most, limit, rounds) {
    let now = t, time = cost(t), best = t, least = time;
    for (let r = 0; r < rounds; r++) {
      const q = now.slice(), v = q[1 + roll(q.length - 1)], free = most < n - 1 || limit < Infinity, gone = [];
      for (let k = roll(3); k >= 0 && q.length > 2; k--) { let at = 1, d = Infinity; for (let i = 1; i < q.length; i++) if (c[v * n + q[i]] < d) { d = c[v * n + q[i]]; at = i; } const len = 1 + roll(Math.min(10, q.length - 2)); gone.push(...q.splice(Math.max(1, Math.min(at - roll(len), q.length - len)), len)); }
      let extra = roll(3) || !gone.length ? 0 : free ? 1 + roll(n - 1) : gone[roll(gone.length)]; if (q.includes(extra)) extra = 0;
      const s = fill(q, most, limit, extra), more = q.length - now.length; if (more < 0 || (!more && s > time + 15 * (1 - r / rounds) * roll(100) / 100)) continue;
      now = q; time = s; if (q.length > best.length || (q.length === best.length && s < least - 1e-6)) { best = q; least = s; }
    }
    return best;
  }
  /** The points a run through a crowded place would start with, the most crowded place first. */
  function crowds(size) {
    const all = []; for (let u = 1; u < n; u++) { let a = u, s = c[u]; inn.fill(0); inn[u] = 1; for (let k = 1; k < size;) { let b = 0, d = Infinity; for (let v = 1; v < n; v++) if (!inn[v] && c[a * n + v] < d) { d = c[a * n + v]; b = v; } if (!b) break; if (check(a, b)) continue; inn[b] = 1; s += d; a = b; k++; } all.push([s, u]); }
    return all.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((a) => a[1]);
  }
  return { cost, fill, improve, search, crowds };
}

/** The places (first the start, or null), how long the quickest teleport to each takes, and the way on foot. */
function field(from, list, ground) {
  const { rules, doors, water } = ground, nodes = [from, ...list];
  return { nodes, n: nodes.length, ground, hop: nodes.map((p) => (p?.port ? rules.hop + p.port.seconds + p.port.extra : Infinity)), walk: walker(rules, doors, water) };
}
/**
 * Adds all the times: c = n x n seconds. Where there is water they are too short at first; check(a, b) corrects one pair and says if it changed.
 * So the map is only asked about pairs that are about to be used.
 */
function table(f) {
  const { nodes, n, hop, walk, ground: { rules, doors, water } } = f, c = new Float64Array(n * n), known = new Uint8Array(water ? n * n : 0), dry = walker(rules, doors);
  function set(i, j, feet) {
    const a = nodes[i], b = nodes[j], to = hop[j] + (a && b.port ? away(a, b.port, rules) : 0), back = !i ? 0 : a.port ? hop[i] + away(b, a.port, rules) : Infinity, w = a ? feet(a, b, Math.max(to, back)) : b.port ? Infinity : 0;
    c[i * n + j] = Math.min(w, to) + b.stay; if (i) c[j * n + i] = Math.min(w, back) + a.stay;
  }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) set(i, j, dry);
  return { ...f, c, check: !water ? () => false : (a, b) => { const i = Math.min(a, b), j = Math.max(a, b), k = i * n + j; if (known[k]) return false; known[k] = 1; const x = c[k], y = c[j * n + i]; set(i, j, walk); return c[k] !== x || c[j * n + i] !== y; } };
}

/** Turns an order into stops with everything he has to know. keep: how he was told to get to the first one. */
function legs(order, { nodes, hop, walk }, ground, keep = null) {
  const { rules, marks } = ground, stops = []; let seconds = 0;
  for (let i = 1; i < order.length; i++) {
    const a = nodes[order[i - 1]], b = nodes[order[i]], way = {}, port = b.port, w = a ? walk(a, b, Infinity, way) : port ? Infinity : 0, h = hop[order[i]], more = a && port ? away(a, port, rules) : 0;
    const tele = w > h + more + (i > 1 || !keep || keep.id !== b.id ? 0 : keep.by === 'walk' ? rules.calm / 2 : -rules.calm / 2), start = tele ? port : a, inside = {}; if (tele) walk(port, b, Infinity, inside);
    const { out, into } = tele ? inside : way, path = [...(a ? [{ x: a.x, y: a.y }] : []), ...(tele ? [{ x: port.x, y: port.y, id: port.id, tele: port.name, under: port.cave > 0 }] : []), ...(out ? [{ x: out.x, y: out.y, door: 'out' }] : []), ...(into ? [{ x: into.x, y: into.y, door: 'in' }] : []), { x: b.x, y: b.y }];
    let metres = 0; for (let k = path.length - 1; k > 0 && !path[k].tele; k--) metres += dist(path[k], path[k - 1]);
    const s = { ...b, by: tele ? 'teleport' : 'walk', ...(tele ? { via: port.id } : {}), metres: Math.round(metres), seconds: (tele ? h - port.extra : w - (way.extra ?? 0)) + b.stay, path };
    if (b.cave && start && start.cave !== b.cave) s.enter = true; if (start?.cave && start.cave !== b.cave) s.leave = true; if (start && b.cave && start.cave === b.cave && start.floor !== b.floor) s.climb = true;
    const over = tele ? port.extra : way.extra; if (over) { const [p, q] = path.slice(-2 - (into ? 1 : 0)); s.deep = Math.round(ground.water(p.x, p.y, q.x, q.y) * dist(p, q)); }
    const mark = landmark(path.at(-2), b, marks); if (mark) s.mark = mark; stops.push(s); seconds += s.seconds;
  }
  return { stops, seconds };
}
/** Something he can see: right where he has to go, or on the way there. */
function landmark(a, b, marks) {
  const l = a ? dist(a, b) : 0, passed = (m) => { if (!l) return false; const x = (b.x - a.x) / l, y = (b.y - a.y) / l, along = ((m.x - a.x) * x + (m.y - a.y) * y) / l; return along > 0.15 && along < 0.85 && Math.abs((m.x - a.x) * y - (m.y - a.y) * x) < PAST; };
  let near = null, past = null; for (const m of marks) { if (m.cave !== b.cave || (a && dist(a, m) < PAST)) continue; const d = dist(m, b); if (d < (near ? dist(near, b) : NEAR)) near = m; if (passed(m) && (!past || d < dist(past, b))) past = m; }
  const m = near ?? past; return m && { name: m.name, x: m.x, y: m.y, how: passed(m) ? 'past' : 'near' };
}

/** What is known about the ground, from the options of route() and region(). */
function survey(points, o) {
  const caves = Object.fromEntries((o.floors ?? []).map((f) => [f.id, f.group])), rules = Object.fromEntries(Object.entries(RULES).map(([k, v]) => [k, o[k] ?? v])), shut = test(o.blocked), open = test(o.unlocked, true), stay = typeof rules.stop === 'function' ? rules.stop : () => rules.stop;
  const all = points.filter((p) => !shut(p)).map((p) => { const q = place(p, caves); return { ...q, stay: stay(p) + (q.sign === 1 && !q.cave ? rules.cave : 0) }; }).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)), list = all.filter((p, i) => !i || p.id !== all[i - 1].id);
  const box = new Map(); for (const p of list) if (p.cave) { const b = box.get(p.cave); if (!b) box.set(p.cave, [p.x, p.y, p.x, p.y]); else { b[0] = Math.min(b[0], p.x); b[1] = Math.min(b[1], p.y); b[2] = Math.max(b[2], p.x); b[3] = Math.max(b[3], p.y); } }
  const wide = new Set([...box].filter(([, b]) => Math.max(b[2] - b[0], b[3] - b[1]) > WIDE).map(([g]) => g)), fit = (p) => { if (wide.has(p.cave)) p.cave = 0; return p; };
  const doors = {}; for (const p of o.doors ?? []) { const q = place(p, caves), g = q.cave; if (g && box.has(g)) (doors[g] ??= []).push({ x: q.x, y: q.y }); }
  const named = (p) => { const q = fit(place(p, caves)); return { ...q, name: p.name ?? WAY[q.k] ?? 'teleport point' }; };
  const ways = (o.teleports ?? []).filter((t) => !shut(t) && open(t)).map(named), marks = (o.landmarks ?? o.teleports ?? []).filter((m) => m.name || WAY[m.k ?? m.labelId]).map(named);
  return { list: list.map(fit), ways, marks, caves, fit, ground: ground({ rules: { ...rules, stop: typeof rules.stop === 'function' ? RULES.stop : rules.stop }, doors, marks: [], floors: Object.fromEntries(Object.entries(caves).filter(([, c]) => box.has(c) && !wide.has(c))) }, o.water) };
}
/** `water` is a function: it stays with the run, but isn't written down when the run is kept as JSON. */
const ground = (g, water) => (water ? Object.defineProperty({ ...g }, 'water', { value: water }) : { ...g });

/** Finds the quickest teleport for every point. */
function ports(list, ways, g) {
  const walk = walker(g.rules, g.doors, g.water), far = new Float64Array(ways.length);
  for (const p of list) {
    let best = Infinity, port = null, extra = 0; const way = {}; ways.forEach((t, i) => { far[i] = dist(t, p); });
    for (;;) { let i = 0; for (let k = 1; k < far.length; k++) if (far[k] < far[i]) i = k; if (!(far[i] / g.rules.speed < best)) break; far[i] = Infinity; const s = walk(ways[i], p, best, way); if (s < best) { best = s; port = ways[i]; extra = way.extra; } } // the nearest ones first
    if (port) p.port = { id: port.id, x: port.x, y: port.y, k: port.k, sign: port.sign, floor: port.floor, cave: port.cave, name: port.name, seconds: best - extra, extra };
  }
}
const around = (marks, ps) => marks.filter((m) => ps.some((p) => p && dist(p, m) < 400)).map(({ x, y, cave, name }) => ({ x, y, cave, name }));

/**
 * A run through the points, starting at `from`: { x, y } or a point of the map such as the teleport he used (null: anywhere).
 * options: teleports, unlocked and blocked (ids or a test), floors (land.floors), doors (cave mouths), landmarks, budget { count, minutes },
 * water(x0, y0, x1, y1) = share of deep water on the line, and everything in RULES. landmarks: points with a name; without it the teleports are used.
 * Gives { from, stops: [{ id, x, y, by, via, metres, seconds, path, mark ... }], seconds, got, skipped }. A stop's seconds are for getting there and opening it.
 */
export function route(points, from, options = {}) {
  const { list, ways, marks, caves, fit, ground: g } = survey(points, options), { count = Infinity, minutes = Infinity } = options.budget ?? {}, start = from ? fit(place(from, caves)) : null;
  let some = list; if (some.length > 400 && (count < some.length || minutes < Infinity) && start) some = [...some].sort((a, b) => dist(a, start) - dist(b, start) || (a.id < b.id ? -1 : 1)).slice(0, 400);
  ports(some, ways, g); let f = table(field(start, some, g)), s = solver(f); const { n } = f, most = Math.min(count, n - 1), limit = minutes * 60;
  let best = [0]; s.fill(best, most, limit); const better = (a, b) => a.length > b.length || (a.length === b.length && s.cost(a) < s.cost(b) - 1e-6);
  if (most < n - 1 || limit < Infinity) {
    // begin in the most crowded places too; what these first tries use is all that the long search looks at
    const seen = new Set(best); let tries = 0; for (const u of s.crowds(Math.min(8, most))) { if (seen.has(u)) continue; const t = [0]; s.fill(t, most, limit, u); for (const v of t) seen.add(v); if (better(t, best)) best = t; if (++tries >= 8) break; }
    const use = [...seen].filter(Boolean).sort((a, b) => a - b), now = new Map(use.map((v, i) => [v, i + 1])); best = best.map((v) => now.get(v) ?? 0); f = table(field(start, use.map((v) => f.nodes[v]), g)); s = solver(f);
  }
  if (best.length > 2) { best = s.search(best, most, limit, best.length > 90 ? 900 : 300); s.improve(best); }
  // what was added for teleports far away isn't real time: fill it up
  const real = (t) => legs(t, f, g).seconds;
  if (limit < Infinity) for (let k = 0; k < 4; k++) { const more = [...best]; s.fill(more, most, limit + s.cost(best) - real(best)); if (more.length === best.length) break; const t = s.improve([...more]); best = real(t) <= limit ? t : more; }
  g.marks = around(marks, [start, ...best.slice(1).map((i) => f.nodes[i])]);
  const way = legs(best, f, g); return { from: start, ...way, least: way.seconds, got: [], skipped: [], ground: g };
}

/**
 * The rest of a run from where he is now. here: { x, y }, a stop or a teleport; done: ids to leave out (a list, a Set or a test).
 * Always hand in the run that came back the last time: then two nearly equal orders don't take turns. options.water: needed again if the run was kept as JSON.
 */
export function next(run, here = null, done = null, options = {}) {
  const gone = test(done), left = run.stops.filter((s) => !gone(s)), g = ground(run.ground, options.water ?? run.ground.water), calm = options.calm ?? g.rules.calm, from = here ? place(here, g.floors) : run.from, was = run.stops[0];
  if (!left.length) return { ...run, from, stops: [], seconds: 0, least: 0, ground: g };
  // least: the shortest time this order ever had. As long as he stays close to it nothing has to be compared
  const f = field(from, left, g), old = [0, ...left.map((_, i) => i + 1)], as = legs(old, f, g, left[0] === was && here ? was : null), plan = run.least - run.seconds + left.reduce((a, s) => a + s.seconds, 0), least = Math.min(plan, as.seconds);
  if (calm && as.seconds < plan + calm / 2) return { ...run, from, ...as, least, ground: g };
  const w = table(f), s = solver(w); for (let i = 1; i < old.length; i++) w.check(old[i - 1], old[i]); const fresh = s.improve([...old]);
  if (s.cost(fresh) >= s.cost(old) - calm) return { ...run, from, ...as, least, ground: g };
  const way = legs(fresh, f, g); return { ...run, from, ...way, least: way.seconds, ground: g };
}
/** "Got it": he took the first stop and stands there now. */
export const got = (run, options) => step(run, run.stops[0], 'got', options);
/** "Skip": he leaves the first stop out. there: false if he never went to it, so the next words start from the place before. */
export const skip = (run, there = true, options = undefined) => step(run, there ? run.stops[0] : null, 'skipped', options);
/** "I'm somewhere else": here is the teleport he tapped. The rest gets the best order from there. */
export const elsewhere = (run, here, options = {}) => next(run, here, null, { ...options, calm: 0 });
function step(run, here, list, options) { const s = run.stops[0]; return s ? { ...next(run, here, [s.id], options), [list]: [...run[list], s.id] } : run; }

/**
 * A big job cut into runs of about `minutes` (20): every point of a region (its number) or of a box [x0, y0, x1, y1] is in exactly one of them.
 * Each run starts at a teleport and has the shape route() gives; neighbours follow each other. options: as for route().
 */
export function region(points, where, options = {}) {
  const inside = Array.isArray(where) ? (p) => p.x >= where[0] && p.y >= where[1] && p.x <= where[2] && p.y <= where[3] : (p) => (p.area ?? p.areaId) === where, some = points.filter(inside);
  if (some.length > 900) { const xs = some.map((p) => p.x), ys = some.map((p) => p.y), lo = [xs, ys].map((v) => v.reduce((a, b) => Math.min(a, b))), hi = [xs, ys].map((v) => v.reduce((a, b) => Math.max(a, b))), k = hi[0] - lo[0] > hi[1] - lo[1] ? 'x' : 'y', cut = some.map((p) => p[k]).sort((a, b) => a - b)[some.length >> 1], a = some.filter((p) => p[k] < cut), b = some.filter((p) => p[k] >= cut); if (a.length && b.length) return [a, b].flatMap((l) => region(l, [-Infinity, -Infinity, Infinity, Infinity], options)); }
  const { list, ways, marks, ground: g } = survey(some, options), aim = (options.minutes ?? 20) * 60; if (!list.length) return []; ports(list, ways, g);
  // one long tour through everything
  const f = table(field(null, list, g)), { n } = f, s = solver(f), first = [0]; s.fill(first, n - 1, Infinity); const t = s.search(first, n - 1, Infinity, 3000), m = t.length - 1;
  // cut it where that costs least: near the wanted length, and not in the middle of a cave
  const sum = new Float64Array(m + 1), least = new Float64Array(m + 1).fill(Infinity), cut = new Int32Array(m + 1); least[0] = 0; const all = legs(t, f, g).stops; for (let i = 1; i <= m; i++) sum[i] = sum[i - 1] + all[i - 1].seconds;
  for (let j = 1; j <= m; j++) for (let i = j; i > 0; i--) { const p = f.nodes[t[i]], time = (p.port ? g.rules.hop + p.port.seconds : 0) + p.stay + sum[j] - sum[i]; if (time > 2 * aim && i < j) break; const split = i > 1 && p.cave && p.cave === f.nodes[t[i - 1]].cave ? 600 : 0, v = least[i - 1] + time + (time - aim) ** 2 / aim + split; if (v < least[j]) { least[j] = v; cut[j] = i; } }
  const runs = []; for (let j = m; j > 0; j = cut[j] - 1) runs.unshift(t.slice(cut[j], j + 1).map((i) => f.nodes[i]));
  return runs.map((ps) => { const q = table(field(null, ps, g)), z = solver(q), o = [0, ...ps.map((_, i) => i + 1)]; for (let i = 1; i < o.length; i++) q.check(o[i - 1], o[i]); const own = ground({ ...g, marks: around(marks, ps) }, g.water); const way = legs(z.improve(o), q, own); return { from: null, ...way, least: way.seconds, got: [], skipped: [], ground: own }; });
}

const WORDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const word = (a, b) => WORDS[Math.round((Math.atan2(b.x - a.x, a.y - b.y) * 4) / Math.PI + 8) % 8];
const span = (m) => (m < 995 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`), far = (a, b) => `${span(dist(a, b))} ${word(a, b)}`;
/** A stop in plain words, short. before: where he is (the stop before, or the teleport he used), if it isn't where the run thought. */
export function say(stop, before = null) {
  if (!stop) return '';
  const way = [...stop.path], out = [], { mark } = stop, more = []; if (before && !way[0].tele) way[0] = before; else if (before) way.unshift(before);
  way.forEach((p, i) => {
    const a = way[i - 1], m = a ? dist(a, p) : 0;
    if (p.tele) out.push(`teleport to the ${p.under ? 'underground ' : ''}${p.tele}${a ? ` ${far(a, p)} of here` : ''}`);
    else if (p.door) out.push(m < 8 ? `${p.door === 'in' ? 'into' : 'out of'} the cave right here` : `${far(a, p)} ${p.door === 'in' ? 'to the cave entrance' : 'to the way out of the cave'}`);
    else if (m >= 8) out.push(far(a, p)); else if (a?.tele) out[out.length - 1] += ', it is right there'; else if (a && out.length < 1) out.push('right here');
  });
  if (!out.length) out.push('start at the point on the map');
  if (stop.enter && !way.some((p) => p.door === 'in')) more.push('inside a cave'); else if (stop.sign === 1 && !stop.cave) more.push('underground'); else if (stop.climb) more.push('on another floor'); else if (stop.sign === 2) more.push('under water');
  if (stop.deep) more.push(`over ${span(stop.deep)} of deep water`);
  if (mark && stop.metres >= 40 && !way.some((p) => p.tele && dist(p, mark) < 5)) more.push(mark.how === 'past' ? `past the ${mark.name}` : dist(mark, stop) < 20 ? `right at the ${mark.name}` : `${far(mark, stop)} of the ${mark.name}`);
  const text = [out.join(', then '), ...more].join(', '); return text[0].toUpperCase() + text.slice(1);
}

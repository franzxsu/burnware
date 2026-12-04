/* ============================================================
   Genesis, part 5: kinds of world. Each one only sets the stage
   (is there ground? is it endless? where do you wake up?); what
   actually stands on that stage is grown by the grammar, so two
   seeds of the same kind still look nothing alike.
   ============================================================ */
const hgtJS = (H) => new Function('S', heightCode(H).j + '\nreturn hgt;')(S);
/* how steep the land gets, so rays never step through a hillside */
function slopeK(H) {
  const h = hgtJS(H), r = Rng('slope' + H.off.join()); let g = [];
  for (let i = 0; i < 300; i++) { const x = r.range(-300, 300), z = r.range(-300, 300), e = 0.4; g.push(Math.hypot(h(x + e, z) - h(x - e, z), h(x, z + e) - h(x, z - e)) / (2 * e)); }
  g.sort((a, b) => a - b); const s = g[Math.floor(g.length * 0.97)] * 1.25;
  return q4(clamp(0.92 / Math.sqrt(1 + s * s), 0.18, 0.92));
}
const Worlds = {
  fractal(r, ctx) {
    const kind = r.weighted({ kif: 5, mbx: 2, apo: 1.5 });
    if (kind === 'apo') return { shape: { t: 'scl', s: q4(r.range(7, 15)), c: Gram.apo(r) }, spawn: { kind: 'inside', box: 40 }, walk: false };
    const size = r.range(14, 32); let n = Gram.fit(kind === 'kif' ? Gram.kifs(r, ctx) : Gram.mbox(r, ctx), size), walk = false, spawn = { kind: 'around', R: size };
    if (kind === 'kif' && r.chance(0.25)) { const c = q4(size * r.range(2.2, 3)); n = { t: 'rep', cell: [c, c, c], c: n }; spawn = { kind: 'inside', box: c * 1.5 }; }
    else if (r.chance(0.35)) { n = { t: 'un', a: n, b: { t: r.chance(0.5) ? 'wat' : 'pln', h: q4(-size * r.range(0.45, 0.85)), m: q4(r()) } }; walk = true; }
    return { shape: n, spawn, walk };
  },
  lattice(r, ctx) {
    const axes = r.weighted({ xyz: 3, xz: 3.5, x: 0.6, z: 0.8 }), c = r.range(7, 15);
    const cell = [0, 1, 2].map(i => (axes.includes(AX[i]) ? q4(c * r.range(0.85, 1.25)) : 0)), half = Math.min(...cell.filter(Boolean)) * 0.5;
    const floor = axes !== 'xyz' || r.chance(0.2);
    let unit = floor && r.chance(0.4) ? Gram.fit(Gram.tower(r, half * 0.7, ctx), half * r.range(0.5, 0.75)) : Gram.ornament(r, half * r.range(0.5, 0.78), ctx, 3);
    if (floor) unit = { t: 'tr', o: [0, q4(half * r.range(0.4, 0.8)), 0], c: unit };
    if (r.chance(0.45)) unit = { t: r.pick(['un', 'su', 'stair']), a: unit, b: { t: 'crs', w: q4(c * r.range(0.02, 0.06)), m: q4(r()) }, k: q4(c * 0.04), nn: 3 };
    const vary = r.chance(0.75) ? { rot: r.pick([0, 0.25, 1]), scl: r.chance(0.5) ? q4(r.range(0.2, 0.5)) : 0, mat: q4(r.range(0, 0.7)), skip: r.chance(0.4) ? q4(r.range(0.15, 0.5)) : 0, salt: q4(r.range(0, 99)) } : null;
    let n = { t: 'rep', cell, c: unit, vary };
    if (floor) n = { t: 'un', a: n, b: { t: r.chance(0.2) ? 'wat' : 'pln', h: 0, m: q4(r()) } };
    if (floor && r.chance(0.25)) n = { t: 'un', a: n, b: { t: 'rot', k: [1, 0, 0], a: q4(Math.PI), w: 0, c: { t: 'pln', h: q4(-c * r.range(1.2, 2.2)), m: q4(r()) } } };
    if (r.chance(0.18)) n = { t: 'wrp', a: q4(c * r.range(0.04, 0.1)), f: q4(r.range(0.25, 0.6) / c), ph: [r(), r(), r()].map(x => q4(x * 6)), w: ctx.motion ? q4(r.range(0.2, 0.6)) : 0, c: n };
    return { shape: n, spawn: floor ? { kind: 'floor', y: 0 } : { kind: 'inside', box: c * 3 }, walk: floor };
  },
  terrain(r, ctx) {
    const amp = r.range(4, 22);
    const H = { kind: r.weighted({ fbm: 3, ridge: 2.2, terrace: 1.6, mesa: 1.2, dunes: 1 }), oct: r.int(3, 6), amp: q4(amp), freq: q4(r.range(0.012, 0.045)), gain: q4(r.range(0.38, 0.56)), lac: q4(r.range(1.8, 2.3)), steps: q4(r.range(3, 9)), soft: q4(r.range(0.1, 0.6)), warp: r.chance(0.4) ? q4(r.range(0.4, 1.8)) : 0, off: [q4(r.range(-99, 99)), q4(r.range(-99, 99))] };
    let n = { t: 'ter', k: slopeK(H), m: q4(r()) };
    if (r.chance(0.75)) {
      const c = r.range(12, 28), s = c * r.range(0.1, 0.26), obj = Gram.ornament(r, s, ctx, 3);
      n = { t: 'un', a: n, b: { t: 'rep', cell: [q4(c), 0, q4(c * r.range(0.8, 1.25))], vary: { snap: true, rot: 1, scl: r.chance(0.6) ? 0.45 : 0, mat: q4(r.range(0, 0.5)), skip: q4(r.range(0.3, 0.8)), salt: q4(r.range(0, 99)) }, c: { t: 'tr', o: [0, q4(s * r.range(0.4, 0.8)), 0], c: obj } } };
    }
    if (r.chance(0.55)) n = { t: 'un', a: n, b: { t: 'wat', h: q4(amp * r.range(-0.45, 0.1)) } };
    if (r.chance(0.22)) { const c = q4(r.range(40, 70)), obj = Gram.ornament(r, c * 0.16, ctx, 2); n = { t: 'un', a: n, b: { t: 'rep', cell: [c, 0, c], vary: { rot: 1, scl: 0.4, mat: 0.5, skip: 0.6, salt: 7 }, c: { t: 'tr', o: [0, q4(amp * 1.6 + c * 0.3), 0], c: obj } } }; }
    return { shape: n, hgt: H, spawn: { kind: 'land' }, walk: true };
  },
  organic(r, ctx) {
    const kind = r.weighted({ gyr: 3, swz: 1.4, blobs: 1.6 }); let n;
    if (kind === 'blobs') {
      const c = r.range(10, 18), a = Gram.prim(r, c * 0.3), b = { t: 'tr', o: r.unit().map(x => q4(x * c * 0.25)), c: { t: 'sph', r: q4(c * r.range(0.15, 0.28)), m: q4(r()) } };
      n = { t: 'rep', cell: [q4(c), q4(c), q4(c)], vary: { rot: 1, scl: 0.35, mat: 0.6, salt: 3 }, c: { t: 'su', a, b, k: q4(c * 0.15) } };
    } else {
      const f = q4(r.range(0.12, 0.32));
      n = kind === 'gyr' ? { t: 'gyr', f, th: q4(r.chance(0.4) ? r.range(-0.7, 0.7) : r.range(0.3, 2.4)), solid: 0, m: q4(r()) } : { t: 'swz', f, th: q4(r.range(0.3, 2)), m: q4(r()) };
      if (kind === 'gyr' && n.th < 0.3) { n.solid = 1; }
    }
    if (r.chance(0.65)) n = { t: 'wrp', a: q4(r.range(1, 4)), f: q4(r.range(0.04, 0.14)), ph: [r(), r(), r()].map(x => q4(x * 6)), w: ctx.motion ? q4(r.range(0.1, 0.4)) : 0, c: n };
    if (r.chance(0.55)) n = { t: 'nz', a: q4(r.range(0.3, 1.4)), f: q4(r.range(0.15, 0.5)), c: n };
    if (r.chance(0.35)) n = { t: 'dsp', a: q4(r.range(0.1, 0.4)), f: q4(r.range(0.6, 2)), ph: q4(r() * 6), w: ctx.motion ? q4(r.range(0.4, 1.5)) : 0, c: n };
    if (r.chance(0.45)) n = { t: 'pnt', kind: r.pick(['band', 'rad', 'noise', 'cell']), f: q4(r.range(0.05, 0.3)), dir: r.unit().map(q4), m0: q4(r()), k: q4(r.range(0.3, 1)), c: n };
    if (r.chance(0.3)) { const c = q4(r.range(14, 24)); n = { t: r.pick(['su', 'un']), a: n, b: { t: 'rep', cell: [c, c, c], vary: { rot: 1, scl: 0.5, mat: 0.4, skip: 0.5, salt: 11 }, c: Gram.ornament(r, c * 0.22, ctx, 2) }, k: q4(c * 0.1) }; }
    return { shape: n, spawn: { kind: 'inside', box: 60 }, walk: false };
  },
  tunnel(r, ctx) {
    const R = r.range(4.5, 9), wave = () => [q4(r.range(2, 10)), q4(r.range(0.01, 0.035)), q4(r.range(0, 6))], wave2 = () => [q4(r.range(0.5, 3)), q4(r.range(0.035, 0.08)), q4(r.range(0, 6))];
    const P = { x: [wave(), wave2()], y: [wave(), wave2()] };
    for (const ax of ['x', 'y']) { const s = P[ax].reduce((t, w) => t + w[0] * w[1], 0); if (s > 0.3) P[ax].forEach(w => (w[0] = q4(w[0] * 0.3 / s))); }
    let inner = { t: 'tube', R: q4(R), sides: r.chance(0.45) ? r.int(3, 8) : 0, m: q4(r()) };
    if (r.chance(0.5)) inner = { t: 'nz', a: q4(r.range(0.3, 1.2)), f: q4(r.range(0.2, 0.6)), c: inner };
    if (r.chance(0.3)) inner = { t: 'sub', a: inner, b: { t: 'gyr', f: q4(r.range(0.2, 0.45)), th: q4(r.range(0.2, 0.8)), solid: 0, m: q4(r()) } };
    if (r.chance(0.8)) {
      const c = r.range(5, 14), k = r.int(4, 12);
      const ring = r.chance(0.45) ? { t: 'tor', R: q4(R * r.range(0.95, 1.05)), r: q4(R * r.range(0.04, 0.12)), m: q4(r()) }
        : { t: 'pol', n: k, c: { t: 'tr', o: [q4(R * 0.95), 0, 0], c: Gram.ornament(r, Math.min(R * Math.sin(Math.PI / k), c * 0.45) * 0.8, ctx, 2) } };
      inner = { t: r.pick(['un', 'su']), a: inner, b: { t: 'rep', cell: [0, 0, q4(c)], c: { t: 'rot', k: [1, 0, 0], a: q4(Math.PI / 2), w: 0, c: ring } }, k: q4(R * 0.1) };
    }
    return { shape: { t: 'pth', c: inner }, tpath: P, spawn: { kind: 'tunnel', R }, walk: false };
  },
  monument(r, ctx) {
    const s = r.range(8, 20);
    const kind = r.weighted({ fractal: 4.5, tower: 3.5, ornament: 2 });
    const obj = kind === 'fractal' ? Gram.fit(r.chance(0.7) ? Gram.kifs(r, ctx) : Gram.mbox(r, ctx), s) : kind === 'tower' ? Gram.fit(Gram.tower(r, s, ctx), s) : Gram.ornament(r, s, ctx, 4);
    let n = { t: 'tr', o: [0, q4(s * r.range(0.7, 1.05)), 0], c: obj };
    const ground = r.weighted({ plain: 2, water: 2, island: 1.5 });
    if (ground === 'plain') n = { t: 'un', a: n, b: { t: 'pln', h: 0, m: q4(r()) } };
    else if (ground === 'water') n = { t: 'un', a: n, b: { t: 'wat', h: 0 } };
    else n = { t: 'un', a: { t: 'su', a: n, b: { t: 'tr', o: [0, -1, 0], c: { t: 'rnd', r: 1, c: { t: 'cyl', r: q4(s * r.range(1.3, 2)), h: 1, m: q4(r()) } } }, k: q4(s * 0.2) }, b: { t: 'wat', h: 0 } };
    if (r.chance(0.55)) { const k = r.int(4, 12), R = s * r.range(1.8, 2.6), small = s * r.range(0.15, 0.3); n = { t: 'un', a: n, b: { t: 'pol', n: k, c: { t: 'tr', o: [q4(R), q4(small * 0.8), 0], c: Gram.ornament(r, small, ctx, 2) } } }; }
    if (r.chance(0.3)) { const R = s * r.range(1.3, 2); n = { t: 'un', a: n, b: { t: 'rot', k: [0, 1, 0], a: 0, w: q4(r.range(0.05, 0.2) * r.sign()), c: { t: 'pol', n: r.int(3, 7), c: { t: 'tr', o: [q4(R), q4(s * r.range(1.4, 2.2)), 0], c: Gram.ornament(r, s * 0.12, ctx, 2) } } } }; }
    return { shape: n, spawn: { kind: 'orbit', R: s * 2.1, h: s * 0.35 }, walk: true };
  },
  swarm(r, ctx) {
    const c = r.range(10, 22), obj = Gram.ornament(r, c * r.range(0.16, 0.3), ctx, 3);
    const unit = r.chance(0.5) && ctx.motion ? { t: 'rot', k: r.unit().map(q4), a: 0, w: q4(r.range(0.1, 0.5) * r.sign()), c: obj } : obj;
    let n = { t: 'rep', cell: [c, c, c].map(x => q4(x * r.range(0.85, 1.2))), vary: { rot: 1, scl: q4(r.range(0.2, 0.6)), mat: q4(r.range(0.2, 1)), skip: q4(r.range(0.35, 0.75)), salt: q4(r.range(0, 99)) }, c: unit };
    if (r.chance(0.3)) n = { t: 'wrp', a: q4(c * r.range(0.05, 0.12)), f: q4(r.range(0.2, 0.5) / c), ph: [r(), r(), r()].map(x => q4(x * 6)), w: ctx.motion ? q4(r.range(0.1, 0.4)) : 0, c: n };
    return { shape: n, spawn: { kind: 'inside', box: c * 2 }, walk: false };
  },
};
const ARCHE_NAMES = { fractal: 'a fractal', lattice: 'an endless lattice', terrain: 'a land', organic: 'a living cave', tunnel: 'a tunnel', monument: 'a monument', swarm: 'a drifting swarm' };

/* ---- from a seed, the whole recipe ---- */
function growWorld(seed) {
  const r = Rng(seed), geo = r.fork('geo'), ctx = { motion: geo.chance(0.55) };
  const arche = geo.weighted({ fractal: 3, lattice: 2.4, terrain: 2.2, organic: 1.5, tunnel: 1.1, monument: 2, swarm: 1.1 });
  const W = Object.assign({ seed, arche, motion: ctx.motion }, Worlds[arche](geo, ctx));
  W.look = makeLook(r.fork('look'), W);
  W.life = makeLife(r.fork('life'), W);
  return W;
}
/* ---- breeding: change one thing about a world ---- */
function nodesOf(n, out = [], parent = null, key = null) {
  out.push({ n, parent, key });
  for (const k of ['a', 'b', 'c']) if (n[k] && typeof n[k] === 'object' && n[k].t) nodesOf(n[k], out, n, k);
  return out;
}
function jiggle(n, r) {
  const skip = new Set(['t', 'cell', 'lim', 'folds', 'vary', 'kind', 'solid', 'sides']);
  let changed = false;
  for (const k in n) {
    const v = n[k];
    if (skip.has(k) || (v && typeof v === 'object' && !Array.isArray(v))) continue;
    if (typeof v === 'number' && r.chance(0.6)) {
      if (k === 'n' || k === 'nn') n[k] = Math.max(k === 'n' && n.t === 'pol' ? 3 : 2, Math.min(n.t === 'pol' ? 14 : 13, v + r.pick([-1, 1])));
      else if (k === 'm' || k === 'm0') n[k] = q4((v + r.range(0.1, 0.4)) % 1);
      else n[k] = q4(v * r.range(0.75, 1.3));
      changed = true;
    } else if (Array.isArray(v) && typeof v[0] === 'number' && r.chance(0.5)) { n[k] = v.map(x => q4(x * r.range(0.8, 1.25) + r.range(-0.05, 0.05))); changed = true; }
  }
  /* keep the loops in the range where they still make shapes */
  if (n.t === 'kif') n.S = q4(Math.max(1.3, n.S));
  if (n.t === 'mbx') n.S = q4(Math.sign(n.S) * clamp(Math.abs(n.S), 1.4, 3.2));
  if (n.t === 'apo') n.K = q4(clamp(n.K, 1, 1.5));
  if (n.t === 'box' && n.rr) n.rr = q4(Math.min(n.rr, Math.min(...n.b) * 0.8));
  return changed;
}
function mutateWorld(W, r) {
  const M = JSON.parse(JSON.stringify(W)), all = nodesOf(M.shape), what = r.weighted({ jiggle: 4, regrow: 2.5, swap: 1.2, dress: 1.6, look: 1 });
  const ctx = { motion: M.motion };
  const pick = all[Math.min(all.length - 1, Math.floor(r() * all.length))];
  if (what === 'regrow' && isFinite(bound(pick.n)) && pick.parent) { pick.parent[pick.key] = Gram.ornament(r, bound(pick.n), ctx, 3); M.change = 'grew a new part'; }
  else if (what === 'swap') { const ops = all.filter(x => ['un', 'su', 'sub', 'ssub', 'int', 'sint', 'stair', 'cham'].includes(x.n.t)); if (ops.length) { const o = r.pick(ops).n; o.t = r.pick(['un', 'su', 'sub', 'ssub', 'stair', 'cham'].filter(t => t !== o.t)); o.k = o.k || 0.5; o.nn = o.nn || 3; M.change = 'joined two parts differently'; } else jiggle(pick.n, r); }
  else if (what === 'dress' && isFinite(bound(pick.n)) && pick.parent) { const s = bound(pick.n), d = r.pick(['mir', 'pol', 'twi', 'carve', 'paint', 'rot', 'nz']); pick.parent[pick.key] = Gram.fit(Gram.dress[d].call(Gram, r, pick.n, s, ctx), s); M.change = 'added ' + { mir: 'a mirror', pol: 'a circle of copies', twi: 'a twist', carve: 'carvings', paint: 'paint', rot: 'a turn', nz: 'weathering' }[d]; }
  else if (what === 'look') { M.look = makeLook(r.fork('look'), M, W.look); M.change = 'new colours'; }
  else { let tries = 0; while (!jiggle(r.pick(all).n, r) && tries++ < 6); M.change = 'nudged some numbers'; }
  if (!M.change) M.change = 'nudged some numbers';
  return M;
}

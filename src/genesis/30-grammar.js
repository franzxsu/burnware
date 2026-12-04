/* ============================================================
   Genesis, part 4: the grammar. How ideas are allowed to grow.
   A primitive becomes a motif (a few shapes joined), a motif gets
   dressed in symmetry (mirrors, circles, twists, carvings) and
   becomes an ornament; ornaments get repeated, folded into
   fractals, scattered over land. Nothing here is a finished
   object: every call rolls new dice and grows something new.
   ============================================================ */
const Gram = {
  prim(r, s, ctx = {}) {
    const m = q4(r());
    switch (r.weighted({ sph: 2, box: 5, tor: 2, cyl: 3, oct: 2, cap: 1.5, hex: 2, crs: ctx.loop ? 1.5 : 0 })) {
      case 'sph': return { t: 'sph', r: q4(s * r.range(0.55, 1)), m };
      case 'box': {
        const b = [0, 1, 2].map(() => q4(s * r.range(0.25, 0.85)));
        if (r.chance(0.3)) b[r.int(0, 2)] = q4(s * r.range(0.05, 0.16));   // a slab
        else if (r.chance(0.25)) { const i = r.int(0, 2); b[i] = q4(s * r.range(0.9, 1)); b[(i + 1) % 3] = b[(i + 2) % 3] = q4(s * r.range(0.08, 0.25)); }   // a beam
        return { t: 'box', b, rr: r.chance(0.4) ? q4(s * r.range(0.02, 0.12)) : 0, m };
      }
      case 'tor': { const R = s * r.range(0.55, 0.9); return { t: 'tor', R: q4(R), r: q4(R * r.range(0.08, 0.35)), m }; }
      case 'cyl': return { t: 'cyl', r: q4(s * r.range(0.15, 0.8)), h: q4(s * r.range(0.25, 0.95)), m };
      case 'oct': return { t: 'oct', s: q4(s * r.range(0.65, 1)), m };
      case 'cap': return { t: 'cap', h: q4(s * r.range(0.3, 0.75)), r: q4(s * r.range(0.1, 0.3)), m };
      case 'hex': return { t: 'hex', r: q4(s * r.range(0.3, 0.75)), h: q4(s * r.range(0.15, 0.85)), m };
      case 'crs': return { t: 'crs', w: q4(s * r.range(0.08, 0.3)), m };
    }
  },
  /* a few primitives joined (or cut) */
  motif(r, s, ctx = {}) {
    let a = this.prim(r, s, ctx);
    const extra = r.weighted({ 0: 1.2, 1: 2, 2: 1.2, 3: 0.4 }) | 0;
    for (let i = 0; i < extra; i++) {
      let b = this.prim(r, s * r.range(0.3, 0.75), ctx);
      if (r.chance(0.75)) b = { t: 'tr', o: r.unit().map(x => q4(x * s * r.range(0.25, 0.75))), c: b };
      if (r.chance(0.35)) b = { t: 'rot', k: r.unit(), a: q4(r.range(0.2, 2.8)), w: 0, c: b };
      const op = r.weighted({ un: 3, su: 3, sub: 3.2, ssub: 1.2, int: 0.6, stair: 1, cham: 0.8 });
      a = { t: op, a, b, k: q4(s * r.range(0.06, 0.3)), nn: r.int(2, 6) };
    }
    return a;
  },
  /* make something fit inside a ball of radius s */
  fit(n, s) { const b = bound(n); if (!isFinite(b) || b < 1e-4) return n; const k = s / b; return Math.abs(k - 1) < 0.04 ? n : { t: 'scl', s: q4(k), c: n }; },
  /* a motif dressed up: symmetry is what makes random shapes look designed */
  ornament(r, s, ctx = {}, steps = 3) {
    let n = this.motif(r, s * 0.6, ctx);
    const k = r.int(Math.max(1, Math.ceil(steps / 2)), steps + (steps > 2 ? 1 : 0));
    for (let i = 0; i < k; i++) {
      if (i === 0 && r.chance(0.65)) { n = this.dress[r.chance(0.55) ? 'mir' : 'pol'].call(this, r, n, s, ctx); continue; }   // symmetry first: it is what makes a shape look made
      const d = r.weighted({ mir: 4, pol: 3, twi: 1.3, carve: 2.2, shell: 0.9, rnd: 0.8, dsp: 0.8, nz: 0.9, stack: 1.4, paint: 1.6, rot: 1, bnd: 0.5, wrp: ctx.motion ? 0.9 : 0.4 });
      n = this.dress[d].call(this, r, n, s, ctx);
    }
    return this.fit(n, s);
  },
  dress: {
    mir(r, n, s) { const ax = [r.chance(0.7), r.chance(0.35), r.chance(0.6)].map(Number); if (!ax.some(Boolean)) ax[0] = 1; return { t: 'mir', ax, o: ax.map(a => (a ? q4(s * r.range(0.15, 0.55)) : 0)), c: this.fit(n, s * 0.55) }; },
    pol(r, n, s) {
      const k = r.int(3, 12), R = s * r.range(0.45, 0.8), room = R * Math.sin(Math.PI / k) * 0.95;
      const child = { t: 'tr', o: [q4(R), q4(r.range(-0.2, 0.2) * s), 0], c: this.fit(n, Math.min(room, s * 0.5)) };
      return r.chance(0.35) ? { t: 'su', a: { t: 'pol', n: k, c: child }, b: this.prim(r, s * 0.35), k: q4(s * 0.15) } : { t: 'pol', n: k, c: child };
    },
    twi(r, n, s, ctx) { return { t: 'twi', k: q4(r.range(0.35, 1.5) / s * r.sign()), w: ctx.motion && r.chance(0.4) ? q4(r.range(0.2, 0.8) * r.sign()) : 0, c: n }; },
    carve(r, n, s) {
      let b;
      if (r.chance(0.55)) { const c = q4(s * r.range(0.15, 0.4)); const ax = [1, 1, 1].map(() => (r.chance(0.75) ? c : 0)); if (!ax.some(Boolean)) ax[1] = c; b = { t: 'rep', cell: ax, c: this.prim(r, c * r.range(0.25, 0.42)) }; }
      else b = { t: 'tr', o: r.unit().map(x => q4(x * s * r.range(0.2, 0.6))), c: this.prim(r, s * r.range(0.3, 0.6)) };
      return { t: r.chance(0.7) ? 'sub' : 'ssub', a: n, b, k: q4(s * 0.06) };
    },
    shell(r, n, s) { const cut = { t: 'rot', k: r.unit(), a: q4(r.range(0, Math.PI)), w: 0, c: { t: 'pln', h: q4(r.range(-0.2, 0.3) * s), m: q4(r()) } }; return { t: 'sub', a: { t: 'shl', w: q4(s * r.range(0.02, 0.06)), c: n }, b: cut }; },
    rnd(r, n, s) { return { t: 'rnd', r: q4(s * r.range(0.02, 0.08)), c: n }; },
    dsp(r, n, s, ctx) { return { t: 'dsp', a: q4(s * r.range(0.015, 0.06)), f: q4(r.range(3, 9) / s), ph: q4(r.range(0, TAU)), w: ctx.motion ? q4(r.range(0.5, 2)) : 0, c: n }; },
    nz(r, n, s) { return { t: 'nz', a: q4(s * r.range(0.03, 0.1)), f: q4(r.range(1.5, 5) / s), c: n }; },
    stack(r, n, s) { const top = this.motif(r, s * r.range(0.3, 0.55)); return { t: r.pick(['su', 'un', 'stair']), a: n, b: { t: 'tr', o: [0, q4(s * r.range(0.5, 0.95)), 0], c: top }, k: q4(s * r.range(0.08, 0.2)), nn: r.int(2, 5) }; },
    paint(r, n, s) { return { t: 'pnt', kind: r.pick(['band', 'cell', 'rad', 'noise']), f: q4(r.range(0.6, 4) / s), dir: r.unit().map(q4), m0: q4(r()), k: q4(r.range(0.25, 1)), c: n }; },
    rot(r, n, s, ctx) { return { t: 'rot', k: r.unit().map(q4), a: q4(r.range(0.2, 3)), w: ctx.motion && r.chance(0.5) ? q4(r.range(0.1, 0.5) * r.sign()) : 0, c: n }; },
    bnd(r, n, s) { return { t: 'bnd', k: q4(r.range(0.15, 0.6) / s * r.sign()), c: n }; },
    wrp(r, n, s, ctx) { return { t: 'wrp', a: q4(s * r.range(0.04, 0.14)), f: q4(r.range(1, 3) / s), ph: [r.range(0, 6), r.range(0, 6), r.range(0, 6)].map(q4), w: ctx.motion ? q4(r.range(0.3, 1.1)) : 0, c: n }; },
  },
  /* a tower: two to four dressed-up tiers stacked, each a little smaller (temples, pagodas, spires, totems) */
  tower(r, s, ctx = {}) {
    const tiers = r.int(2, 4), op = r.pick(['su', 'stair', 'un', 'cham']); let y = 0, n = null, w = s * r.range(0.55, 0.8);
    for (let i = 0; i < tiers; i++) {
      const h = w * r.range(0.5, 0.9), t = { t: 'tr', o: [0, q4(y + h * 0.5), 0], c: this.ornament(r, h * 0.62, ctx, 2) };
      n = n ? { t: op, a: n, b: t, k: q4(w * 0.12), nn: r.int(2, 5) } : t;
      y += h * r.range(0.7, 0.95); w *= r.range(0.6, 0.85);
    }
    if (r.chance(0.5)) n = { t: 'mir', ax: [1, 0, 1], o: [q4(s * r.range(0.05, 0.25)), 0, q4(s * r.range(0.05, 0.25))], c: n };
    return { t: 'tr', o: [0, q4(-y * 0.45), 0], c: n };
  },
  /* ---- the loops ---- */
  kifs(r, ctx = {}) {
    const style = r.weighted({ abs: 3, menger: 2, sier: 2, mixed: 3.5, boxy: 1.2 });
    let folds;
    if (style === 'abs') folds = [{ f: 'abs', ax: [1, 1, 1] }];
    else if (style === 'menger') folds = [{ f: 'abs', ax: [1, 1, 1] }, { f: 'sort' }];
    else if (style === 'sier') folds = [{ f: 'sier' }];
    else if (style === 'boxy') folds = [{ f: 'box', L: q4(r.range(0.6, 1.1)) }, { f: 'sph', mr: q4(r.range(0.1, 0.4)) }];
    else { folds = []; const k = r.int(1, 3); for (let i = 0; i < k; i++) folds.push(r.pick([{ f: 'abs', ax: [r.chance(0.8), r.chance(0.6), r.chance(0.8)].map(Number) }, { f: 'plane', n: r.unit().map(q4) }, { f: 'sort' }, { f: 'sier' }])); }
    const S0 = style === 'menger' ? r.range(2.4, 3.1) : style === 'boxy' ? r.range(1.6, 2.3) : r.range(1.45, 2.4);
    const n = S0 < 1.8 ? r.int(8, 12) : r.int(5, 9);
    const O = (style === 'menger' ? [1, 1, 1].map(() => r.range(0.75, 1.1)) : r.unit().map(x => Math.abs(x) * r.range(0.6, 1.5))).map(q4);
    const rot = r.chance(0.75) ? { k: r.unit().map(q4), a: q4(r.range(0.05, 0.8)), w: ctx.motion && r.chance(0.7) ? q4(r.range(0.05, 0.25)) : 0, amp: q4(r.range(0.05, 0.25)) } : null;
    const child = r.chance(0.6) ? this.prim(r, r.range(0.6, 1.1), { loop: true }) : this.ornament(r, r.range(0.7, 1.1), { loop: true, motion: false }, 2);
    return { t: 'kif', n, folds, rot, S: q4(S0), O, c: child, tk: q4(r.range(0.15, 1.2)) };
  },
  mbox(r, ctx = {}) {
    const S0 = r.chance(0.5) ? -r.range(1.5, 2.6) : r.range(2.0, 3.0);
    return { t: 'mbx', n: r.int(8, 12), S: q4(S0), L: q4(r.range(0.85, 1.15)), MR: q4(r.range(0.1, 0.45)), box: r.chance(0.3) ? q4(r.range(0.5, 1.2)) : 0, w: ctx.motion ? q4(r.range(0.1, 0.4)) : 0, amp: ctx.motion ? q4(r.range(0.01, 0.06)) : 0, m0: q4(r()), tk: q4(r.range(0.1, 0.8)) };
  },
  apo(r) { return { t: 'apo', n: r.int(6, 9), K: q4(r.range(1.05, 1.42)), kind: r.pick(['plane', 'tube', 'cross']), th: q4(r.range(0.01, 0.12)), m0: q4(r()), tk: q4(r.range(0.2, 1.5)) }; },
};

/* the land: a height for every (x, z), written out for both programs */
function heightCode(H) {
  const g = [], j = [];
  g.push(`float hgt(vec2 p) {`, `  p = p * ${F(H.freq)} + vec2(${F(H.off[0])}, ${F(H.off[1])});`);
  j.push(`function hgt(x, z) {`, `  let px = x * ${J(H.freq)} + ${J(H.off[0])}, py = z * ${J(H.freq)} + ${J(H.off[1])};`);
  if (H.warp) { g.push(`  p += vec2(vnoise2(p * 0.5 + 3.1), vnoise2(p * 0.5 + 7.7)) * ${F(H.warp)};`); j.push(`  { const wx = S.vn2(px * 0.5 + 3.1, py * 0.5 + 3.1), wy = S.vn2(px * 0.5 + 7.7, py * 0.5 + 7.7); px += wx * ${J(H.warp)}; py += wy * ${J(H.warp)}; }`); }
  g.push(`  float a = 0.5, h = 0.0;`, `  for (int i = 0; i < ${H.oct}; i++) {`, `    float n = vnoise2(p);`); j.push(`  let a = 0.5, h = 0;`, `  for (let i = 0; i < ${H.oct}; i++) {`, `    let n = S.vn2(px, py);`);
  if (H.kind === 'ridge') { g.push(`    n = 1.0 - abs(n * 2.0 - 1.0); n *= n;`); j.push(`    n = 1 - Math.abs(n * 2 - 1); n *= n;`); }
  g.push(`    h += a * n; a *= ${F(H.gain)}; p = mat2(0.8, 0.6, -0.6, 0.8) * p * ${F(H.lac)};`, `  }`);
  j.push(`    h += a * n; a *= ${J(H.gain)}; const nx = (0.8 * px - 0.6 * py) * ${J(H.lac)}; py = (0.6 * px + 0.8 * py) * ${J(H.lac)}; px = nx;`, `  }`);
  const norm = 0.5 * (1 - Math.pow(H.gain, H.oct)) / (1 - H.gain);
  g.push(`  h /= ${F(norm)};`); j.push(`  h /= ${J(norm)};`);
  if (H.kind === 'terrace') { g.push(`  h = (floor(h * ${F(H.steps)}) + smoothstep(0.0, ${F(H.soft)}, fract(h * ${F(H.steps)}))) / ${F(H.steps)};`); j.push(`  { const k = h * ${J(H.steps)}, f = k - Math.floor(k), t = S.clamp(f / ${J(H.soft)}, 0, 1); h = (Math.floor(k) + t * t * (3 - 2 * t)) / ${J(H.steps)}; }`); }
  if (H.kind === 'mesa') { g.push(`  h = smoothstep(0.42, 0.52, h) * 0.75 + h * 0.25;`); j.push(`  { const t = S.clamp((h - 0.42) / 0.1, 0, 1); h = t * t * (3 - 2 * t) * 0.75 + h * 0.25; }`); }
  if (H.kind === 'dunes') { g.push(`  h = h * 0.55 + 0.45 * (1.0 - abs(sin(p.x * 0.35 + h * 4.0)));`); j.push(`  h = h * 0.55 + 0.45 * (1 - Math.abs(Math.sin(px * 0.35 + h * 4)));`); }
  g.push(`  return (h - 0.5) * ${F(H.amp * 2)};`, `}`); j.push(`  return (h - 0.5) * ${J(H.amp * 2)};`, `}`);
  return { g: g.join('\n'), j: j.join('\n') };
}
/* a winding path through space (for tunnels): two waves sideways, two up and down */
function pathCode(P) {
  const gx = P.x.map(w => `${F(w[0])} * sin(z * ${F(w[1])} + ${F(w[2])})`).join(' + '), gy = P.y.map(w => `${F(w[0])} * sin(z * ${F(w[1])} + ${F(w[2])})`).join(' + ');
  const jx = P.x.map(w => `${J(w[0])} * Math.sin(z * ${J(w[1])} + ${J(w[2])})`).join(' + '), jy = P.y.map(w => `${J(w[0])} * Math.sin(z * ${J(w[1])} + ${J(w[2])})`).join(' + ');
  return { g: `vec2 path(float z) { return vec2(${gx}, ${gy}); }`, j: `function path(z) { return [${jx}, ${jy}]; }` };
}

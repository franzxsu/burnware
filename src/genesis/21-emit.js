/* ============================================================
   Genesis, part 3: the writer. A world is a tree of small ideas
   (a box, a mirror, a fold, a twist, a loop...). This walks the
   tree and writes it out twice: GLSL for the graphics card to
   draw, and JavaScript so you can stand on it, carve it and bounce
   things off it. Both get the same numbers, so they agree.
   Shapes give back (distance, colour); points are vec3.
   ============================================================ */
const F = (x) => { x = Math.round(+x * 1e4) / 1e4; if (!isFinite(x)) x = 0; let s = String(x); if (s.indexOf('.') < 0 && s.indexOf('e') < 0) s += '.0'; return s; };
const J = (x) => { x = Math.round(+x * 1e4) / 1e4; return isFinite(x) ? String(x) : '0'; };
const G3 = (a) => `vec3(${F(a[0])}, ${F(a[1])}, ${F(a[2])})`;
const J3 = (a) => `[${J(a[0])}, ${J(a[1])}, ${J(a[2])}]`;
const AX = 'xyz';
const vlen = (a) => Math.hypot(a[0], a[1], a[2]);

class Prog {
  constructor() { this.g = []; this.j = []; this.preG = []; this.preJ = []; this.n = 1; this.ind = 1; this.lip = 1; this.nodes = 0; this.kinds = new Set(); }
  id(s) { return s + (this.n++); }
  line(g, j) { const pad = '  '.repeat(this.ind); if (g != null) this.g.push(pad + g); if (j != null) this.j.push(pad + j); }
  note(s) { this.g.push('  '.repeat(this.ind) + '// ' + s); }
  out(gd, jd, m, what) { const v = this.id('d'); if (what) this.note(what); this.line(`vec2 ${v} = vec2(${gd}, ${F(m)});`, `const ${v} = ${jd};`); return v; }
  more(f) { this.lip = Math.min(6, this.lip * f); }
}

const Emit = {
  shape(n, p, E) { E.nodes++; E.kinds.add(n.t); const f = this[n.t]; if (!f) throw new Error('Genesis: no writer for ' + n.t); return f.call(this, n, p, E); },

  /* ---------- shapes ---------- */
  sph(n, p, E) { return E.out(`length(${p}) - ${F(n.r)}`, `S.len(${p}) - ${J(n.r)}`, n.m, `a ball, radius ${F(n.r)}`); },
  box(n, p, E) { return E.out(`sdBox(${p}, ${G3(n.b)}) - ${F(n.rr || 0)}`, `S.box(${p}, ${J3(n.b)}) - ${J(n.rr || 0)}`, n.m, n.rr ? 'a box with soft edges' : 'a box'); },
  tor(n, p, E) { return E.out(`sdTor(${p}, ${F(n.R)}, ${F(n.r)})`, `S.tor(${p}, ${J(n.R)}, ${J(n.r)})`, n.m, 'a ring'); },
  cyl(n, p, E) { return E.out(`sdCyl(${p}, ${F(n.r)}, ${F(n.h)})`, `S.cyl(${p}, ${J(n.r)}, ${J(n.h)})`, n.m, 'a drum'); },
  oct(n, p, E) { return E.out(`(abs(${p}.x) + abs(${p}.y) + abs(${p}.z) - ${F(n.s)}) * 0.57735`, `(Math.abs(${p}[0]) + Math.abs(${p}[1]) + Math.abs(${p}[2]) - ${J(n.s)}) * 0.57735`, n.m, 'a diamond'); },
  cap(n, p, E) { return E.out(`length(vec3(${p}.x, ${p}.y - clamp(${p}.y, ${F(-n.h)}, ${F(n.h)}), ${p}.z)) - ${F(n.r)}`, `S.cap(${p}, ${J(n.h)}, ${J(n.r)})`, n.m, 'a pill'); },
  hex(n, p, E) { return E.out(`sdHex(${p}, ${F(n.r)}, ${F(n.h)})`, `S.hex(${p}, ${J(n.r)}, ${J(n.h)})`, n.m, 'a hexagon'); },
  crs(n, p, E) { return E.out(`sdCross(${p}, ${F(n.w)})`, `S.cross(${p}, ${J(n.w)})`, n.m, 'three endless beams'); },
  pil(n, p, E) { return E.out(`length(${p}.xz) - ${F(n.r)}`, `Math.sqrt(${p}[0] * ${p}[0] + ${p}[2] * ${p}[2]) - ${J(n.r)}`, n.m, 'an endless pillar'); },
  gyr(n, p, E) {
    E.more(1.25);
    return n.solid ? E.out(`(dot(sin(${p} * ${F(n.f)}), cos(${p}.yzx * ${F(n.f)})) / ${F(n.f)} * 0.5 - ${F(n.th)})`, `S.gyrS(${p}, ${J(n.f)}, ${J(n.th)})`, n.m, 'a gyroid: one surface that fills all of space')
      : E.out(`(abs(dot(sin(${p} * ${F(n.f)}), cos(${p}.yzx * ${F(n.f)}))) / ${F(n.f)} * 0.5 - ${F(n.th)})`, `S.gyr(${p}, ${J(n.f)}, ${J(n.th)})`, n.m, 'a gyroid sheet');
  },
  swz(n, p, E) { E.more(1.2); return E.out(`(abs(cos(${p}.x * ${F(n.f)}) + cos(${p}.y * ${F(n.f)}) + cos(${p}.z * ${F(n.f)})) / ${F(n.f)} * 0.55 - ${F(n.th)})`, `S.swz(${p}, ${J(n.f)}, ${J(n.th)})`, n.m, 'a Schwarz surface'); },
  pln(n, p, E) { return E.out(`${p}.y - ${F(n.h)}`, `${p}[1] - ${J(n.h)}`, n.m, 'the ground'); },
  wat(n, p, E) { return E.out(`${p}.y - ${F(n.h)}`, `${p}[1] - ${J(n.h)}`, -1, 'the sea'); },
  ter(n, p, E) { return E.out(`(${p}.y - hgt(${p}.xz)) * ${F(n.k)}`, `(${p}[1] - hgt(${p}[0], ${p}[2])) * ${J(n.k)}`, n.m, 'the land'); },
  tube(n, p, E) {
    if (n.sides) { E.note(`inside a ${n.sides}-sided tunnel`); const a = E.id('a'), s = TAU / n.sides;
      E.line(`float ${a} = mod(atan(${p}.y, ${p}.x) + ${F(s / 2)}, ${F(s)}) - ${F(s / 2)};`, `const ${a} = (() => { const v = Math.atan2(${p}[1], ${p}[0]) + ${J(s / 2)}; return v - ${J(s)} * Math.floor(v / ${J(s)}) - ${J(s / 2)}; })();`);
      return E.out(`${F(n.R)} - cos(${a}) * length(${p}.xy)`, `${J(n.R)} - Math.cos(${a}) * Math.sqrt(${p}[0] * ${p}[0] + ${p}[1] * ${p}[1])`, n.m);
    }
    return E.out(`${F(n.R)} - length(${p}.xy)`, `${J(n.R)} - Math.sqrt(${p}[0] * ${p}[0] + ${p}[1] * ${p}[1])`, n.m, 'inside a round tunnel');
  },

  /* ---------- putting two shapes together ---------- */
  two(n, p, E, word) { E.note(word); const a = this.shape(n.a, p, E), b = this.shape(n.b, p, E); return [a, b, E.id('d')]; },
  un(n, p, E) { const [a, b, v] = this.two(n, p, E, 'both of these:'); E.line(`vec2 ${v} = opU(${a}, ${b});`, `const ${v} = Math.min(${a}, ${b});`); return v; },
  su(n, p, E) { const [a, b, v] = this.two(n, p, E, 'these two, melted together:'); E.line(`vec2 ${v} = opSU(${a}, ${b}, ${F(n.k)});`, `const ${v} = S.smin(${a}, ${b}, ${J(n.k)});`); return v; },
  sub(n, p, E) { const [a, b, v] = this.two(n, p, E, 'the first, with the second cut out of it:'); E.line(`vec2 ${v} = -${b}.x > ${a}.x ? vec2(-${b}.x, ${b}.y) : ${a};`, `const ${v} = Math.max(${a}, -${b});`); return v; },
  ssub(n, p, E) { const [a, b, v] = this.two(n, p, E, 'the first, with the second scooped out:'); E.line(`vec2 ${v} = vec2(smax(${a}.x, -${b}.x, ${F(n.k)}), -${b}.x > ${a}.x ? ${b}.y : ${a}.y);`, `const ${v} = S.smax(${a}, -${b}, ${J(n.k)});`); return v; },
  int(n, p, E) { const [a, b, v] = this.two(n, p, E, 'only where these two overlap:'); E.line(`vec2 ${v} = ${a}.x > ${b}.x ? ${a} : ${b};`, `const ${v} = Math.max(${a}, ${b});`); return v; },
  sint(n, p, E) { const [a, b, v] = this.two(n, p, E, 'the soft overlap of these two:'); E.line(`vec2 ${v} = vec2(smax(${a}.x, ${b}.x, ${F(n.k)}), ${a}.x > ${b}.x ? ${a}.y : ${b}.y);`, `const ${v} = S.smax(${a}, ${b}, ${J(n.k)});`); return v; },
  stair(n, p, E) { const [a, b, v] = this.two(n, p, E, `these two, joined by ${n.nn} steps:`); E.line(`vec2 ${v} = vec2(stairs(${a}.x, ${b}.x, ${F(n.k)}, ${F(n.nn)}), ${a}.x < ${b}.x ? ${a}.y : ${b}.y);`, `const ${v} = S.stairs(${a}, ${b}, ${J(n.k)}, ${J(n.nn)});`); return v; },
  cham(n, p, E) { const [a, b, v] = this.two(n, p, E, 'these two, with a bevelled join:'); E.line(`vec2 ${v} = vec2(min(min(${a}.x, ${b}.x), (${a}.x + ${b}.x - ${F(n.k)}) * 0.7071), ${a}.x < ${b}.x ? ${a}.y : ${b}.y);`, `const ${v} = Math.min(Math.min(${a}, ${b}), (${a} + ${b} - ${J(n.k)}) * 0.7071);`); return v; },

  /* ---------- changing a shape ---------- */
  rnd(n, p, E) { const c = this.shape(n.c, p, E), v = E.id('d'); E.note('rounded off'); E.line(`vec2 ${v} = vec2(${c}.x - ${F(n.r)}, ${c}.y);`, `const ${v} = ${c} - ${J(n.r)};`); return v; },
  shl(n, p, E) { const c = this.shape(n.c, p, E), v = E.id('d'); E.note('hollowed into a thin shell'); E.line(`vec2 ${v} = vec2(abs(${c}.x) - ${F(n.w)}, ${c}.y);`, `const ${v} = Math.abs(${c}) - ${J(n.w)};`); return v; },
  dsp(n, p, E) {
    const c = this.shape(n.c, p, E), v = E.id('d'); E.more(1 + n.a * n.f * 1.3); E.note(n.w ? 'rippling bumps' : 'bumps');
    E.line(`vec2 ${v} = vec2(${c}.x + ${F(n.a)} * sin(${p}.x * ${F(n.f)} + ${F(n.ph)}) * sin(${p}.y * ${F(n.f)} + T * ${F(n.w)}) * sin(${p}.z * ${F(n.f)}), ${c}.y);`,
      `const ${v} = ${c} + ${J(n.a)} * Math.sin(${p}[0] * ${J(n.f)} + ${J(n.ph)}) * Math.sin(${p}[1] * ${J(n.f)} + T * ${J(n.w)}) * Math.sin(${p}[2] * ${J(n.f)});`);
    return v;
  },
  nz(n, p, E) {
    const c = this.shape(n.c, p, E), v = E.id('d'); E.more(1 + n.a * n.f * 1.6); E.note('weathered with noise');
    E.line(`vec2 ${v} = vec2(${c}.x + ${F(n.a)} * (vnoise3(${p} * ${F(n.f)}) - 0.5) * 2.0, ${c}.y);`, `const ${v} = ${c} + ${J(n.a)} * (S.vn3(${p}[0] * ${J(n.f)}, ${p}[1] * ${J(n.f)}, ${p}[2] * ${J(n.f)}) - 0.5) * 2;`);
    return v;
  },
  pnt(n, p, E) {
    const c = this.shape(n.c, p, E), v = E.id('d');
    const pat = { band: [`dot(${p}, ${G3(n.dir)}) * ${F(n.f)}`, 'painted in stripes'], cell: [`hash3(floor(${p} * ${F(n.f)})) * ${F(n.k)}`, 'painted in blocks'], rad: [`length(${p}) * ${F(n.f)}`, 'painted in rings'], noise: [`vnoise3(${p} * ${F(n.f)}) * ${F(n.k)}`, 'painted in blotches'] }[n.kind];
    E.note(pat[1]); E.line(`vec2 ${v} = vec2(${c}.x, fract(${F(n.m0)} + ${pat[0]}));`, `const ${v} = ${c};`); return v;
  },

  /* ---------- moving space around (the shape inside sees a changed world) ---------- */
  tr(n, p, E) { const q = E.id('p'); E.note('moved'); E.line(`vec3 ${q} = ${p} - ${G3(n.o)};`, `const ${q} = [${p}[0] - ${J(n.o[0])}, ${p}[1] - ${J(n.o[1])}, ${p}[2] - ${J(n.o[2])}];`); return this.shape(n.c, q, E); },
  rot(n, p, E) {
    const q = E.id('p'), k = norm3(n.k);
    if (n.w) { E.note('slowly turning'); E.line(`vec3 ${q} = rotAx(${p}, ${G3(k)}, ${F(n.a)} + T * ${F(n.w)});`, `const ${q} = S.rotAx(${p}, ${J3(k)}, ${J(n.a)} + T * ${J(n.w)});`); }
    else { const M = axisAngle(k, n.a); E.note('turned'); E.line(`vec3 ${q} = mat3(${[0, 3, 6, 1, 4, 7, 2, 5, 8].map(i => F(M[i])).join(', ')}) * ${p};`, `const ${q} = S.mul([${M.map(J).join(', ')}], ${p});`); }
    return this.shape(n.c, q, E);
  },
  mir(n, p, E) {
    const q = E.id('p'), ax = [0, 1, 2].filter(i => n.ax[i]);
    E.note('mirrored across ' + ax.map(i => AX[i]).join(' and '));
    const gs = [0, 1, 2].map(i => n.ax[i] ? `abs(${p}.${AX[i]})` : `${p}.${AX[i]}`), js = [0, 1, 2].map(i => n.ax[i] ? `Math.abs(${p}[${i}]) - ${J(n.o[i])}` : `${p}[${i}]`);
    E.line(`vec3 ${q} = vec3(${gs.join(', ')}) - ${G3(n.o.map((o, i) => (n.ax[i] ? o : 0)))};`, `const ${q} = [${js.join(', ')}];`);
    return this.shape(n.c, q, E);
  },
  rep(n, p, E) {
    const q = E.id('p'), id = E.id('id'), reps = [0, 1, 2].filter(i => n.cell[i]);
    E.note('repeated' + (n.lim ? ' a few times' : ' forever') + ' along ' + reps.map(i => AX[i]).join(', '));
    E.line(`vec3 ${id} = vec3(0.0); vec3 ${q} = ${p};`, `const ${id} = [0, 0, 0], ${q} = [${p}[0], ${p}[1], ${p}[2]];`);
    for (const i of reps) {
      const c = n.cell[i], L = n.lim && n.lim[i];
      const gk = L ? `clamp(floor(${p}.${AX[i]} / ${F(c)} + 0.5), ${F(-L)}, ${F(L)})` : `floor(${p}.${AX[i]} / ${F(c)} + 0.5)`;
      const jk = L ? `S.clamp(Math.floor(${p}[${i}] / ${J(c)} + 0.5), ${J(-L)}, ${J(L)})` : `Math.floor(${p}[${i}] / ${J(c)} + 0.5)`;
      E.line(`${id}.${AX[i]} = ${gk}; ${q}.${AX[i]} -= ${F(c)} * ${id}.${AX[i]};`, `${id}[${i}] = ${jk}; ${q}[${i}] -= ${J(c)} * ${id}[${i}];`);
    }
    const V = n.vary; let h = null, sc = null, edge = null;
    if (V) {
      h = E.id('h'); E.note('every copy a little different');
      E.line(`float ${h} = hash3(${id} + ${F(V.salt)});`, `const ${h} = S.hash3(${id}[0] + ${J(V.salt)}, ${id}[1] + ${J(V.salt)}, ${id}[2] + ${J(V.salt)});`);
      if (V.snap) E.line(`${q}.y -= hgt(vec2(${id}.x * ${F(n.cell[0])}, ${id}.z * ${F(n.cell[2])}));`, `${q}[1] -= hgt(${id}[0] * ${J(n.cell[0])}, ${id}[2] * ${J(n.cell[2])});`);
      if (V.rot) E.line(`${q}.xz = rot2(${h} * ${F(TAU * V.rot)}) * ${q}.xz;`, `{ const a = ${h} * ${J(TAU * V.rot)}, c = Math.cos(a), s = Math.sin(a), x = ${q}[0], z = ${q}[2]; ${q}[0] = c * x - s * z; ${q}[2] = s * x + c * z; }`);
      if (V.scl) { sc = E.id('k'); E.line(`float ${sc} = 1.0 - ${F(V.scl)} * fract(${h} * 7.13); ${q} /= ${sc};`, `const ${sc} = 1 - ${J(V.scl)} * S.fract(${h} * 7.13); ${q}[0] /= ${sc}; ${q}[1] /= ${sc}; ${q}[2] /= ${sc};`); }
      if (!n.lim) {   // how far to the edge of this cell: rays never step further than that, so they can't jump past a neighbour that differs
        edge = E.id('e'); const c = reps.map(i => n.cell[i]);
        const ge = reps.map(i => `${F(n.cell[i] / 2)} - abs(${p}.${AX[i]} - ${F(n.cell[i])} * ${id}.${AX[i]})`), je = reps.map(i => `${J(n.cell[i] / 2)} - Math.abs(${p}[${i}] - ${J(n.cell[i])} * ${id}[${i}])`);
        E.line(`float ${edge} = ${ge.reduce((a, b) => `min(${a}, ${b})`)} + ${F(Math.min(...c) * 0.08)};`, `const ${edge} = Math.min(${je.join(', ')}) + ${J(Math.min(...c) * 0.08)};`);
      }
    }
    const c = this.shape(n.c, q, E), v = E.id('d');
    const gd = sc ? `${c}.x * ${sc}` : `${c}.x`, jd = sc ? `${c} * ${sc}` : `${c}`;
    const gm = V && V.mat ? `fract(${c}.y + ${h} * ${F(V.mat)})` : `${c}.y`;
    if (edge && V.skip) E.line(`vec2 ${v} = ${h} < ${F(V.skip)} ? vec2(${edge}, 0.0) : vec2(min(${gd}, ${edge}), ${gm});`, `const ${v} = ${h} < ${J(V.skip)} ? ${edge} : Math.min(${jd}, ${edge});`);
    else if (edge) E.line(`vec2 ${v} = vec2(min(${gd}, ${edge}), ${gm});`, `const ${v} = Math.min(${jd}, ${edge});`);
    else E.line(`vec2 ${v} = vec2(${gd}, ${gm});`, `const ${v} = ${jd};`);
    return v;
  },
  pol(n, p, E) {
    const a = E.id('a'), r = E.id('r'), q = E.id('p'), s = TAU / n.n;
    E.note(`${n.n} copies around a circle`);
    E.line(`float ${a} = mod(atan(${p}.z, ${p}.x) + ${F(s / 2)}, ${F(s)}) - ${F(s / 2)}; float ${r} = length(${p}.xz); vec3 ${q} = vec3(cos(${a}) * ${r}, ${p}.y, sin(${a}) * ${r});`,
      `let ${a} = Math.atan2(${p}[2], ${p}[0]) + ${J(s / 2)}; ${a} = ${a} - ${J(s)} * Math.floor(${a} / ${J(s)}) - ${J(s / 2)}; const ${r} = Math.sqrt(${p}[0] * ${p}[0] + ${p}[2] * ${p}[2]), ${q} = [Math.cos(${a}) * ${r}, ${p}[1], Math.sin(${a}) * ${r}];`);
    return this.shape(n.c, q, E);
  },
  twi(n, p, E) {
    const c = E.id('c'), s = E.id('s'), q = E.id('p'); E.more(Math.sqrt(1 + Math.pow(n.k * Math.min(bound(n.c), 30), 2)) * 0.8 + 0.2); E.note('twisted');
    const w = n.w ? ` + T * ${F(n.w)}` : '', jw = n.w ? ` + T * ${J(n.w)}` : '';
    E.line(`float ${c} = cos(${p}.y * ${F(n.k)}${w}), ${s} = sin(${p}.y * ${F(n.k)}${w}); vec3 ${q} = vec3(${c} * ${p}.x - ${s} * ${p}.z, ${p}.y, ${s} * ${p}.x + ${c} * ${p}.z);`,
      `const ${c} = Math.cos(${p}[1] * ${J(n.k)}${jw}), ${s} = Math.sin(${p}[1] * ${J(n.k)}${jw}), ${q} = [${c} * ${p}[0] - ${s} * ${p}[2], ${p}[1], ${s} * ${p}[0] + ${c} * ${p}[2]];`);
    return this.shape(n.c, q, E);
  },
  bnd(n, p, E) {
    const c = E.id('c'), s = E.id('s'), q = E.id('p'); E.more(Math.sqrt(1 + Math.pow(n.k * Math.min(bound(n.c), 30), 2)) * 0.8 + 0.2); E.note('bent');
    E.line(`float ${c} = cos(${p}.x * ${F(n.k)}), ${s} = sin(${p}.x * ${F(n.k)}); vec3 ${q} = vec3(${c} * ${p}.x - ${s} * ${p}.y, ${s} * ${p}.x + ${c} * ${p}.y, ${p}.z);`,
      `const ${c} = Math.cos(${p}[0] * ${J(n.k)}), ${s} = Math.sin(${p}[0] * ${J(n.k)}), ${q} = [${c} * ${p}[0] - ${s} * ${p}[1], ${s} * ${p}[0] + ${c} * ${p}[1], ${p}[2]];`);
    return this.shape(n.c, q, E);
  },
  wrp(n, p, E) {
    const q = E.id('p'); E.more(1 + n.a * n.f); E.note(n.w ? 'space itself, gently flowing' : 'space itself, warped');
    const ph = n.ph, w = n.w;
    E.line(`vec3 ${q} = ${p} + ${F(n.a)} * sin(${p}.zxy * ${F(n.f)} + ${G3(ph)} + T * ${F(w)});`,
      `const ${q} = [${p}[0] + ${J(n.a)} * Math.sin(${p}[2] * ${J(n.f)} + ${J(ph[0])} + T * ${J(w)}), ${p}[1] + ${J(n.a)} * Math.sin(${p}[0] * ${J(n.f)} + ${J(ph[1])} + T * ${J(w)}), ${p}[2] + ${J(n.a)} * Math.sin(${p}[1] * ${J(n.f)} + ${J(ph[2])} + T * ${J(w)})];`);
    return this.shape(n.c, q, E);
  },
  scl(n, p, E) {
    const q = E.id('p'); E.note('scaled by ' + F(n.s));
    E.line(`vec3 ${q} = ${p} / ${F(n.s)};`, `const ${q} = [${p}[0] / ${J(n.s)}, ${p}[1] / ${J(n.s)}, ${p}[2] / ${J(n.s)}];`);
    const c = this.shape(n.c, q, E), v = E.id('d');
    E.line(`vec2 ${v} = vec2(${c}.x * ${F(n.s)}, ${c}.y);`, `const ${v} = ${c} * ${J(n.s)};`); return v;
  },
  pth(n, p, E) {
    const q = E.id('p'); E.more(1.15); E.note('following a winding path');
    E.line(`vec3 ${q} = ${p} - vec3(path(${p}.z), 0.0);`, `const ${q} = (() => { const o = path(${p}[2]); return [${p}[0] - o[0], ${p}[1] - o[1], ${p}[2]]; })();`);
    return this.shape(n.c, q, E);
  },

  /* ---------- loops: the same few steps done again and again, which is where fractals come from ---------- */
  fold(f, q, sc, E) {
    if (f.f === 'abs') { const ax = [0, 1, 2].filter(i => f.ax[i]); E.line(ax.map(i => `${q}.${AX[i]} = abs(${q}.${AX[i]});`).join(' '), ax.map(i => `${q}[${i}] = Math.abs(${q}[${i}]);`).join(' ')); }
    else if (f.f === 'sort') E.line(`if (${q}.x < ${q}.y) ${q}.xy = ${q}.yx; if (${q}.x < ${q}.z) ${q}.xz = ${q}.zx; if (${q}.y < ${q}.z) ${q}.yz = ${q}.zy;`,
      `if (${q}[0] < ${q}[1]) { const t = ${q}[0]; ${q}[0] = ${q}[1]; ${q}[1] = t; } if (${q}[0] < ${q}[2]) { const t = ${q}[0]; ${q}[0] = ${q}[2]; ${q}[2] = t; } if (${q}[1] < ${q}[2]) { const t = ${q}[1]; ${q}[1] = ${q}[2]; ${q}[2] = t; }`);
    else if (f.f === 'sier') E.line(`if (${q}.x + ${q}.y < 0.0) ${q}.xy = -${q}.yx; if (${q}.x + ${q}.z < 0.0) ${q}.xz = -${q}.zx; if (${q}.y + ${q}.z < 0.0) ${q}.zy = -${q}.yz;`,
      `if (${q}[0] + ${q}[1] < 0) { const t = ${q}[0]; ${q}[0] = -${q}[1]; ${q}[1] = -t; } if (${q}[0] + ${q}[2] < 0) { const t = ${q}[0]; ${q}[0] = -${q}[2]; ${q}[2] = -t; } if (${q}[1] + ${q}[2] < 0) { const t = ${q}[1]; ${q}[1] = -${q}[2]; ${q}[2] = -t; }`);
    else if (f.f === 'plane') { const nn = norm3(f.n); E.line(`${q} -= 2.0 * min(0.0, dot(${q}, ${G3(nn)})) * ${G3(nn)};`, `{ const d = 2 * Math.min(0, ${q}[0] * ${J(nn[0])} + ${q}[1] * ${J(nn[1])} + ${q}[2] * ${J(nn[2])}); ${q}[0] -= d * ${J(nn[0])}; ${q}[1] -= d * ${J(nn[1])}; ${q}[2] -= d * ${J(nn[2])}; }`); }
    else if (f.f === 'box') E.line(`${q} = clamp(${q}, ${F(-f.L)}, ${F(f.L)}) * 2.0 - ${q};`, `for (let k = 0; k < 3; k++) ${q}[k] = S.clamp(${q}[k], ${J(-f.L)}, ${J(f.L)}) * 2 - ${q}[k];`);
    else if (f.f === 'sph') { const r2 = E.id('r');
      E.line(`float ${r2} = dot(${q}, ${q}); if (${r2} < ${F(f.mr)}) { ${q} *= ${F(1 / f.mr)}; ${sc} *= ${F(1 / f.mr)}; } else if (${r2} < 1.0) { ${q} /= ${r2}; ${sc} /= ${r2}; }`,
        `const ${r2} = ${q}[0] * ${q}[0] + ${q}[1] * ${q}[1] + ${q}[2] * ${q}[2]; if (${r2} < ${J(f.mr)}) { for (let k = 0; k < 3; k++) ${q}[k] *= ${J(1 / f.mr)}; ${sc} *= ${J(1 / f.mr)}; } else if (${r2} < 1) { for (let k = 0; k < 3; k++) ${q}[k] /= ${r2}; ${sc} /= ${r2}; }`); }
  },
  kif(n, p, E) {
    const q = E.id('q'), sc = E.id('s'), tr = E.id('t'), i = E.id('i');
    E.note(`a fractal: fold space ${n.n} times (${n.folds.map(f => f.f).join(', ')}${n.rot ? ', turn' : ''}), shrinking by ${F(n.S)} each time`);
    E.line(`vec3 ${q} = ${p}; float ${sc} = 1.0; float ${tr} = 1e9;`, `const ${q} = [${p}[0], ${p}[1], ${p}[2]]; let ${sc} = 1;`);
    let M = null; const rk = n.rot ? norm3(n.rot.k) : null;
    if (n.rot && !n.rot.w) M = axisAngle(rk, n.rot.a);
    E.line(`for (int ${i} = 0; ${i} < ${n.n}; ${i}++) {`, `for (let ${i} = 0; ${i} < ${n.n}; ${i}++) {`); E.ind++;
    for (const f of n.folds) this.fold(f, q, sc, E);
    if (M) E.line(`${q} = mat3(${[0, 3, 6, 1, 4, 7, 2, 5, 8].map(k => F(M[k])).join(', ')}) * ${q};`, `{ const t = S.mul([${M.map(J).join(', ')}], ${q}); ${q}[0] = t[0]; ${q}[1] = t[1]; ${q}[2] = t[2]; }`);
    else if (n.rot) E.line(`${q} = rotAx(${q}, ${G3(rk)}, ${F(n.rot.a)} + sin(T * ${F(n.rot.w)}) * ${F(n.rot.amp)});`, `{ const t = S.rotAx(${q}, ${J3(rk)}, ${J(n.rot.a)} + Math.sin(T * ${J(n.rot.w)}) * ${J(n.rot.amp)}); ${q}[0] = t[0]; ${q}[1] = t[1]; ${q}[2] = t[2]; }`);
    E.line(`${q} = ${q} * ${F(n.S)} - ${G3(n.O)} * ${F(n.S - 1)}; ${sc} *= ${F(n.S)}; ${tr} = min(${tr}, dot(${q}, ${q}));`,
      `for (let k = 0; k < 3; k++) ${q}[k] = ${q}[k] * ${J(n.S)} - [${J(n.O[0])}, ${J(n.O[1])}, ${J(n.O[2])}][k] * ${J(n.S - 1)}; ${sc} *= ${J(n.S)};`);
    E.ind--; E.line('}', '}');
    const c = this.shape(n.c, q, E), v = E.id('d');
    E.line(`vec2 ${v} = vec2(${c}.x / ${sc}, fract(${c}.y + ${F(n.tk)} * log(1.0 + ${tr})));`, `const ${v} = ${c} / ${sc};`);
    return v;
  },
  mbx(n, p, E) {
    const z = E.id('z'), dr = E.id('r'), tr = E.id('t'), i = E.id('i'), r2 = E.id('q'), Sv = E.id('S');
    E.note(`a Mandelbox: fold, invert, scale by ${F(n.S)}, ${n.n} times`);
    E.line(`vec3 ${z} = ${p}; float ${dr} = 1.0; float ${tr} = 1e9; float ${r2}; float ${Sv} = ${F(n.S)} + sin(T * ${F(n.w)}) * ${F(n.amp)};`,
      `const ${z} = [${p}[0], ${p}[1], ${p}[2]]; let ${dr} = 1, ${r2}; const ${Sv} = ${J(n.S)} + Math.sin(T * ${J(n.w)}) * ${J(n.amp)};`);
    E.line(`for (int ${i} = 0; ${i} < ${n.n}; ${i}++) {`, `for (let ${i} = 0; ${i} < ${n.n}; ${i}++) {`); E.ind++;
    E.line(`${z} = clamp(${z}, ${F(-n.L)}, ${F(n.L)}) * 2.0 - ${z}; ${r2} = dot(${z}, ${z});`, `for (let k = 0; k < 3; k++) ${z}[k] = S.clamp(${z}[k], ${J(-n.L)}, ${J(n.L)}) * 2 - ${z}[k]; ${r2} = ${z}[0] * ${z}[0] + ${z}[1] * ${z}[1] + ${z}[2] * ${z}[2];`);
    E.line(`if (${r2} < ${F(n.MR)}) { ${z} *= ${F(1 / n.MR)}; ${dr} *= ${F(1 / n.MR)}; } else if (${r2} < 1.0) { ${z} /= ${r2}; ${dr} /= ${r2}; }`,
      `if (${r2} < ${J(n.MR)}) { for (let k = 0; k < 3; k++) ${z}[k] *= ${J(1 / n.MR)}; ${dr} *= ${J(1 / n.MR)}; } else if (${r2} < 1) { for (let k = 0; k < 3; k++) ${z}[k] /= ${r2}; ${dr} /= ${r2}; }`);
    E.line(`${z} = ${z} * ${Sv} + ${p}; ${dr} = ${dr} * abs(${Sv}) + 1.0; ${tr} = min(${tr}, ${r2});`, `for (let k = 0; k < 3; k++) ${z}[k] = ${z}[k] * ${Sv} + ${p}[k]; ${dr} = ${dr} * Math.abs(${Sv}) + 1;`);
    E.ind--; E.line('}', '}');
    const v = E.id('d');
    if (n.box) E.line(`vec2 ${v} = vec2(sdBox(${z}, vec3(${F(n.box)})) / abs(${dr}), fract(${F(n.m0)} + ${F(n.tk)} * sqrt(${tr})));`, `const ${v} = S.box(${z}, [${J(n.box)}, ${J(n.box)}, ${J(n.box)}]) / Math.abs(${dr});`);
    else E.line(`vec2 ${v} = vec2(length(${z}) / abs(${dr}), fract(${F(n.m0)} + ${F(n.tk)} * sqrt(${tr})));`, `const ${v} = S.len(${z}) / Math.abs(${dr});`);
    return v;
  },
  apo(n, p, E) {
    const q = E.id('q'), s = E.id('s'), tr = E.id('t'), i = E.id('i'), r2 = E.id('r'), k = E.id('k');
    E.note(`an Apollonian gasket: tile, invert, ${n.n} times`);
    E.line(`vec3 ${q} = ${p}; float ${s} = 1.0; float ${tr} = 1e9; float ${r2}; float ${k};`, `const ${q} = [${p}[0], ${p}[1], ${p}[2]]; let ${s} = 1, ${r2}, ${k};`);
    E.line(`for (int ${i} = 0; ${i} < ${n.n}; ${i}++) {`, `for (let ${i} = 0; ${i} < ${n.n}; ${i}++) {`); E.ind++;
    E.line(`${q} = -1.0 + 2.0 * fract(0.5 * ${q} + 0.5); ${r2} = dot(${q}, ${q}); ${k} = ${F(n.K)} / ${r2}; ${q} *= ${k}; ${s} *= ${k}; ${tr} = min(${tr}, ${r2});`,
      `for (let j = 0; j < 3; j++) ${q}[j] = -1 + 2 * S.fract(0.5 * ${q}[j] + 0.5); ${r2} = ${q}[0] * ${q}[0] + ${q}[1] * ${q}[1] + ${q}[2] * ${q}[2]; ${k} = ${J(n.K)} / ${r2}; for (let j = 0; j < 3; j++) ${q}[j] *= ${k}; ${s} *= ${k};`);
    E.ind--; E.line('}', '}');
    const v = E.id('d'), gm = `fract(${F(n.m0)} + ${F(n.tk)} * sqrt(${tr}))`;
    const K = { plane: [`abs(${q}.y)`, `Math.abs(${q}[1])`], tube: [`length(${q}.xz) - ${F(n.th)}`, `Math.sqrt(${q}[0] * ${q}[0] + ${q}[2] * ${q}[2]) - ${J(n.th)}`], cross: [`min(abs(${q}.y), length(${q}.xz) - ${F(n.th)})`, `Math.min(Math.abs(${q}[1]), Math.sqrt(${q}[0] * ${q}[0] + ${q}[2] * ${q}[2]) - ${J(n.th)})`] }[n.kind];
    E.line(`vec2 ${v} = vec2(0.25 * (${K[0]}) / ${s}, ${gm});`, `const ${v} = 0.25 * (${K[1]}) / ${s};`);
    return v;
  },
};

/* roughly how far a shape reaches from its centre (Infinity for endless ones) */
function bound(n) {
  switch (n.t) {
    case 'sph': return n.r; case 'box': return vlen(n.b) + (n.rr || 0); case 'tor': return n.R + n.r; case 'cyl': return Math.hypot(n.r, n.h);
    case 'oct': return n.s; case 'cap': return n.h + n.r; case 'hex': return Math.hypot(n.r * 1.16, n.h);
    case 'crs': case 'pil': case 'gyr': case 'swz': case 'pln': case 'wat': case 'ter': case 'apo': case 'tube': case 'pth': return Infinity;
    case 'un': case 'su': case 'stair': case 'cham': return Math.max(bound(n.a), bound(n.b));
    case 'sub': case 'ssub': return bound(n.a); case 'int': case 'sint': return Math.min(bound(n.a), bound(n.b));
    case 'rnd': return bound(n.c) + n.r; case 'shl': return bound(n.c) + n.w; case 'dsp': case 'nz': return bound(n.c) + n.a;
    case 'pnt': case 'rot': case 'twi': case 'bnd': case 'pol': return bound(n.c);
    case 'tr': case 'mir': return bound(n.c) + vlen(n.o); case 'wrp': return bound(n.c) + n.a * 1.8; case 'scl': return bound(n.c) * n.s;
    case 'rep': { if (!n.lim) return Infinity; let s = 0; for (let i = 0; i < 3; i++) if (n.cell[i]) { if (!n.lim[i]) return Infinity; s += Math.pow(n.cell[i] * n.lim[i], 2); } return bound(n.c) + Math.sqrt(s); }
    case 'kif': return vlen(n.O) * n.S / Math.max(0.2, n.S - 1) * 0.75 + bound(n.c) / Math.pow(n.S, n.n);
    case 'mbx': return Math.abs(n.S) > 1.05 ? 2 * (Math.abs(n.S) + 1) / (Math.abs(n.S) - 1) : 8;
  }
  return 1;
}
/* write a whole world: returns the GLSL body, the JS distance function, and a few facts about it */
function writeWorld(W) {
  const E = new Prog();
  if (W.hgt) { const h = heightCode(W.hgt); E.preG.push(h.g); E.preJ.push(h.j); }
  if (W.tpath) { const h = pathCode(W.tpath); E.preG.push(h.g); E.preJ.push(h.j); }
  const out = Emit.shape(W.shape, 'p0', E);
  const jsSrc = `${E.preJ.join('\n')}\nreturn { gen: function gen(p0, T) {\n${E.j.join('\n')}\n  return ${out};\n}, hgt: typeof hgt === 'function' ? hgt : null, path: typeof path === 'function' ? path : null };`;
  let fns; try { fns = new Function('S', jsSrc)(S); } catch (e) { console.error(jsSrc); throw e; }
  return { glslPre: E.preG.join('\n'), glslBody: E.g.join('\n'), out, gen: fns.gen, hgt: fns.hgt, path: fns.path, jsSrc, lip: E.lip, nodes: E.nodes, kinds: E.kinds, lines: E.g.length };
}

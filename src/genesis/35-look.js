/* ============================================================
   Genesis, part 6: how a world looks. A colour palette made of
   four waves (Inigo Quilez's cosine palettes: endless, and always
   in tune with themselves), a way of lighting (sunlit, dusk, neon,
   ink drawing, x-ray ghost, clay), a sky, fog, and the film it is
   seen through. All rolled from the seed, all written into the
   shader as constants.
   ============================================================ */
const palAt = (P, t) => [0, 1, 2].map(i => clamp(P.a[i] + P.b[i] * Math.cos(TAU * (P.c[i] * t + P.d[i])), 0, 1));
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mul3 = (a, k) => a.map(v => v * k);
function makePalette(r, scheme) {
  const j = (v, s) => q4(clamp(v + r.range(-s, s), 0, 1)), rnd3 = () => [r(), r(), r()].map(q4);
  switch (scheme) {
    case 'rainbow': { const o = r(); return { a: [0.5, 0.5, 0.5].map(v => j(v, 0.08)), b: [0.5, 0.5, 0.5].map(v => j(v * r.range(0.7, 1), 0.05)), c: [1, 1, 1].map(() => q4(r.pick([1, 1, 0.5, 2]))), d: [0, 0.33, 0.67].map(v => q4(v + o)) }; }
    case 'duo': { const t = r.range(0.25, 0.6); return { a: [0.5, 0.5, 0.5].map(v => j(v, 0.12)), b: [0.45, 0.45, 0.45].map(v => j(v, 0.1)), c: [t, t, t].map(v => j(v, 0.05)), d: rnd3() }; }
    case 'pastel': return { a: [0.74, 0.74, 0.74].map(v => j(v, 0.06)), b: [0.22, 0.22, 0.22].map(v => j(v, 0.06)), c: [1, 1, 1], d: rnd3() };
    case 'neon': return { a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1, 1, 1].map(() => q4(r.range(0.8, 1.2))), d: rnd3() };
    case 'earth': { const o = r.range(0, 0.15); return { a: [0.55, 0.45, 0.35].map(v => j(v, 0.06)), b: [0.3, 0.25, 0.2].map(v => j(v, 0.05)), c: [1, 1, 1].map(() => q4(r.range(0.5, 1))), d: [0, 0.1, 0.2].map(v => q4(v + o)) }; }
    case 'mono': { const tint = r.unit().map(v => v * 0.07), d = r(); return { a: [0.5, 0.5, 0.5].map((v, i) => q4(v + tint[i])), b: [0.45, 0.45, 0.45].map((v, i) => q4(v + tint[i] * 0.5)), c: [1, 1, 1].map(() => q4(r.range(0.4, 1))), d: [d, d + 0.03, d + 0.06].map(q4) }; }
    default: return { a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [2, 1, 0].map(v => q4(v + r.range(-0.2, 0.2))), d: [0.5, 0.2, 0.25].map(v => q4(v + r.range(-0.2, 0.2))) };
  }
}
function makeLook(r, W, prev) {
  const ground = W.walk && W.arche !== 'tunnel';   // x-ray looks like nothing much when there is a floor
  const style = prev ? prev.style : r.weighted({ sun: 4, dusk: 2.2, glow: 2, ink: 1.5, ghost: ground ? 0 : 1.2, clay: W.arche === 'organic' ? 0.4 : 1.1 });
  const dark = style === 'glow' || style === 'ghost';
  const scheme = r.weighted({ rainbow: 1.4, duo: 2.6, pastel: style === 'ink' || style === 'clay' ? 2 : 1, neon: dark ? 3 : 0.7, earth: W.arche === 'terrain' ? 2.5 : 1.2, mono: 0.9, acid: 0.5 });
  const pal = makePalette(r, scheme), P = (t) => palAt(pal, t);
  const L = { style, scheme, pal };
  L.colorBy = r.weighted({ mat: 4, height: W.arche === 'terrain' ? 3.5 : 1.2, normal: 1, dist: 0.8 });
  L.cK = q4(L.colorBy === 'height' ? r.range(0.015, 0.06) : L.colorBy === 'dist' ? r.range(0.01, 0.05) : 1);
  const el = style === 'dusk' ? r.range(0.03, 0.2) : r.range(0.25, 0.95), az = r.range(0, TAU);
  L.sun = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)].map(q4);
  const t1 = r(), t2 = r(), t3 = r();
  if (style === 'sun') { L.top = mul3(mix3(P(t1), [0.25, 0.45, 0.85], r.range(0.3, 0.7)), r.range(0.7, 1)); L.hor = mix3(P(t2), [1, 1, 1], r.range(0.35, 0.6)); L.low = mul3(L.hor, 0.55); L.sunCol = mul3(mix3(P(t3), [1, 0.92, 0.8], 0.65), r.range(1.3, 1.8)); }
  else if (style === 'dusk') { L.top = mul3(P(t1), r.range(0.15, 0.4)); L.hor = mul3(mix3(P(t2), [1, 0.6, 0.4], r.range(0.2, 0.5)), r.range(0.9, 1.2)); L.low = mul3(L.top, 0.6); L.sunCol = mul3(mix3(P(t3), [1, 0.7, 0.4], 0.5), r.range(1.4, 2)); }
  else if (dark) { L.top = mul3(P(t1), r.range(0.01, 0.05)); L.hor = mul3(P(t2), r.range(0.06, 0.16)); L.low = [0, 0, 0]; L.sunCol = mul3(mix3(P(t3), [1, 1, 1], 0.6), 0.8); }
  else if (style === 'ink') { L.top = L.hor = L.low = mix3([0.93, 0.9, 0.83], P(t1), r.range(0.05, 0.2)); L.sunCol = [1, 1, 1]; L.ink = mix3([0.05, 0.05, 0.08], P(t2), r.range(0.1, 0.35)); L.hatch = q4(r.range(3, 7)); L.levels = r.int(3, 5); }
  else { L.top = mix3([0.86, 0.86, 0.9], P(t1), r.range(0.05, 0.25)); L.hor = mix3([0.97, 0.96, 0.95], P(t2), 0.08); L.low = mul3(L.hor, 0.8); L.sunCol = [1.2, 1.15, 1.1]; }
  L.stars = dark || (style === 'dusk' && r.chance(0.5));
  L.planet = style !== 'ink' && style !== 'clay' && r.chance(0.35) ? { dir: (() => { const a = r.range(0, TAU), y = r.range(0.12, 0.6), k = Math.sqrt(1 - y * y); return [k * Math.sin(a), y, k * Math.cos(a)].map(q4); })(), size: q4(r.range(0.04, 0.16)), col: P(r()), ring: r.chance(0.4) } : null;
  L.bands = (dark || style === 'dusk') && r.chance(0.35);
  L.fog = q4(1 / ({ sun: r.range(70, 220), dusk: r.range(35, 100), glow: r.range(50, 150), ghost: r.range(60, 160), ink: r.range(90, 220), clay: r.range(150, 260) }[style]));
  L.spec = q4(r.range(0.1, 0.8)); L.emit = q4(r.range(0.82, 0.96)); L.rim = q4(r.range(1.5, 4));
  L.zoom = q4(r.range(1.15, 1.8));
  L.post = { grain: q4(r.range(0, 0.06)), vig: q4(r.range(0.1, 0.5)), dither: r.chance(0.12) ? r.int(2, 5) : 0, scan: r.chance(0.08), chroma: r.chance(0.12) ? q4(r.range(0.002, 0.006)) : 0, sat: q4(r.range(0.8, 1.3)) };
  for (const k of ['top', 'hor', 'low', 'sunCol', 'ink']) if (L[k]) L[k] = L[k].map(q4);
  return L;
}
/* the look, as GLSL constants and switches */
function lookGLSL(L, W) {
  const c = (n, v) => `const vec3 ${n} = ${G3(v)};`;
  const out = [
    `// ---- the look: ${L.style} light, ${L.scheme} colours, coloured by ${L.colorBy} ----`,
    `#define STYLE_${L.style.toUpperCase()} 1`,
    c('PA', L.pal.a), c('PB', L.pal.b), c('PC', L.pal.c), c('PD', L.pal.d),
    c('SKYT', L.top), c('SKYH', L.hor), c('SKYL', L.low), c('SUNC', L.sunCol), c('SUN', L.sun),
    `const float FOG = ${F(L.fog)}; const float SPEC = ${F(L.spec)}; const float EMIT = ${F(L.emit)}; const float RIM = ${F(L.rim)}; const float ZOOM = ${F(L.zoom)}; const float CK = ${F(L.cK)};`,
    `vec3 pal(float t) { return PA + PB * cos(6.2831853 * (PC * t + PD)); }`,
    `vec3 albedo(vec3 p, vec3 n, float m) { return clamp(pal(${{ mat: 'm', height: 'p.y * CK + m * 0.2', normal: 'dot(n, normalize(vec3(0.3, 1.0, 0.5))) * 0.5 + 0.5 + m * 0.25', dist: 'length(p) * CK + m * 0.3' }[L.colorBy]}), 0.0, 1.0); }`,
  ];
  if (L.ink) out.push(c('INK', L.ink), `const float HATCH = ${F(L.hatch)}; const float LEVELS = ${F(L.levels)};`);
  if (L.stars) out.push('#define STARS 1');
  if (L.bands) out.push('#define BANDS 1');
  if (L.planet) out.push('#define PLANET 1', c('PLD', norm3(L.planet.dir)), c('PLC', L.planet.col), `const float PLS = ${F(L.planet.size)};`, L.planet.ring ? '#define PLRING 1' : '');
  const P = L.post;
  out.push(`const float GRAIN = ${F(P.grain)}; const float VIG = ${F(P.vig)}; const float SAT = ${F(P.sat)}; const float CHROMA = ${F(P.chroma)};`);
  if (P.dither) out.push(`#define DITHER ${F(P.dither)}`);
  if (P.scan) out.push('#define SCAN 1');
  return out.filter(Boolean).join('\n');
}

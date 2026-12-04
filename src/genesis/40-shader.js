/* ============================================================
   Genesis, part 7: the engine around the world. A ray leaves your
   eye for every pixel and hops forward by "how far is the nearest
   thing?" until it lands on something (sphere tracing). Then it is
   lit in the world's own style. Your carvings, your thrown balls,
   the sparks and the creatures are added on top. Only the style
   the world uses is written into its program.
   ============================================================ */
const MAX_E = 24, MAX_O = 24;
function buildShader(W) {
  const L = W.look, C = W.code, lit = L.style !== 'ink', sc = W.scale || 1;
  const far = q4(clamp(4.2 / L.fog, 90, 320)), sf = q4(clamp(0.92 / C.lip, 0.3, 0.92));
  const head = [
    'precision highp float;',
    `uniform vec2 uR; uniform float uT; uniform vec3 uP; uniform mat3 uM; uniform float uSteps; uniform float uShadow;`,
    `uniform float uNE; uniform vec4 uE[${MAX_E}]; uniform float uNO; uniform vec4 uO[${MAX_O}]; uniform vec4 uOC[${MAX_O}];`,
    '#define T uT',
    lit ? '#define LINEAR 1' : '',
    `const float FAR = ${F(far)}; const float SF = ${F(sf)}; const float AOS = ${F(1.6 * sc)}; const float EDITM = ${F(W.editM || 0.37)};`,
  ].filter(Boolean).join('\n');
  const genFn = `// ---- the world itself: written from the seed "${W.seedText.replace(/[^\x20-\x7e]/g, '?').replace(/\*\//g, '')}" ----\nvec2 gen(vec3 p0) {\n${C.glslBody}\n  return ${C.out};\n}`;
  const engine = [ENGINE.map, ENGINE.normal, ENGINE.ao, ENGINE.shadow, ENGINE.sky(L), ENGINE.water, ENGINE.objects, ENGINE.bayer, ENGINE.main(L)].join('\n');
  return { full: [head, LIB_GLSL, lookGLSL(L, W), C.glslPre, genFn, engine].join('\n'), shown: [lookGLSL(L, W), C.glslPre, genFn].filter(Boolean).join('\n\n'), engine };
}
const ENGINE = {
  map: `// your carvings (negative) and additions (positive) on top of the world
vec2 map(vec3 p) {
  vec2 d = gen(p);
  for (int i = 0; i < ${MAX_E}; i++) {
    if (float(i) >= uNE) break;
    vec4 e = uE[i]; float s = length(p - e.xyz) - abs(e.w);
    if (e.w < 0.0) d.x = smax(d.x, -s, abs(e.w) * 0.35);
    else { if (s < d.x) d.y = EDITM; d.x = smin(d.x, s, e.w * 0.5); }
  }
  return d;
}`,
  normal: `vec3 calcN(vec3 p, float e) { vec2 k = vec2(1.0, -1.0); return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x); }`,
  ao: `float calcAO(vec3 p, vec3 n) { float o = 0.0, w = 1.0; for (int i = 1; i <= 5; i++) { float h = AOS * float(i) / 5.0; o += w * (h - map(p + n * h).x); w *= 0.7; } return clamp(1.0 - o * 1.4 / AOS, 0.0, 1.0); }`,
  shadow: `float calcSh(vec3 ro, vec3 rd) { float res = 1.0, t = 0.08; for (int i = 0; i < 36; i++) { float h = map(ro + rd * t).x; res = min(res, 9.0 * h / t); t += clamp(h, 0.06, 3.0); if (res < 0.02 || t > 70.0) break; } return clamp(res, 0.0, 1.0); }`,
  sky(L) {
    const s = [`vec3 lin(vec3 c) {\n#ifdef LINEAR\n  return c * c;\n#else\n  return c;\n#endif\n}`, 'vec3 sky(vec3 rd) {', '  float y = rd.y;', '  vec3 c = y > 0.0 ? mix(SKYH, SKYT, pow(y, 0.6)) : mix(SKYH, SKYL, pow(-y, 0.5));'];
    if (L.style !== 'ink') s.push('  float s = max(dot(rd, SUN), 0.0); c += SUNC * (pow(s, 900.0) * 5.0 + pow(s, 14.0) * 0.16);');
    if (L.stars) s.push('  vec3 q = rd * 260.0; float hs = hash3(floor(q)); c += step(0.9972, hs) * smoothstep(-0.1, 0.25, y) * (0.55 + 0.45 * sin(T * 2.0 + hs * 60.0));');
    if (L.bands) s.push('  c += pal(fract(rd.x * 0.5 + rd.z * 0.3 + T * 0.01)) * smoothstep(0.05, 0.6, y) * pow(0.5 + 0.5 * sin(rd.x * 8.0 + sin(rd.z * 6.0 + T * 0.15) * 2.5), 3.0) * 0.25;');
    if (L.planet) s.push('  float pd = dot(rd, PLD), cs = cos(PLS);', '  if (pd > cs) { vec3 v = rd - PLD * pd; float lit = clamp(dot(normalize(v + PLD * 0.0001), SUN) * 0.7 + 0.45, 0.06, 1.0); c = mix(c, PLC * lit, smoothstep(cs, cs + 0.0006, pd)); }',
      L.planet.ring ? '  { vec3 v = rd - PLD * pd; float rr = length(v - dot(v, normalize(vec3(0.3, 1.0, 0.1))) * normalize(vec3(0.3, 1.0, 0.1)) * 3.0) / sin(PLS); if (pd > 0.0 && rr > 1.4 && rr < 2.1 && (pd < cs || dot(v, vec3(0.0, 1.0, 0.0)) < 0.0)) c = mix(c, PLC * 0.8, 0.45 * smoothstep(1.4, 1.5, rr) * smoothstep(2.1, 1.95, rr)); }' : '');
    s.push('  return lin(c);', '}');
    return s.filter(Boolean).join('\n');
  },
  water: `vec3 waterCol(vec3 p, vec3 n, vec3 rd) {
  vec3 nn = normalize(n + vec3(sin(p.x * 1.3 + T * 1.5) * 0.04 + sin(p.z * 0.7 - T) * 0.03, 0.0, cos(p.z * 1.1 + T * 1.2) * 0.04 + sin(p.x * 0.5 + T * 0.7) * 0.02));
  float fr = 0.04 + 0.96 * pow(1.0 - max(dot(nn, -rd), 0.0), 5.0);
  return mix(lin(pal(0.62)) * 0.08 + lin(SKYL) * 0.15, sky(reflect(rd, nn)), fr);
}`,
  objects: `// sparks, creatures, thrown balls and the gate: drawn straight from their positions
vec3 objects(vec3 ro, vec3 rd, float tmax, vec3 col) {
  for (int i = 0; i < ${MAX_O}; i++) {
    if (float(i) >= uNO) break;
    vec4 o = uO[i], c = uOC[i]; vec3 oc = o.xyz - ro; float b = dot(oc, rd);
    if (b < 0.0) continue;
    vec3 cp = oc - rd * b; float d2 = dot(cp, cp), r = o.w;
    if (c.w > 2.5 && c.w < 3.5) {
      if (d2 < r * r) { float th = b - sqrt(r * r - d2); if (th < tmax) { vec3 p = ro + rd * th, n = normalize(p - o.xyz); float dif = clamp(dot(n, SUN), 0.0, 1.0); vec3 rf = reflect(rd, n); col = lin(c.rgb) * (0.2 + 0.8 * dif) + sky(rf) * 0.3 + vec3(pow(max(dot(rf, SUN), 0.0), 40.0)); tmax = th; } }
    } else if (b < tmax) {
      float k = c.w > 3.5 ? 3.0 : 7.0, g = exp(-d2 / (r * r * k)), core = smoothstep(r * r * 0.3, 0.0, d2);
      col += lin(c.rgb) * (g * (c.w > 3.5 ? 1.2 : 0.8) + core * 2.5);
    }
  }
  return col;
}`,
  bayer: 'float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }\nfloat bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }',
  main(L) {
    const st = L.style, m = [];
    m.push('void main() {', '  vec2 uv = (2.0 * gl_FragCoord.xy - uR) / uR.y;', '  vec3 ro = uP, rd = normalize(uM * vec3(uv, ZOOM));', '  float px = 1.2 / uR.y;');
    if (st === 'ghost') {
      m.push('  // x-ray: walk straight through everything, glowing wherever things are close',
        '  float t = 0.05; vec3 acc = vec3(0.0); float first = 1e9;',
        '  for (int i = 0; i < 200; i++) { if (float(i) >= uSteps) break; vec2 h = map(ro + rd * t); float a = exp(-abs(h.x) * 2.2); acc += lin(pal(h.y + t * 0.004)) * a * 0.035; if (h.x < 0.02 && first > 1e8) first = t; t += max(abs(h.x) * 0.6, 0.04 + t * 0.012); if (t > FAR) break; }',
        '  vec3 col = sky(rd) + acc * 1.4;', '  col = objects(ro, rd, first, col);');
    } else {
      m.push('  float t = 0.0, mn = 1e9, glow = 0.0; vec2 h = vec2(0.0); bool hit = false;',
        '  for (int i = 0; i < 220; i++) {', '    if (float(i) >= uSteps) break;', '    h = map(ro + rd * t);');
      if (st === 'ink') m.push('    if (t > 0.5 && h.x < 0.35) mn = min(mn, h.x / t);');
      if (st === 'glow') m.push('    glow += exp(-max(h.x, 0.0) * 3.0) * 0.012;');
      m.push('    if (h.x < min(px * t, 0.2) + 0.002) { hit = true; break; }', '    t += h.x * SF;', '    if (t > FAR) break;', '  }',
        '  vec3 col = sky(rd);', '  if (hit) {', '    vec3 p = ro + rd * t, n = calcN(p, max(0.001, px * t * 0.5)); vec3 c;',
        '    if (h.y < -0.5) c = waterCol(p, n, rd);', '    else {');
      if (st === 'sun' || st === 'dusk' || st === 'clay') {
        m.push('      vec3 alb = lin(albedo(p, n, h.y));' + (st === 'clay' ? ' alb = mix(alb, vec3(0.75), 0.45);' : ''),
          '      float ao = calcAO(p, n), dif = clamp(dot(n, SUN), 0.0, 1.0), sh = dif > 0.001 && uShadow > 0.5 ? calcSh(p + n * 0.03, SUN) : 1.0;',
          '      float skyl = clamp(0.5 + 0.5 * n.y, 0.0, 1.0), bou = clamp(0.5 - 0.5 * n.y, 0.0, 1.0);',
          '      vec3 hal = normalize(SUN - rd); float spe = pow(clamp(dot(n, hal), 0.0, 1.0), 40.0) * dif * sh;',
          st === 'clay' ? '      vec3 li = vec3(0.35) * ao + lin(SUNC) * dif * mix(0.5, 1.0, sh) * 0.9 + lin(SKYT) * skyl * ao * 0.5;'
            : '      vec3 li = lin(SUNC) * dif * sh * 1.25 + lin(SKYT) * skyl * ao * 0.8 + lin(SKYL) * bou * ao * 0.35;',
          '      c = alb * li + lin(SUNC) * spe * SPEC;',
          '      if (h.y > EMIT) c += lin(pal(h.y)) * (1.2 + 0.5 * sin(T * 2.0 + h.y * 40.0));');
      } else if (st === 'glow') {
        m.push('      vec3 alb = lin(albedo(p, n, h.y)); float ao = calcAO(p, n), fre = pow(clamp(1.0 + dot(rd, n), 0.0, 1.0), RIM);',
          '      c = alb * (0.03 + 0.12 * clamp(dot(n, SUN), 0.0, 1.0)) * ao + alb * fre * 1.5;',
          '      float ln = abs(fract(dot(p, vec3(0.13, 0.31, 0.17)) * 1.5 + h.y * 3.0 - T * 0.05) - 0.5);',
          '      c += lin(pal(h.y + 0.3)) * smoothstep(0.035, 0.0, ln) * 1.4 * ao;',
          '      if (h.y > EMIT) c += lin(pal(h.y)) * 2.0;');
      } else if (st === 'ink') {
        m.push('      float dif = clamp(dot(n, SUN), 0.0, 1.0) * 0.75 + 0.25 * (0.5 + 0.5 * n.y), ao = calcAO(p, n), sh = uShadow > 0.5 ? calcSh(p + n * 0.03, SUN) : 1.0;',
          '      float l = dif * mix(0.35, 1.0, sh) * mix(0.45, 1.0, ao), lv = floor(l * LEVELS + 0.5) / LEVELS;',
          '      vec3 tint = mix(SKYH, albedo(p, n, h.y) * 0.85 + 0.12, 0.38);',
          '      vec2 fc = gl_FragCoord.xy / uR.y * 540.0 / HATCH; float h1 = abs(fract((fc.x + fc.y) * 0.5) - 0.5), h2 = abs(fract((fc.x - fc.y) * 0.5) - 0.5);',
          '      float hatch = (lv < 0.7 ? smoothstep(0.14, 0.0, h1) : 0.0) + (lv < 0.36 ? smoothstep(0.14, 0.0, h2) : 0.0);',
          '      c = mix(tint * (0.82 + 0.18 * lv), INK, clamp(hatch, 0.0, 1.0) * 0.8);',
          '      c = mix(c, INK, smoothstep(0.72, 0.9, 1.0 - abs(dot(n, rd))));');
      }
      m.push('    }');
      if (st === 'dusk') m.push('    vec3 fc = lin(SKYH) + lin(SUNC) * pow(max(dot(rd, SUN), 0.0), 6.0) * 0.6;');
      else m.push('    vec3 fc = lin(SKYH);');
      m.push('    col = mix(c, fc, 1.0 - exp(-FOG * t));', '  }');
      if (st === 'ink') m.push('  if (!hit || t > 1.0) col = mix(col, INK, smoothstep(0.006, 0.0015, mn) * 0.9);');
      if (st === 'glow') m.push('  col += lin(pal(0.5 + T * 0.01)) * glow * 0.6;');
      m.push('  col = objects(ro, rd, hit ? t : 1e9, col);');
    }
    m.push('  col = max(col, 0.0);');
    if (st !== 'ink') m.push('  col = 1.0 - exp(-col * 1.15); col = sqrt(col);');
    m.push('  float lum = dot(col, vec3(0.299, 0.587, 0.114)); col = mix(vec3(lum), col, SAT);',
      '  vec2 q = gl_FragCoord.xy / uR; col *= 1.0 - VIG * dot(q - 0.5, q - 0.5) * 1.8;',
      '  col += (hash2(gl_FragCoord.xy + fract(T * 7.0) * 91.0) - 0.5) * GRAIN;',
      '#ifdef DITHER', '  col = floor(col * DITHER + bayer4(gl_FragCoord.xy)) / DITHER;', '#endif',
      '#ifdef SCAN', '  col *= 0.82 + 0.18 * sin(gl_FragCoord.y * 3.14159);', '#endif',
      '  gl_FragColor = vec4(col, 1.0);', '}');
    return m.join('\n');
  },
};

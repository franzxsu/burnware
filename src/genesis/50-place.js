/* ============================================================
   Genesis, part 8: finding your feet. Before you arrive, the
   computer feels around the new world with the JavaScript twin
   of its program: where is there open air? where can you see
   something worth seeing? A world where nowhere is good to stand
   is thrown away and grown again (the same way every time, so a
   seed still always means the same world). Then it hides the
   sparks you have to find.
   ============================================================ */
const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: (a) => Math.hypot(a[0], a[1], a[2]), norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  fwd: (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)],
};
/* the world's distance function, with your carvings and additions on top */
function worldSDF(W, edits) {
  const gen = W.code.gen;
  return (p, T) => {
    let d = gen(p, T);
    if (!(d === d)) d = 1;   // NaN: treat as open air
    for (let i = 0; i < edits.length; i++) {
      const e = edits[i], s = Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) - Math.abs(e[3]);
      d = e[3] < 0 ? S.smax(d, -s, -e[3] * 0.35) : S.smin(d, s, e[3] * 0.5);
    }
    return d;
  };
}
const Place = {
  march(sdf, ro, rd, far, T = 0, steps = 90) {
    let t = 0;
    for (let i = 0; i < steps; i++) { const d = sdf([ro[0] + rd[0] * t, ro[1] + rd[1] * t, ro[2] + rd[2] * t], T); if (d < 0.003 * t + 0.01) return t; t += d * 0.9; if (t > far) return -1; }
    return -1;
  },
  grad(sdf, p, T = 0, e = 0.02) {
    return v3.norm([sdf([p[0] + e, p[1], p[2]], T) - sdf([p[0] - e, p[1], p[2]], T), sdf([p[0], p[1] + e, p[2]], T) - sdf([p[0], p[1] - e, p[2]], T), sdf([p[0], p[1], p[2] + e], T) - sdf([p[0], p[1], p[2] - e], T)]);
  },
  sample(W, r) {
    const s = W.spawn, C = W.code;
    switch (s.kind) {
      case 'around': { const u = r.unit(), d = s.R * r.range(0.75, 1.8); return [u[0] * d, u[1] * d * 0.55, u[2] * d]; }
      case 'inside': { const b = s.box; return [r.range(-b, b), r.range(-b, b), r.range(-b, b)]; }
      case 'floor': return [r.range(-60, 60), r.range(1.2, 5), r.range(-60, 60)];
      case 'land': { const x = r.range(-160, 160), z = r.range(-160, 160); return [x, C.hgt(x, z) + r.range(2, 9), z]; }
      case 'tunnel': { const z = r.range(-200, 200), o = C.path(z); return [o[0] + r.range(-1, 1), o[1] + r.range(-1, 1), z]; }
      case 'orbit': { const a = r.range(0, TAU), R = s.R * r.range(0.8, 1.25); return [Math.cos(a) * R, s.h + r.range(0, s.R * 0.35), Math.sin(a) * R]; }
    }
    return [0, 5, 0];
  },
  /* score a view: how much of the picture is something, at how many different distances */
  view(sdf, pos, yaw, pitch, far) {
    const f = v3.fwd(yaw, pitch), rt = v3.norm(v3.cross([0, 1, 0], f)), up = v3.cross(f, rt), ts = [];
    let hits = 0, n = 0, close = 0;
    for (let j = -2; j <= 2; j++) for (let i = -3; i <= 3; i++) {
      const rd = v3.norm(v3.add(v3.add(v3.mul(rt, i * 0.28), v3.mul(up, j * 0.24)), v3.mul(f, 1.4)));
      const t = this.march(sdf, pos, rd, far); n++;
      if (t > 0) { hits++; ts.push(Math.log(t + 1)); if (t < 1.2) close++; }
    }
    const h = hits / n; if (!ts.length) return { score: 0, h };
    const m = ts.reduce((a, b) => a + b, 0) / ts.length, sd = Math.sqrt(ts.reduce((a, b) => a + (b - m) * (b - m), 0) / ts.length);
    return { score: (1 - Math.abs(h - 0.55) * 1.5) * 0.6 + Math.min(1, sd * 1.4) * 0.4 - close * 0.08, h };
  },
  findView(W) {
    const r = Rng(W.seed + '|view'), sdf = W.sdf, far = 120;
    let best = null;
    for (let i = 0; i < 26; i++) {
      const pos = this.sample(W, r), d = sdf(pos, 0);
      if (!(d > 1.1)) continue;
      let yaw = r.range(0, TAU), pitch = r.range(-0.3, 0.15);
      if (W.spawn.kind === 'around' || W.spawn.kind === 'orbit') { const to = v3.norm(v3.sub([0, W.spawn.kind === 'orbit' ? W.spawn.h : 0, 0], pos)); yaw = Math.atan2(to[0], to[2]) + r.range(-0.3, 0.3); pitch = clamp(Math.asin(to[1]), -0.6, 0.4); }
      if (W.spawn.kind === 'tunnel') { const a = W.code.path(pos[2] + 2), b = W.code.path(pos[2] - 2), dir = v3.norm([a[0] - b[0], a[1] - b[1], 4]); yaw = Math.atan2(dir[0], dir[2]); pitch = Math.asin(dir[1]); }
      const v = this.view(sdf, pos, yaw, pitch, far), score = v.score + r() * 0.05;
      if (!best || score > best.score) best = { pos, yaw, pitch, score, h: v.h };
      if (best.score > 0.85) break;
    }
    return best && best.score > 0.22 ? best : null;
  },
  /* sparks: in open air, near a surface, spread out, not too far from where you start */
  sparks(W, start, n) {
    const r = Rng(W.seed + '|sparks'), sdf = W.sdf, out = [], R = W.spawn.kind === 'tunnel' ? 70 : W.walk ? 55 : 45;
    for (let i = 0; i < 700 && out.length < n; i++) {
      let p;
      if (W.spawn.kind === 'tunnel') { const z = start[2] + r.range(-R, R), o = W.code.path(z); p = [o[0] + r.range(-3, 3), o[1] + r.range(-3, 3), z]; }
      else p = v3.add(start, [r.range(-R, R), r.range(-R * 0.4, R * 0.5), r.range(-R, R)]);
      const d = sdf(p, 0);
      if (!(d > 1 && d < 4.5)) continue;
      if (v3.len(v3.sub(p, start)) < 8) continue;
      if (out.some(q => v3.len(v3.sub(q, p)) < R * 0.3)) continue;
      out.push(p);
    }
    return out;
  },
};
/* ---- a seed in, a world out (with its two programs, a place to stand, and its sparks) ---- */
function buildWorld(seedText, from = 0) {
  const realm = seedText.split('>')[0].split('~')[0], muts = seedText.split('~').slice(1);
  const base = seedText.split('~')[0];
  for (let attempt = from; attempt < from + 9; attempt++) {
    const s = attempt ? base + '\u0002' + attempt : base;
    let W;
    try {
      W = growWorld(s);
      let path = s;
      for (const m of muts) { path += '~' + m; W = mutateWorld(W, Rng(path)); }
      W.seedText = seedText; W.attempt = attempt;
      W.code = writeWorld(W); W.sdf = worldSDF(W, []);
      W.start = Place.findView(W);
      if (!W.start) continue;
      W.sparkAt = Place.sparks(W, W.start.pos, W.life.sparks);
      if (W.sparkAt.length < Math.min(2, W.life.sparks)) continue;
    } catch (e) { console.warn('Genesis: world', JSON.stringify(s), 'failed:', e.message); continue; }
    const lang = Language(Rng(realm + '|lang')), nr = Rng(seedText + '|name');
    W.name = lang.word(2, 3, nr) + (nr.chance(0.35) ? ' ' + lang.word(1, 2, nr) : '');
    W.level = (seedText.match(/>(\d+)/) || [0, 1])[1] | 0 || 1;
    W.realm = realm;
    return W;
  }
  return null;
}

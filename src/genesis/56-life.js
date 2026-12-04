/* ============================================================
   Genesis, part 10: what lives there. Each seed decides how many
   little glowing creatures there are and what they are like (some
   follow you, some run, some swim in a school, some circle, some
   come close and then lose their nerve), how many sparks are
   hidden, and the world's music: its own scale and key.
   ============================================================ */
const SCALES = { 'major pentatonic': [0, 2, 4, 7, 9], 'minor pentatonic': [0, 3, 5, 7, 10], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], 'whole tone': [0, 2, 4, 6, 8, 10], hirajoshi: [0, 2, 3, 7, 8], phrygian: [0, 1, 3, 5, 7, 8, 10], 'double harmonic': [0, 1, 4, 5, 7, 8, 11], 'in sen': [0, 1, 5, 7, 10] };
function makeLife(r, W) {
  let scale, sname;
  if (r.chance(0.25)) { scale = [0]; for (let i = 1; i < 12; i++) if (r.chance(0.42)) scale.push(i); if (scale.length < 4) scale = [0, 3, 7, 10]; sname = 'a scale of its own'; }
  else { sname = r.pick(Object.keys(SCALES)); scale = SCALES[sname]; }
  const music = { scale, sname, root: q4(55 * Math.pow(2, r.int(10, 26) / 12)), wave: r.pick(['sine', 'triangle', 'sine', 'square']), voices: r.int(2, 4), drift: q4(r.range(0.04, 0.3)), bright: q4(r.range(300, 1600)), echo: q4(r.range(0.15, 0.55)) };
  const kind = r.weighted({ follow: 2, flee: 2, school: 2.5, orbit: 1.2, curious: 1.6 });
  const wisps = { n: r.weighted({ 0: 0.8, 3: 1, 5: 1.5, 7: 1.5, 10: 1, 14: 0.6 }) | 0, kind, size: q4(r.range(0.12, 0.32)), speed: q4(r.range(2.5, 7)), hue: q4(r()), spread: q4(r.range(0.05, 0.35)), chirp: r.chance(0.7) };
  return { music, wisps, sparks: r.int(3, 7) };
}
const WISP_WORDS = { follow: 'follow you around', flee: 'keep their distance', school: 'swim in a school', orbit: 'circle slowly', curious: 'come close, then lose their nerve' };
const Wisps = {
  reset(W, center) {
    const L = W.life.wisps, r = Rng(W.seed + '|wisps'); this.L = L; this.list = [];
    for (let i = 0; i < L.n; i++) {
      let p = null;
      for (let k = 0; k < 30 && !p; k++) { const c = v3.add(center, [r.range(-14, 14), r.range(-2, 8), r.range(-14, 14)]); if (Play.sdf(c, 0) > 1.2) p = c; }
      if (!p) p = center.slice();
      this.list.push({ p, v: [0, 0, 0], ph: r() * TAU, home: p.slice(), size: L.size * r.range(0.8, 1.25), col: palAt(W.look.pal, (L.hue + r.range(-L.spread, L.spread) + 1) % 1).map(c => Math.min(1, c * 1.2 + 0.15)), mood: 0, cool: 0 });
    }
  },
  update(dt, T) {
    const L = this.L; if (!L) return;
    const P = Play.pos, n = this.list.length; let cx = [0, 0, 0], cv = [0, 0, 0];
    for (const w of this.list) { cx = v3.add(cx, w.p); cv = v3.add(cv, w.v); }
    if (n) { cx = v3.mul(cx, 1 / n); cv = v3.mul(cv, 1 / n); }
    for (const w of this.list) {
      const toP = v3.sub(P, w.p), dP = v3.len(toP) || 1e-3, dir = v3.mul(toP, 1 / dP);
      const wander = [Math.sin(T * 0.7 + w.ph) + Math.sin(T * 0.31 + w.ph * 2), Math.sin(T * 0.53 + w.ph * 3) * 0.6, Math.cos(T * 0.61 + w.ph) + Math.cos(T * 0.29 + w.ph * 5)];
      let want = v3.mul(wander, 0.5);
      if (L.kind === 'follow') want = v3.add(want, v3.add(v3.mul(dir, (dP - 4) * 0.6), v3.mul(v3.norm(v3.cross(dir, [0, 1, 0])), 1.2)));
      else if (L.kind === 'flee') { if (dP < 11) want = v3.add(want, v3.mul(dir, -(11 - dP) * 0.9)); else want = v3.add(want, v3.mul(v3.sub(w.home, w.p), 0.05)); }
      else if (L.kind === 'school') { want = v3.add(want, v3.add(v3.mul(v3.sub(cx, w.p), 0.15), v3.mul(cv, 0.3))); for (const o of this.list) { const d = v3.sub(w.p, o.p), l = v3.len(d); if (o !== w && l < 1.5) want = v3.add(want, v3.mul(d, (1.5 - l) * 2)); } if (dP < 4) want = v3.add(want, v3.mul(dir, -2)); if (dP > 25) want = v3.add(want, v3.mul(dir, 0.8)); }
      else if (L.kind === 'orbit') { const c = v3.sub(w.p, w.home), r = Math.hypot(c[0], c[2]) || 1; want = v3.add(want, v3.add([-c[2] / r * 2, 0, c[0] / r * 2], v3.mul([c[0], 0, c[2]], (5 - r) / r * 0.5))); }
      else if (L.kind === 'curious') { w.cool -= dt; if (w.cool > 0) want = v3.add(want, v3.mul(dir, -3)); else if (dP < 2.4) { w.cool = 3 + Math.random() * 3; if (L.chirp) Sound2.chirp(w); } else want = v3.add(want, v3.mul(dir, 1.6)); }
      /* keep off the walls */
      const d = Play.sdf(w.p, T);
      if (d < 2.5) want = v3.add(want, v3.mul(Place.grad(Play.sdf, w.p, T, 0.05), (2.5 - d) * 3));
      const k = 1 - Math.exp(-dt * 2.5); for (let i = 0; i < 3; i++) w.v[i] += (want[i] * L.speed * 0.5 - w.v[i]) * k;
      const sp = v3.len(w.v); if (sp > L.speed) w.v = v3.mul(w.v, L.speed / sp);
      for (let i = 0; i < 3; i++) w.p[i] += w.v[i] * dt;
      if (Play.sdf(w.p, T) < w.size) { const g = Place.grad(Play.sdf, w.p, T, 0.05); w.p = v3.add(w.p, v3.mul(g, w.size)); }
      if (dP > 80) { const { f } = Play.basis(false); w.p = v3.add(P, v3.add(v3.mul(f, -12), [Math.random() * 6 - 3, 3, Math.random() * 6 - 3])); w.home = w.p.slice(); }
      if (dP < 1.4 && L.chirp && w.mood <= 0) { Sound2.chirp(w); w.mood = 1.5; }
      w.mood -= dt;
      for (const b of Play.balls) if (v3.len(v3.sub(b.p, w.p)) < b.r + w.size + 0.3) { w.v = v3.add(w.v, v3.mul(v3.norm(v3.sub(w.p, b.p)), 8)); if (w.mood <= 0) { Sound2.chirp(w); w.mood = 1; } }
    }
  },
};

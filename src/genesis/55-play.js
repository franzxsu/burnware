/* ============================================================
   Genesis, part 9: being there. You are a small ball of a person
   (half a unit across) that the world pushes back on: walk with
   gravity or fly, carve holes, add lumps, throw balls that bounce
   off whatever the seed grew. All of it asks the JavaScript twin
   of the world program "how far is the nearest surface?".
   ============================================================ */
const Play = {
  R: 0.5,
  reset(W) {
    const s = W.start;
    this.W = W; this.pos = s.pos.slice(); this.vel = [0, 0, 0]; this.yaw = s.yaw; this.pitch = s.pitch; this.fly = !W.walk; this.ground = false;
    this.edits = []; this.balls = []; this.fx = []; this.got = 0; this.gate = null; this.entered = false;
    this.sparks = W.sparkAt.map(p => ({ p, taken: false, ph: Math.random() * TAU }));
    this.sdf = worldSDF(W, this.edits);
    this.spawnY = s.pos[1];
  },
  basis(withPitch = true) {
    const f = v3.fwd(this.yaw, withPitch ? this.pitch : 0), rt = v3.norm(v3.cross([0, 1, 0], f)), up = v3.cross(f, rt);
    return { f, rt, up };
  },
  /* move, fall, bump into things */
  update(dt, I, T) {
    const { f, rt } = this.basis(true), flat = v3.fwd(this.yaw, 0), rflat = v3.norm(v3.cross([0, 1, 0], flat)), v = this.vel;
    if (this.fly) {
      const wish = v3.add(v3.add(v3.mul(f, I.fwd), v3.mul(rt, I.side)), [0, I.up, 0]), sp = I.boost ? 28 : 9, k = 1 - Math.exp(-dt * 5);
      for (let i = 0; i < 3; i++) v[i] += (wish[i] * sp - v[i]) * k;
    } else {
      const wish = v3.add(v3.mul(flat, I.fwd), v3.mul(rflat, I.side)), sp = I.boost ? 11 : 5.5, k = 1 - Math.exp(-dt * (this.ground ? 10 : 2));
      v[0] += (wish[0] * sp - v[0]) * k; v[2] += (wish[2] * sp - v[2]) * k;
      v[1] -= 22 * dt;
      if (I.jump && this.ground) { v[1] = 9.5; this.ground = false; Sound2.blip(0); }
    }
    const dist = v3.len(v) * dt, n = Math.min(10, Math.max(1, Math.ceil(dist / (this.R * 0.45))));
    this.ground = false;
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < 3; i++) this.pos[i] += v[i] * dt / n;
      this.collide(T);
    }
    if (!this.fly && !this.ground) { const d = this.sdf([this.pos[0], this.pos[1] - 0.12, this.pos[2]], T); if (d < this.R) this.ground = true; }
    if (this.pos[1] < this.spawnY - 260 || !(this.pos[0] === this.pos[0])) { this.pos = this.W.start.pos.slice(); this.vel = [0, 0, 0]; UI.toast('You fell out of the world. Back to the start.'); }
  },
  collide(T) {
    for (let k = 0; k < 3; k++) {
      const d = this.sdf(this.pos, T); if (!(d < this.R)) return;
      const nrm = Place.grad(this.sdf, this.pos, T, 0.03);
      for (let i = 0; i < 3; i++) this.pos[i] += nrm[i] * (this.R - d + 0.002);
      const vn = v3.dot(this.vel, nrm); if (vn < 0) for (let i = 0; i < 3; i++) this.vel[i] -= nrm[i] * vn;
      if (nrm[1] > 0.55) this.ground = true;
    }
  },
  /* the three tools: aim along a ray (from the middle of the screen, or where you tapped) */
  aim(dir) { const t = Place.march(this.sdf, this.pos, dir, 90, App.T, 110); if (t < 0) return null; const p = v3.add(this.pos, v3.mul(dir, t)); return { p, n: Place.grad(this.sdf, p, App.T, 0.03), t }; },
  carve(dir) {
    const h = this.aim(dir); if (!h) { UI.toast('Nothing there to carve. Get closer.'); return; }
    const R = 2.4 * (0.85 + Math.random() * 0.3);
    this.edit([h.p[0], h.p[1], h.p[2], -R]); this.burst(h.p, 0.08, 6); Sound2.carve();
  },
  build(dir) {
    const h = this.aim(dir); if (!h) { UI.toast('Nothing there to build on.'); return; }
    const R = 1.5 * (0.85 + Math.random() * 0.3), c = v3.add(h.p, v3.mul(h.n, R * 0.35));
    if (v3.len(v3.sub(c, this.pos)) < R + this.R + 0.2) { UI.toast('Too close: you would be inside it.'); return; }
    this.edit([c[0], c[1], c[2], R]); Sound2.build();
  },
  edit(e) { this.edits.push(e); if (this.edits.length > MAX_E) this.edits.shift(); },
  throwBall(dir) {
    const col = palAt(this.W.look.pal, Math.random());
    this.balls.push({ p: v3.add(this.pos, v3.mul(dir, this.R + 0.45)), v: v3.add(v3.mul(dir, 17), v3.add(v3.mul(this.vel, 0.5), [0, 2.5, 0])), r: 0.35, col, age: 0, rest: 0 });
    if (this.balls.length > 8) this.balls.shift();
    Sound2.blip(1);
  },
  burst(p, size, n) { for (let i = 0; i < n; i++) this.fx.push({ p: p.slice(), v: v3.mul(v3.norm([Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5]), 3 + Math.random() * 5), life: 0.6 + Math.random() * 0.4, r: size * (1 + Math.random()), col: palAt(this.W.look.pal, Math.random()) }); },
  /* balls, sparks, sparkles and the gate */
  things(dt, T) {
    for (const b of this.balls) {
      b.age += dt; b.v[1] -= 18 * dt;
      const n = Math.min(8, Math.max(1, Math.ceil(v3.len(b.v) * dt / (b.r * 0.5))));
      for (let s = 0; s < n; s++) {
        for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt / n;
        const d = this.sdf(b.p, T);
        if (d < b.r) {
          const nr = Place.grad(this.sdf, b.p, T, 0.03); for (let i = 0; i < 3; i++) b.p[i] += nr[i] * (b.r - d);
          const vn = v3.dot(b.v, nr); if (vn < 0) { for (let i = 0; i < 3; i++) b.v[i] -= nr[i] * vn * 1.62; b.v = v3.mul(b.v, 0.985); if (vn < -2.5) Sound2.bounce(-vn); }
        }
      }
      this.sparks.forEach(sp => { if (!sp.taken && v3.len(v3.sub(sp.p, b.p)) < 1.4) this.take(sp, 'A ball caught a spark!'); });
    }
    this.balls = this.balls.filter(b => b.age < 45 && b.p[1] > this.spawnY - 300);
    for (const sp of this.sparks) if (!sp.taken && v3.len(v3.sub(sp.p, this.pos)) < 1.9) this.take(sp);
    for (const p of this.fx) { p.life -= dt; p.v[1] -= 6 * dt; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt; }
    this.fx = this.fx.filter(p => p.life > 0);
    if (this.gate && !this.entered && v3.len(v3.sub(this.gate, this.pos)) < 2.6) { this.entered = true; App.next(); }
  },
  take(sp, why) {
    sp.taken = true; this.got++; this.burst(sp.p, 0.12, 14); Sound2.spark(this.got);
    const left = this.sparks.length - this.got;
    if (!left) { this.openGate(); UI.toast('All the sparks! A gate has opened nearby. Walk into it.'); }
    else UI.toast(why || `A spark! ${left} to go.`);
    UI.hud();
  },
  openGate() {
    const { f } = this.basis(false);
    let best = v3.add(this.pos, v3.mul(f, 6));
    for (let k = 0; k < 40; k++) { const a = this.yaw + (k % 2 ? 1 : -1) * k * 0.15, c = v3.add(this.pos, [Math.sin(a) * 7, 1, Math.cos(a) * 7]); if (this.sdf(c, App.T) > 2.5) { best = c; break; } }
    this.gate = best; Sound2.gate();
  },
  /* everything the shader draws on top of the world, packed into two lists of vec4 */
  objects(T, wisps) {
    const O = [], C = [], push = (p, r, col, type) => { if (O.length >= MAX_O * 4) return; O.push(p[0], p[1], p[2], r); C.push(col[0], col[1], col[2], type); };
    if (this.gate) push(this.gate, 1.4 + Math.sin(T * 3) * 0.15, [1, 0.95, 0.8], 4);
    for (const sp of this.sparks) if (!sp.taken) push([sp.p[0], sp.p[1] + Math.sin(T * 2 + sp.ph) * 0.25, sp.p[2]], 0.42 + Math.sin(T * 5 + sp.ph) * 0.06, [1, 0.85, 0.45], 1);
    for (const b of this.balls) push(b.p, b.r, b.col, 3);
    for (const w of wisps) push(w.p, w.size, w.col, 2);
    for (const p of this.fx) push(p.p, p.r * Math.max(0.2, p.life), p.col, 2);
    const n = O.length / 4; while (O.length < MAX_O * 4) { O.push(0, 0, 0, 0); C.push(0, 0, 0, 0); }
    return { O: new Float32Array(O), C: new Float32Array(C), n };
  },
  editArray() { const E = new Float32Array(MAX_E * 4); this.edits.forEach((e, i) => E.set(e, i * 4)); return E; },
  nearestSpark() { let best = null, bd = 1e9; for (const sp of this.sparks) if (!sp.taken) { const d = v3.len(v3.sub(sp.p, this.pos)); if (d < bd) { bd = d; best = sp; } } return best ? { p: best.p, d: bd } : this.gate ? { p: this.gate, d: v3.len(v3.sub(this.gate, this.pos)), gate: true } : null; },
};

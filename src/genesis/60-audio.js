/* ============================================================
   Genesis, part 11: the sound of a world. A slow drone in the
   world's own key, wind that rises when you move fast, and every
   spark, bounce and chirp played in that world's scale, so each
   seed has its own music.
   ============================================================ */
const Sound2 = {
  on: false, ac: null, drone: null,
  start() {
    if (this.ac) return true;
    try {
      const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)();
      this.out = ac.createGain(); this.out.gain.value = 0.55; this.out.connect(ac.destination);
      this.echo = ac.createDelay(1.5); this.fb = ac.createGain(); this.echoOut = ac.createGain(); this.echoOut.gain.value = 0.5;
      this.echo.connect(this.fb); this.fb.connect(this.echo); this.echo.connect(this.echoOut); this.echoOut.connect(this.out);
      const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      return true;
    } catch (e) { return false; }
  },
  set(on) {
    this.on = on;
    if (on) { if (!this.start()) return; this.ac.resume(); if (App.W) this.world(App.W); }
    else this.stopDrone();
  },
  freq(deg) { const M = this.M, n = M.scale.length, o = Math.floor(deg / n), s = M.scale[((deg % n) + n) % n]; return M.root * Math.pow(2, (s + 12 * o) / 12); },
  stopDrone() { if (this.drone) { const t = this.ac.currentTime; this.drone.g.gain.setTargetAtTime(0, t, 0.4); const d = this.drone; setTimeout(() => d.nodes.forEach(n => { try { n.stop(); } catch (e) { /* already stopped */ } }), 2500); this.drone = null; } },
  world(W) {
    this.M = W.life.music; if (!this.on || !this.start()) return;
    this.stopDrone();
    const ac = this.ac, t = ac.currentTime, M = this.M, g = ac.createGain(), lp = ac.createBiquadFilter(), nodes = [];
    g.gain.value = 0; g.gain.setTargetAtTime(0.16, t, 1.5); lp.type = 'lowpass'; lp.frequency.value = M.bright; lp.Q.value = 2;
    lp.connect(g); g.connect(this.out);
    this.echo.delayTime.value = 0.25 + M.echo * 0.5; this.fb.gain.value = M.echo * 0.7;
    const degs = [0, M.scale.length >= 5 ? 2 : 1, M.scale.length, M.scale.length + (M.scale.length >= 5 ? 4 : 2)].slice(0, M.voices);
    degs.forEach((dg, i) => {
      const o = ac.createOscillator(), og = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
      o.type = M.wave; o.frequency.value = this.freq(dg) / (M.wave === 'square' ? 2 : 1); o.detune.value = (i - 1) * 6;
      og.gain.value = (M.wave === 'square' ? 0.05 : 0.25) / (i + 1);
      lfo.frequency.value = M.drift * (1 + i * 0.37); lg.gain.value = og.gain.value * 0.6; lfo.connect(lg); lg.connect(og.gain);
      o.connect(og); og.connect(lp); o.start(t); lfo.start(t); nodes.push(o, lfo);
    });
    const wn = ac.createBufferSource(), wf = ac.createBiquadFilter(), wg = ac.createGain();
    wn.buffer = this.noise; wn.loop = true; wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.8; wg.gain.value = 0;
    wn.connect(wf); wf.connect(wg); wg.connect(this.out); wn.start(t); nodes.push(wn);
    this.drone = { g, lp, wg, wf, nodes };
  },
  motion(speed) {
    if (!this.drone) return; const t = this.ac.currentTime, D = this.drone;
    D.wg.gain.setTargetAtTime(Math.min(0.12, speed * speed / 2500), t, 0.3); D.wf.frequency.setTargetAtTime(300 + speed * 40, t, 0.3);
    D.lp.frequency.setTargetAtTime(this.M.bright * (0.7 + Math.min(1.5, speed / 15)), t, 0.5);
  },
  note(deg, dur = 0.4, vol = 0.18, type = 'triangle', when = 0, echo = 0.35) {
    if (!this.on || !this.ac || !this.M) return;
    const ac = this.ac, t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = this.freq(deg); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.out); if (echo) { const e = ac.createGain(); e.gain.value = echo; g.connect(e); e.connect(this.echo); }
    o.start(t); o.stop(t + dur + 0.05);
  },
  hiss(dur, f0, f1, vol) {
    if (!this.on || !this.ac) return;
    const ac = this.ac, t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  spark(k) { const n = this.M ? this.M.scale.length : 5; for (let i = 0; i < 3; i++) this.note(n + k + i * 2, 0.6, 0.15, 'sine', i * 0.08, 0.5); },
  gate() { const n = this.M ? this.M.scale.length : 5; for (let i = 0; i < 8; i++) this.note(i + n, 1.2, 0.13, 'sine', i * 0.11, 0.6); },
  carve() { this.hiss(0.45, 3000, 200, 0.35); this.note(-2, 0.3, 0.12, 'sine', 0, 0); },
  build() { this.note(0, 0.5, 0.25, 'sine', 0, 0.2); this.hiss(0.15, 800, 200, 0.12); },
  bounce(v) { this.note(Math.min(12, Math.round(v / 2)), 0.18, Math.min(0.2, v / 60), 'sine', 0, 0.15); },
  blip(i) { this.note(i ? 7 : 4, 0.08, 0.06, 'square', 0, 0); },
  chirp(w) { const n = this.M ? this.M.scale.length : 5, b = 2 * n + Math.floor(Math.random() * n); this.note(b, 0.12, 0.08, 'sine', 0, 0.4); this.note(b + 2, 0.12, 0.06, 'sine', 0.07, 0.4); },
  whoosh() { this.hiss(1.4, 200, 6000, 0.25); },
};

/* ============================================================
   Genesis, part 14: the loop. Grow a world from a seed, compile
   it, put you in it, then every frame: move you, the balls and
   the creatures, and draw. The picture's size follows how fast
   the graphics card copes, so heavy worlds stay smooth.
   ============================================================ */
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const seedFromHash = () => { try { return decodeURIComponent((location.hash.match(/s=([^&]*)/) || [])[1] || '').trim(); } catch (e) { return ''; } };
const App = {
  T: 0, W: null, hist: [], busy: false, res: 0.55, dts: [], mut: {}, cool: 0,
  start() {
    UI.init();
    if (!GL.init($('#cv'))) { UI.log('This browser could not start WebGL, so worlds cannot be drawn here. Try another browser.', 'err'); $('#veil').classList.add('off'); return; }
    let seen = false; try { seen = localStorage.getItem('genesis.seen') === '1'; localStorage.setItem('genesis.seen', '1'); } catch (e) { /* private mode */ }
    if (!seen) UI.help(true);
    if (this.inBurnware()) { const b = document.createElement('button'); b.className = 'b'; b.textContent = 'Set as wallpaper'; b.onclick = () => this.wallpaper(); $('#code header').insertBefore(b, $('#bCodeX')); }
    addEventListener('hashchange', () => { const s = seedFromHash(); if (s && (!this.W || s !== this.W.seedText)) this.go(s); });
    this.go(seedFromHash() || randomSeed());
    requestAnimationFrame((t) => this.frame(t));
  },
  async go(seedText, opts = {}) {
    if (this.busy) return; this.busy = true;
    $('#veil').classList.remove('off'); UI.logStart(); UI.log(`seed <b>“${esc(seedText)}”</b>`);
    await wait(60);
    let W = buildWorld(seedText);
    if (!W) return this.fail('that seed would not grow anywhere to stand. try another one.');
    for (let k = 0; ; k++) {
      UI.log(`grew <b>${W.code.nodes}</b> ideas into ${esc(ARCHE_NAMES[W.arche])}${W.attempt ? ` <span style="opacity:.6">(after throwing ${W.attempt} away)</span>` : ''}`);
      if (W.change) UI.log(`mutation: <b>${esc(W.change)}</b>`);
      W.shader = buildShader(W);
      UI.log(`wrote <b>${W.shader.full.split('\n').length}</b> lines of GLSL and a JavaScript twin to walk on`);
      await wait(30);
      const job = GL.start(W.shader.full); UI.log('compiling…');
      while (!GL.ready(job)) await wait(20);
      try { GL.finish(job); W.compileMs = job.ms; break; }
      catch (e) {
        console.warn('Genesis compile failed', e.message); UI.log('the graphics card refused that one. growing another…', 'err');
        if (k > 3 || !(W = buildWorld(seedText, W.attempt + 1))) return this.fail('could not compile this seed. try another.');
      }
    }
    UI.log(`compiled in <b>${W.compileMs}</b> ms · ${esc(W.look.style)} light · music in ${esc(W.life.music.sname)}`);
    UI.log(`<b>${W.sparkAt.length}</b> sparks hidden in <b>${esc(W.name)}</b>`);
    this.W = W; Play.reset(W); Wisps.reset(W, W.start.pos); Sound2.world(W); UI.setWorld(W);
    if (!opts.back && this.hist[this.hist.length - 1] !== seedText) this.hist.push(seedText);
    try { history.replaceState(null, '', '#s=' + encodeURIComponent(seedText)); } catch (e) { /* sandboxed */ }
    this.T = 0; await wait(80); $('#veil').classList.add('off'); UI.logEnd(); this.busy = false;
  },
  fail(msg) { UI.log(msg, 'err'); this.busy = false; if (this.W) { $('#veil').classList.add('off'); UI.logEnd(); } },
  mutate() { if (!this.W || this.busy) return; const s = this.W.seedText, n = (this.mut[s] = (this.mut[s] || 0) + 1); this.go(s + '~' + n); },
  back() { if (this.busy) return; if (this.hist.length < 2) { UI.toast('This is the first world you visited.'); return; } this.hist.pop(); this.go(this.hist[this.hist.length - 1], { back: true }); },
  next() { Sound2.whoosh(); this.go(this.W.realm + '>' + (this.W.level + 1)); },
  state(w, h, steps, shadow) {
    const B = Play.basis(true), ob = Play.objects(this.T, Wisps.list || []);
    return { w, h, T: this.T, pos: Play.pos, M: new Float32Array([...B.rt, ...B.up, ...B.f]), steps, shadow, ne: Play.edits.length, E: Play.editArray(), no: ob.n, O: ob.O, C: ob.C };
  },
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - (this.last || now)) / 1000)); this.last = now;
    if (!this.W || !GL.prog) return;
    this.T += dt;
    if (!this.busy && $('#help').hidden) { Play.update(dt, UI.input(), this.T); Play.things(dt, this.T); Wisps.update(dt, this.T); Sound2.motion(v3.len(Play.vel)); UI.compass(); }
    /* keep it smooth: shrink the picture when frames are slow, grow it back when there is room */
    this.dts.push(dt); if (this.dts.length > 24) this.dts.shift();
    this.cool -= dt;
    if (this.cool <= 0 && this.dts.length >= 12) {
      const avg = this.dts.reduce((a, b) => a + b, 0) / this.dts.length;
      if (avg > 1 / 30 && this.res > 0.25) { this.res = Math.max(0.25, this.res * 0.85); this.cool = 0.4; this.dts = []; }
      else if (avg < 1 / 55 && this.res < 1) { this.res = Math.min(1, this.res * 1.08); this.cool = 0.8; this.dts = []; }
    }
    const cv = GL.cv, dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(64, Math.round(innerWidth * dpr * this.res)), h = Math.max(48, Math.round(innerHeight * dpr * this.res));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    GL.draw(this.state(w, h, this.res < 0.38 ? 110 : 170, this.res > 0.42));
  },
  /* a big, careful picture of what you see */
  snapshot(size = 1600) {
    const cv = GL.cv, w0 = cv.width, h0 = cv.height, k = size / Math.max(innerWidth, innerHeight);
    cv.width = Math.round(innerWidth * k); cv.height = Math.round(innerHeight * k);
    GL.draw(this.state(cv.width, cv.height, 220, true));
    const url = cv.toDataURL('image/jpeg', 0.9); cv.width = w0; cv.height = h0; return url;
  },
  shot() {
    if (!this.W) return; const a = document.createElement('a');
    a.href = this.snapshot(); a.download = 'genesis-' + this.W.seedText.replace(/[^a-z0-9]+/gi, '-').slice(0, 40) + '.jpg'; document.body.append(a); a.click(); a.remove();
    UI.toast('Saved a picture of ' + this.W.name);
  },
  inBurnware() { try { return window.parent !== window && !!parent.BW && !!parent.BW.Wall; } catch (e) { return false; } },
  wallpaper() {
    try { const P = parent.BW; P.Store.data.customWall = this.snapshot(); P.Store.data.wall = 'custom'; P.Store.save(); P.Wall.paint(); UI.toast(this.W.name + ' is now your wallpaper'); }
    catch (e) { UI.toast('Could not set the wallpaper (not enough room to save it)'); }
  },
};
App.start();

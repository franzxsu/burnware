/* ============================================================
   Genesis, part 13: hands and eyes. Keyboard, mouse (pointer
   lock), touch (a thumb-stick and taps), the build log, the HUD,
   and the code reader that shows the program that was written.
   ============================================================ */
const $ = (s) => document.querySelector(s);
const esc = (s) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const HL = /(\/\/.*$)|\b(\d+\.?\d*(?:e-?\d+)?)\b|\b(vec2|vec3|vec4|mat2|mat3|float|int|bool|void|const|let|function|uniform)\b|\b(for|if|else|return|break|continue)\b|\b(sdBox|sdCyl|sdTor|sdHex|sdCross|smin|smax|opU|opSU|stairs|rotAx|rot2|hash2|hash3|vnoise2|vnoise3|hgt|path|gen|map|pal|albedo|length|abs|sin|cos|fract|floor|clamp|mix|dot|min|max|sqrt|mod|atan|normalize|cross|smoothstep|pow|exp|log|Math\.\w+|S\.\w+)\b/g;
const highlight = (src) => src.split('\n').map(l => '<span class="ln">' + esc(l).replace(HL, (m, c, n, t, k, f) => c ? `<span class="c">${c}</span>` : n ? `<span class="n">${n}</span>` : t ? `<span class="t">${t}</span>` : k ? `<span class="k">${k}</span>` : `<span class="f">${f}</span>`) + '</span>').join('');
const UI = {
  keys: new Set(), tool: 'carve', locked: false, noLock: false, stick: null, look: null, jumpHeld: false, downHeld: false, view: 'glsl',
  init() {
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    document.body.classList.toggle('touch', this.touch);
    const cv = $('#cv');
    $('#bar').addEventListener('submit', (e) => { e.preventDefault(); const s = $('#seed').value.trim() || randomSeed(); $('#seed').value = s; $('#seed').blur(); App.go(s); });
    $('#bRandom').onclick = () => { const s = randomSeed(); $('#seed').value = s; App.go(s); };
    $('#bMutate').onclick = () => App.mutate();
    $('#bBack').onclick = () => App.back();
    $('#bFly').onclick = () => this.setFly(!Play.fly);
    $('#bCode').onclick = () => this.code(!$('#code').classList.contains('open'));
    $('#bCodeX').onclick = () => this.code(false);
    $('#bSound').onclick = () => { const on = !Sound2.on; Sound2.set(on); $('#bSound').setAttribute('aria-pressed', on); };
    $('#bHelp').onclick = () => this.help(true);
    $('#helpGo').onclick = () => { this.help(false); if (!this.touch) this.lock(); };
    $('#bCopy').onclick = () => { const url = location.href.split('#')[0] + '#s=' + encodeURIComponent(App.W.seedText); (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => this.toast('Link copied: anyone who opens it gets this exact world'), () => this.toast(url)); };
    $('#bShot').onclick = () => App.shot();
    for (const [id, t] of [['vGLSL', 'glsl'], ['vJS', 'js'], ['vAll', 'all']]) $('#' + id).onclick = () => { this.view = t; this.fillCode(); };
    for (const t of ['carve', 'build', 'throw']) $('#t' + t[0].toUpperCase() + t.slice(1)).onclick = () => this.pick(t);
    /* keyboard */
    addEventListener('keydown', (e) => {
      if (e.target === $('#seed')) { if (e.key === 'Escape') $('#seed').blur(); return; }
      if (!$('#help').hidden && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) { e.preventDefault(); $('#helpGo').click(); return; }
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === '1' || k === '2' || k === '3') this.pick(['carve', 'build', 'throw'][+k - 1]);
      else if (k === 'e') this.fire('throw'); else if (k === 'g') this.setFly(!Play.fly); else if (k === 'm') App.mutate(); else if (k === 'r') $('#bRandom').click();
      else if (k === 'c' && !e.ctrlKey && !e.metaKey) $('#bCode').click(); else if (k === 'h') this.help($('#help').hidden); else if (k === 'b') App.back();
      else if (e.key === 'Enter') { e.preventDefault(); if (document.pointerLockElement) document.exitPointerLock(); $('#seed').focus(); $('#seed').select(); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    /* mouse: click to step in, then the mouse is your head */
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === cv; document.body.classList.toggle('locked', this.locked); $('#cross').hidden = !this.locked && !this.touch; });
    document.addEventListener('pointerlockerror', () => { this.noLock = true; this.toast('Drag to look around; click to use a tool'); });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('mousemove', (e) => { if (this.locked) this.turn(e.movementX, e.movementY); });
    cv.addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.move(e));
    addEventListener('pointerup', (e) => this.up(e)); addEventListener('pointercancel', (e) => this.up(e));
    const hold = (id, prop) => { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); this[prop] = true; b.classList.add('on'); }); const off = () => { this[prop] = false; b.classList.remove('on'); }; b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off); };
    hold('#pJump', 'jumpHeld'); hold('#pDown', 'downHeld');
    $('#cross').hidden = !this.touch;
  },
  lock() { const cv = $('#cv'); if (this.noLock || this.touch || !cv.requestPointerLock) return; try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => { this.noLock = true; }); } catch (e) { this.noLock = true; } },
  turn(dx, dy) { Play.yaw += dx * 0.0024; Play.pitch = clamp(Play.pitch - dy * 0.0024, -1.5, 1.5); },
  down(e) {
    if (e.pointerType === 'mouse') {
      if (this.locked) { if (e.button === 0) this.fire(this.tool); else if (e.button === 2) this.fire(this.tool === 'build' ? 'carve' : 'build'); return; }
      if (!this.noLock && $('#help').hidden) { this.lock(); return; }
      this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp, btn: e.button }; return;
    }
    e.preventDefault();
    if (e.clientX < innerWidth * 0.42 && !this.stick) { this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; const s = $('#stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on'); }
    else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: e.timeStamp };
  },
  move(e) {
    if (this.stick && e.pointerId === this.stick.id) { const dx = e.clientX - this.stick.x, dy = e.clientY - this.stick.y, l = Math.hypot(dx, dy), k = l > 46 ? 46 / l : 1; this.stick.dx = dx * k / 46; this.stick.dy = dy * k / 46; $('#stick i').style.transform = `translate(${dx * k}px, ${dy * k}px)`; }
    else if (this.look && e.pointerId === this.look.id) { this.turn((e.clientX - this.look.x) * (this.touch ? 1.6 : 1.2), (e.clientY - this.look.y) * (this.touch ? 1.6 : 1.2)); this.look.x = e.clientX; this.look.y = e.clientY; }
  },
  up(e) {
    if (this.stick && e.pointerId === this.stick.id) { this.stick = null; $('#stick').classList.remove('on'); $('#stick i').style.transform = ''; }
    else if (this.look && e.pointerId === this.look.id) {
      const L = this.look; this.look = null;
      if (Math.hypot(e.clientX - L.sx, e.clientY - L.sy) < 12 && e.timeStamp - L.t < 450) this.fire(L.btn === 2 ? (this.tool === 'build' ? 'carve' : 'build') : this.tool, this.rayAt(e.clientX, e.clientY));
    }
  },
  rayAt(x, y) {
    const r = $('#cv').getBoundingClientRect(), u = (2 * (x - r.left) - r.width) / r.height, v = -(2 * (y - r.top) - r.height) / r.height, B = Play.basis(true), z = App.W ? App.W.look.zoom : 1.5;
    return v3.norm(v3.add(v3.add(v3.mul(B.rt, u), v3.mul(B.up, v)), v3.mul(B.f, z)));
  },
  fire(tool, dir) { if (!App.W || App.busy) return; dir = dir || Play.basis(true).f; if (tool === 'carve') Play.carve(dir); else if (tool === 'build') Play.build(dir); else Play.throwBall(dir); },
  input() {
    const K = this.keys, has = (...c) => c.some(x => K.has(x));
    let fwd = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0), side = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0);
    if (this.stick) { fwd = -this.stick.dy; side = this.stick.dx; }
    const up = (has('Space') || this.jumpHeld ? 1 : 0) - (has('ControlLeft', 'ControlRight', 'KeyQ') || this.downHeld ? 1 : 0);
    return { fwd, side, up, jump: has('Space') || this.jumpHeld, boost: has('ShiftLeft', 'ShiftRight') || (this.stick && Math.hypot(this.stick.dx, this.stick.dy) > 0.96) };
  },
  pick(t) { this.tool = t; for (const x of ['carve', 'build', 'throw']) $('#t' + x[0].toUpperCase() + x.slice(1)).setAttribute('aria-pressed', x === t); },
  setFly(on, quiet) { Play.fly = on; $('#bFly').setAttribute('aria-pressed', on); $('#pDown').hidden = !on; if (App.W && !quiet) this.toast(on ? 'Flying. Space rises, Ctrl or Q sinks.' : 'Walking. Space jumps.'); },
  toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('show'), 2600); },
  help(show) { $('#help').hidden = !show; if (show && document.pointerLockElement) document.exitPointerLock(); },
  code(show) { $('#code').classList.toggle('open', show); if (show) { if (document.pointerLockElement) document.exitPointerLock(); this.fillCode(); } },
  fillCode() {
    const W = App.W; if (!W) return;
    ['vGLSL', 'vJS', 'vAll'].forEach((id, i) => $('#' + id).setAttribute('aria-pressed', ['glsl', 'js', 'all'][i] === this.view));
    const src = this.view === 'glsl' ? W.shader.shown : this.view === 'js' ? '// the same world in JavaScript: this is what you walk on, carve and bounce off\n' + W.code.jsSrc : W.shader.full;
    $('#src').innerHTML = highlight(src);
    $('#codeSub').textContent = `seed "${W.seedText}" · ${W.code.nodes} ideas · ${W.shader.full.split('\n').length} lines in all · compiled in ${W.compileMs} ms`;
  },
  /* the log: the world being written, line by line */
  logStart() { const L = $('#log'); L.classList.remove('out'); L.innerHTML = ''; },
  log(html, cls) { const d = document.createElement('div'); d.innerHTML = html; if (cls) d.className = cls; $('#log').append(d); },
  logEnd() { $('#log').classList.add('out'); },
  setWorld(W) {
    const P = W.look.pal; let best = [1, 0.8, 0.5], bs = -1;
    for (let i = 0; i < 16; i++) { const c = palAt(P, i / 16), mx = Math.max(...c), mn = Math.min(...c), s = (mx - mn) * 0.7 + mx * 0.6; if (s > bs && mx > 0.55) { bs = s; best = c; } }
    document.documentElement.style.setProperty('--acc', `rgb(${best.map(v => Math.round(Math.min(1, v * 1.1 + 0.08) * 255)).join(',')})`);
    $('#kick').textContent = W.level > 1 ? `world ${W.level} of the ${W.realm} realm` : `seed “${W.seedText}”`;
    $('#name').textContent = W.name;
    const life = W.life.wisps.n ? `${W.life.wisps.n} creatures that ${WISP_WORDS[W.life.wisps.kind]}` : 'nothing alive';
    $('#meta').innerHTML = `${esc(ARCHE_NAMES[W.arche])}, ${esc(W.look.style)} light · <b>${W.code.nodes}</b> ideas, <b>${W.code.lines}</b> lines · ${esc(life)} · music in ${esc(W.life.music.sname)}` + (W.change ? ` · <b>${esc(W.change)}</b>` : '');
    $('#seed').value = W.seedText; $('#seed').placeholder = 'type anything, press Enter';
    $('#cv').classList.toggle('pix', !!W.look.post.dither);
    this.setFly(Play.fly, true); this.hud(); if ($('#code').classList.contains('open')) this.fillCode();
    setTimeout(() => this.toast(`Find the ${Play.sparks.length} sparks ✦. The arrow, top right, points to the nearest.`), 900);
  },
  hud() { $('#count').textContent = `✦ ${Play.got}/${Play.sparks.length}`; },
  compass() {
    const t = Play.nearestSpark(); if (!t) { $('#dist').textContent = ''; return; }
    const B = Play.basis(true), d = v3.sub(t.p, Play.pos), x = v3.dot(d, B.rt), y = v3.dot(d, B.up), z = v3.dot(d, B.f);
    const ang = z > 0 ? Math.atan2(x, y) : Math.atan2(x, -(Math.abs(y) + Math.abs(z)));   // behind you: the arrow points down and to the side to turn
    $('#arrow').style.transform = `rotate(${ang}rad)`;
    $('#dist').textContent = (t.gate ? 'gate ' : 'nearest ') + Math.round(t.d) + 'm';
  },
};

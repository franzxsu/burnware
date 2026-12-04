/* ============================================================
   BurnBASIC, part 3 of 4: the screen, the keyboard and the speaker.
   Every SCREEN mode is a grid of palette numbers (like real VGA
   memory): text is drawn into it with a built-in 8-pixel font, and
   the whole thing is painted onto a canvas each frame.
   SCREEN 0: 80x25 text   SCREEN 12: 640x480, 16 colours
   SCREEN 13: 320x200, 256 colours   (1, 2, 7, 9 work too)
   ============================================================ */
const EGA = ['000000', '0000AA', '00AA00', '00AAAA', 'AA0000', 'AA00AA', 'AA5500', 'AAAAAA', '555555', '5555FF', '55FF55', '55FFFF', 'FF5555', 'FF55FF', 'FFFF55', 'FFFFFF'].map(x => [0, 2, 4].map(i => parseInt(x.substr(i, 2), 16)));
/* the default VGA 256-colour palette: 16 EGA colours, 16 greys, then 9 rings of 24 hues, then black */
const VGA = (() => {
  const p = EGA.slice(); [0, 5, 8, 11, 14, 17, 20, 24, 28, 32, 36, 40, 45, 50, 56, 63].forEach(v => p.push([v * 4, v * 4, v * 4]));
  for (const [hi, lows] of [[63, [0, 31, 45]], [28, [0, 14, 20]], [16, [0, 8, 11]]]) for (const lo of lows) {
    const steps = [lo, lo + (hi - lo) / 4, lo + (hi - lo) / 2, lo + 3 * (hi - lo) / 4], seq = [];
    for (const v of steps) seq.push([v, lo, hi]); for (const v of steps) seq.push([hi, lo, hi - (v - lo)]); for (const v of steps) seq.push([hi, v, lo]);
    for (const v of steps) seq.push([hi - (v - lo), hi, lo]); for (const v of steps) seq.push([lo, hi, v]); for (const v of steps) seq.push([lo, hi - (v - lo), hi]);
    seq.forEach(c => p.push(c.map(v => Math.round(v * 4.05))));
  }
  while (p.length < 256) p.push([0, 0, 0]);
  return p;
})();
const SCREEN_MODES = { 0: [640, 400, 16, 16], 1: [320, 200, 8, 4], 2: [640, 200, 8, 2], 7: [320, 200, 8, 16], 9: [640, 350, 14, 16], 12: [640, 480, 16, 16], 13: [320, 200, 8, 256] };
/* box-drawing characters 179 to 218: which way the lines go (up, down, left, right; 1 single, 2 double) */
const BOX = '1100 1110 1120 2210 0210 0120 2220 2200 0220 2020 2010 1020 0110 1001 1011 0111 1101 0011 1111 1102 2201 2002 0202 2022 0222 2202 0022 2222 1022 2011 0122 0211 2001 1002 0102 0201 2211 1122 1010 0101'.split(' ');
class BasicScreen {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.glyphs = {}; this.keys = []; this.audioEnd = 0; this.inputState = null;
    this.screen(0);
  }
  /* ---- modes ---- */
  screen(m, ln) {
    const M = SCREEN_MODES[m]; if (!M) throw new BasicError(`Illegal function call: SCREEN ${m} is not available (try 0, 12 or 13)`, ln);
    this.mode = m; [this.w, this.h, this.ch, this.ncol] = M; this.cw = 8;
    this.cols = Math.floor(this.w / 8); this.rows = Math.floor(this.h / this.ch);
    this.buf = new Uint8Array(this.w * this.h); this.chars = new Uint8Array(this.cols * this.rows).fill(32);
    this.pal = m === 13 ? VGA.map(c => c.slice()) : m === 1 ? [EGA[0], EGA[11], EGA[13], EGA[15]] : m === 2 ? [EGA[0], EGA[15]] : EGA.map(c => c.slice());
    this.fg = m === 0 ? 7 : this.ncol - 1; this.bg = 0; this.row = 0; this.col = 0; this.lastX = this.w / 2; this.lastY = this.h / 2;
    this.cv.width = this.w; this.cv.height = this.h; this.img = this.g.createImageData(this.w, this.h); this.px = new Uint32Array(this.img.data.buffer);
    this.lut = new Uint32Array(256); this.relut(); this.dirty = true;
  }
  relut() { for (let i = 0; i < 256; i++) { const c = this.pal[i % this.pal.length] || [0, 0, 0]; this.lut[i] = 0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]; } }
  nearest(r, g, b) { let best = 0, bd = 1e9; this.pal.forEach((c, i) => { const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; if (d < bd) { bd = d; best = i; } }); return best; }
  cls() { this.buf.fill(this.mode === 0 ? this.bg : 0); this.chars.fill(32); this.row = 0; this.col = 0; this.lastX = this.w / 2; this.lastY = this.h / 2; this.dirty = true; }
  color(f, b) {
    if (f !== null) { if (f < 0 || f > 255) throw new BasicError('Illegal function call: COLOR ' + f); this.fg = this.mode === 0 ? f & 15 : f % this.ncol; }
    if (b !== null && this.mode === 0) this.bg = b & 15;
  }
  locate(r, c, ln) {
    if (r !== null) { if (r < 1 || r > this.rows) throw new BasicError(`Illegal function call: LOCATE row must be 1 to ${this.rows}`, ln); this.row = r - 1; }
    if (c !== null) { if (c < 1 || c > this.cols) throw new BasicError(`Illegal function call: LOCATE column must be 1 to ${this.cols}`, ln); this.col = c - 1; }
  }
  charAt(r, c) { if (r < 1 || r > this.rows || c < 1 || c > this.cols) return 0; return this.chars[(r - 1) * this.cols + c - 1]; }
  /* ---- the font: drawn once per character from the system's monospace font, plus hand-made blocks and box lines ---- */
  glyph(code) {
    const key = code + ':' + this.ch; if (this.glyphs[key]) return this.glyphs[key];
    const W = 8, H = this.ch, m = new Uint8Array(W * H), set = (x, y) => { if (x >= 0 && x < W && y >= 0 && y < H) m[y * W + x] = 1; };
    if (code >= 176 && code <= 178) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = code === 176 ? (x % 2 === 0 && y % 2 === 0) || (x % 4 === 2 && y % 2 === 1 && false) : code === 177 ? (x + y) % 2 === 0 : !((x % 2 === 1) && (y % 2 === 0)); if (k) set(x, y); } }
    else if (code === 219) m.fill(1);
    else if (code === 220) for (let y = H >> 1; y < H; y++) for (let x = 0; x < W; x++) set(x, y);
    else if (code === 223) for (let y = 0; y < H >> 1; y++) for (let x = 0; x < W; x++) set(x, y);
    else if (code === 221) for (let y = 0; y < H; y++) for (let x = 0; x < 4; x++) set(x, y);
    else if (code === 222) for (let y = 0; y < H; y++) for (let x = 4; x < 8; x++) set(x, y);
    else if (code === 254) for (let y = (H >> 2) + 1; y < H - (H >> 2) - 1; y++) for (let x = 2; x < 6; x++) set(x, y);
    else if (code >= 179 && code <= 218) {
      const [u, d, l, r] = BOX[code - 179].split('').map(Number), cx = 3, cy = H >> 1;
      const v = (n, y0, y1) => { const xs = n === 2 ? [cx - 1, cx + 2] : [cx]; for (const x of xs) for (let y = y0; y <= y1; y++) set(x, y); };
      const hz = (n, x0, x1) => { const ys = n === 2 ? [cy - 1, cy + 1] : [cy]; for (const y of ys) for (let x = x0; x <= x1; x++) set(x, y); };
      if (u) v(u, 0, cy + (l || r ? (u === 2 ? 1 : 0) : 0)); if (d) v(d, cy - (l || r ? (d === 2 ? 1 : 0) : 0), H - 1);
      if (l) hz(l, 0, cx + (u || d ? (l === 2 ? 2 : 0) : 0)); if (r) hz(r, cx - (u || d ? (r === 2 ? 1 : 0) : 0), W - 1);
    } else if (code > 32) {
      const c = BasicScreen.tmp || (BasicScreen.tmp = document.createElement('canvas')), S = 4; c.width = W * S; c.height = H * S;
      const t = c.getContext('2d', { willReadFrequently: true }); t.clearRect(0, 0, c.width, c.height); t.fillStyle = '#fff'; t.textAlign = 'center'; t.textBaseline = 'middle';
      t.font = H === 8 ? '30px Menlo, Consolas, "DejaVu Sans Mono", "Lucida Console", monospace' : 'bold 54px "Courier New", Courier, monospace'; t.fillText(CP437[code] || '?', W * S / 2, H * S / 2 + (H === 8 ? 0 : 3));
      const d = t.getImageData(0, 0, c.width, c.height).data;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let a = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) a += d[((y * S + j) * c.width + x * S + i) * 4 + 3]; if (a / (S * S) > (H === 8 ? 70 : 92)) set(x, y); }
    }
    return (this.glyphs[key] = m);
  }
  putChar(code) {
    const m = this.glyph(code), x0 = this.col * 8, y0 = this.row * this.ch, fg = this.fg, bg = this.mode === 0 ? this.bg : 0;
    for (let y = 0; y < this.ch; y++) { const o = (y0 + y) * this.w + x0; for (let x = 0; x < 8; x++) this.buf[o + x] = m[y * 8 + x] ? fg : bg; }
    this.chars[this.row * this.cols + this.col] = code; this.dirty = true;
  }
  print(s) {
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i) & 255;
      if (code === 13) { this.newline(); continue; } if (code === 10) continue; if (code === 7) { this.sound(880, 3); continue; }
      if (this.col >= this.cols) this.newline();
      this.putChar(code); this.col++;
    }
  }
  newline() { this.col = 0; this.row++; if (this.row >= this.rows) { this.scroll(); this.row = this.rows - 1; } }
  scroll() {
    const line = this.w * this.ch; this.buf.copyWithin(0, line); this.buf.fill(this.mode === 0 ? this.bg : 0, this.buf.length - line);
    this.chars.copyWithin(0, this.cols); this.chars.fill(32, this.chars.length - this.cols); this.dirty = true;
  }
  tab() { const next = (Math.floor(this.col / 14) + 1) * 14; if (next >= this.cols) this.newline(); else this.col = next; }
  tabTo(c) { c = Math.max(1, c) - 1; if (c < this.col) this.newline(); this.col = Math.min(c, this.cols - 1); }
  /* ---- drawing ---- */
  needGfx(what) { if (this.mode === 0) throw new BasicError(`Illegal function call: ${what} needs a graphics screen. Put SCREEN 13 (or 12) first.`); }
  plot(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.buf[y * this.w + x] = c; }
  pset(x, y, c) { this.needGfx('PSET'); this.plot(x, y, c % this.ncol); this.lastX = x; this.lastY = y; this.dirty = true; }
  point(x, y) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1; return this.buf[y * this.w + x]; }
  line(x1, y1, x2, y2, c, box) {
    this.needGfx('LINE'); c %= this.ncol; x1 = Math.round(x1); y1 = Math.round(y1); x2 = Math.round(x2); y2 = Math.round(y2);
    if (box) {
      const [a, b] = [Math.max(0, Math.min(x1, x2)), Math.min(this.w - 1, Math.max(x1, x2))], [t, u] = [Math.max(0, Math.min(y1, y2)), Math.min(this.h - 1, Math.max(y1, y2))];
      if (box === 'BF') { for (let y = t; y <= u; y++) this.buf.fill(c, y * this.w + a, y * this.w + b + 1); }
      else { this.line(x1, y1, x2, y1, c); this.line(x2, y1, x2, y2, c); this.line(x2, y2, x1, y2, c); this.line(x1, y2, x1, y1, c); }
    } else {
      let dx = Math.abs(x2 - x1), dy = -Math.abs(y2 - y1), sx = x1 < x2 ? 1 : -1, sy = y1 < y2 ? 1 : -1, err = dx + dy, x = x1, y = y1, n = 0;
      for (;;) { this.plot(x, y, c); if ((x === x2 && y === y2) || ++n > 4000) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x += sx; } if (e2 <= dx) { err += dx; y += sy; } }
    }
    this.lastX = x2; this.lastY = y2; this.dirty = true;
  }
  circle(cx, cy, r, c, a0, a1, asp) {
    this.needGfx('CIRCLE'); c %= this.ncol; asp = asp || (this.mode === 13 || this.mode === 1 || this.mode === 7 ? 5 / 6 : this.mode === 2 ? 5 / 12 : 1);
    const rx = asp > 1 ? r / asp : r, ry = asp > 1 ? r : r * asp, full = a0 === null && a1 === null, s = full ? 0 : Math.abs(a0 || 0), e = full ? Math.PI * 2 : Math.abs(a1 === null ? Math.PI * 2 : a1);
    const steps = Math.max(24, Math.ceil(Math.max(rx, ry) * 7)); let px = null, py = null;
    for (let i = 0; i <= steps; i++) {
      let a = full ? i / steps * Math.PI * 2 : s + (((e - s) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) || Math.PI * 2) * i / steps;
      const x = Math.round(cx + Math.cos(a) * rx), y = Math.round(cy - Math.sin(a) * ry);
      if (px !== null && (Math.abs(x - px) > 1 || Math.abs(y - py) > 1)) this.line(px, py, x, y, c); else this.plot(x, y, c);
      px = x; py = y;
    }
    if (!full) { if (a0 < 0) this.line(cx, cy, cx + Math.cos(s) * rx, cy - Math.sin(s) * ry, c); if (a1 < 0) this.line(cx, cy, cx + Math.cos(e) * rx, cy - Math.sin(e) * ry, c); }
    this.lastX = cx; this.lastY = cy; this.dirty = true;
  }
  /* PAINT: flood outward until the border colour (scanline fill, so big areas are quick) */
  paint(x, y, c, border) {
    this.needGfx('PAINT'); x = Math.round(x); y = Math.round(y); c %= this.ncol; border %= this.ncol;
    const W = this.w, H = this.h, b = this.buf; if (x < 0 || y < 0 || x >= W || y >= H) return;
    const target = b[y * W + x], stopAt = border === c ? (v) => v === c || (border === c && v !== target) : (v) => v === border || v === c;
    if (stopAt(target)) return;
    const stack = [[x, y]]; let guard = 0;
    while (stack.length && guard++ < 2e6) {
      let [sx, sy] = stack.pop(); let i = sy * W + sx; if (stopAt(b[i])) continue;
      while (sx > 0 && !stopAt(b[i - 1])) { sx--; i--; }
      let up = false, down = false;
      while (sx < W && !stopAt(b[i])) {
        b[i] = c;
        if (sy > 0) { const s2 = !stopAt(b[i - W]); if (s2 && !up) { stack.push([sx, sy - 1]); up = true; } else if (!s2) up = false; }
        if (sy < H - 1) { const s2 = !stopAt(b[i + W]); if (s2 && !down) { stack.push([sx, sy + 1]); down = true; } else if (!s2) down = false; }
        sx++; i++;
      }
    }
    this.dirty = true;
  }
  /* ---- painting it onto the canvas ---- */
  render(caret) {
    if (!this.dirty && !caret && !this.hadCaret) return;
    const px = this.px, lut = this.lut, b = this.buf; for (let i = 0; i < b.length; i++) px[i] = lut[b[i]];
    if (caret && this.col < this.cols) { const x0 = this.col * 8, y0 = this.row * this.ch + this.ch - 2, col = lut[this.mode === 0 ? this.fg : this.ncol - 1]; for (let y = y0; y < y0 + 2; y++) for (let x = x0; x < x0 + 8; x++) px[y * this.w + x] = col; }
    this.g.putImageData(this.img, 0, 0); this.dirty = false; this.hadCaret = caret;
  }
  /* ---- keyboard: INKEY$ reads from a small buffer; arrows come back as CHR$(0) + a scan code, like on a PC ---- */
  keyString(e) {
    const ext = { ArrowUp: 'H', ArrowDown: 'P', ArrowLeft: 'K', ArrowRight: 'M', Home: 'G', End: 'O', PageUp: 'I', PageDown: 'Q', Insert: 'R', Delete: 'S', F1: ';', F2: '<', F3: '=', F4: '>', F5: '?', F6: '@', F7: 'A', F8: 'B', F9: 'C', F10: 'D' }[e.key];
    if (ext) return '\0' + ext;
    if (e.key === 'Enter') return '\r'; if (e.key === 'Escape') return '\x1b'; if (e.key === 'Backspace') return '\b'; if (e.key === 'Tab') return '\t';
    if (e.key.length === 1) { const c = e.key.charCodeAt(0); if (e.ctrlKey && /[a-z]/i.test(e.key)) return String.fromCharCode(e.key.toUpperCase().charCodeAt(0) - 64); return c < 256 ? e.key : (CP437.indexOf(e.key) > 0 ? String.fromCharCode(CP437.indexOf(e.key)) : '?'); }
    return null;
  }
  key(k) {
    if (this.inputState) return this.inputKey(k);
    if (this.keys.length < 16) this.keys.push(k);
  }
  inkey() { return this.keys.length ? this.keys.shift() : ''; }
  clearKeys() { this.keys.length = 0; }
  keyWaiting(consume) { if (consume) { this.keys.shift(); return false; } return this.keys.length > 0; }
  /* INPUT: type on the screen itself, Backspace to fix, Enter to finish */
  input(prompt) {
    this.print(prompt); this.clearKeys();
    return new Promise(res => { this.inputState = { buf: '', res, row0: this.row, col0: this.col }; if (this.onInput) this.onInput(true); });
  }
  inputKey(k) {
    const st = this.inputState;
    if (k === '\r') { this.inputState = null; this.newline(); if (this.onInput) this.onInput(false); st.res(st.buf); return; }
    if (k === '\b') { if (!st.buf.length) return; st.buf = st.buf.slice(0, -1); if (this.col === 0) { if (this.row > 0) { this.row--; this.col = this.cols - 1; } } else this.col--; const keep = this.col; this.putChar(32); this.col = keep; return; }
    if (k.length !== 1 || k.charCodeAt(0) < 32 || st.buf.length > 250) return;
    st.buf += k; this.print(k);
  }
  /* ---- the PC speaker: SOUND, BEEP and PLAY (square waves, scheduled so the timing is exact) ---- */
  audio() { if (!this.ac) { try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); this.out = this.ac.createGain(); this.out.gain.value = 0.06; this.out.connect(this.ac.destination); } catch (e) { return null; } } if (this.ac.state === 'suspended') this.ac.resume(); return this.ac; }
  tone(f, start, dur, gap) {
    const ac = this.audio(); if (!ac || f <= 0) return;
    const t = ac.currentTime + Math.max(0, (start - performance.now()) / 1000), o = ac.createOscillator(), g = ac.createGain(), len = dur * (gap || 1);
    o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.004); g.gain.setValueAtTime(1, t + Math.max(0.005, len - 0.008)); g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len + 0.02);
  }
  sound(f, ticks, ln) {
    if (ticks < 0 || ticks > 65535) throw new BasicError('Illegal function call: SOUND duration', ln);
    if (f !== 32767 && f !== 0 && (f < 37 || f > 32767)) throw new BasicError('Illegal function call: SOUND frequency must be 37 to 32767', ln);
    const start = Math.max(performance.now(), this.audioEnd), dur = ticks / 18.2;
    if (f >= 37 && f < 32767) this.tone(f, start, dur);
    this.audioEnd = start + dur * 1000; return this.audioEnd - 30;
  }
  /* PLAY's little music language: notes A to G (# + - for sharps and flats), O octave, < >, L length, T tempo, P pause, N note number, MS ML MN, MB MF */
  play(mml, ln) {
    const s = mml.toUpperCase().replace(/\s+/g, ''); let i = 0, oct = this.pOct ?? 4, len = this.pLen ?? 4, tempo = this.pTempo ?? 120, art = this.pArt ?? 7 / 8, bg = this.pBg ?? false;
    let t = Math.max(performance.now(), this.audioEnd);
    const num = () => { const m = s.slice(i).match(/^\d+/); if (!m) return null; i += m[0].length; return parseInt(m[0], 10); };
    const dots = () => { let d = 1, add = 0.5; while (s[i] === '.') { d += add; add /= 2; i++; } return d; };
    const dur = (l) => 4 / l * 60 / tempo * 1000;
    const bad = (what) => { throw new BasicError('Illegal function call in PLAY string: ' + what, ln); };
    while (i < s.length) {
      const c = s[i++];
      if ('ABCDEFG'.includes(c)) {
        let n = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[c]; if (s[i] === '#' || s[i] === '+') { n++; i++; } else if (s[i] === '-') { n--; i++; }
        const l = num() || len, d = dur(l) * dots(), f = 440 * Math.pow(2, (oct * 12 + n - 57) / 12);
        this.tone(f, t, d / 1000, art); t += d;
      } else if (c === 'N') { const n = num(); if (n === null || n > 84) bad('N'); const d = dur(len) * dots(); if (n > 0) this.tone(440 * Math.pow(2, (n - 1 - 57) / 12), t, d / 1000, art); t += d; }
      else if (c === 'O') { const n = num(); if (n === null || n > 6) bad('O'); oct = n; }
      else if (c === '<') oct = Math.max(0, oct - 1); else if (c === '>') oct = Math.min(6, oct + 1);
      else if (c === 'L') { const n = num(); if (!n || n > 64) bad('L'); len = n; }
      else if (c === 'T') { const n = num(); if (!n || n < 32 || n > 255) bad('T'); tempo = n; }
      else if (c === 'P' || c === 'R') { const n = num() || len; t += dur(n) * dots(); }
      else if (c === 'M') { const k = s[i++]; if (k === 'S') art = 3 / 4; else if (k === 'N') art = 7 / 8; else if (k === 'L') art = 1; else if (k === 'B') bg = true; else if (k === 'F') bg = false; else bad('M' + (k || '')); }
      else if (c === 'X' || c === ';') { /* not supported, skip */ }
      else bad(c);
    }
    this.pOct = oct; this.pLen = len; this.pTempo = tempo; this.pArt = art; this.pBg = bg; this.audioEnd = t;
    return bg ? 0 : t - 30;
  }
  silence() { this.audioEnd = 0; if (this.ac) { try { this.out.disconnect(); } catch (e) {} this.out = this.ac.createGain(); this.out.gain.value = 0.06; this.out.connect(this.ac.destination); } this.pOct = this.pLen = this.pTempo = this.pArt = this.pBg = undefined; }
}

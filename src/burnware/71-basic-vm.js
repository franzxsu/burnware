/* ============================================================
   BurnBASIC, part 2 of 4: the machine.
   Compiles the statement tree (part 1) into a flat list of steps,
   each one a small JavaScript function, then runs them a slice at
   a time so the window never freezes: a few milliseconds of your
   program every frame, then the screen is drawn. INPUT, SLEEP,
   PLAY and _LIMIT pause the program without pausing Burnware.
   ============================================================ */
const BASIC_FN = new Set(('ABS INT FIX SGN SQR SIN COS TAN ATN EXP LOG RND TIMER LEN LEFT$ RIGHT$ MID$ CHR$ ASC STR$ VAL UCASE$ LCASE$ LTRIM$ RTRIM$ INSTR SPACE$ STRING$ INKEY$ POINT HEX$ OCT$ CINT CLNG CSNG CDBL DATE$ TIME$ CSRLIN POS SCREEN LBOUND UBOUND _RGB _PI').split(' '));
function basicNum(n) {   // how QBasic writes a number: 7 significant digits, ".5" not "0.5", exponent for big ones
  if (!isFinite(n)) return n > 0 ? '1.701412E+38' : n < 0 ? '-1.701412E+38' : '0';
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
  const a = Math.abs(n);
  if (a >= 1e7 || a < 1e-7) { const [m, e] = n.toExponential(6).split('e'); const ex = parseInt(e, 10); return m.replace(/\.?0+$/, '') + 'E' + (ex < 0 ? '-' : '+') + String(Math.abs(ex)).padStart(2, '0'); }
  return String(parseFloat(n.toPrecision(7))).replace(/^(-?)0\./, '$1.');
}
const cint = (v) => { const f = Math.floor(v), d = v - f; return d > 0.5 || (d === 0.5 && f % 2 !== 0) ? f + 1 : f; };
class BasicVM {
  constructor(io) { this.io = io; }
  /* ---------- compiling ---------- */
  load(src) {
    const { prog, funcs } = basicParse(basicLex(src));
    this.code = []; this.labels = Object.create(null); this.labelData = Object.create(null); this.data = []; this.procs = Object.create(null);
    this.shared = new Set(); this.consts = new Set(); this.intLetters = new Set(); this.intNames = new Set(); this.fixups = []; this.funcs = funcs; this.slot = 0;
    const procs = [];
    const hoist = (list) => list.forEach(st => { if (st.s === 'proc') procs.push(st); });
    hoist(prog);
    /* names that live in the main program but are visible inside SUBs */
    const scan = (list) => list.forEach(st => { if (!st) return; if (st.s === 'dim' && st.shared) st.list.forEach(d => this.shared.add(d.name)); if (st.s === 'const') st.list.forEach(c => this.consts.add(c.n)); if (st.s === 'deftype' && st.int) st.ranges.forEach(([a, b]) => { for (let c = a.charCodeAt(0); c <= b.charCodeAt(0); c++) this.intLetters.add(String.fromCharCode(c)); }); for (const k of ['body', 'els']) if (Array.isArray(st[k])) scan(st[k]); if (st.arms) st.arms.forEach(a => scan(a.body)); if (st.cases) st.cases.forEach(c => scan(c.body)); });
    scan(prog);
    this.block(prog.filter(st => st.s !== 'proc'), { proc: null, loops: [] });
    this.emit(() => { throw new BasicEnd(); }, 0);
    for (const pr of procs) {
      const info = { name: pr.name, fn: pr.fn, params: pr.params, entry: this.code.length, local: new Set() };
      this.procs[pr.name] = info;
      const ctx = { proc: info, loops: [] };
      scan(pr.body); pr.body.forEach(st => { if (st.s === 'shared') st.list.forEach(n => info.local.add('!' + n)); });
      this.block(pr.body, ctx);
      this.emit((vm) => vm.leave(), pr.ln);
    }
    /* labels (and line numbers) to step numbers */
    for (const f of this.fixups) { const at = this.labels[f.to]; if (at === undefined) throw new BasicError('Label not defined: ' + f.to, f.ln); f.op.to = at; }
    this.fixups = [];
    this.reset();
  }
  emit(f, ln) { const op = { f, ln }; this.code.push(op); return op; }
  fix(op, to, ln) { (this.fixups = this.fixups || []).push({ op, to, ln }); }
  isStr(name) { return name.endsWith('$'); }
  isInt(name) { return name.endsWith('%') || name.endsWith('&') || this.intNames.has(name) || (!/[$!#]$/.test(name) && this.intLetters.has(name[0])); }
  /* where a variable lives: the main program, or the SUB/FUNCTION we are in */
  scopeOf(name, ctx) { if (!ctx.proc) return 'G'; if (this.consts.has(name) || this.shared.has(name) || ctx.proc.local.has('!' + name)) return 'G'; return 'L'; }
  getter(name, ctx) {
    const sc = this.scopeOf(name, ctx), def = this.isStr(name) ? '' : 0;
    if (sc === 'G') return (vm) => { const v = vm.G[name]; return v === undefined ? def : v; };
    return (vm) => { const v = vm.F.L[name]; return v === undefined ? def : v; };
  }
  setter(name, ctx, ln) {
    const sc = this.scopeOf(name, ctx), str = this.isStr(name), int = this.isInt(name);
    return (vm, v) => {
      if (str !== (typeof v === 'string')) throw new BasicError('Type mismatch', ln);
      if (int) { v = cint(v); if (v < -2147483648 || v > 2147483647) throw new BasicError('Overflow', ln); }
      if (sc === 'G') vm.G[name] = v; else vm.F.L[name] = v;
    };
  }
  arrayRef(name, ctx) { const key = name + '()', sc = this.scopeOf(name, ctx) === 'G' || !ctx.proc ? 'G' : 'L'; return (vm) => { const tbl = sc === 'G' ? vm.G : vm.F.L; let a = tbl[key]; if (!a && sc === 'L' && vm.G[key]) a = vm.G[key]; if (!a) a = tbl[key] = vm.makeArray(name, null); return a; }; }
  /* ---------- expressions become small functions ---------- */
  expr(n, ctx) {
    const E = (x) => this.expr(x, ctx), ln = n.ln;
    switch (n.k) {
      case 'num': { const v = n.v; return () => v; }
      case 'str': { const v = n.v; return () => v; }
      case 'var': {
        if (this.funcs.has(n.name)) return this.callFn(n.name, [], ctx, ln);
        if (BASIC_FN.has(n.name)) return this.builtin(n.name, [], ln);
        return this.getter(n.name, ctx);
      }
      case 'idx': {
        if (this.funcs.has(n.name)) return this.callFn(n.name, n.args, ctx, ln);
        if (BASIC_FN.has(n.name)) return this.builtin(n.name, n.args.map(E), ln, n.args, ctx);
        if (!n.args.length) return this.arrayRef(n.name, ctx);   // name(): the whole array, passed to a SUB
        const ref = this.arrayRef(n.name, ctx), ix = n.args.map(E), def = this.isStr(n.name) ? '' : 0;
        return (vm) => { const a = ref(vm), i = vm.offset(a, ix.map(f => f(vm)), ln), v = a.data[i]; return v === undefined ? def : v; };
      }
      case 'un': {
        const a = E(n.a);
        if (n.op === '-') return (vm) => { const v = a(vm); if (typeof v === 'string') throw new BasicError('Type mismatch', ln); return -v; };
        return (vm) => ~cint(a(vm));
      }
      case 'bin': {
        const a = E(n.a), b = E(n.b), o = n.op;
        const num = (v) => { if (typeof v === 'string') throw new BasicError('Type mismatch', ln); return v; };
        switch (o) {
          case '+': return (vm) => { const x = a(vm), y = b(vm); if ((typeof x === 'string') !== (typeof y === 'string')) throw new BasicError('Type mismatch', ln); return x + y; };
          case '-': return (vm) => num(a(vm)) - num(b(vm));
          case '*': return (vm) => num(a(vm)) * num(b(vm));
          case '/': return (vm) => { const y = num(b(vm)); if (y === 0) throw new BasicError('Division by zero', ln); return num(a(vm)) / y; };
          case '\\': return (vm) => { const y = cint(num(b(vm))); if (y === 0) throw new BasicError('Division by zero', ln); return Math.trunc(cint(num(a(vm))) / y); };
          case 'MOD': return (vm) => { const y = cint(num(b(vm))); if (y === 0) throw new BasicError('Division by zero', ln); return cint(num(a(vm))) % y; };
          case '^': return (vm) => Math.pow(num(a(vm)), num(b(vm)));
          case 'AND': return (vm) => cint(num(a(vm))) & cint(num(b(vm)));
          case 'OR': return (vm) => cint(num(a(vm))) | cint(num(b(vm)));
          case 'XOR': return (vm) => cint(num(a(vm))) ^ cint(num(b(vm)));
          case 'EQV': return (vm) => ~(cint(num(a(vm))) ^ cint(num(b(vm))));
          case 'IMP': return (vm) => (~cint(num(a(vm)))) | cint(num(b(vm)));
        }
        const cmp = { '=': (x, y) => x === y, '<>': (x, y) => x !== y, '<': (x, y) => x < y, '>': (x, y) => x > y, '<=': (x, y) => x <= y, '>=': (x, y) => x >= y }[o];
        return (vm) => { const x = a(vm), y = b(vm); if ((typeof x === 'string') !== (typeof y === 'string')) throw new BasicError('Type mismatch', ln); return cmp(x, y) ? -1 : 0; };
      }
    }
    throw new BasicError('Syntax error', ln);
  }
  callFn(name, argNodes, ctx, ln) {
    const args = argNodes.map(a => this.expr(a, ctx)), refs = argNodes.map(a => a.k === 'var' && !this.funcs.has(a.name) ? this.setter(a.name, ctx, ln) : null);
    return (vm) => vm.callFunction(name, args.map(f => f(vm)), refs, ln);
  }
  builtin(name, A, ln, raw, ctx) {
    const io = this.io, n = (vm, i) => { const v = A[i](vm); if (typeof v === 'string') throw new BasicError('Type mismatch', ln); return v; };
    const s = (vm, i) => { const v = A[i](vm); if (typeof v !== 'string') throw new BasicError('Type mismatch', ln); return v; };
    const need = (k) => { if (A.length < k) throw new BasicError(`${name} needs ${k} argument${k > 1 ? 's' : ''}`, ln); };
    switch (name) {
      case 'ABS': need(1); return (vm) => Math.abs(n(vm, 0));
      case 'INT': need(1); return (vm) => Math.floor(n(vm, 0));
      case 'FIX': need(1); return (vm) => Math.trunc(n(vm, 0));
      case 'CINT': case 'CLNG': need(1); return (vm) => cint(n(vm, 0));
      case 'CSNG': case 'CDBL': need(1); return (vm) => n(vm, 0);
      case 'SGN': need(1); return (vm) => Math.sign(n(vm, 0));
      case 'SQR': need(1); return (vm) => { const v = n(vm, 0); if (v < 0) throw new BasicError('Illegal function call (SQR of a negative number)', ln); return Math.sqrt(v); };
      case 'SIN': need(1); return (vm) => Math.sin(n(vm, 0));
      case 'COS': need(1); return (vm) => Math.cos(n(vm, 0));
      case 'TAN': need(1); return (vm) => Math.tan(n(vm, 0));
      case 'ATN': need(1); return (vm) => Math.atan(n(vm, 0));
      case 'EXP': need(1); return (vm) => Math.exp(n(vm, 0));
      case 'LOG': need(1); return (vm) => { const v = n(vm, 0); if (v <= 0) throw new BasicError('Illegal function call (LOG of zero or less)', ln); return Math.log(v); };
      case '_PI': return () => Math.PI;
      case 'RND': return (vm) => vm.rnd(A.length ? n(vm, 0) : 1);
      case 'TIMER': return () => { const d = new Date(); return (d - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 1000; };
      case 'LEN': need(1); return (vm) => { const v = A[0](vm); return typeof v === 'string' ? v.length : 4; };
      case 'LEFT$': need(2); return (vm) => s(vm, 0).slice(0, Math.max(0, cint(n(vm, 1))));
      case 'RIGHT$': need(2); return (vm) => { const t = s(vm, 0), k = Math.max(0, cint(n(vm, 1))); return k ? t.slice(-k) : ''; };
      case 'MID$': need(2); return (vm) => { const t = s(vm, 0), st = cint(n(vm, 1)); if (st < 1) throw new BasicError('Illegal function call (MID$ start must be 1 or more)', ln); return A.length > 2 ? t.substr(st - 1, Math.max(0, cint(n(vm, 2)))) : t.slice(st - 1); };
      case 'CHR$': need(1); return (vm) => { const c = cint(n(vm, 0)); if (c < 0 || c > 255) throw new BasicError('Illegal function call (CHR$ needs 0 to 255)', ln); return String.fromCharCode(c); };
      case 'ASC': need(1); return (vm) => { const t = s(vm, 0); if (!t) throw new BasicError('Illegal function call (ASC of an empty string)', ln); return t.charCodeAt(0) & 255; };
      case 'STR$': need(1); return (vm) => { const v = n(vm, 0); return (v >= 0 ? ' ' : '') + basicNum(v); };
      case 'VAL': need(1); return (vm) => { const t = s(vm, 0).trim(); const h = t.match(/^&H([0-9A-F]+)/i); if (h) return parseInt(h[1], 16); const m = t.replace(/\s+/g, '').match(/^[+-]?(\d+\.?\d*|\.\d+)([ED][+-]?\d+)?/i); return m ? parseFloat(m[0].replace(/d/i, 'e')) : 0; };
      case 'UCASE$': need(1); return (vm) => s(vm, 0).toUpperCase();
      case 'LCASE$': need(1); return (vm) => s(vm, 0).toLowerCase();
      case 'LTRIM$': need(1); return (vm) => s(vm, 0).replace(/^ +/, '');
      case 'RTRIM$': need(1); return (vm) => s(vm, 0).replace(/ +$/, '');
      case 'SPACE$': need(1); return (vm) => ' '.repeat(Math.max(0, cint(n(vm, 0))));
      case 'STRING$': need(2); return (vm) => { const k = Math.max(0, cint(n(vm, 0))), c = A[1](vm); return (typeof c === 'string' ? c[0] || '' : String.fromCharCode(cint(c))).repeat(k); };
      case 'INSTR': need(2); return (vm) => { if (A.length > 2) { const st = cint(n(vm, 0)); return s(vm, 1).indexOf(s(vm, 2), st - 1) + 1; } return s(vm, 0).indexOf(s(vm, 1)) + 1; };
      case 'HEX$': need(1); return (vm) => (cint(n(vm, 0)) >>> 0).toString(16).toUpperCase().replace(/^F{4}(?=[0-9A-F]{4}$)/, '');
      case 'OCT$': need(1); return (vm) => (cint(n(vm, 0)) >>> 0).toString(8);
      case 'INKEY$': return () => io.inkey();
      case 'DATE$': return () => { const d = new Date(); return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${d.getFullYear()}`; };
      case 'TIME$': return () => new Date().toTimeString().slice(0, 8);
      case 'CSRLIN': return () => io.row + 1;
      case 'POS': return () => io.col + 1;
      case 'POINT': need(2); return (vm) => io.point(n(vm, 0), n(vm, 1));
      case 'SCREEN': need(2); return (vm) => io.charAt(cint(n(vm, 0)), cint(n(vm, 1)));
      case '_RGB': need(3); return (vm) => io.nearest(n(vm, 0), n(vm, 1), n(vm, 2));
      case 'LBOUND': case 'UBOUND': { need(1); const ref = raw[0].k === 'var' || raw[0].k === 'idx' ? this.arrayRef(raw[0].name, ctx) : null; if (!ref) throw new BasicError(name + ' needs an array', ln); return (vm) => { const a = ref(vm), d = A.length > 1 ? cint(n(vm, 1)) - 1 : 0; if (!a.dims[d]) throw new BasicError('Subscript out of range', ln); return name === 'LBOUND' ? a.dims[d][0] : a.dims[d][1]; }; }
    }
    throw new BasicError(name + ' is not supported', ln);
  }
  /* ---------- statements become steps ---------- */
  block(list, ctx) { for (const st of list) this.stmt(st, ctx); }
  stmt(st, ctx) {
    const ln = st.ln, E = (x) => this.expr(x, ctx), io = this.io, emit = (f) => this.emit(f, ln);
    const num = (f) => (vm) => { const v = f(vm); if (typeof v === 'string') throw new BasicError('Type mismatch', ln); return v; };
    const opt = (x) => x ? num(E(x)) : null;
    const assignTo = (target) => {
      if (target.k === 'var') return this.setter(target.name, ctx, ln);
      const ref = this.arrayRef(target.name, ctx), ix = target.args.map(E), str = this.isStr(target.name), int = this.isInt(target.name);
      return (vm, v) => { if (str !== (typeof v === 'string')) throw new BasicError('Type mismatch', ln); const a = ref(vm); a.data[vm.offset(a, ix.map(f => f(vm)), ln)] = int ? cint(v) : v; };
    };
    const pt = (p) => { const x = num(E(p.x)), y = num(E(p.y)); return (vm) => p.step ? [io.lastX + x(vm), io.lastY + y(vm)] : [x(vm), y(vm)]; };
    switch (st.s) {
      case 'nop': return;
      case 'label': { if (this.labels[st.name] !== undefined) throw new BasicError('Duplicate label: ' + st.name, ln); this.labels[st.name] = this.code.length; this.labelData[st.name] = this.data.length; return; }
      case 'let': { const set = assignTo(st.target), e = E(st.e); emit((vm) => set(vm, e(vm))); return; }
      case 'print': {
        const parts = st.items.map(it => it.sep ? { sep: it.sep } : it.f ? { f: it.f, e: num(E(it.e)) } : { e: E(it.e) }), last = st.items[st.items.length - 1], nl = !last || !last.sep;
        emit((vm) => { for (const p of parts) { if (p.sep === ',') io.tab(); else if (p.sep) continue; else if (p.f === 'TAB') io.tabTo(cint(p.e(vm))); else if (p.f === 'SPC') io.print(' '.repeat(Math.max(0, cint(p.e(vm))))); else { const v = p.e(vm); io.print(typeof v === 'string' ? v : (v >= 0 ? ' ' : '') + basicNum(v) + ' '); } } if (nl) io.newline(); });
        return;
      }
      case 'input': {
        const sets = st.vars.map(v => ({ set: assignTo(v), str: this.isStr(v.name) })), prompt = (st.prompt || '') + (st.q && !st.line ? '? ' : '');
        emit((vm) => {
          const ask = () => vm.wait(io.input(prompt).then(txt => {
            if (st.line) { sets[0].set(vm, txt); return; }
            const parts = sets.length > 1 ? txt.split(',') : [txt];
            if (parts.length !== sets.length || sets.some((x, i) => !x.str && !/^\s*[+-]?(\d+\.?\d*|\.\d+)([ED][+-]?\d+)?\s*$/i.test(parts[i]) && parts[i].trim() !== '')) { io.print('Redo from start'); io.newline(); return ask(); }
            sets.forEach((x, i) => x.set(vm, x.str ? parts[i].replace(/^\s+|\s+$/g, '').replace(/^"(.*)"$/, '$1') : parseFloat(parts[i]) || 0));
          }));
          ask();
        });
        return;
      }
      case 'if': {
        const ends = [];
        for (const arm of st.arms) { const c = E(arm.c), jf = emit((vm) => { if (!c(vm)) vm.pc = jf.to; }); this.block(arm.body, ctx); ends.push(emit((vm) => { vm.pc = ends.at; })); jf.to = this.code.length; }
        if (st.els) this.block(st.els, ctx);
        const end = this.code.length; ends.forEach(o => { o.f = (vm) => { vm.pc = end; }; });
        return;
      }
      case 'for': {
        const id = '\u0000f' + (this.slot++), set = this.setter(st.v, ctx, ln), get = this.getter(st.v, ctx), from = num(E(st.from)), to = num(E(st.to)), step = st.step ? num(E(st.step)) : () => 1;
        emit((vm) => { set(vm, from(vm)); vm.F.L[id] = [to(vm), step(vm)]; });
        const test = this.code.length, t = emit((vm) => { const [lim, s] = vm.F.L[id], v = get(vm); if (s >= 0 ? v > lim : v < lim) vm.pc = t.to; });
        const loop = { exit: [], kind: 'FOR' }; ctx.loops.push(loop); this.block(st.body, ctx); ctx.loops.pop();
        emit((vm) => { set(vm, get(vm) + vm.F.L[id][1]); vm.pc = test; });
        t.to = this.code.length; loop.exit.forEach(o => { o.to = t.to; });
        return;
      }
      case 'do': {
        const top = this.code.length, loop = { exit: [], kind: 'DO' };
        let pre = null; if (st.pre) { const c = E(st.pre.c), u = st.pre.u; pre = emit((vm) => { const v = c(vm); if (u ? v : !v) vm.pc = pre.to; }); }
        ctx.loops.push(loop); this.block(st.body, ctx); ctx.loops.pop();
        if (st.post) { const c = E(st.post.c), u = st.post.u; emit((vm) => { const v = c(vm); if (u ? !v : v) vm.pc = top; }); } else emit((vm) => { vm.pc = top; });
        const end = this.code.length; if (pre) pre.to = end; loop.exit.forEach(o => { o.to = end; });
        return;
      }
      case 'select': {
        const id = '\u0000s' + (this.slot++), e = E(st.e); emit((vm) => { vm.F.L[id] = e(vm); });
        const ends = [];
        const testOf = (t) => { if (t.eq) { const v = E(t.eq); return (vm) => vm.F.L[id] === v(vm); } if (t.lo) { const lo = E(t.lo), hi = E(t.hi); return (vm) => { const x = vm.F.L[id]; return x >= lo(vm) && x <= hi(vm); }; } const v = E(t.e), cmp = { '=': (x, y) => x === y, '<>': (x, y) => x !== y, '<': (x, y) => x < y, '>': (x, y) => x > y, '<=': (x, y) => x <= y, '>=': (x, y) => x >= y }[t.is]; return (vm) => cmp(vm.F.L[id], v(vm)); };
        for (const cs of st.cases) { const tests = cs.tests.map(testOf), jf = emit((vm) => { if (!tests.some(f => f(vm))) vm.pc = jf.to; }); this.block(cs.body, ctx); ends.push(emit(null)); jf.to = this.code.length; }
        if (st.els) this.block(st.els, ctx);
        const end = this.code.length; ends.forEach(o => { o.f = (vm) => { vm.pc = end; }; });
        return;
      }
      case 'exit': {
        if (st.what === 'SUB' || st.what === 'FUNCTION') { emit((vm) => vm.leave()); return; }
        const loop = [...ctx.loops].reverse().find(l => l.kind === st.what); if (!loop) throw new BasicError(`EXIT ${st.what} not inside a ${st.what} loop`, ln);
        const o = emit((vm) => { vm.pc = o.to; }); loop.exit.push(o); return;
      }
      case 'goto': { const o = emit((vm) => { vm.pc = o.to; }); this.fix(o, st.to, ln); return; }
      case 'gosub': { const o = emit((vm) => { vm.F.gs.push(vm.pc); vm.pc = o.to; }); this.fix(o, st.to, ln); return; }
      case 'return': emit((vm) => { if (!vm.F.gs.length) throw new BasicError('RETURN without GOSUB', ln); vm.pc = vm.F.gs.pop(); }); return;
      case 'on': { const e = num(E(st.e)), targets = st.to.map(() => ({})); const o = emit((vm) => { const k = cint(e(vm)); if (k >= 1 && k <= targets.length) { if (st.gosub) vm.F.gs.push(vm.pc); vm.pc = targets[k - 1].to; } }); targets.forEach((t, i) => this.fix(t, st.to[i], ln)); return; }
      case 'end': emit(() => { throw new BasicEnd(); }); return;
      case 'cls': emit(() => io.cls()); return;
      case 'color': { const f = opt(st.f), b = opt(st.b); emit((vm) => io.color(f ? cint(f(vm)) : null, b ? cint(b(vm)) : null)); return; }
      case 'locate': { const r = opt(st.r), c = opt(st.c); emit((vm) => io.locate(r ? cint(r(vm)) : null, c ? cint(c(vm)) : null, ln)); return; }
      case 'screen': { const m = num(E(st.m)); emit((vm) => io.screen(cint(m(vm)), ln)); return; }
      case 'pset': { const a = pt(st.a), c = opt(st.c); emit((vm) => { const [x, y] = a(vm); io.pset(x, y, c ? cint(c(vm)) : st.pre ? io.bg : io.fg); }); return; }
      case 'line': { const a = st.a ? pt(st.a) : null, b = pt(st.b), c = opt(st.c); emit((vm) => { const p1 = a ? a(vm) : [io.lastX, io.lastY], p2 = b(vm); io.line(p1[0], p1[1], p2[0], p2[1], c ? cint(c(vm)) : io.fg, st.box); }); return; }
      case 'circle': { const a = pt(st.a), r = num(E(st.r)), c = opt(st.c), s0 = opt(st.st), s1 = opt(st.en), asp = opt(st.asp); emit((vm) => { const [x, y] = a(vm); io.circle(x, y, r(vm), c ? cint(c(vm)) : io.fg, s0 ? s0(vm) : null, s1 ? s1(vm) : null, asp ? asp(vm) : null); }); return; }
      case 'paint': { const a = pt(st.a), c = opt(st.c), b = opt(st.b); emit((vm) => { const [x, y] = a(vm), col = c ? cint(c(vm)) : io.fg; io.paint(x, y, col, b ? cint(b(vm)) : col); }); return; }
      case 'sound': { const f = num(E(st.f)), d = num(E(st.d)); emit((vm) => vm.waitUntil(io.sound(f(vm), d(vm), ln))); return; }
      case 'beep': emit((vm) => vm.waitUntil(io.sound(880, 4))); return;
      case 'play': { const e = E(st.e); emit((vm) => { const v = e(vm); if (typeof v !== 'string') throw new BasicError('Type mismatch', ln); vm.waitUntil(io.play(v, ln)); }); return; }
      case 'sleep': { const e = st.e ? num(E(st.e)) : null; emit((vm) => vm.sleep(e ? e(vm) : 0)); return; }
      case 'limit': { const e = st.e ? num(E(st.e)) : null; emit((vm) => vm.limit(e ? e(vm) : 0)); return; }
      case 'randomize': { const e = st.e ? num(E(st.e)) : null; emit((vm) => vm.seed(e ? e(vm) : Date.now() % 65536)); return; }
      case 'dim': {
        for (const d of st.list) {
          if (d.intish) this.intNames.add(d.name);   // AS INTEGER: whole numbers only
          if (!d.dims) continue;
          const dims = d.dims.map(([lo, hi]) => [lo ? num(E(lo)) : () => 0, num(E(hi))]), key = d.name + '()', sc = d.shared || !ctx.proc || this.scopeOf(d.name, ctx) === 'G' ? 'G' : 'L', redim = st.redim, name = d.name;
          emit((vm) => { const tbl = sc === 'G' ? vm.G : vm.F.L; if (tbl[key] && !redim) throw new BasicError('Array already dimensioned: ' + name, ln); tbl[key] = vm.makeArray(name, dims.map(([lo, hi]) => [cint(lo(vm)), cint(hi(vm))]), ln); });
        }
        return;
      }
      case 'shared': return;
      case 'const': for (const c of st.list) { const e = E(c.e), set = (vm, v) => { vm.G[c.n] = v; }; emit((vm) => set(vm, e(vm))); } return;
      case 'deftype': return;
      case 'call': {
        if (BASIC_FN.has(st.name)) throw new BasicError(st.name + ' is a function, not a SUB', ln);
        const args = st.args.map(E), refs = st.args.map(a => a.k === 'var' ? this.setter(a.name, ctx, ln) : null), name = st.name;
        emit((vm) => vm.enter(name, args.map(f => f(vm)), refs, false, ln)); return;
      }
      case 'data': { this.data.push(...st.vals); return; }
      case 'read': { const sets = st.vars.map(v => ({ set: assignTo(v), str: this.isStr(v.name) })); emit((vm) => { for (const x of sets) { if (vm.dp >= this.data.length) throw new BasicError('Out of DATA', ln); const raw = this.data[vm.dp++]; if (x.str) x.set(vm, typeof raw === 'object' ? raw.str : raw); else { if (typeof raw === 'object' || (raw !== '' && isNaN(parseFloat(raw)))) throw new BasicError('Syntax error in DATA: ' + (raw.str || raw), ln); x.set(vm, parseFloat(raw) || 0); } } }); return; }
      case 'restore': { const to = st.to; emit((vm) => { if (to === null) vm.dp = 0; else { if (this.labelData[to] === undefined) throw new BasicError('Label not defined: ' + to, ln); vm.dp = this.labelData[to]; } }); return; }
      case 'swap': { const ga = this.expr(st.a, ctx), gb = this.expr(st.b, ctx), sa = assignTo(st.a), sb = assignTo(st.b); emit((vm) => { const x = ga(vm), y = gb(vm); sa(vm, y); sb(vm, x); }); return; }
      case 'proc': throw new BasicError('SUB and FUNCTION must be outside other blocks', ln);
    }
    throw new BasicError('Not supported: ' + st.s, ln);
  }
  /* ---------- running ---------- */
  reset() { this.pc = 0; this.G = Object.create(null); this.F = { L: this.G, gs: [], ret: -1, proc: null }; this.stack = []; this.dp = 0; this.paused = null; this.wakeAt = 0; this.nextLimit = 0; this.done = false; this.seed(0); this.lastRnd = 0; this.ops = 0; }
  seed(n) { let a = (Math.floor(n * 1000) ^ 0x2545F491) >>> 0; this.rng = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  rnd(n) { if (n < 0) this.seed(n); if (n === 0) return this.lastRnd; return (this.lastRnd = this.rng()); }
  makeArray(name, dims, ln) {
    dims = dims || [[0, 10]]; let size = 1;
    for (const [lo, hi] of dims) { if (hi < lo) throw new BasicError('Subscript out of range', ln); size *= hi - lo + 1; }
    if (size > 4e6) throw new BasicError('Out of memory (array too big)', ln);
    return { name, dims, data: new Array(size) };
  }
  offset(a, ix, ln) {
    if (ix.length !== a.dims.length) { if (a.dims.length === 1 && a.data.length === 11 && ix.length > 1) { a.dims = ix.map(() => [0, 10]); a.data = new Array(Math.pow(11, ix.length)); } else throw new BasicError('Wrong number of dimensions', ln); }
    let off = 0;
    for (let d = 0; d < ix.length; d++) { const [lo, hi] = a.dims[d], i = cint(ix[d]); if (i < lo || i > hi) throw new BasicError(`Subscript out of range (${a.name}(${ix.map(cint).join(', ')}))`, ln); off = off * (hi - lo + 1) + (i - lo); }
    return off;
  }
  /* SUBs run inside the normal flow (so they can INPUT, SLEEP, PLAY) */
  enter(name, vals, refs, isFn, ln) {
    const p = this.procs[name]; if (!p) throw new BasicError('Subprogram not defined: ' + name, ln);
    if (vals.length !== p.params.length) throw new BasicError(`Argument-count mismatch calling ${name}`, ln);
    if (this.stack.length > 400) throw new BasicError('Out of stack space (too much recursion)', ln);
    const L = Object.create(null);
    p.params.forEach((pr, i) => { const v = vals[i]; if (pr.arr) { L[pr.n + '()'] = v; return; } if (pr.n.endsWith('$') !== (typeof v === 'string')) throw new BasicError('Parameter type mismatch calling ' + name, ln); L[pr.n] = v; });
    this.stack.push(this.F); this.F = { L, gs: [], ret: this.pc, proc: p, refs, params: p.params };
    this.pc = p.entry;
  }
  leave() {
    const F = this.F; if (!this.stack.length) throw new BasicEnd();
    const back = this.stack.pop(), result = F.proc.fn ? (F.L[F.proc.name] !== undefined ? F.L[F.proc.name] : F.proc.name.endsWith('$') ? '' : 0) : undefined;
    this.F = back;
    if (F.refs) F.params.forEach((pr, i) => { const r = F.refs[i]; if (r && !pr.arr && F.L[pr.n] !== undefined) r(this, F.L[pr.n]); });   // arguments go back by reference, like QBasic
    this.pc = F.ret; this.result = result;
  }
  /* FUNCTIONs return a value in the middle of an expression, so they run to the end right away */
  callFunction(name, vals, refs, ln) {
    const p = this.procs[name]; if (!p) throw new BasicError('Function not defined: ' + name, ln);
    const depth = this.stack.length, keep = this.pc; this.enter(name, vals, refs, true, ln);
    let guard = 0;
    while (this.stack.length > depth) {
      const op = this.code[this.pc++]; op.f(this);
      if (this.paused) throw new BasicError('A FUNCTION cannot wait (INPUT, SLEEP or PLAY): use a SUB', op.ln);
      if (++guard > 3e6) throw new BasicError('This FUNCTION ran for too long', ln);
    }
    this.pc = keep; return this.result;
  }
  wait(promise) { this.paused = promise; promise.then(() => { if (this.paused === promise) this.paused = null; }, () => {}); }
  waitUntil(t) { if (t > performance.now() + 4) this.wakeAt = Math.max(this.wakeAt, t); }
  sleep(secs) { const io = this.io; io.clearKeys(); this.wait(new Promise(res => { const until = secs > 0 ? performance.now() + secs * 1000 : Infinity; const tick = () => { if (this.done || io.keyWaiting() || performance.now() >= until) { io.keyWaiting(true); res(); } else setTimeout(tick, 15); }; tick(); })); }
  limit(fps) { const now = performance.now(); this.nextLimit = Math.max(now, this.nextLimit + (fps > 0 ? 1000 / fps : 16)); if (fps <= 0) this.nextLimit = now + 1; this.wakeAt = Math.max(this.wakeAt, this.nextLimit); this.yieldNow = true; }
  /* run for about `ms` milliseconds; returns 'run', 'end' or throws a BasicError */
  run(ms) {
    if (this.done) return 'end';
    const stop = performance.now() + ms; let k = 0;
    try {
      for (;;) {
        if (this.paused) return 'run';
        if (this.wakeAt) { if (performance.now() < this.wakeAt) return 'run'; this.wakeAt = 0; }
        const op = this.code[this.pc++]; if (!op) throw new BasicEnd();
        this.cur = op; op.f(this); this.ops++;
        if (this.yieldNow) { this.yieldNow = false; return 'run'; }
        if ((++k & 1023) === 0 && performance.now() > stop) return 'run';
      }
    } catch (e) {
      if (e instanceof BasicEnd) { this.done = true; return 'end'; }
      this.done = true;
      if (e instanceof BasicError) { if (e.line === undefined) e.line = this.cur ? this.cur.ln : 0; throw e; }
      const be = new BasicError(e instanceof RangeError ? 'Out of stack space' : 'Internal error: ' + e.message, this.cur ? this.cur.ln : 0); throw be;
    }
  }
}
class BasicEnd extends Error {}

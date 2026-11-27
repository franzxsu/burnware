/* ============================================================
   BurnBASIC, part 1 of 4: reading a program.
   Source text becomes tokens, tokens become a tree of statements,
   and the tree is compiled into a flat list of steps the machine
   (part 2) can run one at a time. Loops and IFs turn into jumps.
   The dialect is QBasic's (1991): line numbers optional, labels,
   block IF, SELECT CASE, SUB and FUNCTION, DATA, and so on.
   ============================================================ */
class BasicError extends Error { constructor(msg, line) { super(msg); this.line = line; } }
const BASIC_KW = new Set(('PRINT INPUT LINE IF THEN ELSE ELSEIF END FOR TO STEP NEXT WHILE WEND DO LOOP UNTIL GOTO GOSUB RETURN CLS COLOR LOCATE SCREEN PSET PRESET CIRCLE PAINT SOUND BEEP PLAY SLEEP RANDOMIZE DIM REDIM SHARED AS CONST SUB FUNCTION CALL DECLARE DATA READ RESTORE SWAP SELECT CASE IS EXIT STOP SYSTEM LET AND OR NOT XOR MOD WIDTH DEF SEG DEFINT DEFSNG DEFDBL DEFLNG DEFSTR WAIT KEY ON OFF INTEGER STRING SINGLE DOUBLE LONG STATIC _LIMIT _DISPLAY VIEW REM IMP EQV OPTION BASE').split(' '));
/* CP437, the PC's character set: what CHR$(1) to CHR$(255) look like */
const CP437 = '\0☺☻♥♦♣♠•◘○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼' + Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '⌂ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';

/* ---- 1. tokens ---- */
function basicLex(src) {
  const out = [], lines = src.replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((text, ln) => {
    let i = 0, first = true;
    const push = (t, v) => { out.push({ t, v, ln }); first = false; };
    while (i < text.length) {
      const c = text[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === "'") break;
      if (first && /[0-9]/.test(c)) { let j = i; while (j < text.length && /[0-9]/.test(text[j])) j++; push('LABEL', text.slice(i, j)); i = j; continue; }
      if (/[0-9.]/.test(c) && (c !== '.' || /[0-9]/.test(text[i + 1] || ''))) {
        const m = text.slice(i).match(/^(\d*\.?\d*)([ED][+-]?\d+)?[!#%&]?/i); push('NUM', parseFloat(m[1] + (m[2] ? m[2].replace(/d/i, 'e') : ''))); i += m[0].length; continue;
      }
      if (c === '&' && /[HO]/i.test(text[i + 1] || '')) { const m = text.slice(i).match(/^&([HO])([0-9A-F]+)&?/i); if (m) { push('NUM', parseInt(m[2], m[1].toUpperCase() === 'H' ? 16 : 8)); i += m[0].length; continue; } }
      if (c === '"') { let j = i + 1; while (j < text.length && text[j] !== '"') j++; push('STR', text.slice(i + 1, j)); i = j + 1; continue; }
      if (/[A-Za-z_]/.test(c)) {
        const m = text.slice(i).match(/^[A-Za-z_][A-Za-z0-9_.]*[$%!#&]?/); let w = m[0].toUpperCase(); i += m[0].length;
        if (w === 'REM') break;
        if (w === 'DATA') { push('KW', w); push('RAW', text.slice(i)); i = text.length; continue; }   // DATA keeps its text exactly as typed
        if (first && !BASIC_KW.has(w) && text[i] === ':' ) { push('LABEL', w); i++; continue; }
        if (BASIC_KW.has(w)) push('KW', w); else push('ID', w);
        continue;
      }
      const two = text.substr(i, 2);
      if (two === '<>' || two === '<=' || two === '>=' || two === '=<' || two === '=>' || two === '><') { push('OP', { '=<': '<=', '=>': '>=', '><': '<>' }[two] || two); i += 2; continue; }
      if ('+-*/\\^=<>(),;:?#'.includes(c)) { push(c === '?' ? 'KW' : 'OP', c === '?' ? 'PRINT' : c); i++; continue; }
      throw new BasicError('Syntax error: unexpected "' + c + '"', ln);
    }
    out.push({ t: 'NL', v: '', ln });
  });
  out.push({ t: 'EOF', v: '', ln: lines.length - 1 });
  return out;
}

/* ---- 2. a tree of statements ---- */
function basicParse(tokens) {
  let p = 0;
  const peek = (o = 0) => tokens[p + o], next = () => tokens[p++];
  const is = (t, v) => { const k = tokens[p]; return k.t === t && (v === undefined || k.v === v); };
  const kw = (v) => is('KW', v), op = (v) => is('OP', v);
  const eat = (t, v) => { if (is(t, v)) return next(); const k = tokens[p]; throw new BasicError(`Expected ${v || t}${k.t === 'NL' ? ' before the end of the line' : ' but found ' + (k.v || k.t)}`, k.ln); };
  const ln = () => tokens[p].ln;
  const endOfStmt = () => is('NL') || is('EOF') || op(':') || kw('ELSE');
  const subs = new Set(), funcs = new Set();
  /* look ahead for SUB and FUNCTION names, so "Name args" can be recognised as a call */
  for (let i = 0; i < tokens.length - 1; i++) if (tokens[i].t === 'KW' && (tokens[i].v === 'SUB' || tokens[i].v === 'FUNCTION') && tokens[i + 1].t === 'ID' && !(i > 0 && (tokens[i - 1].v === 'END' || tokens[i - 1].v === 'EXIT' || tokens[i - 1].v === 'DECLARE'))) (tokens[i].v === 'SUB' ? subs : funcs).add(tokens[i + 1].v);
  /* expressions, by QBasic precedence: ^, unary -, * /, \, MOD, + -, comparisons, NOT, AND, OR, XOR */
  const LEVELS = [['XOR', 'EQV', 'IMP'], ['OR'], ['AND'], null /* NOT */, ['=', '<>', '<', '>', '<=', '>='], ['+', '-'], ['MOD'], ['\\'], ['*', '/'], null /* unary - */, ['^']];
  const isOp = (set) => { const k = tokens[p]; return (k.t === 'OP' || k.t === 'KW') && set.includes(k.v); };
  function expr(level = 0) {
    if (level === 3) { if (kw('NOT')) { next(); return { k: 'un', op: 'NOT', a: expr(3) }; } return expr(4); }
    if (level === 9) { if (op('-')) { next(); return { k: 'un', op: '-', a: expr(9) }; } if (op('+')) { next(); return expr(9); } return expr(10); }
    if (level === 10) { let a = primary(); while (op('^')) { next(); a = { k: 'bin', op: '^', a, b: expr(9) }; } return a; }
    let a = expr(level + 1);
    while (isOp(LEVELS[level])) { const o = next().v; a = { k: 'bin', op: o, a, b: expr(level + 1) }; }
    return a;
  }
  function args() { const list = []; eat('OP', '('); if (!op(')')) { do list.push(expr()); while (op(',') && next()); } eat('OP', ')'); return list; }
  function primary() {
    const k = tokens[p];
    if (k.t === 'NUM') { next(); return { k: 'num', v: k.v }; }
    if (k.t === 'STR') { next(); return { k: 'str', v: k.v }; }
    if (op('(')) { next(); const e = expr(); eat('OP', ')'); return e; }
    if (k.t === 'ID') { next(); if (op('(')) return { k: 'idx', name: k.v, args: args(), ln: k.ln }; return { k: 'var', name: k.v, ln: k.ln }; }
    if (k.t === 'KW' && (k.v === 'SCREEN' || k.v === 'TIMER')) { next(); return { k: 'idx', name: k.v, args: op('(') ? args() : [], ln: k.ln }; }
    throw new BasicError(k.t === 'NL' || k.t === 'EOF' ? 'Expected an expression' : 'Syntax error near ' + (k.v || k.t), k.ln);
  }
  const lvalue = () => { const k = eat('ID'); if (op('(')) return { k: 'idx', name: k.v, args: args(), ln: k.ln }; return { k: 'var', name: k.v, ln: k.ln }; };
  const point = () => { let step = false; if (kw('STEP')) { next(); step = true; } eat('OP', '('); const x = expr(); eat('OP', ','); const y = expr(); eat('OP', ')'); return { x, y, step }; };
  const opt = () => { if (op(',')) { next(); if (op(',') || endOfStmt()) return null; return expr(); } return undefined; };
  /* one statement */
  function statement() {
    const L = ln(), k = tokens[p];
    if (k.t === 'LABEL') { next(); return { s: 'label', name: k.v, ln: L }; }
    if (k.t === 'ID') {
      const name = k.v;
      if (subs.has(name) && !(peek(1).t === 'OP' && peek(1).v === '=')) { next(); const a = []; if (!endOfStmt()) do a.push(expr()); while (op(',') && next()); return { s: 'call', name, args: a, ln: L }; }
      const target = lvalue(); eat('OP', '='); return { s: 'let', target, e: expr(), ln: L };
    }
    if (k.t !== 'KW') throw new BasicError('Syntax error near ' + (k.v || k.t), L);
    next();
    switch (k.v) {
      case 'LET': { const target = lvalue(); eat('OP', '='); return { s: 'let', target, e: expr(), ln: L }; }
      case 'PRINT': {
        if (op('#')) throw new BasicError('Files are not supported here (PRINT #)', L);
        const items = [];
        while (!endOfStmt()) {
          if (op(';') || op(',')) { items.push({ sep: next().v }); continue; }
          if (is('ID', 'TAB') || is('ID', 'SPC')) { const f = next().v; const a = args(); items.push({ f, e: a[0] }); continue; }
          items.push({ e: expr() });
        }
        return { s: 'print', items, ln: L };
      }
      case 'INPUT': case 'LINE': {
        if (k.v === 'LINE' && !kw('INPUT')) {   // LINE (x1,y1)-(x2,y2), colour, B/BF
          let a = null; if (op('(') || kw('STEP')) a = point(); eat('OP', '-'); const b = point(); const c = opt(); let box = '';
          if (op(',')) { next(); if (is('ID', 'B') || is('ID', 'BF')) box = next().v; }
          if (op(',')) { next(); expr(); }   // line style: ignored
          return { s: 'line', a, b, c, box, ln: L };
        }
        const line = k.v === 'LINE'; if (line) next();
        let prompt = null, q = true; if (op(';')) next();
        if (is('STR')) { prompt = next().v; if (op(';')) { next(); } else { eat('OP', ','); q = false; } }
        const vars = []; do vars.push(lvalue()); while (op(',') && next());
        return { s: 'input', line, prompt, q, vars, ln: L };
      }
      case 'IF': {
        const c = expr(); if (kw('GOTO')) { next(); return { s: 'if', arms: [{ c, body: [{ s: 'goto', to: String(next().v), ln: L }] }], els: null, ln: L }; }
        eat('KW', 'THEN');
        if (!is('NL') && !is('EOF')) {   // the one-line IF
          const body = is('NUM') ? [{ s: 'goto', to: String(next().v), ln: L }] : stmts(true);
          let els = null; if (kw('ELSE')) { next(); els = is('NUM') ? [{ s: 'goto', to: String(next().v), ln: L }] : stmts(true); }
          return { s: 'if', arms: [{ c, body }], els, ln: L };
        }
        const arms = [{ c, body: block(['ELSEIF', 'ELSE', 'END IF']) }]; let els = null;
        for (;;) {
          if (kw('ELSEIF')) { next(); const c2 = expr(); eat('KW', 'THEN'); arms.push({ c: c2, body: block(['ELSEIF', 'ELSE', 'END IF']) }); continue; }
          if (kw('ELSE')) { next(); els = block(['END IF']); continue; }
          eat('KW', 'END'); eat('KW', 'IF'); break;
        }
        return { s: 'if', arms, els, ln: L };
      }
      case 'FOR': { const v = eat('ID').v; eat('OP', '='); const from = expr(); eat('KW', 'TO'); const to = expr(); let step = null; if (kw('STEP')) { next(); step = expr(); } const body = block(['NEXT']); next(); if (is('ID')) { eat('ID'); if (op(',')) tokens[p] = { t: 'KW', v: 'NEXT', ln: tokens[p].ln }; }   /* NEXT j, i closes this loop, then hands "NEXT i" to the one outside */
        return { s: 'for', v, from, to, step, body, ln: L }; }
      case 'WHILE': { const c = expr(); const body = block(['WEND']); next(); return { s: 'do', pre: { u: false, c }, post: null, body, ln: L }; }
      case 'DO': { let pre = null; if (kw('WHILE') || kw('UNTIL')) { const u = next().v === 'UNTIL'; pre = { u, c: expr() }; } const body = block(['LOOP']); next(); let post = null; if (kw('WHILE') || kw('UNTIL')) { const u = next().v === 'UNTIL'; post = { u, c: expr() }; } return { s: 'do', pre, post, body, ln: L }; }
      case 'SELECT': {
        eat('KW', 'CASE'); const e = expr(); while (is('NL')) next(); const cases = []; let els = null;
        while (kw('CASE')) {
          next(); if (kw('ELSE')) { next(); els = block(['CASE', 'END SELECT']); continue; }
          const tests = []; do { if (kw('IS')) { next(); const o = next().v; tests.push({ is: o, e: expr() }); } else { const a = expr(); if (kw('TO')) { next(); tests.push({ lo: a, hi: expr() }); } else tests.push({ eq: a }); } } while (op(',') && next());
          cases.push({ tests, body: block(['CASE', 'END SELECT']) });
        }
        eat('KW', 'END'); eat('KW', 'SELECT'); return { s: 'select', e, cases, els, ln: L };
      }
      case 'GOTO': return { s: 'goto', to: String(next().v), ln: L };
      case 'GOSUB': return { s: 'gosub', to: String(next().v), ln: L };
      case 'RETURN': return { s: 'return', ln: L };
      case 'ON': { if (is('KW', 'ERROR') || is('ID', 'ERROR')) { while (!endOfStmt()) next(); return { s: 'nop' }; } const e = expr(); const g = next().v; const to = []; do to.push(String(next().v)); while (op(',') && next()); return { s: 'on', e, gosub: g === 'GOSUB', to, ln: L }; }
      case 'END': {
        if (kw('IF') || kw('SELECT') || kw('SUB') || kw('FUNCTION')) throw new BasicError(`END ${tokens[p].v} without ${tokens[p].v === 'IF' ? 'block IF' : tokens[p].v}`, L);
        return { s: 'end', ln: L };
      }
      case 'STOP': case 'SYSTEM': return { s: 'end', ln: L };
      case 'CLS': if (!endOfStmt()) expr(); return { s: 'cls', ln: L };
      case 'COLOR': { const f = endOfStmt() || op(',') ? null : expr(); const b = opt(); if (op(',')) { next(); expr(); } return { s: 'color', f, b: b || null, ln: L }; }
      case 'LOCATE': { const r = endOfStmt() || op(',') ? null : expr(); const c = opt(); while (op(',')) { next(); if (!endOfStmt() && !op(',')) expr(); } return { s: 'locate', r, c: c || null, ln: L }; }
      case 'SCREEN': { const m = expr(); while (op(',')) { next(); if (!endOfStmt() && !op(',')) expr(); } return { s: 'screen', m, ln: L }; }
      case 'WIDTH': case 'KEY': case 'DEF': case 'DECLARE': case 'OPTION': case 'VIEW': case '_DISPLAY': while (!endOfStmt()) next(); return { s: 'nop' };
      case 'PSET': case 'PRESET': { const a = point(); const c = opt(); return { s: 'pset', a, c: c || null, pre: k.v === 'PRESET', ln: L }; }
      case 'CIRCLE': { const a = point(); eat('OP', ','); const r = expr(); const c = opt(); const st = opt(), en = opt(), asp = opt(); return { s: 'circle', a, r, c: c || null, st: st || null, en: en || null, asp: asp || null, ln: L }; }
      case 'PAINT': { const a = point(); const c = opt(); const b = opt(); return { s: 'paint', a, c: c || null, b: b || null, ln: L }; }
      case 'SOUND': { const f = expr(); eat('OP', ','); return { s: 'sound', f, d: expr(), ln: L }; }
      case 'BEEP': return { s: 'beep', ln: L };
      case 'PLAY': return { s: 'play', e: expr(), ln: L };
      case 'SLEEP': return { s: 'sleep', e: endOfStmt() ? null : expr(), ln: L };
      case '_LIMIT': return { s: 'limit', e: expr(), ln: L };
      case 'WAIT': while (!endOfStmt()) next(); return { s: 'limit', e: null, ln: L };
      case 'RANDOMIZE': return { s: 'randomize', e: endOfStmt() ? null : expr(), ln: L };
      case 'DIM': case 'REDIM': case 'STATIC': {
        let shared = false; if (kw('SHARED')) { next(); shared = true; }
        const list = [];
        do {
          const name = eat('ID').v; let dims = null;
          if (op('(')) { next(); dims = []; if (!op(')')) do { const a = expr(); if (kw('TO')) { next(); dims.push([a, expr()]); } else dims.push([null, a]); } while (op(',') && next()); eat('OP', ')'); }
          let type = null; if (kw('AS')) { next(); type = next().v; if (op('*')) { next(); expr(); } }
          list.push({ name: type === 'STRING' && !name.endsWith('$') ? name + '$' : name, dims, type, intish: type === 'INTEGER' || type === 'LONG' });
        } while (op(',') && next());
        return { s: 'dim', list, shared, redim: k.v === 'REDIM', ln: L };
      }
      case 'SHARED': { const list = []; do { list.push(eat('ID').v); if (op('(')) { next(); eat('OP', ')'); } if (kw('AS')) { next(); next(); } } while (op(',') && next()); return { s: 'shared', list, ln: L }; }
      case 'CONST': { const list = []; do { const n = eat('ID').v; eat('OP', '='); list.push({ n, e: expr() }); } while (op(',') && next()); return { s: 'const', list, ln: L }; }
      case 'DEFINT': case 'DEFLNG': case 'DEFSNG': case 'DEFDBL': case 'DEFSTR': { const ranges = []; do { const a = eat('ID').v; let b = a; if (op('-')) { next(); b = eat('ID').v; } ranges.push([a[0], b[0]]); } while (op(',') && next()); return { s: 'deftype', int: k.v === 'DEFINT' || k.v === 'DEFLNG', ranges, ln: L }; }
      case 'CALL': { const name = eat('ID').v; const a = op('(') ? args() : []; return { s: 'call', name, args: a, ln: L }; }
      case 'DATA': {
        const raw = is('RAW') ? next().v : '', vals = []; let cur = '', q = false, quoted = false;
        for (const ch of raw + ',') { if (ch === '"') { q = !q; quoted = true; continue; } if (ch === ',' && !q) { vals.push(quoted ? { str: cur.trim() === cur ? cur : cur } : cur.trim()); cur = ''; quoted = false; continue; } cur += ch; }
        return { s: 'data', vals: vals.map(v => typeof v === 'object' ? { str: v.str.replace(/^\s+|\s+$/g, '') } : v), ln: L };
      }
      case 'READ': { const vars = []; do vars.push(lvalue()); while (op(',') && next()); return { s: 'read', vars, ln: L }; }
      case 'RESTORE': return { s: 'restore', to: endOfStmt() ? null : String(next().v), ln: L };
      case 'SWAP': { const a = lvalue(); eat('OP', ','); return { s: 'swap', a, b: lvalue(), ln: L }; }
      case 'EXIT': { const what = next().v; return { s: 'exit', what, ln: L }; }
      case 'SUB': case 'FUNCTION': {
        const name = eat('ID').v, params = [];
        if (op('(')) { next(); if (!op(')')) do { const n = eat('ID').v; let arr = false; if (op('(')) { next(); eat('OP', ')'); arr = true; } let t = null; if (kw('AS')) { next(); t = next().v; } params.push({ n: t === 'STRING' && !n.endsWith('$') ? n + '$' : n, arr }); } while (op(',') && next()); eat('OP', ')'); }
        if (kw('STATIC')) next();
        const body = block(['END ' + k.v]); next(); next();
        return { s: 'proc', fn: k.v === 'FUNCTION', name, params, body, ln: L };
      }
      case 'ELSE': case 'ELSEIF': throw new BasicError(k.v + ' without IF', L);
      case 'NEXT': throw new BasicError('NEXT without FOR', L);
      case 'WEND': throw new BasicError('WEND without WHILE', L);
      case 'LOOP': throw new BasicError('LOOP without DO', L);
      case 'CASE': throw new BasicError('CASE without SELECT CASE', L);
    }
    throw new BasicError(`${k.v} is not supported here`, L);
  }
  /* statements on one line, for the one-line IF */
  function stmts(inline) { const list = []; for (;;) { if (is('NL') || is('EOF') || kw('ELSE')) break; if (op(':')) { next(); continue; } list.push(statement()); } return list; }
  /* statements over several lines, until one of the closing words */
  function block(ends) {
    const list = [];
    const atEnd = () => ends.some(e => { const w = e.split(' '); return w.every((x, i) => tokens[p + i] && tokens[p + i].t === 'KW' && tokens[p + i].v === x); });
    for (;;) {
      if (is('EOF')) { const want = ends[ends.length - 1]; throw new BasicError({ NEXT: 'FOR without NEXT', WEND: 'WHILE without WEND', LOOP: 'DO without LOOP', 'END IF': 'Block IF without END IF', 'END SELECT': 'SELECT without END SELECT', 'END SUB': 'SUB without END SUB', 'END FUNCTION': 'FUNCTION without END FUNCTION' }[want] || 'Unexpected end of program', tokens[p].ln); }
      if (is('NL') || op(':')) { next(); continue; }
      if (atEnd()) return list;
      list.push(statement());
    }
  }
  const prog = [];
  for (;;) { if (is('EOF')) break; if (is('NL') || op(':')) { next(); continue; } prog.push(statement()); }
  return { prog, subs, funcs };
}

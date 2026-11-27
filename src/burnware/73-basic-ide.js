/* ============================================================
   BurnBASIC, part 4b: the editor. Type a program, press F5, watch
   it run full-window, press a key to come back. Keywords turn to
   capitals as you finish each line, the way QBasic did it.
   ============================================================ */
/* capitalise keywords on one line, leaving strings and comments alone (the length never changes, so the cursor stays put) */
const basicPretty = (line) => {
  let out = '', i = 0;
  while (i < line.length) {
    const c = line[i];
    if (c === '"') { const j = line.indexOf('"', i + 1); const e = j < 0 ? line.length : j + 1; out += line.slice(i, e); i = e; continue; }
    if (c === "'") { out += line.slice(i); break; }
    const m = /^[A-Za-z_][A-Za-z0-9_.]*[$%&!#]?/.exec(line.slice(i));
    if (m) {
      const w = m[0], u = w.toUpperCase();
      if (u === 'REM') { out += 'REM' + line.slice(i + 3); break; }
      out += BASIC_KW.has(u) || BASIC_FN.has(u) ? u : w; i += w.length; continue;
    }
    out += c; i++;
  }
  return out;
};
const basicFiles = () => {
  const out = [], walk = (n, p) => { for (const c of n.children || []) { const q = p + '\\' + c.name; if (c.type === 'dir') { if (!c.locked) walk(c, q); } else if (c.kind === 'bas' || /\.bas$/i.test(c.name)) out.push(q); } };
  walk(FS.root, 'C:'); return out;
};
APPS.basic = {
  title: 'BurnBASIC', icon: 'basic', w: 720, h: 500,
  open(win, args) {
    gameCSS('css-basic', BASIC_CSS); gameFocus(win);
    let path = null, dirty = false, vm = null, running = false, ending = false, raf = 0, lastErr = '';
    const scr = new BasicScreen(h('canvas'));
    const ta = h('textarea.bb-ta', { spellcheck: false, autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'Program' });
    const nameEl = h('span', 'Untitled'), pos = h('span', '00001:001'), msg = h('span.msg');
    const view = h('div.bb-view', scr.cv), kbd = h('input.bb-kbd', { 'aria-label': 'Keyboard', autocapitalize: 'off', autocomplete: 'off' });
    const padKey = (label, k, cls) => { const b = h('button' + (cls ? '.' + cls : '.k'), label); b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(k); b.classList.add('held'); setTimeout(() => b.classList.remove('held'), 120); }); return b; };
    const stopB = h('button.stop', 'Stop'); stopB.onclick = () => stop();
    const kbdB = h('button.k', '⌨'); kbdB.onclick = () => { kbd.value = '  '; kbd.focus(); };
    const pad = h('div.bb-pad', padKey('←', '\0K'), padKey('↑', '\0H'), padKey('↓', '\0P'), padKey('→', '\0M'), padKey('Space', ' '), padKey('Enter', '\r'), padKey('Esc', '\x1b'), padKey('Y', 'y'), padKey('N', 'n'), kbdB, h('span.hint', 'Ctrl+Break stops the program'), stopB);
    const out = h('div.bb-out', view, pad, kbd);
    const root = h('div.bb', h('div.bb-name', nameEl), ta, h('div.bb-status', msg, h('button', { text: '<F5=Run>', on: { click: () => run() } }), h('button', { text: '<F1=Help>', on: { click: () => help() } }), pos), out);
    win.body.append(root);
    const setMsg = (s, err) => { msg.textContent = s; msg.className = 'msg' + (err ? ' err' : ''); };
    const title = () => { const n = path ? FS.split(path).pop() : 'Untitled'; nameEl.textContent = n.toUpperCase(); WM.setTitle(win, (dirty ? '*' : '') + n + ' - BurnBASIC'); };
    const where = () => { const v = ta.value, p = ta.selectionStart, ln = v.slice(0, p).split('\n').length, col = p - v.lastIndexOf('\n', p - 1); pos.textContent = String(ln).padStart(5, '0') + ':' + String(col).padStart(3, '0'); };
    const prettyAll = () => { const p = ta.selectionStart, q = ta.selectionEnd, v = ta.value.split('\n').map(basicPretty).join('\n'); if (v !== ta.value) { ta.value = v; ta.setSelectionRange(p, q); } };
    const prettyLineAt = (p) => { const v = ta.value, a = v.lastIndexOf('\n', p - 1) + 1, b = v.indexOf('\n', p), e = b < 0 ? v.length : b, s = basicPretty(v.slice(a, e)); if (s !== v.slice(a, e)) { const x = ta.selectionStart, y = ta.selectionEnd, d = ta.selectionDirection; ta.setRangeText(s, a, e); ta.setSelectionRange(x, y, d); } };
    /* ---- files ---- */
    const load = (p) => { const n = FS.resolve(p); if (!n) { WM.alert('BurnBASIC', `File not found: ${p}`, 'err'); return false; } path = p; ta.value = (n.text || '').replace(/\r\n/g, '\n'); dirty = false; title(); ta.setSelectionRange(0, 0); ta.scrollTop = 0; where(); setMsg(''); return true; };
    const saveTo = (p) => { prettyAll(); FS.write(p, { kind: 'bas', text: ta.value.replace(/\n/g, '\r\n') }); path = p; dirty = false; title(); setMsg('Saved ' + p); if (window.Desktop && Desktop.render) Desktop.render(); return true; };
    const saveAs = async () => {
      const v = await WM.prompt('Save As', 'File name (it goes in C:\\BASIC unless you type a path):', path ? FS.split(path).pop() : 'MYPROG.BAS');
      if (!v || !v.trim()) return false;
      let p = v.trim(); if (!/^c:/i.test(p)) p = 'C:\\BASIC\\' + p; if (!/\.[a-z0-9]+$/i.test(p)) p += '.BAS';
      if (!FS.resolve(FS.parentPath(p))) { if (/^c:\\basic$/i.test(FS.parentPath(p))) FS.mkdir('C:\\BASIC'); else { WM.alert('Save As', 'That folder does not exist.', 'err'); return false; } }
      return saveTo(p);
    };
    const save = () => path && !/\\Burnware\\System/i.test(path) ? saveTo(path) : saveAs();
    const askSave = async () => {
      if (!dirty) return true;
      const r = await WM.ask('BurnBASIC', `${path ? FS.split(path).pop() : 'Your program'} has changed.\nSave it first?`, ['Yes', 'No', 'Cancel'], 'warn');
      if (r === 'Cancel') return false; if (r === 'Yes') return await save(); return true;
    };
    const openFile = async (p) => { if (running) stop(); if (!(await askSave())) return; if (load(p)) ta.focus(); };
    /* ---- a dialog drawn the QBasic way: grey box, white border, black shadow ---- */
    const dialog = (heading, body, buttons = ['OK']) => new Promise(res => {
      const close = (v) => { d.remove(); ta.focus(); res(v); };
      const box = h('div.bb-box', h('h3', heading), body, h('div.btns', buttons.map(b => h('button', { text: `< ${b} >`, on: { click: () => close(b) } }))));
      const d = h('div.bb-dlg', { on: { pointerdown: (e) => { if (e.target === d) close(null); } } }, box);
      d.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } });
      root.append(d); setTimeout(() => (box.querySelector('.row') || box.querySelector('.btns button')).focus(), 20);
    });
    const openDialog = () => {
      const list = basicFiles(), body = h('div.body', { style: { whiteSpace: 'normal', padding: '6px' } });
      if (!list.length) body.append(h('div', 'No .BAS files yet. Write one and use File > Save.'));
      let pick = null;
      for (const p of list) body.append(h('button.row', { on: { click: () => { pick = p; body.closest('.bb-dlg').remove(); openFile(p); } } }, FS.split(p).pop(), h('small', '  ' + FS.parentPath(p))));
      return dialog('Open Program', body, ['Cancel']).then(() => pick);
    };
    const help = () => dialog('BurnBASIC Quick Reference', h('div.body', { html: BASIC_HELP, style: { fontSize: '15px', lineHeight: '19px' } }), ['OK']);
    /* ---- running ---- */
    const press = (k) => { if (!k) return; if (ending) { leave(); return; } scr.key(k); };
    const fit = () => {
      const r = view.getBoundingClientRect(); if (!r.width || !r.height) return;
      const aspect = 4 / 3, w = Math.min(r.width, r.height * aspect), sc = w / scr.w, k = Math.max(1, Math.floor(sc * 100) / 100);
      scr.cv.style.width = Math.floor(w) + 'px'; scr.cv.style.height = Math.floor(w / aspect) + 'px'; void k;
    };
    scr.onInput = (on) => { if (on && matchMedia('(pointer: coarse)').matches) { kbd.value = '  '; kbd.focus({ preventScroll: true }); } };
    win.onResize = () => { if (running) fit(); };
    const frame = () => {
      raf = 0; if (!running) return;
      let r;
      try { r = ending ? 'end' : vm.run(14); } catch (e) { fail(e); return; }
      if (scr.w !== scr.cv.width || scr.cv.dataset.mode !== String(scr.mode)) { scr.cv.dataset.mode = scr.mode; fit(); }
      scr.render(!!scr.inputState && (performance.now() % 500 < 280));
      if (r === 'end' && !ending) {
        ending = true; scr.clearKeys();
        scr.color(scr.mode === 0 ? 15 : scr.ncol - 1, null); scr.locate(scr.rows, 1); scr.print('Press any key to continue'.slice(0, scr.cols)); scr.render(false);
        setMsg('Program ended');
      }
      raf = requestAnimationFrame(frame);
    };
    const run = () => {
      if (running) return;
      prettyAll(); setMsg('');
      vm = new BasicVM(scr);
      try { vm.load(ta.value); } catch (e) { fail(e); return; }
      scr.silence(); scr.audio(); scr.screen(0); scr.inputState = null; scr.clearKeys();
      running = true; ending = false; root.classList.add('running'); scr.cv.dataset.mode = ''; fit();
      win.el.focus({ preventScroll: true });
      raf = requestAnimationFrame(frame);
    };
    const leave = () => { running = false; ending = false; if (raf) cancelAnimationFrame(raf); raf = 0; scr.inputState = null; root.classList.remove('running'); kbd.blur(); setTimeout(() => ta.focus(), 30); };
    const stop = () => { if (!running) return; if (vm) vm.done = true; scr.silence(); setMsg('Stopped' + (vm && vm.cur ? ' at line ' + (vm.cur.ln + 1) : '')); leave(); };
    const fail = (e) => {
      if (vm) vm.done = true; scr.silence(); if (running) leave();
      if (!(e instanceof BasicError)) { console.error(e); e = new BasicError('Internal error: ' + e.message, 0); }
      const ln = e.line || 0, lines = ta.value.split('\n'); let a = 0; for (let i = 0; i < ln && i < lines.length; i++) a += lines[i].length + 1;
      const b = a + (lines[ln] || '').length;
      lastErr = e.message; setMsg(`Line ${ln + 1}: ${e.message}`, true); Sound.ding();
      setTimeout(() => { ta.focus(); ta.setSelectionRange(a, b); const lh = 20; ta.scrollTop = Math.max(0, ln * lh - ta.clientHeight / 2); where(); }, 40);
      dialog('Error', h('div.body', `${e.message}\n\nLine ${ln + 1}:  ${(lines[ln] || '').trim().slice(0, 60)}`), ['OK']);
    };
    /* keys: while running they all go to the program; in the editor, F5 runs and Tab indents */
    win.el.addEventListener('keydown', (e) => {
      if (!running) return;
      if (e.target === kbd && e.key.length === 1 && !e.ctrlKey) return;   // the phone keyboard's letters arrive as input events
      if ((e.ctrlKey && (e.key === 'c' || e.key === 'C' || e.key === 'Pause' || e.key === 'Cancel')) || e.key === 'Pause' || e.key === 'Cancel') { e.preventDefault(); stop(); return; }
      const k = scr.keyString(e); if (k === null) return;
      e.preventDefault(); e.stopPropagation(); press(k);
    }, true);
    kbd.addEventListener('input', () => { const v = kbd.value; if (v.length < 2) press('\b'); else for (const ch of v.slice(2)) press(ch); kbd.value = '  '; });
    view.addEventListener('pointerdown', () => { if (ending) leave(); else win.el.focus({ preventScroll: true }); });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'F5') { e.preventDefault(); run(); return; }
      if (e.key === 'F1') { e.preventDefault(); help(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
      if (e.key === 'Tab' && !e.ctrlKey) { e.preventDefault(); ta.setRangeText('    ', ta.selectionStart, ta.selectionEnd, 'end'); dirty = true; title(); return; }
      if (e.key === 'Enter') {
        /* finish the line: capitals, then keep the indent going */
        prettyLineAt(ta.selectionStart); const v = ta.value, a = v.lastIndexOf('\n', ta.selectionStart - 1) + 1, ind = /^[ \t]*/.exec(v.slice(a))[0];
        e.preventDefault(); ta.setRangeText('\n' + ind, ta.selectionStart, ta.selectionEnd, 'end'); dirty = true; title(); where(); return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') prettyLineAt(ta.selectionStart);
    });
    ta.addEventListener('input', () => { if (!dirty) { dirty = true; title(); } where(); if (lastErr) { lastErr = ''; setMsg(''); } });
    ta.addEventListener('keyup', where); ta.addEventListener('click', where);
    ta.addEventListener('blur', () => prettyLineAt(ta.selectionStart));
    /* ---- menus ---- */
    const examples = () => { const l = basicFiles(); return l.length ? l.slice(0, 18).map(p => ({ label: (/\\LUZ\\/i.test(p) ? 'Luz: ' : '') + FS.split(p).pop(), action: () => openFile(p) })) : [{ label: '(none: C:\\BASIC is empty)', disabled: true }]; };
    WM.menubar(win, [
      { label: 'File', items: () => [
        { label: 'New Program', action: async () => { if (running) stop(); if (await askSave()) { path = null; ta.value = ''; dirty = false; title(); where(); ta.focus(); } } },
        { label: 'Open Program...', action: openDialog },
        { label: 'Save', key: 'Ctrl+S', action: save },
        { label: 'Save As...', action: saveAs },
        '-', { label: 'Exit', action: () => WM.tryClose(win) },
      ] },
      { label: 'Run', items: () => [
        { label: 'Start', key: 'F5', disabled: running, action: run },
        { label: 'Stop', key: 'Ctrl+Break', disabled: !running, action: stop },
      ] },
      { label: 'Examples', items: examples },
      { label: 'Help', items: [
        { label: 'Quick Reference', key: 'F1', action: help },
        { label: 'About BurnBASIC', action: () => dialog('About', h('div.body', 'BurnBASIC 1.1\nA BASIC for Burnware, in the style of\nMS-DOS QBasic (1991).\n\n640K ought to be enough for anybody.\nThis has rather more.'), ['OK']) },
      ] },
    ]);
    win.beforeClose = async () => { if (running) stop(); return askSave(); };
    win.onClose = () => { running = false; if (raf) cancelAnimationFrame(raf); if (vm) vm.done = true; scr.silence(); };
    if (args && args.path && load(args.path)) { if (args.run) setTimeout(run, 150); }
    else { ta.value = `' Type a program here and press F5 to run it.\n' Open Examples (above) to see what BASIC can do.\n\nCLS\nPRINT "Hello, world!"\n`; dirty = false; title(); }
    setTimeout(() => { ta.focus(); where(); }, 60);
  },
};

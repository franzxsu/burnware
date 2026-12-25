// Small helpers for everything that is drawn as a page.
/** el('button.btn.go', { onclick }, 'Text', other) makes an element. Null and false children are left out. */
export function el(what, props, ...kids) {
  const [tag, ...cls] = what.split('.'), n = document.createElement(tag || 'div'); if (cls.length) n.className = cls.join(' ');
  if (props != null && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) n.style.setProperty(a, b); else if (k in n && !['list', 'form', 'type', 'role'].includes(k)) n[k] = v; else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat(9).filter((c) => c != null && c !== false).map((c) => (c instanceof Node ? c : String(c)))); return n;
}
const svg = (inner, box = 24) => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true">${inner}</svg>`;
const ICONS = {
  map: '<path d="m9 4-5.5 2v14L9 18l6 2 5.500-2V4L15 6z"/><path d="M9 4v14M15 6v14"/>', artifacts: '<path d="M12 3.5c2.600 2.200 4 4.500 4 6.800 0 2.600-1.700 4.700-4 4.700s-4-2.100-4-4.700c0-2.300 1.400-4.600 4-6.800z"/><path d="M8.200 11.500C5.500 11.200 4 12 3.500 13.500c1.500 3.300 4.500 5.500 8.500 7 4-1.500 7-3.700 8.500-7-.5-1.500-2-2.300-4.700-2"/>',
  characters: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c.8-4.200 3.600-6.500 7.500-6.500s6.700 2.300 7.500 6.500z"/>', today: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 9.500h16M8.500 3v4M15.500 3v4"/>',
  layers: '<path d="m12 4 8.500 4.500L12 13 3.500 8.500z"/><path d="m3.500 12.700 8.500 4.500 8.500-4.500M3.500 16.500l8.500 4.500 8.500-4.500"/>', sound: '<path d="M4 9.500v5h3.500l4.500 4v-13l-4.500 4zM15.500 9a4.300 4.300 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>', mute: '<path d="M4 9.500v5h3.500l4.500 4v-13l-4.500 4zM16 9.500l5 5M21 9.500l-5 5"/>',
  me: '<circle cx="12" cy="12" r="3.500"/><path d="M12 3v3.500M12 17.500V21M3 12h3.500M17.500 12H21"/><circle cx="12" cy="12" r="7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', back: '<path d="M14.500 5.500 8 12l6.500 6.500"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', search: '<circle cx="10.500" cy="10.500" r="6.300"/><path d="m15.300 15.300 5.200 5.200"/>',
  camera: '<path d="M9 4.500 7.600 6.700H4.500A1.500 1.500 0 0 0 3 8.200v10a1.500 1.500 0 0 0 1.500 1.500h15a1.500 1.500 0 0 0 1.500-1.500v-10a1.500 1.500 0 0 0-1.500-1.500h-3.100L15 4.500z"/><circle cx="12" cy="13" r="3.700"/>', screen: '<rect x="3" y="4.500" width="18" height="12" rx="1.500"/><path d="M8.500 20h7M12 16.500V20"/>', float: '<rect x="3" y="4.500" width="18" height="15" rx="1.500"/><rect x="11.500" y="11" width="7" height="6"/>',
  route: '<circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="6" r="2.500"/><path d="M8.500 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.500"/>', jump: '<path d="M12 3.500 18.500 11 12 20.500 5.500 11z"/><path d="M12 8.200 14.700 11.200 12 15 9.300 11.200z"/>', install: '<path d="M12 4v10.500M7.500 10.500 12 15l4.500-4.500"/><path d="M4.500 15.500v3a1.500 1.500 0 0 0 1.500 1.500h12a1.500 1.500 0 0 0 1.500-1.500v-3"/>', plus: '<path d="M12 5v14M5 12h14"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.500v2.700M12 17.800v2.700M3.500 12h2.700M17.800 12h2.700M6 6l1.900 1.900M16.100 16.100 18 18M18 6l-1.900 1.900M7.900 16.100 6 18"/>', lens: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="3.500"/>', undo: '<path d="M9 7 4.500 11.500 9 16"/><path d="M5 11.500h9a5 5 0 0 1 0 10h-2"/>',
};
/** An icon as an element. */
export function icon(name) { const t = document.createElement('template'); t.innerHTML = svg(ICONS[name] ?? ''); return t.content.firstChild; }

/* The back button (or a swipe from the edge) closes what is open on top instead of leaving the app. One extra step in the history stands for that. */
const tops = []; let guard = false, quiet = 0;
const mark = () => { if (!guard) { guard = true; history.pushState({ top: true }, ''); } };
/** Call when something opens over the page, with the way to close it. Gives a function to call when it has closed. */
export function onBack(close) {
  let over = false; tops.push(close); mark();
  return () => { if (over) return; over = true; const i = tops.indexOf(close); if (i >= 0) tops.splice(i, 1); setTimeout(() => { if (tops.length || !guard) return; guard = false; quiet++; history.back(); }, 80); };
}
/** True if the extra step isn't needed any more, so that a change of tabs can use it. */
export const spare = () => { if (!guard || tops.length) return false; guard = false; return true; };
addEventListener('popstate', () => { if (quiet) { quiet--; if (tops.length) mark(); return; } if (!guard) return; guard = false; tops.pop()?.(); if (tops.length) mark(); });

/** A sheet from below (on a wide screen: at the side). Gives { root, close }. Goes away with a swipe down, the cross, Escape or a tap beside it. */
export function sheet(title, ...kids) {
  const body = el('div.sheetbody', kids), box = el('dialog.sheet', { 'aria-label': title }, el('header', el('h2', title), el('button.round.quiet', { onclick: () => close(), 'aria-label': 'Close' }, icon('close'))), body);
  let gone = false; const close = () => { if (gone) return; gone = true; done(); box.classList.add('leave'); setTimeout(() => { box.close(); box.remove(); box.dispatchEvent(new Event('gone')); }, 180); };
  box.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); const born = performance.now(); box.addEventListener('click', (e) => { if (e.target === box && performance.now() - born > 400) close(); }); // the tap that opened it still ends in a click
  let y0 = null; box.addEventListener('touchstart', (e) => { y0 = body.scrollTop <= 0 || !body.contains(e.target) ? e.touches[0].clientY : null; }, { passive: true }); box.addEventListener('touchmove', (e) => { if (y0 != null && e.touches[0].clientY - y0 > 90) close(); }, { passive: true });
  document.body.append(box); box.showModal(); const done = onBack(() => close()); return { root: box, body, close, set: (...n) => body.replaceChildren(...n.flat(9).filter(Boolean)) };
}
let last = null;
/** One short line above the tabs. act: { text, run } adds a button. */
export function toast(text, act, ms = act ? 7000 : 3200) {
  last?.remove(); const t = el('div.toast', { role: 'status' }, el('span', text), act && el('button', { onclick: () => { act.run(); t.remove(); } }, act.text)); t.addEventListener('click', () => t.remove()); document.body.append(t); last = t; setTimeout(() => t.remove(), ms); return t;
}
/** Takes the line away, unless it must stay (a new version). */
export const hush = () => { if (!last?.stay) last?.remove(); };
/** A switch with a label. */
export function toggle(label, on, set, more) { const b = el('input', { type: 'checkbox', checked: on, onchange: () => set(b.checked) }); return el('label.toggle', el('span.grow', label, more && el('small', more)), b, el('i')); }
const nf = new Intl.NumberFormat('en');
export const count = (n) => nf.format(n);
/** many(1, 'stop') is '1 stop', many(3, 'stop') is '3 stops'. */
export const many = (n, one, all = `${one}s`) => `${count(n)} ${n === 1 ? one : all}`;

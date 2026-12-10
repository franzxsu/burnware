/* Small DOM helpers: build elements, toasts, bottom sheets, action menus. (Copied from Shiori.) */
import { icon } from './icons.js';
export { icon };

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* h('div.card#x', { on: { click }, style: {...}, html, text, ...attrs }, ...children) */
export function h(spec, props, ...kids) {
  if (props && (props.nodeType || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null; }
  const m = /^([a-z0-9-]*)((?:[.#][\w-]+)*)$/i.exec(spec.trim().replace(/\s+/g, '.')) || [, 'div', ''];
  const el = document.createElement(m[1] || 'div');
  for (const p of (m[2] || '').match(/[.#][\w-]+/g) || []) p[0] === '.' ? el.classList.add(p.slice(1)) : (el.id = p.slice(1));
  if (props) for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'on') for (const e in v) el.addEventListener(e, v[e]);
    else if (k === 'style' && typeof v === 'object') { for (const sk in v) sk.startsWith('--') ? el.style.setProperty(sk, v[sk]) : (el.style[sk] = v[sk]); }
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'class') el.className += ' ' + v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) { for (const k of kids) { if (k == null || k === false) continue; if (Array.isArray(k)) add(el, k); else el.append(k.nodeType ? k : document.createTextNode(String(k))); } }
export const frag = (...kids) => { const f = document.createDocumentFragment(); add(f, kids); return f; };
export const btn = (cls, content, onClick, attrs = {}) => h('button.' + cls, { type: 'button', html: content, on: { click: onClick }, ...attrs });

export const haptic = (ms = 8) => { try { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* not supported */ } };
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function timeAgo(d) {
  const t = typeof d === 'number' ? d : Date.parse(d); if (!t) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  if (s < 86400 * 7) return Math.floor(s / 86400) + 'd ago'; if (s < 86400 * 60) return Math.floor(s / 86400 / 7) + 'w ago';
  if (s < 86400 * 365) return Math.floor(s / 86400 / 30) + 'mo ago'; return Math.floor(s / 86400 / 365) + 'y ago';
}
export const fmtNum = (n) => n == null ? '–' : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
export const fmtBytes = (b) => b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : b >= 1e3 ? Math.round(b / 1e3) + ' KB' : (b | 0) + ' B';
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* ---- toasts ---- */
let toastEl, toastT;
export function toast(msg, action) {
  if (!toastEl) { toastEl = h('div.toast', { role: 'status' }); document.body.append(toastEl); }
  toastEl.innerHTML = ''; toastEl.append(h('span', msg));
  if (action) toastEl.append(btn('toast-act', esc(action.label), () => { toastEl.classList.remove('show'); action.run(); }));
  toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), action ? 5000 : 2600);
}

/* ---- bottom sheets: drag the handle (or tap outside) to close ---- */
const openSheets = [];
export function sheet({ title, body, onClose, tall = false, cls = '' }) {
  const panel = h('div.sheet' + (tall ? '.tall' : '') + (cls ? '.' + cls : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Options' },
    h('div.grab', h('i')), title ? h('div.sheet-head', h('h3', title), btn('icon-btn', icon('x'), () => close(), { 'aria-label': 'Close' })) : null, h('div.sheet-body', body));
  const back = h('div.scrim', { on: { click: (e) => { if (e.target === back) close(); } } }, panel);
  document.body.append(back);
  requestAnimationFrame(() => back.classList.add('open'));
  let y0 = null, dy = 0;
  const grab = panel.querySelector('.grab');
  grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId); panel.style.transition = 'none'; });
  grab.addEventListener('pointermove', (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); panel.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (y0 == null) return; y0 = null; panel.style.transition = ''; panel.style.transform = ''; if (dy > 90) close(); };
  grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
  let closed = false;
  function close() { if (closed) return; closed = true; back.classList.remove('open'); setTimeout(() => back.remove(), 260); const i = openSheets.indexOf(api); if (i >= 0) openSheets.splice(i, 1); onClose && onClose(); }
  const api = { close, el: panel };
  openSheets.push(api);
  return api;
}
export const closeTopSheet = () => { const s = openSheets[openSheets.length - 1]; if (s) { s.close(); return true; } return false; };

/* an action menu: [{ label, icon, run, danger, hidden }] */
export function menu(title, items) {
  const s = sheet({ title, body: h('div.menu', items.filter(i => i && !i.hidden).map(i => h('button.menu-item' + (i.danger ? '.danger' : ''), { type: 'button', html: (i.icon ? icon(i.icon) : '') + `<span>${esc(i.label)}${i.hint ? `<small>${esc(i.hint)}</small>` : ''}</span>`, on: { click: () => { s.close(); haptic(); i.run(); } } }))) });
  return s;
}
export function ask(title, msg, ok = 'OK', danger = false) {
  return new Promise(res => {
    let done = false;
    const s = sheet({ title, onClose: () => { if (!done) res(false); }, body: h('div.ask', h('p', msg), h('div.row-btns', btn('btn ghost', 'Cancel', () => s.close()), btn('btn ' + (danger ? 'danger' : 'primary'), esc(ok), () => { done = true; s.close(); res(true); }))) });
  });
}
export function prompt(title, value = '', placeholder = '') {
  return new Promise(res => {
    let done = false; const inp = h('input.field', { value, placeholder, enterkeyhint: 'done' });
    const s = sheet({ title, onClose: () => { if (!done) res(null); }, body: h('form.ask', { on: { submit: (e) => { e.preventDefault(); done = true; s.close(); res(inp.value.trim()); } } }, inp, h('div.row-btns', btn('btn ghost', 'Cancel', () => s.close()), h('button.btn.primary', { type: 'submit', text: 'Save' }))) });
    setTimeout(() => inp.focus(), 250);
  });
}
/* a row of choices: segmented(['a','b'], current, onPick, labels) */
export function segmented(opts, cur, onPick) {
  const wrap = h('div.seg', { role: 'radiogroup' });
  for (const o of opts) {
    const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(o.value === cur), html: (o.icon ? icon(o.icon, 18) : '') + `<span>${esc(o.label)}</span>`, on: { click: () => { wrap.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); haptic(); onPick(o.value); } } });
    wrap.append(b);
  }
  return wrap;
}
export function toggle(label, on, onChange, hint) {
  const inp = h('input', { type: 'checkbox', checked: !!on, on: { change: () => { haptic(); onChange(inp.checked); } } });
  return h('label.row.switch', h('span.row-text', h('span', label), hint ? h('small', hint) : null), h('span.sw', inp, h('i')));
}
export function slider(label, min, max, step, val, onInput, fmt = (v) => v) {
  const out = h('b', fmt(val));
  const inp = h('input.range', { type: 'range', min, max, step, value: val, on: { input: () => { out.textContent = fmt(+inp.value); onInput(+inp.value); } } });
  return h('div.row.slide', h('span.row-text', h('span', label), out), inp);
}

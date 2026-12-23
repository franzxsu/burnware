// Small helpers: safe HTML, gentle updates, messages and dialogs.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(esc).join('') : v == null || v === false || v === true ? '' : String(v).replace(/[&<>"'`]/g, (c) => `&#${c.charCodeAt(0)};`));
/** Anything put in with ${} is escaped, so a strange file name can never turn into markup. */
export const html = (parts, ...v) => new Safe(parts.reduce((a, p, i) => a + p + (i < v.length ? esc(v[i]) : ''), ''));
export const $ = (q, root = document) => root.querySelector(q);

/** Changes only what is different, so pictures don't blink and a button stays the same button under your finger. */
export function put(el, content) { const t = document.createElement('template'); t.innerHTML = esc(content); match(el, t.content); return el; }
function match(old, now) {
  const a = [...old.childNodes], b = [...now.childNodes], keyed = new Map(a.filter((n) => n.dataset?.key).map((n) => [n.dataset.key, n]));
  b.forEach((n, i) => {
    let o = old.childNodes[i]; const same = n.dataset?.key && keyed.get(n.dataset.key);
    if (same && same !== o) { old.insertBefore(same, o ?? null); o = same; } // a row that moved stays the same row
    if (!o) { old.append(n); return; }
    if (o.nodeName !== n.nodeName || (o.dataset?.key ?? '') !== (n.dataset?.key ?? '')) { if (o.dataset?.key || n.dataset?.key) old.insertBefore(n, o); else o.replaceWith(n); return; }
    if (o.nodeType !== 1) { if (o.data !== n.data) o.data = n.data; return; }
    if (o.dataset.own !== undefined) return; // parts that take care of themselves, such as a box someone is typing in
    for (const { name } of [...o.attributes]) if (name !== 'style' && !n.hasAttribute(name)) o.removeAttribute(name);
    for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    match(o, n);
  });
  while (old.childNodes.length > b.length) old.lastChild.remove();
}

const svg = (d) => new Safe(`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
export const icon = {
  back: svg('<path d="M15 5 8 12l7 7"/>'), next: svg('<path d="m9 5 7 7-7 7"/>'), undo: svg('<path d="M9 14 4.500 9.500 9 5M5 9.500h9a5.500 5.500 0 0 1 0 11h-3"/>'), out: svg('<path d="M12 3.500V15M7.500 8 12 3.500 16.500 8M5 12.500V20h14v-7.500"/>'), gear: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'), close: svg('<path d="m6 6 12 12M18 6 6 18"/>'), turn: svg('<path d="M19.500 12a7.500 7.500 0 1 1-2.400-5.500M19.800 3v4.200h-4.200"/>'), copy: svg('<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 5.500v-1h-11v11h1"/>'), bin: svg('<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13"/>'), flip: svg('<path d="M12 4v16M8 8l-4 4 4 4M16 8l4 4-4 4"/>'), corner: svg('<path d="M6 5v13h13"/><circle cx="6" cy="18" r="2.400"/>'), ruler: svg('<path d="M3 15.500 15.500 3 21 8.500 8.500 21zM7 11.500l2 2M10.500 8l2 2M14 4.500l2 2"/>'), cube: svg('<path d="M12 3 4.500 7.200v9.600L12 21l7.500-4.200V7.200zM4.500 7.200 12 11.500l7.500-4.300M12 11.500V21"/>'), headset: svg('<path d="M4 7.500h16A1.500 1.500 0 0 1 21.500 9v5.500a3 3 0 0 1-3 3h-2c-2 0-2.300-2.500-4.500-2.500s-2.500 2.500-4.500 2.500h-2a3 3 0 0 1-3-3V9A1.500 1.500 0 0 1 4 7.500z"/><path d="M7 11h2.500M14.500 11H17"/>'), phone: svg('<rect x="7" y="3" width="10" height="18" rx="2.200"/><path d="M11 18h2"/>'),
};

let timer = 0; const toast = $('#toast');
/** A short message, sometimes with a button to take something back. */
export function say(text, { ms = 4500, label, run } = {}) {
  const t = toast, host = $('dialog[open]') ?? document.body; if (t.parentNode !== host) host.append(t); t.replaceChildren(text);
  if (run) { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', () => { t.hidden = true; run(); }); t.append(b); }
  t.hidden = false; clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, ms);
}
export async function copy(text, done = 'Copied, ready to paste.') { try { await navigator.clipboard.writeText(text); say(done); return true; } catch { say('Couldn’t copy. Hold the text to select it instead.'); return false; } }

const sheet = $('#sheet'); let after = null;
/** A tiny tap you can feel, where phones allow it. */
export function buzz() { try { if (navigator.vibrate) navigator.vibrate(12); else { const l = $('#buzz') ?? (() => { const e = document.createElement('label'); e.id = 'buzz'; e.hidden = true; e.innerHTML = '<input type="checkbox" switch tabindex="-1" aria-hidden="true">'; document.body.append(e); return e; })(); l.click(); } } catch { /* only a nicety */ } }
export function open(content, onclose) { after = onclose ?? null; if (toast.parentNode === sheet) { toast.hidden = true; document.body.append(toast); } sheet.replaceChildren(); put(sheet, content); if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; return sheet; }
export const close = () => sheet.open && sheet.close();
sheet.addEventListener('close', () => { if (sheet.open) return; if (toast.parentNode === sheet) document.body.append(toast); sheet.replaceChildren(); const f = after; after = null; f?.(); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });

const acts = new Map(); export const act = (name, f) => acts.set(name, f);
document.addEventListener('click', (e) => { const el = e.target.closest('[data-do]'); if (el && !el.disabled) acts.get(el.dataset.do)?.(el, e); });

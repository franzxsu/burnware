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
  more: svg('<circle cx="5" cy="12" r="1.800"/><circle cx="12" cy="12" r="1.800"/><circle cx="19" cy="12" r="1.800"/>'), next: svg('<path d="m9 5 7 7-7 7"/>'), back: svg('<path d="M15 5 8 12l7 7"/>'), done: svg('<path d="m5 13 4.500 4.500L19 7"/>'), play: svg('<path d="M8 5v14l11-7z"/>'), out: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/>'),
};

let timer = 0;
/** A short message, sometimes with a button to take something back. */
export function say(text, { ms = 4500, label, run } = {}) {
  const t = $('#toast'), host = $('dialog[open]') ?? document.body; if (t.parentNode !== host) host.append(t); t.replaceChildren(text);
  if (run) { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', () => { t.hidden = true; run(); }); t.append(b); }
  t.hidden = false; clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, ms);
}
export async function copy(text, done = 'Copied, ready to paste.') { try { await navigator.clipboard.writeText(text); say(done); return true; } catch { say('Couldn’t copy. Hold the text to select it instead.'); return false; } }

const sheet = $('#sheet'); let after = null;
export function open(content, onclose) { after = onclose ?? null; sheet.replaceChildren(); put(sheet, content); if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; return sheet; }
export const close = () => sheet.open && sheet.close();
sheet.addEventListener('close', () => { if ($('#toast').parentNode === sheet) document.body.append($('#toast')); sheet.replaceChildren(); const f = after; after = null; f?.(); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });

const acts = new Map(); export const act = (name, f) => acts.set(name, f);
document.addEventListener('click', (e) => { const el = e.target.closest('[data-do]'); if (el && !el.disabled) acts.get(el.dataset.do)?.(el, e); });

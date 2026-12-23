// Getting a plan out: as a picture, as a PDF that prints to scale, or as a link that holds the whole plan.
import { FONT, LIGHT, paint, picture, size, surface, units } from './draw.js';
import { E } from './plan.js';
import { bounds, total } from './shape.js';
import { act, close, copy, html, icon, open, say } from './ui.js';

const cm = (v) => Math.round(v * 1000), title = () => E.plan.name || 'Floor plan', file = (ext) => `${title().replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim().slice(0, 60) || 'Floor plan'}.${ext}`;

// ---------- the link ----------
const KIND = ['door', 'window', 'gap'];
/** Everything needed to draw the plan again, as small as possible. Lengths in whole millimetres. */
export const pack = (p) => [1, p.name, p.rooms.map((r) => [r.name, r.pts.flatMap((q) => q.map(cm)), cm(r.x), cm(r.y), cm(r.turn), r.roof == null ? 0 : cm(r.roof), r.holes.map((h) => [KIND.indexOf(h.kind), h.wall, cm(h.at), cm(h.w), cm(h.h), cm(h.sill ?? 0), (h.flip ? 1 : 0) + (h.away ? 2 : 0) + (h.style === 'slide' ? 4 : 0)])]), p.things.map((t) => [t.kind, cm(t.x), cm(t.y), cm(t.turn), cm(t.w), cm(t.d), cm(t.h), (t.flip ? 1 : 0) + (t.real ? 2 : 0), ...(t.name ? [t.name] : [])])];
export function unpack(a) {
  if (!Array.isArray(a) || a[0] !== 1) return null; const m = (v) => v / 1000;
  return { name: a[1], rooms: a[2].map(([name, q, x, y, turn, roof, holes]) => ({ name, pts: Array.from({ length: q.length / 2 }, (_, i) => [m(q[2 * i]), m(q[2 * i + 1])]), x: m(x), y: m(y), turn: near(m(turn)), roof: roof ? m(roof) : null, holes: holes.map(([k, wall, at, w, h, sill, f]) => ({ kind: KIND[k], wall, at: m(at), w: m(w), h: m(h), sill: m(sill), flip: !!(f & 1), away: !!(f & 2), style: f & 4 ? 'slide' : undefined })) })), things: a[3].map(([kind, x, y, turn, w, d, h, flip, name]) => ({ kind, x: m(x), y: m(y), turn: near(m(turn)), w: m(w), d: m(d), h: m(h), flip: !!(flip & 1), real: !!(flip & 2), name })) };
}
const near = (a) => { const q = Math.round(a / (Math.PI / 2)) * Math.PI / 2; return Math.abs(a - q) < 0.002 ? q : a; };
const b64 = (u) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, un64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const through = async (u, s) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(s)).arrayBuffer());
/** The whole plan as a short row of letters, and back. */
export async function squeeze(p) { const u = new TextEncoder().encode(JSON.stringify(pack(p))); try { return `z${b64(await through(u, new CompressionStream('deflate-raw')))}`; } catch { return `j${b64(u)}`; } }
export async function unsqueeze(s) { try { const u = un64(s.slice(1)), d = s[0] === 'z' ? await through(u, new DecompressionStream('deflate-raw')) : u; return unpack(JSON.parse(new TextDecoder().decode(d))); } catch { return null; } }
export const toLink = async (p) => `${location.origin}${location.pathname}#p=${await squeeze(p)}`;
export const fromLink = (s) => { try { return unsqueeze(decodeURIComponent(s)); } catch { return null; } };

// ---------- pictures ----------
const blobOf = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));
/** A picture with the name and the size on it, about as sharp as a phone screen. */
function image() {
  const b = bounds(E.plan), w = b[2] - b[0], h = b[3] - b[1], s = Math.min(130, 1150 / Math.max(w, h * 0.8)), pad = 62, W = Math.max(420, w * s + 2 * pad), H = h * s + 2 * pad + 74, c = picture(E.plan, W, H, 2, { dims: true, names: true, view: { s, x: W / 2 - (b[0] + b[2]) / 2 * s, y: 74 + (H - 74) / 2 + (b[1] + b[3]) / 2 * s, w: W, h: H } }), x = c.getContext('2d');
  x.textAlign = 'left'; x.fillStyle = LIGHT.ink; x.font = `800 26px ${FONT}`; x.fillText(title(), 26, 44, W - 52); x.font = `400 16px ${FONT}`; x.fillStyle = LIGHT.soft; x.fillText(surface(total(E.plan)), 26, 68); return c;
}
const SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 1000], DPI = 220;
/** One A4 page at the biggest round scale that fits, so a ruler works on the print. */
function page() {
  const b = bounds(E.plan), w = b[2] - b[0], h = b[3] - b[1], side = 26, top = 30, foot = 24; let best = null;
  for (const [W, H] of [[210, 297], [297, 210]]) { const n = SCALES.find((k) => w * 1000 / k <= W - 2 * side && h * 1000 / k <= H - top - foot - 14) ?? 1000; if (!best || n < best.n) best = { W, H, n }; }
  const { W, H, n } = best, px = DPI / 25.4, k = DPI / 96, s = 1000 / n * px, cw = W * px, ch = H * px, c = document.createElement('canvas'); c.width = Math.round(cw); c.height = Math.round(ch); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  paint(x, E.plan, { s, x: cw / 2 - (b[0] + b[2]) / 2 * s, y: (top * px + (ch - foot * px)) / 2 + (b[1] + b[3]) / 2 * s, w: cw, h: ch }, { colors: LIGHT, grid: false, checks: false, k: k * 0.82 });
  x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = LIGHT.ink; x.font = `800 ${23 * k}px ${FONT}`; x.fillText(title(), 14 * px, 18 * px, cw - 28 * px); x.fillStyle = LIGHT.soft; x.font = `400 ${13 * k}px ${FONT}`; x.fillText(`${surface(total(E.plan))}, scale 1:${n}. Print at 100% on A4 and a ruler fits.`, 14 * px, 24 * px);
  // a small ruler
  const len = units.feet ? 0.3048 * (n <= 50 ? 3 : 10) : n <= 25 ? 1 : n <= 100 ? 2 : 5, X = 14 * px, Y = ch - 12 * px; x.fillStyle = LIGHT.ink; for (let i = 0; i < 4; i++) if (i % 2 === 0) x.fillRect(X + i * len * s / 4, Y, len * s / 4, 1.6 * px); x.strokeStyle = LIGHT.ink; x.lineWidth = 0.25 * px; x.strokeRect(X, Y, len * s, 1.6 * px); x.font = `600 ${12 * k}px ${FONT}`; x.fillText(size(len), X, Y - 1.6 * px); return { c, W, H, n };
}
/** The smallest PDF there is: one page with one picture on it. */
async function pdf() {
  const { c, W, H, n } = page(), jpg = new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.93)).arrayBuffer()), pt = (mm) => (mm / 25.4 * 72).toFixed(2), enc = new TextEncoder(), parts = [], at = []; let pos = 0; const add = (d) => { const u = typeof d === 'string' ? enc.encode(d) : d; parts.push(u); pos += u.length; }, obj = (i, d) => { at[i] = pos; add(`${i} 0 obj\n${d}\nendobj\n`); };
  add('%PDF-1.4\n'); obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>'); obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(W)} ${pt(H)}] /Resources << /XObject << /I 4 0 R >> >> /Contents 5 0 R >>`);
  at[4] = pos; add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); add(jpg); add('\nendstream\nendobj\n'); const draw = `q ${pt(W)} 0 0 ${pt(H)} 0 0 cm /I Do Q`; obj(5, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  const x = pos; add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((i) => `${String(at[i]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`); return { blob: new Blob(parts, { type: 'application/pdf' }), n };
}
/** Hands a file to the phone's share sheet, or saves it where there is none. */
async function give(f) {
  if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20e3); say(`Saved as ${f.name}.`);
}
let ready = null;
export async function shareSheet() {
  if (!E.plan.rooms.length) { say('There’s nothing to share yet.'); return; } await document.fonts.load(`800 16px ${FONT}`).catch(() => {}); await document.fonts.load(`400 16px ${FONT}`).catch(() => {});
  open(html`<div class="sh"><div class="sheethead"><h2>Share this plan</h2><button data-do="shut" class="ib" aria-label="Close">${icon.close}</button></div><div class="big"><button data-do="aspng"><span>Picture</span></button><button data-do="aspdf"><span>PDF to print, to scale</span></button><button data-do="aslink"><span>Link to open or edit it on any device</span></button><button data-do="givecode"><span>Code to type on another device</span></button></div><p class="hint">The link holds the whole plan itself and isn’t stored anywhere. A code works for 15 minutes. Changes made later don’t travel with either.</p></div>`);
  // made ahead of time, because a phone only lets a tap share something that is ready
  ready = { png: blobOf(image(), 'image/png').then((b) => new File([b], file('png'), { type: 'image/png' })), pdf: pdf().then(({ blob }) => new File([blob], file('pdf'), { type: 'application/pdf' })), link: toLink(E.plan) }; const mine = ready; for (const k of Object.keys(mine)) mine[k].then((v) => { mine[`${k}Now`] = v; }, () => {});
}
act('aspng', async () => { const f = ready.pngNow ?? await ready.png; close(); give(f); }); act('aspdf', async () => { const f = ready.pdfNow ?? await ready.pdf; close(); give(f); });
act('aslink', async () => { const url = ready.linkNow ?? await ready.link; close(); if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: title(), url }); return; } catch (e) { if (e.name === 'AbortError') return; } } copy(url, 'Link copied, ready to paste.'); });
act('copylink', async () => { const url = await toLink(E.plan); close(); copy(url, 'Link copied, ready to paste.'); });

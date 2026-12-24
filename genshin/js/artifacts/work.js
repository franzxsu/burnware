// Reads artifacts beside the page: single pictures, or a shared window frame by frame. The reading itself is in read.js and ocr.js.
const say = (o, move) => postMessage(o, move ?? []); let sets, characters, kit = null, live = 0;
const ready = () => (kit ??= (async () => {
  const [r, o] = await Promise.all([import('./read.js'), import('./ocr.js')]), ocr = await o.start((part) => say({ do: 'loading', part })); say({ do: 'ready' }); return { r, ocr, limit: r.CHECK ?? .8 };
})().catch((e) => { kit = null; throw e; }));

const paper = () => { const c = new OffscreenCanvas(16, 16); return { c, pen: c.getContext('2d', { willReadFrequently: true }) }; };
function pixels(p, pic, w, h) { if (p.c.width !== w || p.c.height !== h) { p.c.width = w; p.c.height = h; } p.pen.drawImage(pic, 0, 0, w, h); return p.pen.getImageData(0, 0, w, h).data; }
/** The places he should look at again. */
const doubts = ({ parts = {} }, limit) => [...['set', 'slot', 'stars', 'level', 'main'].filter((k) => parts[k] && parts[k].sure < limit), ...(parts.subs ?? []).map((s, i) => (s && s.sure < limit ? `sub${i}` : null)).filter(Boolean)];
/** The card alone, small, to compare with while correcting. */
async function snip(p, box) {
  if (!box) return null; const x = Math.max(0, box.x0), y = Math.max(0, box.y0), w = Math.min(p.c.width, box.x1) - x, h = Math.min(p.c.height, box.y1) - y; if (w < 40 || h < 40) return null;
  const k = Math.min(1, 480 / w), c = new OffscreenCanvas(Math.round(w * k), Math.round(h * k)); c.getContext('2d').drawImage(p.c, x, y, w, h, 0, 0, c.width, c.height); return c.convertToBlob({ type: 'image/jpeg', quality: .82 });
}
async function take(k, p, d, w, h, box) {
  const got = await k.r.read(d, w, h, k.ocr, sets, characters); if (!got?.artifact) return null;
  const check = doubts(got, k.limit), all = Object.values(got.parts ?? {}).flat().map((x) => x?.box).filter(Boolean);
  if (all.length > 3) box = { x0: Math.min(...all.map((b) => b.x0)) - 16, y0: Math.min(...all.map((b) => b.y0)) - 12, x1: Math.max(...all.map((b) => b.x1)) + 16, y1: Math.max(...all.map((b) => b.y1)) + 12 }; // only the lines with numbers: easier to compare
  else box ??= k.r.find(d, w, h)?.box ?? null;
  return { artifact: got.artifact, check, card: check.length ? await snip(p, box) : null };
}

/** The same picture with black and white where they belong, and the middle brighter or darker. For pictures of HDR screens, which come out pale or dark. */
const MIDDLE = [1, .67, 1.4];
function levels(d, g) {
  const low = new Uint32Array(256), high = new Uint32Array(256); let all = 0; for (let i = 0; i < d.length; i += 52) { high[Math.max(d[i], d[i + 1], d[i + 2])]++; low[Math.min(d[i], d[i + 1], d[i + 2])]++; all++; }
  let a = 0, b = 255; for (let n = low[0]; a < 90 && n < all * .003;) n += low[++a]; for (let n = high[255]; b > 110 && n < all * .003;) n += high[--b];
  const to = Uint8ClampedArray.from({ length: 256 }, (_, v) => 250 * Math.min(1, Math.max(0, (v - a) / (b - a))) ** g), out = new Uint8ClampedArray(d.length); for (let i = 0; i < d.length; i += 4) { out[i] = to[d[i]]; out[i + 1] = to[d[i + 1]]; out[i + 2] = to[d[i + 2]]; out[i + 3] = 255; } return out;
}

const COLS = 170, ROWS = 240;
/** Brightness of the card in a fixed grid. The picture of the artifact glitters, so its corner is left out. */
function look(d, w, b) {
  const out = new Uint8Array(COLS * ROWS), sx = (b.x1 - b.x0) / COLS, sy = (b.y1 - b.y0) / ROWS;
  for (let y = 0, n = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++, n++) { if (y < ROWS * .4 && x > COLS * .55) continue; const i = ((Math.round(b.y0 + y * sy) * w) + Math.round(b.x0 + x * sx)) * 4; out[n] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; }
  return out;
}
const apart = (a, b) => { if (!a || !b) return 1; let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 40) n++; return n / a.length; };

/** Looks at one frame after the other and reads a card once it is new and stands still. */
function watcher() {
  const p = paper(); let was = null, done = null, box = null, last = null, seen = null, fix = 0, none = 0;
  return async (pic, w, h) => {
    const k = await ready(); let d = pixels(p, pic, w, h); if (fix) d = levels(d, fix); let f = k.r.find(d, w, h)?.box ?? null; pic.close();
    if (f) none = 0; else if (!fix && ++none % 6 === 0) { const g = MIDDLE[(none / 6) % 3], other = levels(d, g); f = k.r.find(other, w, h)?.box ?? null; if (f) { fix = g; d = other; } }
    if (!f) { was = box = null; if (seen !== false) say({ do: 'card', on: seen = false }); return; }
    if (!box || ['x0', 'y0', 'x1', 'y1'].some((q) => Math.abs(box[q] - f[q]) > 3)) box = f; // a pixel more or less is no new place
    const now = look(d, w, box), still = apart(now, was) < .001; was = now; if (!still || apart(now, done) < .0003) return;
    if (seen !== true) say({ do: 'card', on: seen = true }); const got = await take(k, p, d, w, h, box); done = now; if (!got || (last && k.r.same(last, got.artifact))) return; last = got.artifact; say({ do: 'read', live: true, got });
  };
}
async function stream(readable, every) {
  const me = ++live, step = watcher(), rd = readable.getReader(); let last = 0;
  try { await ready(); } catch (e) { say({ do: 'broken', why: String(e?.message ?? e) }); }
  for (;;) {
    const { done, value: v } = await rd.read(); if (done || me !== live) { v?.close(); rd.cancel().catch(() => {}); break; }
    if (performance.now() - last < every) { v.close(); continue; } last = performance.now();
    try { await step(v, v.displayWidth, v.displayHeight); } catch (e) { try { v.close(); } catch { /* closed already */ } say({ do: 'trouble', why: String(e?.message ?? e) }); await new Promise((ok) => setTimeout(ok, 1500)); }
  }
  if (me === live) say({ do: 'ended' });
}

let frames = null, sheets = null, queue = Promise.resolve();
onmessage = ({ data: d }) => {
  if (d.do === 'start') { ({ sets, characters } = d); ready().catch((e) => say({ do: 'broken', why: String(e?.message ?? e) })); }
  else if (d.do === 'stream') stream(d.readable, d.every);
  else if (d.do === 'frame') { frames ??= watcher(); queue = queue.then(() => frames(d.pic, d.pic.width, d.pic.height)).catch((e) => say({ do: 'trouble', why: String(e?.message ?? e) })).then(() => say({ do: 'next' })); }
  else if (d.do === 'stop') { live++; frames = null; }
  else if (d.do === 'picture') queue = queue.then(async () => {
    sheets ??= paper(); let got = null, why = ''; const w = d.pic.width, h = d.pic.height;
    try { const k = await ready(), px = pixels(sheets, d.pic, w, h); got = await take(k, sheets, px, w, h, null); if (!got) for (const g of MIDDLE) { const other = levels(px, g); if (k.r.find(other, w, h) && (got = await take(k, sheets, other, w, h, null))) break; } } catch (e) { why = String(e?.message ?? e); } d.pic.close(); say({ do: 'read', id: d.id, got, why });
  });
};

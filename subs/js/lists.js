// Reads a list of channels from whatever somebody has: Google's export (as a zip or a csv), an OPML file, or plain links.
const ID = /UC[\w-]{22}(?![\w-])/;

/** Every channel in a text, with its name if the text says it. */
export function channelsIn(text) {
  const out = new Map();
  for (const line of text.replace(/></g, '>\n<').split(/\r?\n/)) {
    const m = ID.exec(line); if (!m || out.has(m[0])) continue;
    const opml = /<outline\b/i.test(line) && (/\b(?:title|text)="([^"]*)"/i.exec(line)?.[1] ?? ''), cells = opml === false && line.startsWith(m[0]) ? row(line) : [];
    const name = opml ? opml.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : cells.at(-1) ?? '';
    out.set(m[0], { id: m[0], name: ID.test(name) || /^https?:/.test(name) ? '' : name.trim() });
  }
  return [...out.values()];
}
/** One line of a csv, where a name with a comma is in quotes. */
function row(line) { const out = []; let s = '', q = false; for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === '"' && line[i + 1] === '"') { s += c; i++; } else if (c === '"') q = false; else s += c; } else if (c === '"') q = true; else if (c === ',') { out.push(s); s = ''; } else s += c; } out.push(s); return out; }

/** The small text files in a zip. It reads the list at the end of the zip, then only the files it needs. */
export async function unzip(blob, want = /\.(csv|opml|xml|txt|json)$/i) {
  const end = new DataView(await blob.slice(Math.max(0, blob.size - 66000)).arrayBuffer()); let e = -1;
  for (let i = end.byteLength - 22; i >= 0; i--) if (end.getUint32(i, true) === 0x06054b50) { e = i; break; } if (e < 0) throw new Error('zip');
  const at = end.getUint32(e + 16, true), size = end.getUint32(e + 12, true), dir = new DataView(await blob.slice(at, at + size).arrayBuffer()), out = [];
  for (let i = 0; i + 46 <= dir.byteLength && dir.getUint32(i, true) === 0x02014b50;) {
    const how = dir.getUint16(i + 10, true), packed = dir.getUint32(i + 20, true), full = dir.getUint32(i + 24, true), n = dir.getUint16(i + 28, true), x = dir.getUint16(i + 30, true), c = dir.getUint16(i + 32, true), from = dir.getUint32(i + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, i + 46, n)); i += 46 + n + x + c;
    if (!want.test(name) || full > 20e6 || (how !== 0 && how !== 8)) continue;
    const h = new DataView(await blob.slice(from, from + 30).arrayBuffer()), start = from + 30 + h.getUint16(26, true) + h.getUint16(28, true), data = blob.slice(start, start + packed);
    out.push({ name, text: await new Response(how ? data.stream().pipeThrough(new DecompressionStream('deflate-raw')) : data).text() });
  }
  return out;
}
export async function readFile(file) {
  const zip = new Uint8Array(await file.slice(0, 4).arrayBuffer()), texts = zip[0] === 0x50 && zip[1] === 0x4b ? (await unzip(file)).map((f) => f.text) : [await file.text()];
  return [...new Map(texts.flatMap(channelsIn).map((c) => [c.id, c])).values()];
}
/** The list as part of a web address, to carry it to another device or to the home screen. */
export const pack = (l) => l.map((c) => c.id.slice(2)).join('');
export const unpack = (s) => (/^(?:[\w-]{22})+$/.test(s ?? '') ? [...new Set(s.match(/.{22}/g))].map((x) => ({ id: `UC${x}`, name: '' })) : []);

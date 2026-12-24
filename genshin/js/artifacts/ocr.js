// Loads Tesseract into a worker of its own the first time something is to be read. Works in a page and inside another worker.
const WORKER = new URL('../../lib/tesseract/worker.js', import.meta.url);

/**
 * Starts the reader: about 3.4 MB, 1.2 MB packed, from this site only. progress(0..1) while it loads.
 * Gives ocr(strips) -> Promise: strips = [{ data: gray bytes, w, h }], the answer has the network's steps for every strip,
 * each step a list of [symbol, share] with '' for "no symbol". ocr.stop() frees the memory.
 */
export async function start(progress) {
  const worker = new Worker(WORKER), open = new Map(); let n = 0;
  const fail = (e) => { for (const { no } of open.values()) no(e); open.clear(); };
  worker.onerror = (e) => { e.preventDefault?.(); fail(new Error(e.message || 'The text reader did not start')); };
  worker.onmessage = ({ data: { id, part, out, wrong } }) => {
    if (part != null) { progress?.(part); return; }
    const o = open.get(id); open.delete(id); if (wrong) o?.no(new Error(wrong)); else o?.ok(out);
  };
  const ask = (what) => new Promise((ok, no) => { open.set(++n, { ok, no }); worker.postMessage({ id: n, ...what }); });
  try { await ask({ start: true }); } catch (e) { worker.terminate(); throw e; }
  const ocr = (strips) => ask({ strips });
  ocr.stop = () => { worker.terminate(); fail(new Error('stopped')); };
  return ocr;
}

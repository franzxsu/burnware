// Runs Tesseract (LSTM only) and answers with what its network saw at every step, not just with its best guess.
// Own code; the engine beside it is tesseract.js-core, see LICENSE and README.md.
/* global importScripts, TesseractCore */
const FILES = [['tesseract-core-simd-lstm.wasm', 2857601], ['eng.traineddata', 409234]], ALL = FILES.reduce((n, f) => n + f[1], 0);
let mod, api;

/** Fetches both big files and tells how far it is. */
async function load(say) {
  let had = 0;
  return Promise.all(FILES.map(async ([name]) => {
    const r = await fetch(name); if (!r.ok) throw new Error(`${name} could not be loaded (${r.status})`);
    const parts = [], rd = r.body.getReader(); let size = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); size += value.length; had += value.length; say(Math.min(1, had / ALL)); }
    const all = new Uint8Array(size); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all;
  }));
}

async function start(say) {
  importScripts('tesseract-core-simd-lstm.js');
  const [wasmBinary, words] = await load(say);
  mod = await TesseractCore({ wasmBinary, print() {}, printErr() {} });
  mod.FS.writeFile('/eng.traineddata', words);
  api = new mod.TessBaseAPI();
  if (api.Init('/', 'eng', mod.OEM_LSTM_ONLY) !== 0) throw new Error('The text reader did not start');
  // one raw line per picture, dark on light, and the network's own numbers in the answer
  for (const [k, v] of [['tessedit_pageseg_mode', '13'], ['lstm_choice_mode', '1'], ['tessedit_do_invert', '0'], ['user_defined_dpi', '100']]) api.SetVariable(k, v);
}

/** One gray strip in, the steps out. */
function line({ data, w, h }) {
  const head = new TextEncoder().encode(`P5\n${w} ${h}\n255\n`), file = new Uint8Array(head.length + data.length); file.set(head); file.set(data, head.length);
  mod.FS.writeFile('/input', file); api.SetImageFile(1, 0); api.Recognize(null);
  // hOCR is the only form of answer that carries the steps: a "timestep" per column, in it a "choice" per symbol above 1 %
  const steps = [], find = /id='(timestep|choice_)[^']*'(?: title='x_confs (\d+)')?>([^<]*)/g, html = api.GetHOCRText(0);
  for (let m; (m = find.exec(html));) if (m[1] === 'timestep') steps.push([]); else steps.at(-1)?.push([m[3].replace(/&(amp|lt|gt|quot|#39);/g, (_, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[c]), m[2] / 100]);
  return steps;
}

onmessage = async ({ data: { id, start: first, strips } }) => {
  try { postMessage({ id, out: first ? await start((part) => postMessage({ part })) : strips.map(line) }); } catch (e) { postMessage({ id, wrong: String(e?.message ?? e) }); }
};

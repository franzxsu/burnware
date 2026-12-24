# Reading text

| File | What | From | Licence |
|---|---|---|---|
| `tesseract-core-simd-lstm.js`, `.wasm` | Tesseract 5.1 compiled to WebAssembly, unchanged | npm `tesseract.js-core` 7.0.0, [naptha/tesseract.js-core](https://github.com/naptha/tesseract.js-core) | Apache-2.0, `LICENSE` |
| `eng.traineddata` | the network of the English "fast" data; the word lists are taken out (4.1 MB became 0.4 MB), the network itself is unchanged | [tesseract-ocr/tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) | Apache-2.0, `LICENSE` |
| `worker.js` | own code, starts the engine and hands out what the network saw | | |

3.3 MB in all, about 1.2 MB packed. Loaded only when the first artifact is read (`js/artifacts/ocr.js`).

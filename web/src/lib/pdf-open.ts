// Opens a PDF with the fonts and the tables that come with the app.
// The legacy build also runs in browsers that are a few versions old
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

/** `data` goes to the worker: it cannot be read here afterwards */
export const openPdf = (data: ArrayBuffer) => getDocument({
  data,
  standardFontDataUrl: '/pdfjs/standard_fonts/',
  cMapUrl: '/pdfjs/cmaps/',
  wasmUrl: '/pdfjs/wasm/',
});

// Reads a PDF joined to a message: its first pages as pictures, and its text. Loaded only when a PDF is added.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { FILE_LIMITS, FileError } from './file-limits';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Longest side of a page, in pixels: small print stays readable */
const SIDE = 1600;

export async function readPdf(data: Uint8Array): Promise<{ text: string; pictures: string[]; pages: number }> {
  const task = getDocument({ data, standardFontDataUrl: '/pdfjs/standard_fonts/', cMapUrl: '/pdfjs/cmaps/', wasmUrl: '/pdfjs/wasm/' });
  try {
    const doc = await task.promise;
    const pictures: string[] = [];
    let text = '';
    for (let n = 1; n <= Math.min(doc.numPages, FILE_LIMITS.textPages); n++) {
      const page = await doc.getPage(n);
      if (text.length <= FILE_LIMITS.text) {
        const { items } = await page.getTextContent();
        const words = items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '')).join('').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
        if (words) text += `${text ? '\n\n' : ''}[Page ${n}]\n${words.replaceAll('\0', '')}`;
      } else if (n > FILE_LIMITS.pages) break;
      if (n <= FILE_LIMITS.pages) {
        const real = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: SIDE / Math.max(real.width, real.height) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport, background: '#fff' }).promise;
        pictures.push(canvas.toDataURL('image/jpeg', 0.85));
      }
      page.cleanup();
    }
    return { text, pictures, pages: doc.numPages };
  } catch (e) {
    throw new FileError((e as Error)?.name === 'PasswordException' ? 'locked' : 'pdf');
  } finally {
    void task.destroy();
  }
}

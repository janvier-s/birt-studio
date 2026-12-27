// The table of contents inside a PDF, and the place each entry points at.
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';

export interface OutlineEntry {
  title: string;
  dest: unknown;
  items: OutlineEntry[];
}

/** pdf.js gives more than the panel needs, and null for a PDF without a table of contents */
export function outlineEntries(raw: readonly { title?: string; dest?: unknown; items?: any[] }[] | null | undefined): OutlineEntry[] {
  return (raw ?? []).map(({ title, dest, items }) => ({ title: (title ?? '').replace(/\s+/g, ' ').trim(), dest, items: outlineEntries(items) }));
}

export const countEntries = (list: readonly OutlineEntry[]): number => list.reduce((n, entry) => n + 1 + countEntries(entry.items), 0);

export interface PdfPlace {
  page: number;
  /** Distance from the top of the page in points, when the destination gives one */
  top?: number;
}

/** null: the destination leads nowhere */
export async function placeOfDest(doc: PDFDocumentProxy, dest: unknown): Promise<PdfPlace | null> {
  const target = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
  if (!Array.isArray(target) || target[0] == null) return null;
  const page = (typeof target[0] === 'number' ? target[0] : await doc.getPageIndex(target[0])) + 1;
  const kind = target[1]?.name;
  const y = kind === 'XYZ' ? target[3] : kind === 'FitH' || kind === 'FitBH' ? target[2] : null;
  if (typeof y !== 'number') return { page };
  const [, top] = (await doc.getPage(page)).getViewport({ scale: 1 }).convertToViewportPoint(0, y);
  return { page, top: Math.max(0, top) };
}

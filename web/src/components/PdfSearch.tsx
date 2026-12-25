import { useEffect, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import { findInPage } from '../lib/pdf-search';
import type { Messages } from '../i18n';
import { FindBar } from './ui/find-bar';

export interface Mark {
  page: number;
  /** x, y, width, height in PDF points from the top left */
  boxes: [number, number, number, number][];
}

async function search(doc: PDFDocumentProxy, query: string, cancelled: () => boolean): Promise<Mark[]> {
  const marks: Mark[] = [];
  for (let number = 1; number <= doc.numPages && !cancelled(); number++) {
    const page = await doc.getPage(number);
    const items = (await page.getTextContent()).items.filter((item) => 'str' in item);
    const viewport = page.getViewport({ scale: 1 });
    for (const spans of findInPage(items, query)) {
      const boxes = spans.map(({ item, from, to }): Mark['boxes'][number] => {
        const { str, width, height, transform } = items[item];
        const [x, y] = viewport.convertToViewportPoint(transform[4], transform[5]);
        // Letters are taken as equally wide: close enough for a highlight
        return [x + (width * from) / str.length, y - height, (width * (to - from)) / str.length, height * 1.2];
      });
      if (boxes.length) marks.push({ page: number, boxes });
    }
  }
  return marks;
}

export function PdfSearch({ doc, t, onFound, onClose }: {
  doc: PDFDocumentProxy;
  t: Messages;
  onFound: (marks: Mark[], current: Mark | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [marks, setMarks] = useState<Mark[]>([]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      search(doc, query, () => cancelled).then(
        (next) => {
          if (cancelled) return;
          setMarks(next);
          setIndex(0);
        },
        () => {},
      );
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [doc, query]);

  useEffect(() => onFound(marks, marks[index] ?? null), [marks, index]);
  useEffect(() => () => onFound([], null), []);

  const step = (direction: 1 | -1) => marks.length && setIndex((i) => (i + direction + marks.length) % marks.length);

  return (
    <FindBar
      t={t}
      label={t.pdfSearch}
      value={query}
      onValueChange={setQuery}
      status={query.trim() ? `${marks.length ? index + 1 : 0}/${marks.length}` : ''}
      stepDisabled={!marks.length}
      onStep={(forward) => step(forward ? 1 : -1)}
      onClose={onClose}
    />
  );
}

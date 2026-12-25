import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import { findInPage } from '../lib/pdf-search';
import type { Messages } from '../i18n';
import { IconButton } from './ui/icon-button';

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
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), []);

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
    <div role="search" className="absolute right-1 top-2 z-20 flex max-w-[calc(100%-0.5rem)] flex-wrap items-center justify-end gap-1 rounded-card border border-border bg-raised p-1 shadow-float">
      <input
        ref={input}
        aria-label={t.pdfSearch}
        placeholder={t.pdfSearch}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') step(e.shiftKey ? -1 : 1);
          if (e.key === 'Escape') onClose();
        }}
        className="h-6 w-36 min-w-0 rounded-control border border-border bg-field px-1.5 text-dense text-foreground focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-ring"
      />
      <span role="status" className="min-w-10 text-center font-mono text-detail text-muted-foreground">
        {query.trim() ? `${marks.length ? index + 1 : 0}/${marks.length}` : ''}
      </span>
      <IconButton label={t.findPrevious} disabled={!marks.length} onClick={() => step(-1)}><ChevronUp aria-hidden /></IconButton>
      <IconButton label={t.findNext} disabled={!marks.length} onClick={() => step(1)}><ChevronDown aria-hidden /></IconButton>
      <IconButton label={t.findClose} onClick={onClose}><X aria-hidden /></IconButton>
    </div>
  );
}

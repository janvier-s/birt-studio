import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import type { Messages } from '../i18n';
import { cn, FOCUS_RING } from '../lib/cn';

const WIDTH = 72;

interface Props {
  doc: PDFDocumentProxy;
  /** Size of the first page, used until a page is drawn */
  size: { width: number; height: number };
  current: number;
  dark?: boolean;
  onGo: (page: number) => void;
  t: Messages;
}

export function PdfThumbnails({ doc, size, current, dark, onGo, t }: Props) {
  const strip = useRef<HTMLElement>(null);
  const [root, setRoot] = useState<HTMLElement | null>(null);

  useEffect(() => setRoot(strip.current), []);

  // The current page stays in view. Only the strip scrolls, never what is around it.
  useEffect(() => {
    const el = strip.current;
    const item = el?.querySelector<HTMLElement>(`[data-thumb="${current}"]`);
    if (!el || !item) return;
    const view = el.getBoundingClientRect();
    const box = item.getBoundingClientRect();
    if (box.top < view.top) el.scrollTop -= view.top - box.top + 8;
    else if (box.bottom > view.bottom) el.scrollTop += box.bottom - view.bottom + 8;
  }, [current, root]);

  return (
    <nav ref={strip} aria-label={t.pdfThumbnails} data-testid="pdf-thumbnails" className="flex w-24 shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-border bg-background py-2">
      {root &&
        Array.from({ length: doc.numPages }, (_, i) => (
          <Thumbnail key={i} doc={doc} number={i + 1} size={size} root={root} current={current === i + 1} dark={dark} onGo={onGo} label={`${t.previewPage} ${i + 1}`} />
        ))}
    </nav>
  );
}

interface ThumbProps {
  doc: PDFDocumentProxy;
  number: number;
  size: { width: number; height: number };
  root: HTMLElement;
  current: boolean;
  dark?: boolean;
  onGo: (page: number) => void;
  label: string;
}

function Thumbnail({ doc, number, size, root, current, dark, onGo, label }: ThumbProps) {
  const box = useRef<HTMLButtonElement>(null);
  const picture = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const [ratio, setRatio] = useState(size.height / size.width);

  // Only the pages close to the visible part of the strip are drawn
  useEffect(() => {
    // Several entries can wait for a tab in the background: only the last one is true now
    const observer = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { root, rootMargin: '200px 0px' });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near) {
      picture.current?.replaceChildren();
      return;
    }
    let cancelled = false;
    let stop = () => {};
    (async () => {
      const page = await doc.getPage(number);
      if (cancelled) return;
      const natural = page.getViewport({ scale: 1 });
      setRatio(natural.height / natural.width);
      const viewport = page.getViewport({ scale: (WIDTH / natural.width) * (window.devicePixelRatio || 1) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = 'block size-full';
      const drawing = page.render({ canvas, viewport });
      stop = () => drawing.cancel();
      await drawing.promise;
      if (!cancelled) picture.current?.replaceChildren(canvas);
    })().catch(() => {
      // Cancelled, or the document was replaced
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [doc, number, near]);

  return (
    <button
      ref={box}
      type="button"
      data-thumb={number}
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      onClick={() => onGo(number)}
      className={cn('flex shrink-0 cursor-pointer flex-col items-center gap-0.5 rounded-control p-1 text-detail', current ? 'bg-selected font-medium' : 'text-muted-foreground hover:bg-fill', FOCUS_RING)}
    >
      <span
        ref={picture}
        className={cn('block bg-paper shadow', current && 'outline-2 outline-primary', dark && '[filter:invert(1)_hue-rotate(180deg)]')}
        style={{ width: WIDTH, height: WIDTH * ratio }}
      />
      {number}
    </button>
  );
}

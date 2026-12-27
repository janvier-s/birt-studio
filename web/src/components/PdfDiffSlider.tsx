import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Highlighter, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import type { Messages } from '../i18n';
import { cn } from '../lib/cn';
import { diffPixels } from '../lib/pdf-diff';
import { openPdf } from '../lib/pdf-open';
import { previewExtrasText } from '../lib/preview-extras-text';
import { IconButton } from './ui/icon-button';
import { Spinner } from './ui/spinner';

/** The differences are looked for on a picture of this size at most: enough for one digit, light for a large zoom */
const MAX_PIXELS = 4_000_000;

interface Props {
  before: Blob;
  after: PDFDocumentProxy;
  scale: number;
  page: number;
  /** The bar of the preview shows the same page */
  onPage: (page: number) => void;
  dark?: boolean;
  onClose: () => void;
  t: Messages;
}

interface Drawn {
  before: HTMLCanvasElement | null;
  after: HTMLCanvasElement | null;
  /** Points: the larger of the two pages */
  width: number;
  height: number;
}

/** The same page of two PDFs, one over the other, with a line to drag between them */
export function PdfDiffSlider({ before, after, scale, page, onPage, dark, onClose, t }: Props) {
  const s = previewExtrasText().compare;
  const [old, setOld] = useState<PDFDocumentProxy | null>(null);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [failed, setFailed] = useState(false);
  const [at, setAt] = useState(50);
  const [highlight, setHighlight] = useState(false);
  /** null: not compared yet */
  const [changed, setChanged] = useState<boolean | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const marks = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);

  useEffect(() => line.current?.focus({ preventScroll: true }), [!drawn]);

  useEffect(() => {
    let cancelled = false;
    let task: ReturnType<typeof openPdf> | null = null;
    setFailed(false);
    (async () => {
      const data = await before.arrayBuffer();
      if (cancelled) return;
      task = openPdf(data);
      const doc = await task.promise;
      if (!cancelled) setOld(doc);
    })().catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      setOld(null);
      void task?.destroy();
    };
  }, [before]);

  const total = Math.max(old?.numPages ?? 0, after.numPages);
  const shown = Math.min(page, total);

  useEffect(() => {
    if (!old) return;
    let cancelled = false;
    const stops: (() => void)[] = [];
    const draw = async (doc: PDFDocumentProxy) => {
      if (shown > doc.numPages) return null;
      const sheet = await doc.getPage(shown);
      if (cancelled) return null;
      const viewport = sheet.getViewport({ scale });
      const ratio = window.devicePixelRatio || 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.style.cssText = `display:block;width:${viewport.width}px;height:${viewport.height}px`;
      const drawing = sheet.render({ canvas, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
      stops.push(() => drawing.cancel());
      await drawing.promise;
      return { canvas, width: viewport.width / scale, height: viewport.height / scale };
    };
    Promise.all([draw(old), draw(after)]).then(([a, b]) => {
      if (cancelled) return;
      setFailed(false);
      setDrawn({ before: a?.canvas ?? null, after: b?.canvas ?? null, width: Math.max(a?.width ?? 0, b?.width ?? 0), height: Math.max(a?.height ?? 0, b?.height ?? 0) });
    }, () => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      for (const stop of stops) stop();
    };
  }, [old, after, shown, scale]);

  // The pictures, then the marks: a page on one side only has nothing to compare
  useEffect(() => {
    if (!drawn) return;
    left.current?.replaceChildren(...(drawn.before ? [drawn.before] : []));
    right.current?.replaceChildren(...(drawn.after ? [drawn.after] : []));
    marks.current?.replaceChildren();
    setChanged(null);
    if (!drawn.before || !drawn.after) return;
    const ratio = window.devicePixelRatio || 1;
    const full = { width: Math.max(drawn.before.width, drawn.after.width), height: Math.max(drawn.before.height, drawn.after.height) };
    const less = Math.min(1, Math.sqrt(MAX_PIXELS / (full.width * full.height)));
    const width = Math.max(1, Math.floor(full.width * less));
    const height = Math.max(1, Math.floor(full.height * less));
    const read = (picture: HTMLCanvasElement) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const pen = canvas.getContext('2d', { willReadFrequently: true })!;
      pen.fillStyle = '#fff';
      pen.fillRect(0, 0, width, height);
      pen.drawImage(picture, 0, 0, picture.width * less, picture.height * less);
      return pen.getImageData(0, 0, width, height).data;
    };
    const { overlay, changed } = diffPixels(read(drawn.before), read(drawn.after), width, height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.style.cssText = `display:block;width:${full.width / ratio}px;height:${full.height / ratio}px`;
    canvas.getContext('2d')!.putImageData(new ImageData(overlay, width, height), 0, 0);
    marks.current?.replaceChildren(canvas);
    setChanged(changed > 0);
  }, [drawn]);

  const moveTo = (value: number) => setAt(Math.min(100, Math.max(0, value)));
  function follow(e: React.PointerEvent) {
    const r = box.current!.getBoundingClientRect();
    moveTo(((e.clientX - r.left) / r.width) * 100);
  }
  const go = (to: number) => onPage(Math.min(total, Math.max(1, to)));
  const news = !drawn ? s.working : !drawn.before ? s.onlyAfter : !drawn.after ? s.onlyBefore : changed === null ? s.working : changed ? s.changed : s.same;
  const paper = cn('absolute inset-0 overflow-hidden bg-paper', dark && '[filter:invert(1)_hue-rotate(180deg)]');

  return (
    <div
      data-testid="pdf-diff"
      role="group"
      aria-label={s.toggle}
      className="absolute inset-0 z-10 flex flex-col bg-desk"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        else if (e.key === 'PageDown') go(shown + 1);
        else if (e.key === 'PageUp') go(shown - 1);
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div role="toolbar" aria-label={s.toggle} className="flex h-9 shrink-0 items-center gap-1 border-b border-border bg-background px-2">
        <IconButton label={t.pagePrevious} disabled={shown <= 1} onClick={() => go(shown - 1)}><ChevronLeft aria-hidden /></IconButton>
        <span className="whitespace-nowrap font-mono text-detail" data-testid="pdf-diff-page">{shown} / {total}</span>
        <IconButton label={t.pageNext} disabled={shown >= total} onClick={() => go(shown + 1)}><ChevronRight aria-hidden /></IconButton>
        <span role="status" className="min-w-0 flex-1 truncate px-1 text-detail text-muted-foreground">{failed ? s.failed : news}</span>
        <IconButton label={s.highlight} pressed={highlight} onClick={() => setHighlight(!highlight)}><Highlighter aria-hidden /></IconButton>
        <IconButton label={s.close} onClick={onClose}><X aria-hidden /></IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {!drawn && !failed && <div className="grid h-full place-items-center"><Spinner /></div>}
        {drawn && (
          <div
            ref={box}
            className="relative mx-auto cursor-ew-resize touch-none select-none shadow"
            style={{ width: drawn.width * scale, height: drawn.height * scale }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              line.current?.focus({ preventScroll: true });
              follow(e);
            }}
            onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && follow(e)}
          >
            <div ref={right} className={paper} />
            <div ref={left} className={paper} style={{ clipPath: `inset(0 ${100 - at}% 0 0)` }} />
            <div ref={marks} aria-hidden hidden={!highlight} className="pointer-events-none absolute inset-0 overflow-hidden" />
            <div
              ref={line}
              role="slider"
              tabIndex={0}
              aria-label={s.divider}
              aria-orientation="horizontal"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(at)}
              className="group/line absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary outline-none"
              style={{ left: `${at}%` }}
              onKeyDown={(e) => {
                const by = e.shiftKey ? 10 : 1;
                const next = { ArrowLeft: at - by, ArrowDown: at - by, ArrowRight: at + by, ArrowUp: at + by, Home: 0, End: 100 }[e.key];
                if (next === undefined) return;
                e.preventDefault();
                e.stopPropagation();
                moveTo(next);
              }}
            >
              {/* In sight whatever part of the page is on screen */}
              <div className="sticky top-1/2 h-0">
                <span className="absolute left-1/2 grid h-8 w-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-primary text-primary-foreground shadow-float group-focus-visible/line:ring-2 group-focus-visible/line:ring-ring group-focus-visible/line:ring-offset-2">
                  <span aria-hidden className="flex gap-0.5"><span className="h-3 w-px bg-current" /><span className="h-3 w-px bg-current" /></span>
                </span>
              </div>
              <span className="absolute right-2 top-2 whitespace-nowrap rounded-full bg-raised px-2 py-0.5 text-detail font-medium text-foreground shadow-float">{s.before}</span>
              <span className="absolute left-2 top-2 whitespace-nowrap rounded-full bg-raised px-2 py-0.5 text-detail font-medium text-foreground shadow-float">{s.after}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

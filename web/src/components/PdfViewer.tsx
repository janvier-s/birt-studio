import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ExternalLink, ZoomIn, ZoomOut } from 'lucide-react';
// The legacy build also runs in browsers that are a few versions old
import { getDocument, GlobalWorkerOptions, TextLayer } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/display/api';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { boxesOf, elementAt, type PdfArea } from '../lib/pdf-areas';
import type { Messages } from '../i18n';

GlobalWorkerOptions.workerSrc = workerUrl;

/** CSS pixels per PDF point at 100% */
const POINT = 96 / 72;
const MARGIN = 12;
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

interface Loaded {
  doc: PDFDocumentProxy;
  areas: PdfArea[];
  width: number;
  height: number;
}

interface PageLink {
  box: { left: number; top: number; width: number; height: number };
  url?: string;
  dest?: unknown;
}

interface Props {
  url: string;
  areas: PdfArea[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onMenu: (menu: { x: number; y: number; id: number } | null) => void;
  t: Messages;
}

export function PdfViewer({ url, areas, selectedId, onSelect, onMenu, t }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [width, setWidth] = useState(0);
  const [current, setCurrent] = useState(1);
  /** The last element clicked here: the PDF must not move under the pointer */
  const clicked = useRef<number | null>(null);

  // The previous pages stay on screen until the new ones are ready
  useEffect(() => {
    let cancelled = false;
    let task: ReturnType<typeof getDocument> | null = null;
    (async () => {
      const data = await (await fetch(url)).arrayBuffer();
      if (cancelled) return;
      task = getDocument({
        data,
        standardFontDataUrl: '/pdfjs/standard_fonts/',
        cMapUrl: '/pdfjs/cmaps/',
        wasmUrl: '/pdfjs/wasm/',
      });
      const doc = await task.promise;
      const first = (await doc.getPage(1)).getViewport({ scale: 1 });
      if (cancelled) return;
      setFailed(false);
      setLoaded({ doc, areas, width: first.width, height: first.height });
    })().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      // Keep the document alive while its pages are being replaced
      const old = task;
      setTimeout(() => old?.destroy(), 3000);
    };
  }, [url, areas]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fit = loaded ? Math.max(0.2, (width - 2 * MARGIN) / loaded.width) : 1;
  const scale = zoom === 'fit' ? fit : zoom * POINT;
  const percent = scale / POINT;

  // Zooming keeps the same part of the page on screen
  const lastScale = useRef(scale);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && lastScale.current > 0) el.scrollTop *= scale / lastScale.current;
    lastScale.current = scale;
  }, [scale]);

  // An element selected elsewhere comes into view, unless one of its boxes is already visible
  useEffect(() => {
    const own = clicked.current === selectedId;
    clicked.current = null;
    const view = scroller.current?.getBoundingClientRect();
    if (own || !view) return;
    const boxes = [...scroller.current!.querySelectorAll('[data-pdf-selected]')];
    const visible = boxes.some((box) => {
      const r = box.getBoundingClientRect();
      return r.bottom > view.top && r.top < view.bottom;
    });
    if (visible || !boxes.length) return;
    const top = boxes[0].getBoundingClientRect().top - view.top;
    scroller.current!.scrollBy({ top: top - view.height / 3 });
  }, [selectedId]);

  function goTo(pageNumber: number) {
    scroller.current?.querySelector(`[data-page="${pageNumber}"]`)?.scrollIntoView({ block: 'start' });
  }

  async function follow(dest: unknown) {
    const doc = loaded?.doc;
    if (!doc) return;
    const target = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(target)) return;
    goTo(typeof target[0] === 'number' ? target[0] + 1 : (await doc.getPageIndex(target[0])) + 1);
  }

  function step(direction: 1 | -1) {
    const next = direction > 0 ? ZOOMS.find((z) => z > percent + 0.01) : ZOOMS.filter((z) => z < percent - 0.01).pop();
    if (next) setZoom(next);
  }

  function trackPage() {
    const el = scroller.current;
    if (!el || !loaded) return;
    const middle = el.getBoundingClientRect().top + el.clientHeight / 2;
    const pages = [...el.querySelectorAll<HTMLElement>('[data-page]')];
    const page = pages.filter((p) => p.getBoundingClientRect().top <= middle).pop();
    setCurrent(Number(page?.dataset.page) || 1);
  }

  const button = 'p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800';
  return (
    <div className="absolute inset-0">
      <div
        ref={scroller}
        data-testid="pdf-viewer"
        className="absolute inset-0 overflow-auto"
        onScroll={() => {
          onMenu(null);
          trackPage();
        }}
      >
        <div className="flex flex-col items-center gap-3 w-max min-w-full" style={{ padding: MARGIN }}>
          {loaded &&
            Array.from({ length: loaded.doc.numPages }, (_, i) => (
              <PdfPage
                key={i}
                doc={loaded.doc}
                number={i + 1}
                areas={loaded.areas}
                scale={scale}
                defaultSize={loaded}
                root={scroller.current}
                selectedId={selectedId}
                onSelect={(id) => {
                  clicked.current = id === selectedId ? null : id;
                  onSelect(id);
                }}
                onMenu={onMenu}
                onFollow={follow}
              />
            ))}
        </div>
      </div>
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-xs text-slate-600 dark:text-slate-300">{t.pdfViewerFailed}</div>
      )}
      <div className="absolute bottom-2 right-4 flex items-center gap-0.5 px-1 py-0.5 text-[11px] rounded shadow bg-white/95 dark:bg-slate-950/90 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300">
        {loaded && (
          <span className="px-1 font-mono" data-testid="pdf-page-count">
            {Math.min(current, loaded.doc.numPages)} / {loaded.doc.numPages}
          </span>
        )}
        <button className={button} onClick={() => step(-1)} title={t.pdfZoomOut} aria-label={t.pdfZoomOut}>
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button className={`${button} font-mono`} onClick={() => setZoom('fit')} title={t.pdfZoomFit}>
          {Math.round(percent * 100)}%
        </button>
        <button className={button} onClick={() => step(1)} title={t.pdfZoomIn} aria-label={t.pdfZoomIn}>
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <a className={button} href={url} target="_blank" rel="noopener" title={t.pdfOpenTab} aria-label={t.pdfOpenTab}>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}

interface PageProps {
  doc: PDFDocumentProxy;
  number: number;
  areas: PdfArea[];
  scale: number;
  defaultSize: { width: number; height: number };
  root: HTMLElement | null;
  selectedId: number | null;
  onSelect: (id: number) => void;
  onMenu: Props['onMenu'];
  onFollow: (dest: unknown) => void;
}

function PdfPage({ doc, number, areas, scale, defaultSize, root, selectedId, onSelect, onMenu, onFollow }: PageProps) {
  const box = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: defaultSize.width, height: defaultSize.height });
  const [near, setNear] = useState(false);
  const [links, setLinks] = useState<PageLink[]>([]);
  const pressed = useRef<{ x: number; y: number } | null>(null);

  // Only the pages close to the visible part are drawn
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root, rootMargin: '600px 0px' });
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near) {
      picture.current?.replaceChildren();
      text.current?.replaceChildren();
      return;
    }
    let cancelled = false;
    let stop = () => {};
    (async () => {
      const page: PDFPageProxy = await doc.getPage(number);
      if (cancelled) return;
      const viewport = page.getViewport({ scale });
      setSize({ width: viewport.width / scale, height: viewport.height / scale });
      const ratio = window.devicePixelRatio || 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.className = 'block w-full h-full';
      const drawing = page.render({ canvas, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
      stop = () => drawing.cancel();
      await drawing.promise;
      if (cancelled) return;
      picture.current?.replaceChildren(canvas);

      const container = document.createElement('div');
      container.className = 'textLayer';
      const layer = new TextLayer({ textContentSource: page.streamTextContent(), container, viewport });
      stop = () => layer.cancel();
      await layer.render();
      if (cancelled) return;
      text.current?.replaceChildren(container);

      const notes = await page.getAnnotations();
      if (cancelled) return;
      setLinks(
        notes
          .filter((a) => a.subtype === 'Link' && (a.url || a.dest))
          .map((a) => {
            const [x1, y1] = viewport.convertToViewportPoint(a.rect[0], a.rect[1]);
            const [x2, y2] = viewport.convertToViewportPoint(a.rect[2], a.rect[3]);
            return {
              url: a.url,
              dest: a.dest,
              box: {
                left: Math.min(x1, x2) / scale,
                top: Math.min(y1, y2) / scale,
                width: Math.abs(x2 - x1) / scale,
                height: Math.abs(y2 - y1) / scale,
              },
            };
          }),
      );
    })().catch(() => {
      // Cancelled: a newer drawing is on its way
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [doc, number, scale, near]);

  function idAt(e: React.MouseEvent) {
    const r = box.current!.getBoundingClientRect();
    return elementAt(areas, number, (e.clientX - r.left) / scale, (e.clientY - r.top) / scale);
  }

  return (
    <div
      ref={box}
      data-page={number}
      className="relative shrink-0 bg-white shadow"
      style={{ width: size.width * scale, height: size.height * scale, ['--total-scale-factor' as string]: scale }}
      onMouseDown={(e) => {
        pressed.current = { x: e.clientX, y: e.clientY };
        onMenu(null);
      }}
      onClick={(e) => {
        // Dragging selects text
        const from = pressed.current;
        if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) return;
        if ((e.target as Element).closest('a')) return;
        const id = idAt(e);
        if (id != null) onSelect(id);
      }}
      onContextMenu={(e) => {
        const id = idAt(e);
        if (id == null) return;
        e.preventDefault();
        onMenu({ x: e.clientX, y: e.clientY, id });
      }}
    >
      <div ref={picture} className="absolute inset-0" />
      <div ref={text} className="absolute inset-0" />
      {boxesOf(areas, selectedId)
        .filter((area) => area[0] === number)
        .map(([, , x, y, w, h], i) => (
          <div
            key={i}
            data-pdf-selected
            className="absolute pointer-events-none rounded-[2px] outline-2 outline-blue-500 bg-blue-500/10"
            style={{ left: x * scale, top: y * scale, width: w * scale, height: h * scale }}
          />
        ))}
      {links.map((link, i) => (
        <a
          key={i}
          href={link.url || '#'}
          target={link.url ? '_blank' : undefined}
          rel="noopener noreferrer"
          className="absolute"
          style={{ left: link.box.left * scale, top: link.box.top * scale, width: link.box.width * scale, height: link.box.height * scale }}
          onClick={(e) => {
            if (link.url) return;
            e.preventDefault();
            onFollow(link.dest);
          }}
        />
      ))}
    </div>
  );
}

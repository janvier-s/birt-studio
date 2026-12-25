import { getSetting } from '../lib/settings';
import { ZoomBar } from './ui/zoom-bar';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
// The legacy build also runs in browsers that are a few versions old
import { getDocument, GlobalWorkerOptions, TextLayer } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/display/api';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { boxesOf, elementAt, type PdfArea } from '../lib/pdf-areas';
import type { Messages } from '../i18n';
import { PdfSearch, type Mark } from './PdfSearch';
import { isOwnAddress } from '../lib/page-key';
import { cn } from '../lib/cn';
import type { PickedText } from './PreviewTextBar';
import { PdfThumbnails } from './PdfThumbnails';

GlobalWorkerOptions.workerSrc = workerUrl;

/** CSS pixels per PDF point at 100% */
const POINT = 96 / 72;
const MARGIN = 12;
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const ZOOM_KEY = 'birt-studio-pdf-zoom';

type Zoom = number | 'fit' | 'page';

function savedZoom(): Zoom {
  const start = getSetting('pdfStartZoom');
  if (start !== 'last') return start === '100' ? 1 : start;
  const saved = localStorage.getItem(ZOOM_KEY);
  return saved === 'page' ? 'page' : ZOOMS.includes(Number(saved)) ? Number(saved) : 'fit';
}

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
  onText: (picked: PickedText | null) => void;
  /** The page in the middle of the view and the number of pages */
  onPage: (current: number, total: number) => void;
  t: Messages;
  /** Page navigation from the panel header */
  ref?: Ref<PdfHandle>;
  /** Dark pages on screen; the file does not change */
  dark?: boolean;
  /** The strip of small pages on the left */
  thumbnails?: boolean;
  searching: boolean;
  onCloseSearch: () => void;
}

export interface PdfHandle {
  goTo: (page: number) => void;
  /** Brings the selected element into view */
  reveal: () => void;
}

export function PdfViewer({ url, areas, selectedId, onSelect, onMenu, onText, onPage, t, ref, dark, searching, onCloseSearch, thumbnails }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoomState] = useState<Zoom>(savedZoom);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [found, setFound] = useState<{ marks: Mark[]; current: Mark | null }>({ marks: [], current: null });

  function setZoom(next: Zoom) {
    setZoomState(next);
    localStorage.setItem(ZOOM_KEY, String(next));
  }
  const [current, setCurrent] = useState(1);
  /** The last element clicked here: the PDF must not move under the pointer */
  const clicked = useRef<number | null>(null);

  useEffect(() => {
    if (loaded) onPage(Math.min(current, loaded.doc.numPages), loaded.doc.numPages);
  }, [current, loaded]);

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
    const measure = () => {
      setWidth(el.clientWidth);
      setHeight(el.clientHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fit = loaded ? Math.max(0.2, (width - 2 * MARGIN) / loaded.width) : 1;
  const whole = loaded ? Math.max(0.2, Math.min(fit, (height - 2 * MARGIN) / loaded.height)) : 1;
  const scale = zoom === 'fit' ? fit : zoom === 'page' ? whole : zoom * POINT;
  const percent = scale / POINT;

  // Zooming keeps the same part of the page on screen
  const lastScale = useRef(scale);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && lastScale.current > 0) el.scrollTop *= scale / lastScale.current;
    lastScale.current = scale;
  }, [scale]);

  function reveal() {
    const view = scroller.current?.getBoundingClientRect();
    if (!view) return;
    const boxes = [...scroller.current!.querySelectorAll('[data-pdf-selected]')];
    const visible = boxes.some((box) => {
      const r = box.getBoundingClientRect();
      return r.bottom > view.top && r.top < view.bottom;
    });
    if (visible || !boxes.length) return;
    const top = boxes[0].getBoundingClientRect().top - view.top;
    scroller.current!.scrollBy({ top: top - view.height / 3 });
  }

  // An element selected elsewhere comes into view, unless one of its boxes is already visible
  useEffect(() => {
    const own = clicked.current === selectedId;
    clicked.current = null;
    if (!own) reveal();
  }, [selectedId, !loaded]);

  // The current match comes into view, also on a page not drawn yet
  useEffect(() => {
    const mark = found.current;
    const el = scroller.current;
    const page = mark && el?.querySelector<HTMLElement>(`[data-page="${mark.page}"]`);
    if (!mark || !el || !page) return;
    const top = page.getBoundingClientRect().top - el.getBoundingClientRect().top + mark.boxes[0][1] * scale;
    el.scrollBy({ top: top - el.clientHeight / 3 });
  }, [found.current]);

  function goTo(pageNumber: number) {
    scroller.current?.querySelector(`[data-page="${pageNumber}"]`)?.scrollIntoView({ block: 'start' });
  }

  useImperativeHandle(ref, () => ({ goTo, reveal }), []);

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

  function select(id: number) {
    clicked.current = id === selectedId ? null : id;
    onSelect(id);
  }

  /** The mouse may be released outside the pages */
  function watchText() {
    onText(null);
    // Once the browser has the final selection
    window.addEventListener('mouseup', () => setTimeout(() => {
      const selection = window.getSelection();
      const text = selection?.toString().replace(/\s+/g, ' ').trim();
      if (!selection?.rangeCount || !text) return;
      const range = selection.getRangeAt(0);
      const page = range.startContainer.parentElement?.closest<HTMLElement>('[data-page]');
      const first = range.getClientRects()[0];
      if (!page || !first || !scroller.current?.contains(page)) return;
      const r = page.getBoundingClientRect();
      const id = elementAt(loaded?.areas ?? [], Number(page.dataset.page), (first.left + first.width / 2 - r.left) / scale, (first.top + first.height / 2 - r.top) / scale);
      if (id != null && id !== selectedId) select(id);
      const { left, top, bottom, width } = range.getBoundingClientRect();
      onText({ text, id: id ?? null, box: { left, top, bottom, width } });
    }), { once: true });
  }

  function trackPage() {
    const el = scroller.current;
    if (!el || !loaded) return;
    const middle = el.getBoundingClientRect().top + el.clientHeight / 2;
    const pages = [...el.querySelectorAll<HTMLElement>('[data-page]')];
    const page = pages.filter((p) => p.getBoundingClientRect().top <= middle).pop();
    setCurrent(Number(page?.dataset.page) || 1);
  }

  return (
    <div className="absolute inset-0 flex">
      {thumbnails && loaded && (
        <PdfThumbnails doc={loaded.doc} size={loaded} current={Math.min(current, loaded.doc.numPages)} dark={dark} onGo={goTo} t={t} />
      )}
      <div className="relative min-w-0 flex-1">
      <div
        ref={scroller}
        data-testid="pdf-viewer"
        className="absolute inset-0 overflow-auto"
        onMouseDown={(e) => e.button === 0 && watchText()}
        onScroll={() => {
          onMenu(null);
          onText(null);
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
                dark={dark}
                marks={found.marks}
                current={found.current}
                onSelect={select}
                onMenu={onMenu}
                onFollow={follow}
              />
            ))}
        </div>
      </div>
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-dense text-muted-foreground">{t.pdfViewerFailed}</div>
      )}
      {searching && loaded && (
        <PdfSearch doc={loaded.doc} t={t} onFound={(marks, current) => setFound({ marks, current })} onClose={onCloseSearch} />
      )}
      <ZoomBar
        menu={[
          { id: 'fit', label: t.fmt.zoomWidth, checked: zoom === 'fit', onSelect: () => setZoom('fit') },
          { id: 'page', label: t.fmt.zoomPage, checked: zoom === 'page', onSelect: () => setZoom('page') },
          ...ZOOMS.map((z) => ({ id: String(z), label: `${z * 100} %`, checked: zoom === z, onSelect: () => setZoom(z) })),
        ]}
        className="absolute bottom-3 right-4"
        value={percent}
        onStep={step}
        onReset={() => setZoom('fit')}
        labels={{ bar: t.zoom, zoomOut: t.pdfZoomOut, zoomIn: t.pdfZoomIn, reset: t.pdfZoomFit }}
      />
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
  dark?: boolean;
  marks: Mark[];
  current: Mark | null;
}

function PdfPage({ doc, number, areas, scale, defaultSize, root, selectedId, onSelect, onMenu, onFollow, dark, marks, current }: PageProps) {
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
          .filter((a) => a.subtype === 'Link' && (a.url ? !isOwnAddress(a.url) : a.dest))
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
      className="relative shrink-0 bg-paper shadow"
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
        onSelect(id);
        onMenu({ x: e.clientX, y: e.clientY, id });
      }}
    >
      <div ref={picture} className={cn('absolute inset-0', dark && '[filter:invert(1)_hue-rotate(180deg)]')} />
      <div ref={text} className="absolute inset-0" />
      {boxesOf(areas, selectedId)
        .filter((area) => area[0] === number)
        .map(([, , x, y, w, h], i) => (
          <div
            key={i}
            data-pdf-selected
            className="absolute pointer-events-none rounded-[2px] outline-2 outline-primary bg-primary/10"
            style={{ left: x * scale, top: y * scale, width: w * scale, height: h * scale }}
          />
        ))}
      {marks
        .filter((mark) => mark.page === number)
        .flatMap((mark, m) =>
          mark.boxes.map(([x, y, w, h], i) => (
            <div
              key={`${m}-${i}`}
              data-pdf-found
              className={cn('absolute pointer-events-none', mark === current ? 'bg-warning/50 outline-2 outline-warning' : 'bg-warning/25')}
              style={{ left: x * scale, top: y * scale, width: w * scale, height: h * scale }}
            />
          )),
        )}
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

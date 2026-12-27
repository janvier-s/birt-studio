import { afterMouseUp } from '../lib/mouse-selection';
import { getSetting } from '../lib/settings';
import { ZoomBar } from './ui/zoom-bar';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
// The legacy build also runs in browsers that are a few versions old
import { TextLayer } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/display/api';
import { openPdf } from '../lib/pdf-open';
import { countEntries, outlineEntries, placeOfDest, type OutlineEntry } from '../lib/pdf-outline';
import { boxesOf, elementAt, type PdfArea } from '../lib/pdf-areas';
import { useHovered } from '../lib/hover';
import type { Messages } from '../i18n';
import { PdfSearch, type Mark } from './PdfSearch';
import { isOwnAddress } from '../lib/page-key';
import { cn } from '../lib/cn';
import type { PickedText } from './PreviewTextBar';
import type { Note, Rect } from '../lib/annotations';
import { reviewText } from '../lib/review-text';
import { joinPieces, type PageLine, type ReviewPage } from '../lib/pdf-review';
import { Pin } from './PdfNotes';
import { PdfThumbnails } from './PdfThumbnails';
import { PdfOutline } from './PdfOutline';
import { PdfDiffSlider } from './PdfDiffSlider';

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
  outline: OutlineEntry[];
  width: number;
  height: number;
}

interface PageLink {
  box: { left: number; top: number; width: number; height: number };
  url?: string;
  dest?: unknown;
}

export interface NoteMark {
  id: string;
  n: number;
  state: Note['state'];
  by?: Note['by'];
  page: number;
  rect: Rect;
}

interface Props {
  url: string;
  notes: NoteMark[];
  activeNote: string | null;
  onNote: (id: string) => void;
  /** The pointer draws zones instead of selecting */
  annotating: boolean;
  onZone: (page: number, rect: Rect) => void;
  /** The zone being annotated, with its note box */
  draft: { page: number; rect: Rect; box: ReactNode } | null;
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
  /** The table of contents on the left, in place of the small pages */
  outline?: boolean;
  /** How many entries the table of contents has, 0 for none */
  onOutline?: (entries: number) => void;
  /** The PDF of the render before, shown over this one */
  compareWith?: Blob | null;
  onCloseCompare?: () => void;
  searching: boolean;
  onCloseSearch: () => void;
}

export interface PdfHandle {
  goTo: (page: number) => void;
  /** A picture of a zone and what is around it, with the zone outlined in red */
  picture: (page: number, rect: Rect) => Promise<string | undefined>;
  /** A whole page for a review: its text, and its picture when asked */
  sheet: (page: number, picture: boolean) => Promise<ReviewPage | undefined>;
  showZone: (page: number, rect: Rect) => void;
  /** Brings the selected element into view */
  reveal: () => void;
}

export function PdfViewer({ url, areas, selectedId, onSelect, onMenu, onText, onPage, t, ref, dark, searching, onCloseSearch, thumbnails, outline, onOutline, compareWith, onCloseCompare, notes, activeNote, onNote, annotating, onZone, draft }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  /** The page of the comparison, while it is open */
  const [compared, setCompared] = useState<number | null>(null);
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
    if (loaded) onPage(Math.min(compared ?? current, loaded.doc.numPages), loaded.doc.numPages);
  }, [current, compared, loaded]);
  useEffect(() => {
    if (!compareWith) setCompared(null);
  }, [compareWith]);

  useEffect(() => {
    if (loaded) onOutline?.(countEntries(loaded.outline));
  }, [loaded]);

  // The previous pages stay on screen until the new ones are ready
  useEffect(() => {
    let cancelled = false;
    let task: ReturnType<typeof openPdf> | null = null;
    (async () => {
      const data = await (await fetch(url)).arrayBuffer();
      if (cancelled) return;
      task = openPdf(data);
      const doc = await task.promise;
      const first = (await doc.getPage(1)).getViewport({ scale: 1 });
      // A damaged table of contents must not hide the pages
      const outline = outlineEntries(await doc.getOutline().catch(() => null));
      if (cancelled) return;
      setFailed(false);
      setLoaded({ doc, areas, outline, width: first.width, height: first.height });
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
    if (compareWith) setCompared(pageNumber);
    scroller.current?.querySelector(`[data-page="${pageNumber}"]`)?.scrollIntoView({ block: 'start' });
  }

  function showZone(page: number, rect: Rect) {
    const el = scroller.current;
    const sheet = el?.querySelector<HTMLElement>(`[data-page="${page}"]`);
    if (!el || !sheet) return;
    el.scrollBy({ top: sheet.getBoundingClientRect().top - el.getBoundingClientRect().top + rect[1] * scale - el.clientHeight / 3 });
  }

  async function picture(number: number, rect: Rect) {
    const page = await loaded?.doc.getPage(number);
    if (!page) return;
    const around = 60;
    const whole = page.getViewport({ scale: 1 });
    const x = Math.max(0, rect[0] - around);
    const y = Math.max(0, rect[1] - around);
    const w = Math.min(whole.width, rect[0] + rect[2] + around) - x;
    const h = Math.min(whole.height, rect[1] + rect[3] + around) - y;
    const zoom = Math.min(2, 1400 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * zoom);
    canvas.height = Math.ceil(h * zoom);
    await page.render({ canvas, viewport: page.getViewport({ scale: zoom }), transform: [1, 0, 0, 1, -x * zoom, -y * zoom] }).promise;
    const pen = canvas.getContext('2d')!;
    pen.strokeStyle = '#e00000';
    pen.lineWidth = 3;
    pen.strokeRect((rect[0] - x) * zoom, (rect[1] - y) * zoom, rect[2] * zoom, rect[3] * zoom);
    return canvas.toDataURL('image/jpeg', 0.85);
  }

  async function sheet(number: number, picture: boolean): Promise<ReviewPage | undefined> {
    const page = await loaded?.doc.getPage(number);
    if (!page) return;
    const whole = page.getViewport({ scale: 1 });
    const pieces = (await page.getTextContent()).items.filter((item) => 'str' in item).map(({ str, width, height, transform }): PageLine => {
      const [x, y] = whole.convertToViewportPoint(transform[4], transform[5]);
      return [str, x, y - height, width, height];
    });
    const result: ReviewPage = { page: number, width: whole.width, height: whole.height, lines: joinPieces(pieces) };
    if (!picture) return result;
    const viewport = page.getViewport({ scale: Math.min(2, 1600 / Math.max(whole.width, whole.height)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    return { ...result, picture: canvas.toDataURL('image/jpeg', 0.85) };
  }

  useImperativeHandle(ref, () => ({ goTo, reveal, showZone, picture, sheet }));

  /** `smooth`: from the table of contents, so that the eye can follow */
  async function follow(dest: unknown, smooth = false) {
    const place = loaded && (await placeOfDest(loaded.doc, dest).catch(() => null));
    const el = scroller.current;
    const sheet = place && el?.querySelector<HTMLElement>(`[data-page="${place.page}"]`);
    if (!el || !sheet) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = sheet.getBoundingClientRect().top - el.getBoundingClientRect().top + (place.top ?? 0) * scale;
    el.scrollBy({ top: top - (place.top ? MARGIN : 0), behavior: smooth && !calm ? 'smooth' : 'auto' });
  }

  function step(direction: 1 | -1) {
    const next = direction > 0 ? ZOOMS.find((z) => z > percent + 0.01) : ZOOMS.filter((z) => z < percent - 0.01).pop();
    if (next) setZoom(next);
  }

  function select(id: number) {
    clicked.current = id === selectedId ? null : id;
    onSelect(id);
  }

  const cancelSelection = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelSelection.current?.(), [loaded]);

  /** The mouse may be released outside the pages */
  function watchText() {
    onText(null);
    // Once the browser has the final selection
    cancelSelection.current?.();
    cancelSelection.current = afterMouseUp(() => {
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
    });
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
      {/* The comparison needs the whole width */}
      {outline && !compareWith && loaded && loaded.outline.length > 0 && <PdfOutline entries={loaded.outline} onGo={(dest) => void follow(dest, true)} />}
      {thumbnails && !outline && !compareWith && loaded && (
        <PdfThumbnails doc={loaded.doc} size={loaded} current={Math.min(current, loaded.doc.numPages)} dark={dark} onGo={goTo} t={t} />
      )}
      <div className="relative min-w-0 flex-1">
      <div
        ref={scroller}
        data-testid="pdf-viewer"
        className="absolute inset-0 overflow-auto"
        onMouseDown={(e) => e.button === 0 && !annotating && watchText()}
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
                t={t}
                marks={found.marks}
                current={found.current}
                onSelect={select}
                onMenu={onMenu}
                onFollow={(dest) => void follow(dest)}
                notes={notes.filter((note) => note.page === i + 1)}
                activeNote={activeNote}
                onNote={onNote}
                annotating={annotating}
                onZone={onZone}
                draft={draft?.page === i + 1 ? draft : null}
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
      {compareWith && loaded && (
        <PdfDiffSlider before={compareWith} after={loaded.doc} scale={scale} page={compared ?? Math.min(current, loaded.doc.numPages)} onPage={goTo} dark={dark} onClose={() => onCloseCompare?.()} t={t} />
      )}
      <ZoomBar
        menu={[
          { id: 'fit', label: t.fmt.zoomWidth, checked: zoom === 'fit', onSelect: () => setZoom('fit') },
          { id: 'page', label: t.fmt.zoomPage, checked: zoom === 'page', onSelect: () => setZoom('page') },
          ...ZOOMS.map((z) => ({ id: String(z), label: `${z * 100} %`, checked: zoom === z, onSelect: () => setZoom(z) })),
        ]}
        className="absolute bottom-3 right-4 z-20"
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
  t: Messages;
  marks: Mark[];
  current: Mark | null;
  notes: NoteMark[];
  activeNote: string | null;
  onNote: Props['onNote'];
  annotating: boolean;
  onZone: Props['onZone'];
  draft: Props['draft'];
}

/** The element under the pointer in the outline */
function HoveredBoxes({ areas, number, place }: { areas: PdfArea[]; number: number; place: (rect: Rect) => CSSProperties }) {
  const id = useHovered('outline');
  if (id === null) return null;
  return boxesOf(areas, id)
    .filter((area) => area[0] === number)
    .map(([, , x, y, w, h], i) => <div key={i} data-pdf-hovered className="pointer-events-none absolute rounded-[2px] outline-1 outline-dashed outline-primary" style={place([x, y, w, h])} />);
}

function PdfPage({ doc, number, areas, scale, defaultSize, root, selectedId, onSelect, onMenu, onFollow, dark, t, marks, current, notes, activeNote, onNote, annotating, onZone, draft }: PageProps) {
  const box = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: defaultSize.width, height: defaultSize.height });
  const [near, setNear] = useState(false);
  const [links, setLinks] = useState<PageLink[]>([]);
  const pressed = useRef<{ x: number; y: number } | null>(null);

  // Only the pages close to the visible part are drawn
  useEffect(() => {
    // Several entries can wait for a tab in the background: only the last one is true now
    const observer = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), { root, rootMargin: '600px 0px' });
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

  const place = ([x, y, w, h]: Rect) => ({ left: x * scale, top: y * scale, width: w * scale, height: h * scale });
  /** The zone under the pointer: the one being drawn, or the element a click would take */
  const [zone, setZone] = useState<Rect | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => setZone(null), [annotating, draft]);
  function pointAt(e: React.PointerEvent) {
    const r = box.current!.getBoundingClientRect();
    return { x: Math.min(size.width, Math.max(0, (e.clientX - r.left) / scale)), y: Math.min(size.height, Math.max(0, (e.clientY - r.top) / scale)) };
  }
  function zoneTo(e: React.PointerEvent): Rect | null {
    const at = pointAt(e);
    const start = from.current;
    if (start && Math.hypot(at.x - start.x, at.y - start.y) * scale > 4) {
      return [Math.min(at.x, start.x), Math.min(at.y, start.y), Math.abs(at.x - start.x), Math.abs(at.y - start.y)];
    }
    const id = elementAt(areas, number, at.x, at.y);
    // The copy under the pointer: an element can be drawn many times
    const area = boxesOf(areas, id).find((a) => a[0] === number && at.x >= a[2] && at.x <= a[2] + a[4] && at.y >= a[3] && at.y <= a[3] + a[5]);
    return area ? [area[2], area[3], area[4], area[5]] : null;
  }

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
      <HoveredBoxes areas={areas} number={number} place={place} />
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
      {annotating && !draft && (
        <div
          data-testid="annotate"
          className="absolute inset-0 z-[5] cursor-crosshair touch-none"
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            from.current = pointAt(e);
          }}
          onPointerMove={(e) => setZone(zoneTo(e))}
          onPointerLeave={() => !from.current && setZone(null)}
          onPointerCancel={() => { from.current = null; setZone(null); }}
          onPointerUp={(e) => {
            if (!from.current) return;
            const at = pointAt(e);
            const drawn = zoneTo(e) ?? ([Math.max(0, at.x - 20), Math.max(0, at.y - 10), 40, 20] satisfies Rect);
            from.current = null;
            onZone(number, drawn);
          }}
        />
      )}
      {(draft?.rect ?? zone) && <div className="pointer-events-none absolute z-[6] rounded-[2px] border-2 border-kind-media bg-kind-media/10" style={place((draft?.rect ?? zone)!)} />}
      {notes.map((note) => (
        <div key={note.id} className="pointer-events-none absolute z-[7]" style={place(note.rect)}>
          {note.state !== 'done' && <div className={cn('absolute inset-0 rounded-[2px] border-kind-media', note.id === activeNote ? 'border-2 bg-kind-media/10' : 'border border-dashed')} />}
          <button type="button" aria-label={`${t.notes.title} ${note.n}${note.by ? ` (${reviewText().badge})` : ''}`} onClick={(e) => { e.stopPropagation(); onNote(note.id); }} className="pointer-events-auto absolute -right-2.5 -top-2.5 cursor-pointer rounded-full shadow">
            <Pin n={note.n} state={note.state} by={note.by} />
          </button>
        </div>
      ))}
      {draft && (
        <div
          className="absolute z-10"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={{ left: Math.max(4, Math.min(draft.rect[0] * scale, size.width * scale - 324)), top: (draft.rect[1] + draft.rect[3]) * scale + 8 }}
        >
          {draft.box}
        </div>
      )}
    </div>
  );
}

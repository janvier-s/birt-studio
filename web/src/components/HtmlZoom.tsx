import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Messages } from '../i18n';
import { ZoomBar } from './ui/zoom-bar';

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2];

/** The width a page cannot go under, tables with a fixed width included */
export function contentWidth(frame: HTMLIFrameElement): number {
  const doc = frame.contentDocument;
  if (!doc) return 0;
  const kept = frame.style.width;
  frame.style.width = '1px';
  const width = doc.documentElement.scrollWidth;
  frame.style.width = kept;
  return width;
}

/** The HTML preview at a chosen size. "Fit to width" only makes it smaller, never larger. */
export function HtmlZoom({ needed, children, t }: { needed: number; children: (style: { width: string; height: string; transform: string }) => ReactNode; t: Messages }) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setRoom(box.current?.clientWidth ?? 0));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  // The vertical scroll bar takes its room too
  const fit = needed && room ? Math.min(1, Math.max(0.25, room / (needed + 16))) : 1;
  const scale = zoom === 'fit' ? fit : zoom;
  const step = (direction: 1 | -1) => {
    const next = direction > 0 ? ZOOMS.find((z) => z > scale + 0.01) : ZOOMS.filter((z) => z < scale - 0.01).pop();
    if (next) setZoom(next);
  };
  return (
    <div className="relative h-full p-4">
      <div ref={box} className="size-full overflow-hidden">
        {children({ width: `${100 / scale}%`, height: `${100 / scale}%`, transform: `scale(${scale})` })}
      </div>
      <ZoomBar
        menu={[
          { id: 'fit', label: t.fmt.zoomWidth, checked: zoom === 'fit', onSelect: () => setZoom('fit') },
          ...ZOOMS.map((z) => ({ id: String(z), label: `${z * 100} %`, checked: zoom === z, onSelect: () => setZoom(z) })),
        ]}
        className="absolute bottom-3 right-4"
        value={scale}
        onStep={step}
        onReset={() => setZoom('fit')}
        labels={{ bar: t.zoom, zoomOut: t.pdfZoomOut, zoomIn: t.pdfZoomIn, reset: t.pdfZoomFit }}
      />
    </div>
  );
}

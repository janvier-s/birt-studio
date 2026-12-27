import { useLayoutEffect, useMemo, useState, type RefObject } from 'react';
import { cn } from '../../lib/cn';
import { useHovered } from '../../lib/hover';

type Kind = 'selected' | 'used' | 'hovered';
interface Mark { key: string; kind: Kind; box: { top: number; left: number; width: number; height: number } }

const LOOK: Record<Kind, string> = {
  used: 'outline-2 outline-warning bg-warning/15',
  selected: 'outline-2 outline-primary bg-primary/5',
  hovered: 'outline-1 outline-dashed outline-primary',
};

interface Props {
  /** The other selected elements: the main one has its own outline */
  selected: number[];
  used: number[];
  /** Changes with the BIRT and what is drawn: the elements may have moved */
  version: unknown;
  zoom: number;
  scroller: RefObject<HTMLElement | null>;
  page: RefObject<HTMLElement | null>;
}

/** The boxes of elements, drawn over the page: a cell or a row shows them like the rest, and the page is not drawn again */
function Boxes({ ids, kind, version, zoom, scroller, page }: Omit<Props, 'selected' | 'used'> & { ids: number[]; kind: Kind }) {
  const [marks, setMarks] = useState<Mark[]>([]);
  const wanted = ids.join();
  useLayoutEffect(() => {
    const [view, sheet] = [scroller.current, page.current];
    if (!view || !sheet || !wanted) return setMarks((old) => (old.length ? [] : old));
    const place = () => {
      const from = view.getBoundingClientRect();
      setMarks(wanted.split(',').flatMap((id) =>
        [...sheet.querySelectorAll(`[data-element-id="${id}"]`)].map((el, i) => {
          const r = el.getBoundingClientRect();
          return { key: `${id}-${i}`, kind, box: { top: r.top - from.top + view.scrollTop, left: r.left - from.left + view.scrollLeft, width: r.width, height: r.height } };
        }),
      ));
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(sheet);
    watch.observe(view);
    return () => watch.disconnect();
  }, [wanted, kind, version, zoom, scroller, page]);
  return marks.map(({ key, box }) => <div key={key} data-canvas-mark={kind} style={box} className={cn('pointer-events-none absolute z-[9] rounded-[2px] -outline-offset-1', LOOK[kind])} />);
}

export function CanvasMarks({ selected, used, ...where }: Props) {
  const hovered = useHovered('outline');
  const pointed = useMemo(() => (hovered === null ? [] : [hovered]), [hovered]);
  return (
    <>
      <Boxes ids={used} kind="used" {...where} />
      <Boxes ids={selected} kind="selected" {...where} />
      <Boxes ids={pointed} kind="hovered" {...where} />
    </>
  );
}

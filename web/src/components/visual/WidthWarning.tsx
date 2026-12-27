import { createContext, useContext } from 'react';
import { MoveHorizontal } from 'lucide-react';

/** The tables and grids that the last check found wider than the page, and how to say it */
export const TooWide = createContext<{ ids: ReadonlySet<number>; label: string }>({ ids: new Set(), label: '' });

/** On a table or a grid of the canvas. It takes no click: the table under it is selected as usual. */
export function WidthWarning({ id, zoom }: { id: number; zoom: number }) {
  const { ids, label } = useContext(TooWide);
  if (!ids.has(id)) return null;
  return (
    <>
      <span aria-hidden className="pointer-events-none absolute inset-0 border-r-2 border-destructive/70" />
      <span style={{ zoom: 1 / zoom }} data-too-wide={id} className="pointer-events-none absolute right-0 top-full z-10 flex items-center gap-1 rounded-b border border-t-0 border-destructive/40 bg-paper px-1.5 font-sans text-detail text-destructive">
        <MoveHorizontal aria-hidden className="size-3" />
        {label}
      </span>
    </>
  );
}

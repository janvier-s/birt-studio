import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Check, X } from 'lucide-react';
import type { Messages } from '../i18n';
import { notesByElement, type Note } from '../lib/annotations';
import { cn, FOCUS_RING } from '../lib/cn';
import { changeNotes } from '../lib/notes-store';
import { reviewText } from '../lib/review-text';
import { Pin, useNotes } from './PdfNotes';
import { Badge } from './ui/badge';
import { IconButton } from './ui/icon-button';

interface Place { element: number; notes: Note[]; top: number; left: number; bottom: number }

const CARD_WIDTH = 256;

/** The notes of the PDF, on the elements they are about. Drawn over the page, so that sizes stay those of the BIRT. */
export function CanvasNotes({ report, version, zoom, scroller, page, onSelect, t }: {
  report: string;
  /** Changes with the BIRT: the elements may have moved */
  version: unknown;
  zoom: number;
  scroller: RefObject<HTMLElement | null>;
  page: RefObject<HTMLElement | null>;
  onSelect: (id: number) => void;
  t: Messages;
}) {
  const notes = useNotes(report);
  const [places, setPlaces] = useState<Place[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const layer = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const [view, sheet] = [scroller.current, page.current];
    const groups = notesByElement(notes);
    if (!view || !sheet || !groups.length) return setPlaces([]);
    const place = () => {
      const from = view.getBoundingClientRect();
      setPlaces(groups.flatMap(({ element, notes: own }) => {
        const box = sheet.querySelector(`[data-element-id="${element}"]`)?.getBoundingClientRect();
        if (!box) return [];
        const top = box.top - from.top + view.scrollTop;
        return [{ element, notes: own, top, left: box.left - from.left + view.scrollLeft, bottom: top + box.height }];
      }));
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(sheet);
    watch.observe(view);
    return () => watch.disconnect();
  }, [notes, version, zoom, scroller, page]);

  useEffect(() => {
    if (open === null) return;
    const outside = (e: PointerEvent) => !layer.current?.contains(e.target as Node) && setOpen(null);
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
    };
  }, [open]);

  const shown = places.find((place) => place.element === open);
  const finish = (id: string) => {
    setProblem('');
    changeNotes(report, (all) => all.map((note) => (note.id === id ? { ...note, state: 'done' } : note))).catch((e: Error) => setProblem(e.message));
  };
  return (
    <div ref={layer} onClick={(e) => e.stopPropagation()}>
      {places.map(({ element, notes: own, top, left }) => (
        <button
          key={element}
          type="button"
          style={{ top, left }}
          aria-expanded={open === element}
          aria-label={`${t.notes.title} ${own.map((note) => note.n).join(', ')}`}
          title={own.map((note) => `${note.n}. ${note.text}`).join('\n')}
          onClick={() => {
            setProblem('');
            setOpen(open === element ? null : element);
            onSelect(element);
          }}
          className={cn('absolute z-10 flex -translate-x-[95%] -translate-y-[60%] cursor-pointer gap-px rounded-full', FOCUS_RING)}
        >
          {own.map((note) => <Pin key={note.id} n={note.n} state={note.state} by={note.by} />)}
        </button>
      ))}
      {shown && (
        <div
          role="dialog"
          aria-label={t.notes.title}
          style={{ width: CARD_WIDTH, top: shown.bottom + 6, left: Math.max(4, Math.min(shown.left, (scroller.current?.scrollLeft ?? 0) + (scroller.current?.clientWidth ?? 0) - CARD_WIDTH - 8)) }}
          className="absolute z-30 max-w-full rounded-card border border-border bg-raised p-2 text-dense text-foreground shadow-float"
        >
          <ul className="space-y-2">
            {shown.notes.map((note, i) => (
              <li key={note.id} className="flex items-start gap-1.5">
                <Pin n={note.n} state={note.state} by={note.by} className="mt-0.5" />
                <span className="min-w-0 flex-1 select-text whitespace-pre-wrap break-words py-0.5">
                  {note.text}
                  {note.by === 'ai' && <Badge title={reviewText().badgeHint} className="ml-1">{reviewText().badge}</Badge>}
                  {note.state === 'sent' && <Badge className="ml-1">{t.notes.sent}</Badge>}
                </span>
                <IconButton label={t.notes.finish} className="size-6 shrink-0" onClick={() => finish(note.id)}><Check aria-hidden /></IconButton>
                {i === 0 && <IconButton label={t.closeDialog} className="size-6 shrink-0" onClick={() => setOpen(null)}><X aria-hidden /></IconButton>}
              </li>
            ))}
          </ul>
          {problem && <p role="alert" className="mt-2 text-destructive">{problem}</p>}
        </div>
      )}
    </div>
  );
}

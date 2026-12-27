import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import type { Messages } from '../i18n';
import { elementOf, notesByElement, pinPlaces, surfaceOf, type Note } from '../lib/annotations';
import { cn, FOCUS_RING } from '../lib/cn';
import { multiText } from '../lib/multi-annot-text';
import { reviewText } from '../lib/review-text';
import { Pin } from './PdfNotes';
import { useReportNotes } from './ReportNotes';
import { Badge } from './ui/badge';
import { IconButton } from './ui/icon-button';

interface Place { element: number; notes: Note[]; top: number; left: number; bottom: number }

const CARD_WIDTH = 288;

/** The notes of every surface, on the elements they are about. Drawn over the page, so that sizes stay those of the BIRT. */
export function CanvasNotes({ version, zoom, scroller, page, onSelect, t }: {
  /** Changes with the BIRT: the elements may have moved */
  version: unknown;
  zoom: number;
  scroller: RefObject<HTMLElement | null>;
  page: RefObject<HTMLElement | null>;
  onSelect: (id: number) => void;
  t: Messages;
}) {
  const { notes, change, edit, dismiss, problem, asked, taken } = useReportNotes();
  const [places, setPlaces] = useState<Place[]>([]);
  const [open, setOpen] = useState<number | null>(null);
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

  // Asked from the list of the notes
  useEffect(() => {
    if (!asked || surfaceOf(asked) !== 'canvas' || !places.some((place) => place.element === elementOf(asked))) return;
    setOpen(elementOf(asked)!);
    taken();
  }, [asked, places]);

  const shown = places.find((place) => place.element === open);
  const pins = pinPlaces(places);
  const finish = (id: string) => void change((all) => all.map((note) => (note.id === id ? { ...note, state: 'done' } : note)));
  return (
    <div ref={layer} onClick={(e) => e.stopPropagation()}>
      {places.map(({ element, notes: own }, i) => (
        <button
          key={element}
          type="button"
          style={pins[i]}
          aria-expanded={open === element}
          aria-label={`${t.notes.title} ${own.map((note) => note.n).join(', ')}`}
          title={own.map((note) => `${note.n}. ${note.text}`).join('\n')}
          onClick={() => {
            dismiss();
            setOpen(open === element ? null : element);
            onSelect(element);
          }}
          className={cn('absolute z-10 flex cursor-pointer gap-px rounded-full', FOCUS_RING)}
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
                  <Badge className="ml-1">{multiText().notes.surfaces[surfaceOf(note)]}</Badge>
                  {note.state === 'sent' && <Badge className="ml-1">{t.notes.sent}</Badge>}
                </span>
                <IconButton label={t.notes.edit} className="size-6 shrink-0" onClick={(e) => { edit(note, e.currentTarget.getBoundingClientRect()); setOpen(null); }}><Pencil aria-hidden /></IconButton>
                <IconButton label={t.notes.remove} className="size-6 shrink-0" onClick={() => void change((all) => all.filter((one) => one.id !== note.id))}><Trash2 aria-hidden /></IconButton>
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

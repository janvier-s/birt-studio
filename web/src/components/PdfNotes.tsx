// The note box and the list follow Oleafly (PdfAnnotationComposer.tsx and PdfAnnotationsPanel.tsx), AGPL-3.0-or-later
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import type { Messages } from '../i18n';
import { api } from '../api';
import { cn, FOCUS_RING } from '../lib/cn';
import { isPdfNote, surfaceOf, type Note } from '../lib/annotations';
import { multiText } from '../lib/multi-annot-text';
import { onNotesChanged } from '../lib/notes-store';
import { reviewText } from '../lib/review-text';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';

/** The notes of a report, whoever changes them */
export function useNotes(report: string | undefined) {
  const [notes, setNotes] = useState<Note[]>([]);
  useEffect(() => {
    setNotes([]);
    if (!report) return;
    let live = true;
    const stop = onNotesChanged(report, setNotes);
    api.notes(report).then((saved) => live && setNotes(saved.notes), () => {});
    return () => {
      live = false;
      stop();
    };
  }, [report]);
  return notes;
}

const FIELD = 'block w-full resize-none rounded-control border border-border bg-field px-2 py-1.5 text-dense text-foreground placeholder:text-muted-foreground';

/** Next to the zone, in the page */
export function NoteComposer({ target, copies, initial = '', problem, tools, onTyped, onSave, onCancel, t }: {
  target: string;
  copies: number;
  /** The words of a note already written */
  initial?: string;
  /** Why the note could not be kept */
  problem?: string;
  tools?: ReactNode;
  /** Whether it holds words that are not saved */
  onTyped?: (unsaved: boolean) => void;
  onSave: (text: string, send: boolean) => void;
  onCancel: () => void;
  t: Messages;
}) {
  const s = t.notes;
  const [text, setText] = useState(initial);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus({ preventScroll: true }), []);
  const ready = text.trim().length > 0;
  return (
    <div role="dialog" aria-label={s.composer} className="w-80 cursor-default rounded-card border border-border bg-raised p-2.5 text-foreground shadow-float">
      <p className="truncate text-detail text-muted-foreground" title={target}>{target}</p>
      <textarea
        ref={field}
        rows={3}
        aria-label={s.composer}
        placeholder={s.placeholder}
        value={text}
        maxLength={4000}
        onChange={(e) => {
          setText(e.target.value);
          onTyped?.(e.target.value.trim() !== initial.trim());
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') onCancel();
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (ready) onSave(text.trim(), false);
          }
        }}
        className={cn(FIELD, FOCUS_RING, 'mt-1.5')}
      />
      {copies > 1 && <p className="mt-1.5 text-detail text-muted-foreground">{s.repeated(copies)}</p>}
      {problem && <p role="alert" className="mt-1.5 text-detail text-destructive">{problem}</p>}
      <div className="mt-2 flex flex-wrap justify-end gap-1.5">
        {tools && <span className="mr-auto flex gap-0.5">{tools}</span>}
        <Button variant="ghost" size="sm" onClick={onCancel}>{t.cancel}</Button>
        <Button variant="outline" size="sm" disabled={!ready} onClick={() => onSave(text.trim(), true)}><Sparkles aria-hidden />{s.sendOne}</Button>
        <Button variant="primary" size="sm" disabled={!ready} onClick={() => onSave(text.trim(), false)}>{initial ? multiText().notes.save : s.add}</Button>
      </div>
    </div>
  );
}

export const Pin = ({ n, state, by, className }: Pick<Note, 'n' | 'state' | 'by'> & { className?: string }) => (
  <span className={cn('grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1 text-[11px] font-semibold tabular-nums', state === 'done' ? 'bg-muted-foreground text-background' : 'bg-kind-media text-background', by && 'flex items-center gap-0.5', className)}>{by && <Sparkles aria-hidden className="size-2.5" />}{n}</span>
);

/** Every note of the report, over the right side of the preview */
export function NotesPanel({ notes, active, missing, canShow, labelOf = (note) => note.label, problem, empty, onGo, onChange, onSend, onClose, t }: {
  notes: Note[];
  active: string | null;
  /** How to write the first note here, when it is not on the PDF */
  empty?: string;
  /** Their target is not there any more */
  missing: Set<string>;
  /** Of a missing one: what it was in is still there. Without it, no */
  canShow?: (note: Note) => boolean;
  /** Its name now, when its lines have moved */
  labelOf?: (note: Note) => string;
  problem: string;
  onGo: (note: Note) => void;
  onChange: (change: (notes: Note[]) => Note[]) => void;
  onSend: (notes: Note[]) => void;
  onClose: () => void;
  t: Messages;
}) {
  const s = t.notes;
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  const open = notes.filter((note) => note.state !== 'done');
  const found = notes.filter((note) => note.by === 'ai' && note.state === 'open').length;
  const done = notes.filter((note) => note.state === 'done');
  // A note already sent goes again only when it is ticked
  const chosen = open.filter((note) => (note.state === 'open') !== left.has(note.id));
  const patch = (id: string, change: Partial<Pick<Note, 'text' | 'state' | 'by'>>) => onChange((all) => all.map((note) => (note.id === id ? { ...note, ...change } : note)));
  function save(note: Note) {
    const text = draft.trim();
    setEditing(null);
    if (text && text !== note.text) patch(note.id, { text, state: 'open', by: undefined });
  }
  const item = (note: Note) => {
    const name = missing.has(note.id) ? `${s.missing} · ${labelOf(note)}` : labelOf(note);
    return (
    <li key={note.id} data-active={note.id === active || undefined} className={cn('min-w-0 rounded-card border p-2', note.id === active ? 'border-primary' : 'border-border')}>
      <div className="flex min-w-0 items-center gap-1.5">
        {note.state !== 'done' && (
          <input
            type="checkbox"
            aria-label={s.include(note.n)}
            title={s.include(note.n)}
            checked={chosen.includes(note)}
            onChange={() => setLeft((old) => {
              const next = new Set(old);
              if (!next.delete(note.id)) next.add(note.id);
              return next;
            })}
            className="shrink-0 accent-primary"
          />
        )}
        <button type="button" onClick={() => onGo(note)} disabled={missing.has(note.id) && !canShow?.(note)} title={missing.has(note.id) ? (isPdfNote(note) ? s.missingHint : multiText().notes.missingHint) : isPdfNote(note) ? s.show : multiText().notes.show} className={cn('flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded text-left text-detail text-muted-foreground enabled:hover:text-foreground disabled:cursor-default', FOCUS_RING)}>
          <Pin n={note.n} state={note.state} by={note.by} />
          <span className="truncate">{name}</span>
        </button>
        <IconButton label={note.state === 'done' ? s.reopen : s.finish} className="size-6 shrink-0" onClick={() => patch(note.id, { state: note.state === 'done' ? 'open' : 'done' })}>
          {note.state === 'done' ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
        </IconButton>
        <IconButton label={s.remove} className="size-6 shrink-0" onClick={() => onChange((all) => all.filter((one) => one.id !== note.id))}><Trash2 aria-hidden /></IconButton>
      </div>
      {/* Under the name: a narrow card has no room beside it */}
      <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
        <Badge>{multiText().notes.surfaces[surfaceOf(note)]}</Badge>
        {note.by === 'ai' && <Badge title={reviewText().badgeHint} className="[&_svg]:size-3"><Sparkles aria-hidden />{reviewText().badge}</Badge>}
        {note.state === 'sent' && <span className="rounded-full bg-fill px-1.5 text-detail text-muted-foreground">{s.sent}</span>}
      </div>
      {editing === note.id ? (
        <textarea
          autoFocus
          rows={3}
          aria-label={s.edit}
          value={draft}
          maxLength={4000}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => save(note)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setEditing(null);
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              save(note);
            }
          }}
          className={cn(FIELD, FOCUS_RING, 'mt-1.5')}
        />
      ) : (
        <button type="button" title={s.edit} onClick={() => { setDraft(note.text); setEditing(note.id); }} className={cn('mt-1 block w-full cursor-text whitespace-pre-wrap rounded px-0.5 [overflow-wrap:anywhere] text-left text-dense hover:bg-fill', note.state === 'done' && 'text-muted-foreground line-through', FOCUS_RING)}>
          {note.text}
        </button>
      )}
    </li>
    );
  };
  return (
    <aside aria-label={s.title} className="absolute inset-y-0 right-0 z-20 flex w-72 max-w-[calc(100%-16px)] flex-col border-l border-border bg-background shadow-float">
      <header className="flex h-9 shrink-0 items-center gap-2 border-b border-border pl-3 pr-1.5">
        <h2 className="text-dense font-medium">{s.title}</h2>
        <span className="flex-1" />
        <IconButton label={t.closeDialog} onClick={onClose}><X aria-hidden /></IconButton>
      </header>
      {problem && <p role="alert" className="border-b border-border px-3 py-2 text-dense text-destructive">{problem}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {!notes.length && <p className="p-2 text-dense text-muted-foreground">{empty ?? s.empty}</p>}
        <ul ref={list} className="space-y-2">{open.map(item)}</ul>
        {done.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer rounded px-1 text-detail text-muted-foreground">{s.done} ({done.length})</summary>
            <ul className="mt-2 space-y-2">{done.map(item)}</ul>
          </details>
        )}
      </div>
      {open.length > 0 && (
        <footer className="shrink-0 border-t border-border p-2">
          <Button variant="primary" size="sm" className="w-full" disabled={!chosen.length} onClick={() => { onSend(chosen); setLeft(new Set()); }}>
            <Sparkles aria-hidden />{s.send(chosen.length)}
          </Button>
          {found > 0 && (
            <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => onChange((all) => all.filter((note) => note.by !== 'ai' || note.state !== 'open'))}>
              <Trash2 aria-hidden />{reviewText().removeAll(found)}
            </Button>
          )}
        </footer>
      )}
    </aside>
  );
}

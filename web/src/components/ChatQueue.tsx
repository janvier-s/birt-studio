import { ChevronDown, ChevronUp, Pencil, X } from 'lucide-react';
import type { ChatQueue as Queue } from '../lib/chat-queue';
import { previewExtrasText } from '../lib/preview-extras-text';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';

interface Props {
  queue: Queue;
  /** False while an answer is coming, or when nobody can answer */
  canResume: boolean;
  onResume: () => void;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, by: 1 | -1) => void;
}

/** The messages that wait for the end of the answer, above the message box */
export function ChatQueue({ queue: { items, paused }, canResume, onResume, onEdit, onRemove, onMove }: Props) {
  const s = previewExtrasText().queue;
  if (!items.length) return null;
  return (
    <section aria-label={paused ? s.paused(items.length) : s.title(items.length)} data-testid="chat-queue" className="mx-3 mb-2 shrink-0 space-y-1 rounded-card border border-border bg-surface/60 p-1.5">
      <div className="flex min-h-6 items-center gap-2 px-1 text-detail text-muted-foreground">
        <span className="shrink-0 font-medium text-foreground" role="status">{paused ? s.paused(items.length) : s.title(items.length)}</span>
        <span className="min-w-0 flex-1 truncate">{paused ? s.pausedHint : s.hint}</span>
        {paused && <Button variant="outline" size="sm" disabled={!canResume} onClick={onResume}>{s.resume}</Button>}
      </div>
      <ol className="max-h-32 space-y-1 overflow-y-auto">
        {items.map((m, i) => (
          <li key={m.id} className="flex h-7 items-center rounded-card bg-fill pl-2 pr-0.5 text-dense text-foreground">
            <span className="min-w-0 flex-1 truncate" title={m.text}>{m.text}</span>
            {(m.refs.length > 0 || m.files.length > 0) && (
              <span className="shrink-0 px-1.5 text-detail text-muted-foreground">
                {[m.refs.length > 0 && s.refs(m.refs.length), m.files.length > 0 && s.files(m.files.length)].filter(Boolean).join(' · ')}
              </span>
            )}
            {items.length > 1 && (
              <>
                <IconButton label={s.earlier} className="size-6 shrink-0" disabled={i === 0} onClick={() => onMove(m.id, -1)}><ChevronUp aria-hidden /></IconButton>
                <IconButton label={s.later} className="size-6 shrink-0" disabled={i === items.length - 1} onClick={() => onMove(m.id, 1)}><ChevronDown aria-hidden /></IconButton>
              </>
            )}
            <IconButton label={s.edit} className="size-6 shrink-0" onClick={() => onEdit(m.id)}><Pencil aria-hidden /></IconButton>
            <IconButton label={s.remove} className="size-6 shrink-0" onClick={() => onRemove(m.id)}><X aria-hidden /></IconButton>
          </li>
        ))}
      </ol>
    </section>
  );
}

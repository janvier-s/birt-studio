import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn, FOCUS_RING } from '../lib/cn';
import type { OutlineEntry } from '../lib/pdf-outline';
import { previewExtrasText } from '../lib/preview-extras-text';

/** The table of contents of the PDF, on the left of its pages */
export function PdfOutline({ entries, onGo }: { entries: readonly OutlineEntry[]; onGo: (dest: unknown) => void }) {
  const s = previewExtrasText().outline;
  return (
    <nav aria-label={s.title} data-testid="pdf-outline" className="w-56 max-w-[45%] shrink-0 overflow-y-auto border-r border-border bg-background py-2 text-dense">
      <Entries entries={entries} depth={0} onGo={onGo} />
    </nav>
  );
}

function Entries({ entries, depth, onGo }: { entries: readonly OutlineEntry[]; depth: number; onGo: (dest: unknown) => void }) {
  return <ul>{entries.map((entry, i) => <Entry key={i} entry={entry} depth={depth} onGo={onGo} />)}</ul>;
}

function Entry({ entry, depth, onGo }: { entry: OutlineEntry; depth: number; onGo: (dest: unknown) => void }) {
  const s = previewExtrasText().outline;
  const [open, setOpen] = useState(depth < 1);
  const name = entry.title || s.untitled;
  return (
    <li>
      <div className="flex items-center px-1 hover:bg-fill" style={{ paddingLeft: 4 + depth * 12 }}>
        {entry.items.length > 0 ? (
          <button type="button" aria-expanded={open} aria-label={open ? s.collapse(name) : s.expand(name)} onClick={() => setOpen(!open)} className={cn('grid size-5 shrink-0 cursor-pointer place-items-center rounded-control text-muted-foreground', FOCUS_RING)}>
            <ChevronRight aria-hidden className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
          </button>
        ) : (
          <span aria-hidden className="size-5 shrink-0" />
        )}
        <button type="button" title={name} disabled={entry.dest == null} onClick={() => onGo(entry.dest)} className={cn('min-w-0 flex-1 cursor-pointer truncate rounded-control px-1 py-1 text-left text-foreground disabled:cursor-default disabled:text-muted-foreground', FOCUS_RING)}>
          {name}
        </button>
      </div>
      {open && entry.items.length > 0 && <Entries entries={entry.items} depth={depth + 1} onGo={onGo} />}
    </li>
  );
}

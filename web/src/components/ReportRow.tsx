// Layout adapted from Oleafly (src/components/library/ProjectCollection.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { FileText } from 'lucide-react';
import { cn, FOCUS_RING } from '../lib/cn';

/** Today by its time, another day by its date */
function when(time: number, lang: string) {
  const date = new Date(time);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(lang, { day: 'numeric', month: 'short', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

/** One report of the open dialog: its name, its folder, its date, and why it did not open */
export function ReportRow({ name, folder, path, time, lang, error, detail, onOpen }: {
  name: string;
  folder: string;
  path: string;
  time?: number;
  lang: string;
  error?: string;
  detail?: string;
  onOpen: () => void;
}) {
  return (
    <div className={cn('rounded-control', error && 'bg-destructive/10')}>
      <button
        type="button"
        title={path}
        onClick={onOpen}
        className={cn('flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-control px-2 py-1 text-left', !error && 'hover:bg-selected', FOCUS_RING, 'focus-visible:-outline-offset-2')}
      >
        <FileText aria-hidden className="size-4 shrink-0 text-primary" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-dense font-medium">{name}</span>
          {folder && <span className="truncate text-detail text-muted-foreground">{folder}</span>}
        </span>
        {time !== undefined && <span className="shrink-0 text-detail text-muted-foreground">{when(time, lang)}</span>}
      </button>
      {error && (
        <p role="alert" title={detail} className="select-text px-2 pb-1.5 pl-8 text-detail text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

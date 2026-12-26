import type { Messages } from '../i18n';
import { cn, FOCUS_RING } from '../lib/cn';
import { firstLine } from '../lib/script-events';

export interface ScriptRow {
  name: string;
  /** When the event runs */
  note?: string;
  code: string;
  unsaved: boolean;
}

/** The script events of the selected element: when each one runs, and the first line of its code. */
export function ScriptList({ rows, active, onPick, t }: { rows: ScriptRow[]; active: string; onPick: (name: string) => void; t: Messages }) {
  return (
    <ul aria-label={t.scriptEvents} className="max-h-[40%] shrink-0 space-y-px overflow-y-auto border-b border-border p-1">
      {rows.map(({ name, note, code, unsaved }) => {
        const preview = firstLine(code);
        return (
          <li key={name}>
            <button
              type="button"
              aria-current={name === active || undefined}
              onClick={() => onPick(name)}
              className={cn(
                'block w-full cursor-pointer rounded-control px-2 py-1 text-left',
                name === active ? 'bg-selected' : 'hover:bg-fill',
                FOCUS_RING,
              )}
            >
              <span className="flex flex-wrap items-baseline gap-x-2 text-dense">
                <span className={cn('font-mono', preview ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                  {name}
                  {unsaved && <span title={t.unsavedDraft} className="text-warning"> *</span>}
                </span>
                {note && <span className="min-w-0 text-detail text-muted-foreground">{note}</span>}
              </span>
              {preview && <code className="block truncate font-mono text-detail text-link">{preview}</code>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

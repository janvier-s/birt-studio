// Adapted from Oleafly (src/features/settings, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Messages } from '../../i18n';
import { cn, FOCUS_RING } from '../../lib/cn';
import { IconButton } from '../ui/icon-button';

/** One card for what belongs together. Its rows are parted by thin lines. */
export const GROUP_CARD = 'shrink-0 divide-y divide-border rounded-card border border-border bg-background';

/** The title of a part of a page. The search and the links to the settings find it by its text. */
export function SettingHeading({ children, hint, aside }: { children: string; hint?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-end justify-between gap-x-4 gap-y-1.5">
      <div className="min-w-0">
        <h3 data-setting={children} className="scroll-mt-4 text-ui font-semibold text-foreground">{children}</h3>
        {hint && <p className="mt-0.5 text-detail text-muted-foreground">{hint}</p>}
      </div>
      {aside}
    </div>
  );
}

/** Settings that belong together: a title, and one card with a row for each */
export function SettingGroup({ title, hint, aside, children }: { title?: string; hint?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex shrink-0 flex-col gap-2.5">
      {title && <SettingHeading hint={hint} aside={aside}>{title}</SettingHeading>}
      <div className={GROUP_CARD}>{children}</div>
    </section>
  );
}

/** One setting, inside a group: its name, one line of help, its control on the right, and what needs the full width below. */
export function SettingRow({ title, icon, hint, control, children }: { title: string; icon?: ReactNode; hint?: ReactNode; control?: ReactNode; children?: ReactNode }) {
  return (
    <div data-setting={title} className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="min-w-48 flex-1">
          <div className="flex items-center gap-2 text-dense font-medium text-foreground">{icon}{title}</div>
          {hint && <div className="mt-0.5 text-detail text-muted-foreground">{hint}</div>}
        </div>
        {control}
      </div>
      {children && <div className="mt-2.5">{children}</div>}
    </div>
  );
}

/** A folder of the computer, with a button to copy it */
export function CopyPath({ label: name, path, t }: { label?: string; path: string; t: Messages }) {
  const [copied, setCopied] = useState(false);
  const label = copied ? t.settings.copied : t.settings.copy;
  return (
    <div className="flex items-center gap-2 rounded-control bg-fill py-0.5 pl-2.5 pr-0.5">
      {name && <span className="shrink-0 text-detail text-muted-foreground">{name}</span>}
      <code className="min-w-0 flex-1 select-text font-mono [overflow-wrap:anywhere] text-detail text-foreground">{path}</code>
      <IconButton label={label} onClick={() => void navigator.clipboard.writeText(path).then(() => setCopied(true))}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      </IconButton>
      <span role="status" className="sr-only">{copied && t.settings.copied}</span>
    </div>
  );
}

export function Switch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-default disabled:opacity-50', checked ? 'bg-primary' : 'bg-muted-foreground/40', FOCUS_RING)}
    >
      <span aria-hidden className={cn('absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-sm transition-transform', checked && 'translate-x-4')} />
    </button>
  );
}

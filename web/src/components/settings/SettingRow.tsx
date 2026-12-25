// Adapted from Oleafly (src/features/settings, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import type { ReactNode } from 'react';
import { cn, FOCUS_RING } from '../../lib/cn';

/** One setting: its name, one line of help, its control on the right, and what needs the full width below. */
export function SettingRow({ title, icon, hint, control, children }: { title: ReactNode; icon?: ReactNode; hint?: ReactNode; control?: ReactNode; children?: ReactNode }) {
  return (
    <div data-setting={typeof title === 'string' ? title : undefined} className="rounded-card border border-border bg-background px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-48 flex-1">
          <div className="flex items-center gap-2 text-dense font-medium text-foreground">{icon}{title}</div>
          {hint && <p className="text-detail text-muted-foreground">{hint}</p>}
        </div>
        {control}
      </div>
      {children && <div className="mt-2.5">{children}</div>}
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

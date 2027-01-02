// Adapted from Oleafly (src/components/ui/field.tsx and input.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { FieldHelp } from './field-help';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn, FOCUS_RING } from '../../lib/cn';

export const CONTROL_CLASS = `h-7 w-full min-w-0 rounded-control border border-border bg-field px-2 text-dense text-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-warning aria-invalid:ring-1 aria-invalid:ring-warning ${FOCUS_RING}`;

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(CONTROL_CLASS, className)} {...props} />;
}

/** A label with its control. `inline` puts them on one row, when the container (`@container`) is wide enough. */
export function Field({ label, help, hint, inline = false, className, children }: {
  label: ReactNode;
  help?: string;
  hint?: ReactNode;
  inline?: boolean;
  className?: string;
  children: (id: string, describedBy?: string) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const field = (
    <div className={cn(inline ? 'grid items-center gap-x-2 gap-y-1 @min-[320px]:grid-cols-[minmax(80px,140px)_1fr] @min-[320px]:gap-y-0.5' : 'flex flex-col gap-1', className)}>
      <label htmlFor={id} className="truncate text-dense font-medium text-foreground">{label}</label>
      {children(id, hintId)}
      {hint && <p id={hintId} className={cn('text-detail text-muted-foreground', inline && '@min-[320px]:col-start-2')}>{hint}</p>}
    </div>
  );
  return help ? <FieldHelp text={help}>{field}</FieldHelp> : field;
}

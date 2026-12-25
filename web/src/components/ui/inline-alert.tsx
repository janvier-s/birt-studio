// Adapted from Oleafly (src/components/ui/inline-alert.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { cn } from '../../lib/cn';

const TONE = {
  destructive: { box: 'border-destructive/40 bg-destructive/5', text: 'text-destructive' },
  warning: { box: 'border-warning/40 bg-warning/5', text: 'text-warning' },
} as const;

/** A message in the page: a plain sentence, more words under it, and buttons. */
export function InlineAlert({ title, children, actions, tone = 'destructive', className }: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  tone?: keyof typeof TONE;
  className?: string;
}) {
  return (
    <div role="alert" className={cn('flex items-start gap-2 rounded-card border px-3 py-2 text-dense', TONE[tone].box, className)}>
      <AlertTriangle aria-hidden className={cn('mt-0.5 size-4 shrink-0', TONE[tone].text)} />
      <div className="min-w-0 flex-1 select-text">
        <p className={cn('break-words font-medium', TONE[tone].text)}>{title}</p>
        {children && <div className="mt-0.5 break-words text-muted-foreground">{children}</div>}
        {actions && <div className="mt-2 flex flex-wrap gap-1.5">{actions}</div>}
      </div>
    </div>
  );
}

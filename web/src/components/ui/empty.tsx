// Adapted from Oleafly (src/components/ui/empty.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import type { ReactNode } from 'react';
import { Spinner } from './spinner';
import { cn } from '../../lib/cn';

/** What a place shows when it has nothing to show, and what to do about it. */
export function EmptyState({ icon, title, description, children, compact = false, alert = false, className }: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Buttons */
  children?: ReactNode;
  compact?: boolean;
  /** Read out at once: something went wrong */
  alert?: boolean;
  className?: string;
}) {
  return (
    <div role={alert ? 'alert' : undefined} className={cn('flex flex-col items-center justify-center gap-3 p-6 text-center', compact && 'gap-2 p-4', className)}>
      {icon && (
        <span aria-hidden className={cn('flex items-center justify-center rounded-card border border-border bg-fill text-muted-foreground', compact ? 'size-9 [&_svg]:size-4' : 'size-12 [&_svg]:size-6')}>
          {icon}
        </span>
      )}
      <div>
        <p className={cn('font-medium text-foreground', compact ? 'text-dense' : 'text-ui')}>{title}</p>
        {description && <p className={cn('mt-1 max-w-sm text-muted-foreground', compact ? 'text-detail' : 'text-dense')}>{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function LoadingState({ label, className }: { label: ReactNode; className?: string }) {
  return (
    <div role="status" className={cn('flex h-full items-center justify-center gap-2 text-dense text-muted-foreground', className)}>
      <Spinner />
      {label}
    </div>
  );
}

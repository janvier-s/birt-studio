// Adapted from Oleafly (src/components/ui/section-heading.tsx and collapsible-section.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import type { ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Badge } from './badge';
import { cn, FOCUS_RING } from '../../lib/cn';

export const SECTION_TITLE_CLASS = 'text-[11.5px] font-semibold uppercase tracking-wider';

/** 36px title of a section. With `onToggle`, it folds the section. */
export function SectionTitle({ children, icon, count, open, onToggle, actions, className }: {
  children: ReactNode;
  icon?: ReactNode;
  count?: number;
  open?: boolean;
  onToggle?: () => void;
  actions?: ReactNode;
  className?: string;
}) {
  const body = (
    <>
      {onToggle && (open ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />)}
      {icon}
      <span className={cn('truncate', SECTION_TITLE_CLASS)}>{children}</span>
      {count !== undefined && <Badge>{count}</Badge>}
    </>
  );
  const row = 'flex min-w-0 flex-1 items-center gap-1.5 self-stretch px-2 text-left [&_svg]:size-3.5 [&_svg]:shrink-0';
  return (
    <div className={cn('flex h-9 shrink-0 items-center gap-1 pr-1 text-foreground', className)}>
      {onToggle ? (
        <button type="button" aria-expanded={open} onClick={onToggle} className={cn(row, 'cursor-pointer', FOCUS_RING, 'focus-visible:-outline-offset-2')}>
          {body}
        </button>
      ) : (
        <h3 className={row}>{body}</h3>
      )}
      {actions}
    </div>
  );
}

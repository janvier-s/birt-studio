// Adapted from Oleafly (src/components/ui/tree-row.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import type { ComponentProps, ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn, FOCUS_RING } from '../../lib/cn';
import { treeIndent } from '../../lib/report-tree';

type Props = Omit<ComponentProps<'div'>, 'onToggle'> & {
  depth: number;
  selected?: boolean;
  /** Given only for a row with children */
  expanded?: boolean;
  onToggle?: () => void;
  icon?: ReactNode;
  label: ReactNode;
  meta?: ReactNode;
  /** In a narrow panel the end of the row gives way, not the name */
  labelFirst?: boolean;
};

/** One row of a tree (`role="tree"` on the parent). Enter and space click it, left and right fold it. */
export function TreeRow({ depth, selected, expanded, onToggle, icon, label, meta, labelFirst, className, onKeyDown, ...props }: Props) {
  const foldable = expanded !== undefined;
  return (
    <div
      role="treeitem"
      tabIndex={selected ? 0 : -1}
      aria-level={depth + 1}
      aria-selected={selected}
      aria-expanded={expanded}
      style={{ paddingLeft: treeIndent(depth) }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.defaultPrevented) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.currentTarget.click();
        } else if (foldable && ((e.key === 'ArrowRight' && !expanded) || (e.key === 'ArrowLeft' && expanded))) {
          e.preventDefault();
          onToggle?.();
        }
      }}
      className={cn(
        'mx-1 flex h-7 cursor-pointer select-none items-center gap-1.5 rounded-control pr-2 text-dense text-foreground',
        selected ? 'bg-selected font-medium' : 'hover:bg-fill',
        FOCUS_RING,
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        onClick={(e) => {
          if (!foldable) return;
          e.stopPropagation();
          onToggle?.();
        }}
        className="flex size-4 shrink-0 items-center justify-center text-muted-foreground"
      >
        {foldable && (expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />)}
      </span>
      {icon && <span aria-hidden className="shrink-0 [&_svg]:size-4">{icon}</span>}
      <span className={cn('min-w-0 truncate overflow-clip', labelFirst ? 'flex-auto' : 'flex-1')}>{label}</span>
      {meta && <span className={cn('font-mono text-detail', labelFirst ? 'min-w-6 shrink-[99] overflow-hidden' : 'shrink-0', selected ? 'text-foreground' : 'text-muted-foreground')}>{meta}</span>}
    </div>
  );
}

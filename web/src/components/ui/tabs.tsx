// Adapted from Oleafly (src/components/ui/tabs.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Badge } from './badge';
import { cn, FOCUS_RING } from '../../lib/cn';

export interface Tab<Value extends string> {
  value: Value;
  label: string;
  icon?: ReactNode;
  count?: number;
}

/** Tabs with an accent line under the chosen one. `idBase` links a tab to its panel: `${idBase}-panel-${value}`. */
export function Tabs<Value extends string>({ value, onValueChange, tabs, label, idBase, className }: {
  value: Value;
  onValueChange: (value: Value) => void;
  tabs: readonly Tab<Value>[];
  label: string;
  idBase?: string;
  className?: string;
}) {
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const chosen = tabs.findIndex((t) => t.value === value);

  function onKeyDown(event: KeyboardEvent) {
    const n = tabs.length;
    const to: Record<string, number> = { ArrowRight: (chosen + 1) % n, ArrowLeft: (chosen - 1 + n) % n, Home: 0, End: n - 1 };
    const next = to[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onValueChange(tabs[next].value);
    items.current[next]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cn('flex min-w-0 items-stretch gap-1 overflow-x-auto', className)}>
      {tabs.map((tab, i) => {
        const selected = i === chosen;
        return (
          <button
            key={tab.value}
            ref={(node) => { items.current[i] = node; }}
            type="button"
            role="tab"
            id={idBase && `${idBase}-tab-${tab.value}`}
            aria-controls={idBase && `${idBase}-panel-${tab.value}`}
            aria-selected={selected}
            tabIndex={i === Math.max(chosen, 0) ? 0 : -1}
            onClick={() => onValueChange(tab.value)}
            className={cn(
              'flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 border-b-[3px] px-2 text-dense font-medium transition-colors [&_svg]:size-4 -outline-offset-2',
              selected ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
              FOCUS_RING,
              'focus-visible:-outline-offset-2',
            )}
          >
            {tab.icon}
            {tab.label}
            {tab.count !== undefined && <Badge>{tab.count}</Badge>}
          </button>
        );
      })}
    </div>
  );
}

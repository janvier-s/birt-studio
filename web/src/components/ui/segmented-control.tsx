// Adapted from Oleafly (src/components/ui/segmented-control.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Tooltip } from './tooltip';
import { cn, FOCUS_RING } from '../../lib/cn';

export interface SegmentedOption<Value extends string> {
  value: Value;
  label: string;
  icon?: ReactNode;
  tooltip?: string;
  /** Colours of the chosen option, instead of the solid ones */
  chosenClass?: string;
}

/** A choice between 2 to 6 options. Arrows, Home and End move the choice. */
export function SegmentedControl<Value extends string>({ value, onValueChange, options, label, className, compact, equal, disabled }: {
  value: Value;
  onValueChange: (value: Value) => void;
  options: readonly SegmentedOption<Value>[];
  label: string;
  className?: string;
  /** In a narrow container (`@container`), only the chosen option keeps its text */
  compact?: boolean;
  /** Every option takes an equal share of the control width */
  equal?: boolean;
  disabled?: boolean;
}) {
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const chosen = options.findIndex((o) => o.value === value);

  function onKeyDown(event: KeyboardEvent) {
    if (disabled) return;
    const last = options.length - 1;
    const to: Record<string, number> = {
      ArrowRight: chosen >= last ? 0 : chosen + 1,
      ArrowDown: chosen >= last ? 0 : chosen + 1,
      ArrowLeft: chosen <= 0 ? last : chosen - 1,
      ArrowUp: chosen <= 0 ? last : chosen - 1,
      Home: 0,
      End: last,
    };
    const next = to[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onValueChange(options[next].value);
    items.current[next]?.focus();
  }

  return (
    <div role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} onKeyDown={onKeyDown} className={cn('flex shrink-0 gap-0.5 rounded-full bg-fill p-0.5', disabled && 'opacity-60', className)}>
      {options.map((option, i) => {
        const checked = i === chosen;
        const item = (
          <button
            key={option.value}
            ref={(node) => { items.current[i] = node; }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.label}
            tabIndex={i === Math.max(chosen, 0) ? 0 : -1}
            disabled={disabled}
            onClick={() => onValueChange(option.value)}
            className={cn(
              'flex h-6 items-center gap-1.5 rounded-full px-2.5 text-dense font-medium transition-colors [&_svg]:size-3.5',
              equal && 'h-7 min-w-0 flex-1 justify-center',
              disabled ? 'cursor-default' : 'cursor-pointer',
              checked ? (option.chosenClass ?? 'bg-primary text-primary-foreground') : 'text-muted-foreground hover:text-foreground',
              FOCUS_RING,
            )}
          >
            {option.icon}
            <span className={cn('truncate', compact && !checked && 'hidden @[30rem]:inline')}>{option.label}</span>
          </button>
        );
        return option.tooltip ? <Tooltip key={option.value} label={option.tooltip}>{item}</Tooltip> : item;
      })}
    </div>
  );
}

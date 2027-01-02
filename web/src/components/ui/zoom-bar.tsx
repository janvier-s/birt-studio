// Adapted from Oleafly (src/components/ui/zoom-bar.tsx and floating-bar.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { Minus, Plus } from 'lucide-react';
import { IconButton } from './icon-button';
import { Button } from './button';
import { Tooltip } from './tooltip';
import { Menu, type MenuEntry } from './menu';
import { cn, FROSTED } from '../../lib/cn';

/** Floating pill: minus, the value (click to reset), plus. */
export function ZoomBar({ value, onStep, onReset, menu, labels, className }: {
  /** When given, the value opens this list instead of resetting */
  menu?: readonly MenuEntry[];
  value: number;
  onStep: (direction: -1 | 1) => void;
  onReset: () => void;
  labels: { bar: string; zoomOut: string; zoomIn: string; reset: string };
  className?: string;
}) {
  return (
    <div role="toolbar" aria-label={labels.bar} className={cn('flex items-center gap-0.5 rounded-full p-0.5', FROSTED, className)}>
      <IconButton label={labels.zoomOut} side="top" className="rounded-full" onClick={() => onStep(-1)}><Minus aria-hidden /></IconButton>
      {menu ? (
        <Menu
          side="top"
          entries={menu}
          trigger={
            <Button variant="ghost" size="sm" className="min-w-14 rounded-full px-1 font-mono text-foreground" aria-label={`${labels.bar} · ${Math.round(value * 100)}%`}>
              {Math.round(value * 100)}%
            </Button>
          }
        />
      ) : (
        <Tooltip label={labels.reset} side="top">
          <Button variant="ghost" size="sm" className="min-w-14 rounded-full px-1 font-mono text-foreground" onClick={onReset}>
            {Math.round(value * 100)}%
          </Button>
        </Tooltip>
      )}
      <IconButton label={labels.zoomIn} side="top" className="rounded-full" onClick={() => onStep(1)}><Plus aria-hidden /></IconButton>
    </div>
  );
}

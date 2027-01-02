// Adapted from Oleafly (src/components/ui/tooltip-icon-button.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import type { ReactNode } from 'react';
import { Button, type ButtonProps } from './button';
import { Tooltip } from './tooltip';
import { useToolbarLabels } from './toolbar-labels';
import { cn } from '../../lib/cn';

export type IconButtonProps = Omit<ButtonProps, 'children' | 'title' | 'size' | 'aria-label'> & {
  /** Name of the action: the tooltip and the accessible name */
  label: string;
  /** Shown under the icon when toolbar labels are on. `false` keeps the button to its icon. Defaults to `label`. */
  caption?: string | false;
  side?: 'top' | 'bottom' | 'left' | 'right';
  /** For a button that switches something on and off */
  pressed?: boolean;
  children: ReactNode;
};

export function IconButton({ label, caption, side, pressed, variant = 'ghost', className, children, ...props }: IconButtonProps) {
  const labels = useToolbarLabels();
  const shown = labels && caption !== false;
  return (
    <Tooltip label={label} side={side}>
      <Button
        variant={variant}
        size={shown ? 'sm' : 'icon'}
        aria-label={label}
        aria-pressed={pressed}
        className={cn(
          pressed && 'bg-selected text-foreground',
          shown && 'h-11 w-auto flex-col gap-0.5 px-1.5 py-1 [&_svg]:size-4',
          className,
        )}
        {...props}
      >
        {children}
        {shown && <span className="max-w-40 truncate text-[10.5px] leading-[1.15] font-medium">{caption ?? label}</span>}
      </Button>
    </Tooltip>
  );
}

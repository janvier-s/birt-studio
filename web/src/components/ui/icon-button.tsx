// Adapted from Oleafly (src/components/ui/tooltip-icon-button.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import type { ReactNode } from 'react';
import { Button, type ButtonProps } from './button';
import { Tooltip } from './tooltip';
import { cn } from '../../lib/cn';

export type IconButtonProps = Omit<ButtonProps, 'children' | 'title' | 'size' | 'aria-label'> & {
  /** Name of the action: the tooltip and the accessible name */
  label: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  /** For a button that switches something on and off */
  pressed?: boolean;
  children: ReactNode;
};

export function IconButton({ label, side, pressed, variant = 'ghost', className, children, ...props }: IconButtonProps) {
  return (
    <Tooltip label={label} side={side}>
      <Button
        variant={variant}
        size="icon"
        aria-label={label}
        aria-pressed={pressed}
        className={cn(pressed && 'bg-selected text-foreground', className)}
        {...props}
      >
        {children}
      </Button>
    </Tooltip>
  );
}

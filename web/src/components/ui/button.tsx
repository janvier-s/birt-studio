// Adapted from Oleafly (src/components/ui/button.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import type { ComponentProps, ReactNode } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Tooltip } from './tooltip';
import { cn, FOCUS_RING } from '../../lib/cn';

export const buttonVariants = cva(
  `inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-control font-medium transition-colors cursor-pointer disabled:pointer-events-none [&_svg]:shrink-0 ${FOCUS_RING}`,
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-fill disabled:text-muted-foreground',
        secondary: 'bg-fill text-foreground hover:bg-selected disabled:opacity-50',
        outline: 'border border-border bg-background text-foreground hover:bg-fill disabled:opacity-50',
        ghost: 'text-muted-foreground hover:bg-fill hover:text-foreground disabled:opacity-50',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90 disabled:bg-fill disabled:text-muted-foreground',
      },
      size: {
        sm: 'h-7 px-2.5 text-dense [&_svg]:size-3.5',
        default: 'h-8 px-3 text-ui [&_svg]:size-4',
        icon: 'size-7 [&_svg]:size-4',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'default' },
  },
);

export type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants> & {
  asChild?: boolean;
  /** Hover and Tab focus help, shown with the same tooltip as icon buttons */
  tooltip?: ReactNode;
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
  /** Wider room for a longer help text */
  tooltipWide?: boolean;
};

export function Button({ className, variant, size, asChild = false, type, tooltip, tooltipSide, tooltipWide, ...props }: ButtonProps) {
  const Tag = asChild ? Slot : 'button';
  const button = <Tag type={asChild ? undefined : (type ?? 'button')} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
  return tooltip ? <Tooltip label={tooltip} side={tooltipSide} wide={tooltipWide}>{button}</Tooltip> : button;
}

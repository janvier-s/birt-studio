import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';
import { CONTROL_CLASS } from './field';
import { cn } from '../../lib/cn';

/** The list of the system, which already works from the keyboard, in the look of the fields. */
export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <span className={cn('relative inline-flex w-full min-w-0', className)}>
      <select className={cn(CONTROL_CLASS, 'cursor-pointer appearance-none pr-7')} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
    </span>
  );
}

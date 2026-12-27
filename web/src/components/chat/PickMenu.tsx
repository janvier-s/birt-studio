import { type ReactNode } from 'react';
import { Button } from '../ui/button';
import { Menu, type MenuEntry } from '../ui/menu';
import { cn } from '../../lib/cn';

/** A picker of the message box: a button that says what it holds, and a menu that opens upward. */
export function PickMenu({ icon, label, title, entries, className }: {
  icon?: ReactNode;
  label: string;
  title: string;
  entries: MenuEntry[];
  className?: string;
}) {
  return (
    <Menu
      side="top"
      align="start"
      entries={entries}
      trigger={
        <Button variant="ghost" size="sm" title={title} aria-label={title} className={cn('min-w-0 shrink gap-1 px-1.5', className)}>
          {icon}
          <span className="truncate">{label}</span>
        </Button>
      }
    />
  );
}

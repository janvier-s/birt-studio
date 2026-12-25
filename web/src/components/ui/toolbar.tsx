// Adapted from Oleafly (src/components/ui/toolbar-overflow.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { IconButton } from './icon-button';
import { Menu, type MenuEntry } from './menu';
import { cn } from '../../lib/cn';

export type ToolbarItem = Omit<MenuEntry, 'icon'> & {
  icon: ReactNode;
  /** For a button that switches something on and off */
  pressed?: boolean;
};

const BUTTON = 28;
const GAP = 2;

interface Props {
  label: string;
  moreLabel: string;
  /** Always shown, on the left */
  start?: ReactNode;
  /** Icon buttons: those that do not fit, from the last one, go into the "..." menu */
  items: readonly ToolbarItem[];
  /** Entries that are always in the "..." menu */
  menu?: readonly MenuEntry[];
  /** Always shown, on the right */
  end?: ReactNode;
  className?: string;
}

/** A panel bar, 36px high, that stays on one line. */
export function Toolbar({ label, moreLabel, start, items, menu = [], end, className }: Props) {
  const room = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = room.current!;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const slots = Math.floor((width + GAP) / (BUTTON + GAP));
  const all = menu.length === 0 && items.length <= slots;
  const shown = all ? items.length : Math.max(0, Math.min(items.length, slots - 1));
  const hidden: MenuEntry[] = items.slice(shown).map((item) => ({ ...item, checked: item.pressed }));
  const entries = [...hidden, ...menu.map((entry, i) => (i === 0 && hidden.length ? { ...entry, dividerBefore: true } : entry))];

  return (
    <div role="toolbar" aria-label={label} className={cn('flex h-9 shrink-0 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] border-b border-border bg-background px-2', className)}>
      {start}
      <div ref={room} className="flex min-w-7 flex-1 items-center justify-end gap-0.5">
        {items.slice(0, shown).map((item) => (
          <IconButton key={item.id} label={item.label} pressed={item.pressed} disabled={item.disabled} onClick={item.onSelect}>
            {item.icon}
          </IconButton>
        ))}
        {entries.length > 0 && (
          <Menu entries={entries} trigger={<IconButton label={moreLabel}><MoreHorizontal aria-hidden /></IconButton>} />
        )}
      </div>
      {end}
    </div>
  );
}

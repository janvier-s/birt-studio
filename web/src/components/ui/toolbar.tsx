// Adapted from Oleafly (src/components/ui/toolbar-overflow.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { IconButton } from './icon-button';
import { Menu, withKeys, type MenuEntry } from './menu';
import { cn } from '../../lib/cn';

export type ToolbarItem = Omit<MenuEntry, 'icon'> & {
  icon: ReactNode;
  /** For a button that switches something on and off */
  pressed?: boolean;
};

const BUTTON = 28;
const GAP = 2;
/** mx-1 (8px) + w-px (1px) + flex gap (2px) */
const DIVIDER = 11;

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

  const itemWidth = (i: number) => BUTTON + (i > 0 ? GAP : 0) + (i > 0 && items[i].dividerBefore ? DIVIDER : 0);
  const totalWidth = items.reduce((sum, _, i) => sum + itemWidth(i), 0);
  const fitsAll = menu.length === 0 && totalWidth <= width;
  let shown = items.length;
  if (!fitsAll) {
    const budget = width - BUTTON;
    let used = 0;
    shown = 0;
    for (let i = 0; i < items.length; i++) {
      const next = used + itemWidth(i) + GAP;
      if (next > budget) break;
      used += itemWidth(i);
      shown = i + 1;
    }
  }
  const hidden: MenuEntry[] = items.slice(shown).map((item, i) => ({
    ...item,
    checked: item.pressed,
    dividerBefore: i > 0 && item.dividerBefore,
  }));
  const entries = [...hidden, ...menu.map((entry, i) => (i === 0 && hidden.length ? { ...entry, dividerBefore: true } : entry))];

  return (
    <div role="toolbar" aria-label={label} className={cn('flex h-9 shrink-0 items-center gap-1.5 border-b border-border bg-background px-2', className)}>
      {start}
      <div ref={room} className="flex min-w-7 flex-1 items-center justify-end gap-0.5">
        {items.slice(0, shown).map((item, i) => (
          <Fragment key={item.id}>
            {i > 0 && item.dividerBefore && <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />}
            <IconButton label={withKeys(item)} pressed={item.pressed} disabled={item.disabled} onClick={item.onSelect}>
              {item.icon}
            </IconButton>
          </Fragment>
        ))}
        {entries.length > 0 && (
          <Menu entries={entries} trigger={<IconButton label={moreLabel}><MoreHorizontal aria-hidden /></IconButton>} />
        )}
      </div>
      {end}
    </div>
  );
}

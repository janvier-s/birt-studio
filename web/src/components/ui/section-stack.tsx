// Adapted from Oleafly (src/components/layout/SidebarSectionStack.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { Fragment, useRef, useState, type ReactNode } from 'react';
import { startDrag } from '../../lib/drag';
import { cn } from '../../lib/cn';
import { SectionTitle } from './section-title';

export interface StackSection<Id extends string> {
  id: Id;
  title: string;
  icon: ReactNode;
  count?: number;
  actions?: ReactNode;
  body: ReactNode;
}

const MIN_HEIGHT = 90;
const KEY_STEP = 24;

/** Sections one above the other. The open ones share the height, and a divider moves between two of them. */
export function SectionStack<Id extends string>({ sections, open, onToggle, dividerLabel, storageKey }: {
  sections: readonly StackSection<Id>[];
  open: readonly Id[];
  onToggle: (id: Id) => void;
  dividerLabel: string;
  storageKey: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [shares, setShares] = useState<Partial<Record<string, number>>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
      return Object.fromEntries(Object.entries(saved ?? {}).filter(([, v]) => typeof v === 'number' && v > 0)) as Partial<Record<string, number>>;
    } catch {
      return {};
    }
  });

  /** Reads the heights on screen, and gives a function that moves the border between two sections */
  function mover(above: Id, below: Id) {
    const heights = Object.fromEntries(open.map((id) => [id, root.current!.querySelector<HTMLElement>(`:scope > [data-section="${id}"]`)!.offsetHeight]));
    const pair = heights[above] + heights[below];
    const min = Math.min(MIN_HEIGHT, pair / 2);
    return (dy: number) => {
      const top = Math.max(min, Math.min(pair - min, heights[above] + dy));
      const next = { ...shares, ...heights, [above]: top, [below]: pair - top };
      localStorage.setItem(storageKey, JSON.stringify(next));
      setShares(next);
    };
  }

  // A section never dragged gets the average height of those that were
  const known = open.map((id) => shares[id]).filter((v) => v !== undefined);
  const usual = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;

  return (
    <div ref={root} className="flex min-h-0 flex-1 flex-col">
      {sections.map((section, i) => {
        const isOpen = open.includes(section.id);
        const above = sections.slice(0, i).filter((s) => open.includes(s.id)).pop();
        const aboveShare = above ? shares[above.id] ?? usual : usual;
        const belowShare = shares[section.id] ?? usual;
        const share = Math.round((aboveShare / (aboveShare + belowShare)) * 100);
        return (
          <Fragment key={section.id}>
            {above && isOpen && (
              <div
                role="separator"
                aria-orientation="horizontal"
                aria-label={dividerLabel}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={share}
                aria-valuetext={`${share} %`}
                tabIndex={0}
                onPointerDown={(e) => {
                  const move = mover(above.id, section.id);
                  startDrag(e, (_, dy) => move(dy));
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                  e.preventDefault();
                  mover(above.id, section.id)(e.key === 'ArrowDown' ? KEY_STEP : -KEY_STEP);
                }}
                className="group relative z-10 -my-[5px] flex h-2.5 shrink-0 touch-none cursor-row-resize items-center justify-center outline-none"
              >
                <span className="h-0.5 w-8 rounded-full group-hover:bg-primary group-focus-visible:bg-primary group-active:bg-primary" />
              </div>
            )}
            <SectionTitle
              icon={section.icon}
              count={section.count}
              open={isOpen}
              onToggle={() => onToggle(section.id)}
              actions={section.actions}
              className={cn(i > 0 && 'border-t border-border', isOpen && 'border-b border-border')}
            >
              {section.title}
            </SectionTitle>
            {isOpen && (
              <div data-section={section.id} style={{ flex: `${shares[section.id] ?? usual} 1 0px` }} className="flex min-h-0 flex-col overflow-hidden">
                {section.body}
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

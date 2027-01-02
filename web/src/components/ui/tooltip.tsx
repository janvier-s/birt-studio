// Adapted from Oleafly (src/components/ui/tooltip.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import type { ReactElement, ReactNode } from 'react';
import * as Primitive from '@radix-ui/react-tooltip';
import { usePortalContainer } from './portal';

// Focus given by a window that opens is not someone asking what the button does: only focus moved with the keys is
let movedByKeys = false;
window.addEventListener('keydown', (e) => { if (/^(Tab|Arrow|Home|End)/.test(e.key)) movedByKeys = true; }, true);
window.addEventListener('pointerdown', () => { movedByKeys = false; }, true);

interface Props {
  label: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  /** Wider room for help texts that explain how to edit a field */
  wide?: boolean;
  children: ReactElement;
}

export function Tooltip({ label, side = 'bottom', wide = false, children }: Props) {
  const container = usePortalContainer();
  return (
    <Primitive.Provider delayDuration={400}>
      <Primitive.Root>
        <Primitive.Trigger asChild data-tooltip-trigger="" onFocus={(e) => { if (!movedByKeys) e.preventDefault(); }}>{children}</Primitive.Trigger>
        <Primitive.Portal container={container}>
          <Primitive.Content
            side={side}
            sideOffset={6}
            collisionPadding={8}
            className={`z-[60] rounded-control border border-tooltip-border bg-tooltip text-tooltip-foreground shadow-float ${wide ? 'max-w-[min(20rem,calc(100vw-1rem))] px-3 py-2.5 text-[12.5px] leading-[1.5] text-pretty' : 'max-w-64 px-2 py-1 text-detail'}`}
          >
            {label}
          </Primitive.Content>
        </Primitive.Portal>
      </Primitive.Root>
    </Primitive.Provider>
  );
}

// Adapted from Oleafly (src/components/ui/kbd.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { cn } from '../../lib/cn';
import { keysText } from '../../lib/keys';

/** The shortcut at the right of a menu entry */
export function MenuKeys({ keys, className }: { keys: string; className?: string }) {
  return (
    <span className={cn('ml-3 flex shrink-0 gap-1', className)}>
      {keysText(keys).split(' ').map((chord, i) => (
        <kbd key={i} className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded bg-fill px-1 font-sans text-detail text-muted-foreground">
          {chord}
        </kbd>
      ))}
    </span>
  );
}

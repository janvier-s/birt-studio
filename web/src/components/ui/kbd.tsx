// Adapted from Oleafly (src/components/ui/kbd.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { cn } from '../../lib/cn';

const GLYPH: Record<string, string> = { Cmd: '⌘', Shift: '⇧', Alt: '⌥', Ctrl: '⌃', Enter: '↵', Delete: '⌫' };

/** "Cmd+K Cmd+J" as the Mac writes it: "⌘K ⌘J" */
export const keysText = (keys: string) =>
  keys.split(' ').map((chord) => chord.split('+').map((key) => GLYPH[key] ?? key).join('')).join(' ');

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

// Adapted from Oleafly (src/components/ui/dropdown-menu.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useRef } from 'react';
import type { ReactElement, ReactNode } from 'react';
import * as Primitive from '@radix-ui/react-dropdown-menu';
import { Check } from 'lucide-react';
import { keysText } from '../../lib/keys';
import { MenuKeys } from './kbd';
import { usePortalContainer } from './portal';
import { cn, FROSTED } from '../../lib/cn';

export interface MenuEntry {
  id: string;
  label: string;
  icon?: ReactNode;
  /** "Cmd+K Cmd+J", shown as keys on the right */
  shortcut?: string;
  /** Given for an entry that switches something on and off */
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
  dividerBefore?: boolean;
  /** One line of explanation under the label */
  hint?: string;
  /** Heading shown above this entry */
  group?: ReactNode;
  /** Status shown at the end of an action, without making it a checkbox */
  status?: ReactNode;
  onSelect: () => void;
}

/** The name of a button that also has a menu entry: its tooltip carries the shortcut */
export const withKeys = ({ label, shortcut }: { label: string; shortcut?: string }) => (shortcut ? `${label} (${keysText(shortcut)})` : label);

const ITEM =
  'flex min-h-7 cursor-pointer select-none items-center gap-2 rounded-control px-2 py-1 text-dense text-foreground focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 data-[highlighted]:bg-selected data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0';

/** `trigger` is one button, for example an IconButton. */
export function Menu({ trigger, entries, align = 'end', side, focusAfter }: { trigger: ReactElement; entries: readonly MenuEntry[]; align?: 'start' | 'end'; side?: 'top' | 'bottom'; /** Where the focus goes once an entry is chosen. Without it, back to the button */ focusAfter?: () => void }) {
  const chosen = useRef(false);
  const container = usePortalContainer();
  return (
    <Primitive.Root modal={false}>
      <Primitive.Trigger asChild>{trigger}</Primitive.Trigger>
      <Primitive.Portal container={container}>
        <Primitive.Content
          onCloseAutoFocus={(e) => {
            if (chosen.current && focusAfter) {
              e.preventDefault();
              focusAfter();
            }
            chosen.current = false;
          }}
          align={align} side={side} sideOffset={4} collisionPadding={8} className={cn('z-[60] max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-48 overflow-y-auto rounded-card p-1', FROSTED)}>
          {entries.map((entry) => {
            const body = (
              <>
                {entry.icon}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{entry.label}</span>
                  {entry.hint && <span className="block max-w-72 whitespace-normal text-detail text-muted-foreground">{entry.hint}</span>}
                </span>
                {entry.status}
                {entry.shortcut && <MenuKeys keys={entry.shortcut} />}
              </>
            );
            return (
              <div key={entry.id} role="none">
                {entry.dividerBefore && <Primitive.Separator className="my-1 h-px bg-border" />}
                {entry.group && <Primitive.Label className="px-2 py-1 text-detail font-semibold text-muted-foreground">{entry.group}</Primitive.Label>}
                {entry.checked === undefined ? (
                  <Primitive.Item disabled={entry.disabled} onSelect={() => { chosen.current = true; entry.onSelect(); }} className={cn(ITEM, entry.danger && 'text-destructive')}>
                    {body}
                  </Primitive.Item>
                ) : (
                  <Primitive.CheckboxItem checked={entry.checked} disabled={entry.disabled} onCheckedChange={entry.onSelect} className={ITEM}>
                    {body}
                    <span className="size-4">
                      <Primitive.ItemIndicator><Check aria-hidden /></Primitive.ItemIndicator>
                    </span>
                  </Primitive.CheckboxItem>
                )}
              </div>
            );
          })}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

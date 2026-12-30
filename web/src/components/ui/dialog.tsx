// Adapted from Oleafly (src/components/ui/dialog.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Modal } from '../Modal';
import { IconButton } from './icon-button';
import { cn } from '../../lib/cn';

interface Props {
  title: string;
  closeLabel: string;
  onClose: () => void;
  closeOnBackdrop?: boolean;
  closeDisabled?: boolean;
  footer?: ReactNode;
  /** Size of the window, for example `max-w-3xl` */
  className?: string;
  /** Above other windows, for example `z-[90]` */
  layer?: string;
  children: ReactNode;
}

export function Dialog({ title, closeLabel, onClose, closeDisabled, closeOnBackdrop, footer, className, layer, children }: Props) {
  return (
    <Modal label={title} onClose={closeDisabled ? () => {} : onClose} closeOnBackdrop={closeOnBackdrop} className={layer}>
      <div className={cn('flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-dialog border border-border bg-raised text-foreground shadow-float', className)}>
        <header className="flex items-center justify-between gap-3 border-b border-border py-2 pl-4 pr-2">
          <h2 className="truncate text-ui font-semibold">{title}</h2>
          <IconButton label={closeLabel} disabled={closeDisabled} onClick={onClose}><X aria-hidden /></IconButton>
        </header>
        <div className="min-h-0 flex-1 overflow-auto p-4 text-dense">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3 [&>button]:h-auto [&>button]:min-h-7 [&>button]:max-w-full [&>button]:whitespace-normal [&>button]:py-1 [&>button]:[overflow-wrap:anywhere]">{footer}</footer>}
      </div>
    </Modal>
  );
}

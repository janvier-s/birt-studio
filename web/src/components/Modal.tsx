import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PortalContext } from './ui/portal';
import { actionFor } from '../lib/shortcuts';

interface Props {
  label: string;
  onClose: () => void;
  /** Keys of this dialog. Return true for a key that is dealt with: Escape then does not close. */
  onKey?: (e: KeyboardEvent) => boolean;
  /** Off when a click outside could lose typed text */
  closeOnBackdrop?: boolean;
  className?: string;
  children: ReactNode;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/** Open dialogs, the last one on top */
const stack: HTMLElement[] = [];

/** While it is open, the keyboard belongs to the dialog: the focus stays inside and the shortcuts of the page wait. */
export function Modal({ label, onClose, onKey, closeOnBackdrop = true, className = 'z-50', children }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const backdropDown = useRef(false);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const handlers = useRef({ onClose, onKey });
  handlers.current = { onClose, onKey };

  // Read before the window is drawn: a field that takes the focus by itself does it before the effect below
  const opener = useRef(document.activeElement);

  useEffect(() => {
    const root = rootRef.current!;
    const previous = opener.current;
    const isTop = () => stack.at(-1) === root;
    stack.push(root);
    if (!root.contains(document.activeElement)) root.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isTop()) return;
      const outside = !root.contains(e.target as Node);
      if (outside) {
        // The focused button was disabled or removed, and the browser gave the focus to the page
        root.focus();
        e.stopPropagation();
      }
      // An open menu deals with its own keys: Escape closes the menu, not the dialog
      // So does a shortcut that waits for its new keys
      if ((e.target as Element).closest?.('[role="menu"], [data-recording]')) return;
      if (handlers.current.onKey?.(e)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handlers.current.onClose();
      } else if (e.key === 'Tab') {
        const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
        const from = outside || document.activeElement === root ? null : document.activeElement;
        if (from && from !== (e.shiftKey ? items[0] : items.at(-1))) return;
        e.preventDefault();
        e.stopPropagation();
        (e.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    };
    // Reached after React's own handlers, and before the shortcuts of the page on `window`
    const holdKeys = (e: KeyboardEvent) => {
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') || actionFor(e, 'everywhere') === 'save') e.preventDefault();
      e.stopPropagation();
    };
    const holdFocus = (e: FocusEvent) => {
      if (isTop() && !root.contains(e.target as Node)) root.focus();
    };
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keydown', holdKeys);
    document.addEventListener('focusin', holdFocus);
    return () => {
      stack.splice(stack.indexOf(root), 1);
      window.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keydown', holdKeys);
      document.removeEventListener('focusin', holdFocus);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  return (
    <div
      ref={(node) => {
        rootRef.current = node;
        setRoot(node);
      }}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onPointerDown={(e) => {
        backdropDown.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        // A drag that starts in a field and ends outside is still a click on the backdrop
        const startedOnBackdrop = backdropDown.current;
        backdropDown.current = false;
        if (closeOnBackdrop && startedOnBackdrop && e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 bg-overlay backdrop-blur-sm flex items-center justify-center p-4 outline-none ${className}`}
    >
      <PortalContext.Provider value={root}>{children}</PortalContext.Provider>
    </div>
  );
}

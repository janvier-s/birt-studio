import { useEffect, useRef, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { MenuKeys } from './ui/kbd';

export interface ContextMenuItem {
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  /** For an entry that switches something on and off */
  checked?: boolean;
  onClick: () => void;
}

interface Props {
  x: number;
  y: number;
  title?: string;
  items: ContextMenuItem[];
  onClose: () => void;
}

export function ContextMenu({ x, y, title, items, onClose }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  // The menu takes the keys while it is open, then gives the focus back
  const before = useRef<Element | null>(null);
  const close = () => {
    (before.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    onClose();
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    before.current = document.activeElement;
    menuRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const entries = [...menuRef.current!.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')];
        const now = entries.indexOf(document.activeElement as HTMLElement);
        const next = e.key === 'ArrowDown' ? now + 1 : now < 0 ? entries.length - 1 : now - 1 + entries.length;
        entries[next % entries.length]?.focus();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key !== 'Escape') return;
      // Closes the menu, not the dialog under it
      e.preventDefault();
      e.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    // Not on "scroll": the panels scroll by themselves to the element just selected
    window.addEventListener('wheel', onClose, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('wheel', onClose, true);
    };
  }, [onClose]);

  const maxW = 280;
  const estH = items.length * 28 + items.filter((i) => i.dividerBefore).length * 9 + (title ? 34 : 10);
  const clampedX = Math.max(8, Math.min(window.innerWidth - maxW - 8, x));
  const clampedY = Math.max(8, Math.min(window.innerHeight - estH - 8, y));

  return (
    <div
      ref={menuRef}
      role="menu"
      tabIndex={-1}
      style={{ left: clampedX, top: clampedY }}
      className="fixed z-50 min-w-[205px] max-w-[280px] p-1 rounded-card border border-border bg-raised text-foreground shadow-float text-dense select-none outline-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {title && (
        <div className="px-2 py-1 mb-1 text-detail font-mono text-muted-foreground border-b border-border-soft truncate">
          {title}
        </div>
      )}
      {items.map((item, idx) => (
        <div key={idx}>
          {item.dividerBefore && <div className="my-1 border-t border-border-soft" />}
          <button
            type="button"
            role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={item.checked}
            disabled={item.disabled}
            onClick={() => {
              close();
              item.onClick();
            }}
            className={`w-full flex items-center justify-between gap-3 rounded-control px-2 py-1 min-h-7 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer text-left outline-none focus-visible:bg-selected transition-colors disabled:opacity-40 disabled:pointer-events-none ${
              item.danger
                ? 'text-destructive hover:bg-fill'
                : 'text-foreground hover:bg-selected'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              {item.checked === undefined ? item.icon : <Check aria-hidden className={item.checked ? '' : 'invisible'} />}
              <span className="truncate">{item.label}</span>
            </span>
            {item.shortcut && <MenuKeys keys={item.shortcut} className="ml-0" />}
          </button>
        </div>
      ))}
    </div>
  );
}

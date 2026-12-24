import { useEffect, useRef } from 'react';

export interface ContextMenuItem {
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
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

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onClose, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onClose, true);
    };
  }, [onClose]);

  const maxW = 220;
  const estH = Math.min(400, items.length * 28 + 34);
  const clampedX = Math.max(8, Math.min(window.innerWidth - maxW - 8, x));
  const clampedY = Math.max(8, Math.min(window.innerHeight - estH - 8, y));

  return (
    <div
      ref={menuRef}
      style={{ left: clampedX, top: clampedY }}
      className="fixed z-50 min-w-[205px] max-w-[250px] py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl text-xs select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {title && (
        <div className="px-2.5 py-1 text-[10px] font-mono text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800 truncate">
          {title}
        </div>
      )}
      {items.map((item, idx) => (
        <div key={idx}>
          {item.dividerBefore && <div className="my-1 border-t border-slate-100 dark:border-slate-800" />}
          <button
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onClick();
            }}
            className={`w-full flex items-center justify-between gap-3 px-2.5 py-1.5 text-left transition disabled:opacity-40 disabled:pointer-events-none ${
              item.danger
                ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60'
                : 'text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-200'
            }`}
          >
            <span className="truncate">{item.label}</span>
            {item.shortcut && (
              <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                {item.shortcut}
              </span>
            )}
          </button>
        </div>
      ))}
    </div>
  );
}

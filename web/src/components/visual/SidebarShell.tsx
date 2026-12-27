import { useEffect, useRef, useState } from 'react';
import { startDrag } from '../../lib/drag';
import { cn } from '../../lib/cn';

const SIDEBAR_WIDTH_KEY = 'birt-studio-sidebar-width';

export function SidebarShell({ sidebarRef, narrowWindow, setShowOutline, children }: {
  sidebarRef: React.RefObject<HTMLDivElement | null>;
  narrowWindow: boolean;
  setShowOutline: (open: boolean) => void;
  children: React.ReactNode;
}) {
  const sidebarBoxRef = useRef<HTMLDivElement>(null);
  const [outlineWidth, setOutlineWidth] = useState(() => Number(localStorage.getItem(SIDEBAR_WIDTH_KEY)) || 270);
  // In a narrow window the sidebar lies over the page: Escape or a click elsewhere closes it
  useEffect(() => {
    if (!narrowWindow) return;
    const isOverlay = (el: Element) => el.closest('[role="menu"], [role="dialog"], [data-radix-popper-content-wrapper]') !== null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="menu"], [role="dialog"]') || (e.target as Element).matches?.('input, textarea, select')) return;
      setShowOutline(false);
    };
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element;
      // The button in the header closes it by itself
      if (sidebarBoxRef.current?.contains(el) || el.closest('header') || isOverlay(el)) return;
      setShowOutline(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [narrowWindow, setShowOutline]);

  return (
    <div ref={sidebarBoxRef} data-tour="sidebar" className={cn('flex min-h-0 bg-background text-foreground', narrowWindow && 'absolute inset-y-0 left-0 z-30 shadow-float')}>
      <div ref={sidebarRef} style={{ width: outlineWidth }} className="flex min-h-0 max-w-[calc(60*var(--vw))] shrink-0 flex-col">
        {children}
      </div>

      {/* Width of the sidebar */}
      <div
        onPointerDown={(e) => {
          const startW = sidebarRef.current!.offsetWidth;
          startDrag(e, (dx) => {
            const next = Math.max(190, Math.min(460, startW + dx));
            localStorage.setItem(SIDEBAR_WIDTH_KEY, String(next));
            setOutlineWidth(next);
          });
        }}
        className="relative z-10 w-px shrink-0 touch-none cursor-col-resize bg-border transition-colors after:absolute after:inset-y-0 after:-inset-x-[3px] after:content-[''] hover:bg-primary"
      />
    </div>
  );
}

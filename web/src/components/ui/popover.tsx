import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { IconButton } from './icon-button';
import { Button } from './button';
import { ToolbarLabels } from './toolbar-labels';

/** A button that opens a small panel of controls. Closes on Escape or a click outside. */
export function Popover({ label, icon, text, button, disabled, children }: { label: string; icon?: ReactNode; text?: string; /** Instead of the usual button */ button?: (props: { 'aria-expanded': boolean; onClick: () => void }) => ReactNode; disabled?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ left: 0, top: 0 });
  const host = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const [at, box] = [host.current, panel.current];
    if (!open || !at || !box) return;
    const put = () => {
      const button = at.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = box;
      const above = button.bottom + height + 12 > window.innerHeight && button.top > window.innerHeight / 2;
      setPlace({ left: Math.max(8, Math.min(button.left, window.innerWidth - width - 8)), top: above ? Math.max(8, button.top - height - 4) : button.bottom + 4 });
    };
    put();
    // The content may arrive later
    const watch = new ResizeObserver(put);
    watch.observe(box);
    return () => watch.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (host.current?.contains(e.target as Node)) return;
      // A field removed from the page sends no blur: leave it first, so that what was typed is written
      const at = document.activeElement as HTMLElement | null;
      if (at && panel.current?.contains(at)) at.blur();
      setOpen(false);
    };
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
    };
  }, [open]);

  const toggle = () => setOpen((v) => !v);
  return (
    <div ref={host} className="inline-flex shrink-0">
      {button ? (
        button({ 'aria-expanded': open, onClick: toggle })
      ) : text ? (
        <Button variant="ghost" size="sm" className="px-1.5" aria-expanded={open} disabled={disabled} onClick={toggle}>
          {icon}
          {text}
          <ChevronDown aria-hidden />
        </Button>
      ) : (
        <IconButton label={label} side="bottom" aria-expanded={open} disabled={disabled} onClick={toggle}>
          {icon}
        </IconButton>
      )}
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label={label}
          style={place}
          className={'fixed z-[60] flex w-max max-w-[min(26rem,calc(100*var(--vw)-1rem))] flex-col gap-1.5 rounded-card border border-border bg-raised p-2 shadow-float'}
        >
          <ToolbarLabels.Provider value={false}>{children(() => setOpen(false))}</ToolbarLabels.Provider>
        </div>
      )}
    </div>
  );
}

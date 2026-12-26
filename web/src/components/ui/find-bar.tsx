// Adapted from Oleafly (src/components/ui/find-bar.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { ChevronDown, ChevronRight, ChevronUp, Search, X } from 'lucide-react';
import type { Messages } from '../../i18n';
import { Button } from './button';
import { IconButton } from './icon-button';
import { cn, FROSTED } from '../../lib/cn';
import { actionFor } from '../../lib/shortcuts';

const ICON = 'size-6 [&_svg]:size-3.5';
const BOX = 'flex min-w-0 flex-1 items-center gap-0.5 rounded-control border border-border bg-field pl-1.5 focus-within:border-ring';
const FIELD = 'h-6 w-32 min-w-14 flex-1 bg-transparent px-1 text-dense text-foreground outline-none placeholder:text-muted-foreground';

export interface FindToggle {
  label: string;
  glyph: ReactNode;
  pressed: boolean;
  onToggle: () => void;
}

interface Props {
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  /** "2/14" */
  status: ReactNode;
  stepDisabled?: boolean;
  onStep: (forward: boolean) => void;
  onClose: () => void;
  toggles?: readonly FindToggle[];
  replace?: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    value: string;
    onValueChange: (value: string) => void;
    onReplace: () => void;
    onReplaceAll: () => void;
  };
  inputRef?: Ref<HTMLInputElement>;
  t: Messages;
  className?: string;
}

const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();

/** The find bar of the panels: floating, at the top right of what it searches. */
export function FindBar({ value, onValueChange, label, status, stepDisabled, onStep, onClose, toggles, replace, inputRef, t, className }: Props) {
  const own = useRef<HTMLInputElement>(null);
  const replaceField = useRef<HTMLInputElement>(null);
  const replaceId = useId();
  useEffect(() => own.current?.select(), []);

  const keys = (onEnter: (shift: boolean) => void) => (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      onEnter(e.shiftKey);
    } else if (replace && actionFor(e.nativeEvent, 'code') === 'codeReplace') {
      e.preventDefault();
      e.stopPropagation();
      replace.onOpenChange(true);
      requestAnimationFrame(() => replaceField.current?.focus());
    }
  };

  return (
    <div role="search" className={cn('absolute right-2 top-2 z-20 flex max-w-[calc(100%-1rem)] items-start gap-1 rounded-card p-1.5 text-foreground', FROSTED, className)}>
      {replace && (
        <IconButton
          label={t.findReplaceToggle}
          aria-expanded={replace.open}
          aria-controls={replaceId}
          className={cn(ICON, 'w-5')}
          onClick={() => {
            replace.onOpenChange(!replace.open);
            if (!replace.open) requestAnimationFrame(() => replaceField.current?.focus());
          }}
        >
          {replace.open ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
        </IconButton>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-0.5">
          <div className={BOX}>
            <Search aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
            <input
              ref={(node) => {
                own.current = node;
                if (typeof inputRef === 'function') inputRef(node);
                else if (inputRef) inputRef.current = node;
              }}
              autoFocus
              aria-label={label}
              placeholder={label}
              value={value}
              spellCheck={false}
              onChange={(e) => onValueChange(e.target.value)}
              onKeyDown={keys((shift) => onStep(!shift))}
              className={FIELD}
            />
            {toggles?.map((toggle) => (
              <IconButton key={toggle.label} label={toggle.label} pressed={toggle.pressed} onMouseDown={keepFocus} onClick={toggle.onToggle} className={ICON}>
                {toggle.glyph}
              </IconButton>
            ))}
          </div>
          <span role="status" className="min-w-10 shrink-0 px-1 text-center font-mono text-detail text-muted-foreground">{status}</span>
          <IconButton label={t.findPrevious} disabled={stepDisabled} onMouseDown={keepFocus} onClick={() => onStep(false)} className={ICON}><ChevronUp aria-hidden /></IconButton>
          <IconButton label={t.findNext} disabled={stepDisabled} onMouseDown={keepFocus} onClick={() => onStep(true)} className={ICON}><ChevronDown aria-hidden /></IconButton>
          <IconButton label={t.findClose} onMouseDown={keepFocus} onClick={onClose} className={ICON}><X aria-hidden /></IconButton>
        </div>
        {replace?.open && (
          <div id={replaceId} className="flex min-w-0 flex-wrap items-center gap-1">
            <div className={BOX}>
              <input
                ref={replaceField}
                aria-label={t.findReplaceWith}
                placeholder={t.findReplaceWith}
                value={replace.value}
                spellCheck={false}
                onChange={(e) => replace.onValueChange(e.target.value)}
                onKeyDown={keys(() => replace.onReplace())}
                className={FIELD}
              />
            </div>
            <Button variant="ghost" size="sm" className="h-6 px-1.5" disabled={stepDisabled} onClick={replace.onReplace}>{t.findReplace}</Button>
            <Button variant="ghost" size="sm" className="h-6 px-1.5" disabled={stepDisabled} onClick={replace.onReplaceAll}>{t.findReplaceAll}</Button>
          </div>
        )}
      </div>
    </div>
  );
}

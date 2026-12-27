// Layout adapted from Oleafly (commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { shortSize } from '../../lib/numbers';
import type { RomChoice } from '../../types';
import type { Messages } from '../../i18n';
import { CONTROL_CLASS, Input } from '../ui/field';
import { cn } from '../../lib/cn';

export const EXPRESSION_CLASS = cn(CONTROL_CLASS, 'font-mono');
/** An invisible native control laid over an icon or a swatch, which shows the focus for it. */
export const OVERLAY_HOST =
  'absolute top-1/2 flex -translate-y-1/2 items-center justify-center rounded has-focus-visible:outline-2 has-focus-visible:outline-solid has-focus-visible:outline-ring';

/** The BIRT colour names, to show them in the picker. */
const COLOR_NAMES: Record<string, string> = {
  aqua: '#00ffff', black: '#000000', blue: '#0000ff', fuchsia: '#ff00ff', gray: '#808080', green: '#008000',
  lime: '#00ff00', maroon: '#800000', navy: '#000080', olive: '#808000', orange: '#ffa500', purple: '#800080',
  red: '#ff0000', silver: '#c0c0c0', teal: '#008080', white: '#ffffff', yellow: '#ffff00',
};

/** A field that takes any value and proposes the usual ones; colours also have their picker. */
export function SuggestField({
  value,
  choices,
  isColor,
  disabled,
  placeholder,
  inheritLabel,
  t,
  warning,
  onChange,
  onCommit,
}: {
  warning?: React.ReactNode;
  value: string;
  choices: RomChoice[];
  isColor: boolean;
  disabled?: boolean;
  placeholder?: string;
  inheritLabel: string;
  t: Messages;
  onChange: (text: string) => void;
  onCommit?: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const colorTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(colorTimer.current), []);
  const named = COLOR_NAMES[value.toLowerCase()];
  const known = /^#[0-9a-fA-F]{6}$/.test(value) ? value : named;
  const pick = (text: string) => {
    clearTimeout(colorTimer.current);
    onChange(text);
    onCommit?.(text);
  };

  return (
    <div className="min-w-0"><div className="relative min-w-0">
      {isColor && (
        <span className={cn(OVERLAY_HOST, 'left-2 size-3.5 border border-border')} style={{ background: known }}>
          <input
            type="color"
            disabled={disabled}
            value={known ?? '#000000'}
            aria-label={t.pickColor}
            title={t.pickColor}
            onChange={(e) => {
              const color = e.target.value;
              onChange(color);
              // Dragging in the picker sends dozens of colours: keep one change, one undo step
              clearTimeout(colorTimer.current);
              colorTimer.current = setTimeout(() => onCommit?.(color), 350);
            }}
            className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          />
        </span>
      )}
      <Input
        type="text"
        disabled={disabled}
        value={editing ? value : shortSize(value, document.documentElement.lang)}
        placeholder={placeholder}
        onFocus={() => setEditing(true)}
        onChange={(e) => { clearTimeout(colorTimer.current); onChange(e.target.value); }}
        onBlur={() => {
          setEditing(false);
          onCommit?.(value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onCommit?.(value);
        }}
        className={cn('pr-8', isColor && 'pl-7.5')}
      />
      {/* Not a datalist: it would only propose what matches the value already there */}
      <span className={cn(OVERLAY_HOST, 'right-1 size-5 text-muted-foreground')}>
        <ChevronDown aria-hidden className="size-3.5" />
        <select
          disabled={disabled}
          value="?"
          onChange={(e) => pick(e.target.value)}
          aria-label={t.suggestedValues}
          title={t.suggestedValues}
          className="absolute inset-0 w-full cursor-pointer bg-field text-foreground opacity-0"
        >
          <option value="?" hidden />
          <option value="">{inheritLabel}</option>
          {choices.map((c) => (
            <option key={c.name} value={c.name}>
              {(t.romChoices[c.name] ?? c.label) === c.name ? c.name : `${t.romChoices[c.name] ?? c.label} (${c.name})`}
            </option>
          ))}
        </select>
      </span>
    </div>{warning}</div>
  );
}

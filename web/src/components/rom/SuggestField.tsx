// Layout adapted from Oleafly (commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { shortSize } from '../../lib/numbers';
import { colorHex } from '../../lib/format';
import { romChoiceText } from '../../lib/rom-labels';
import type { RomChoice } from '../../types';
import type { Messages } from '../../i18n';
import { CONTROL_CLASS, Input } from '../ui/field';
import { ColorPicker } from '../ui/color-picker';
import { cn } from '../../lib/cn';

export const EXPRESSION_CLASS = cn(CONTROL_CLASS, 'font-mono');
/** An invisible native control laid over an icon or a swatch, which shows the focus for it. */
export const OVERLAY_HOST =
  'absolute top-1/2 flex -translate-y-1/2 items-center justify-center rounded has-focus-visible:outline-2 has-focus-visible:outline-solid has-focus-visible:outline-ring';

/** The BIRT colour names, to show them in the picker. */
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
  const pick = (text: string) => {
    const next = isColor ? colorHex(text) : text;
    onChange(next);
    onCommit?.(next);
  };

  return (
    <div className="min-w-0"><div className="relative min-w-0">
      {isColor && (
        <span className={cn(OVERLAY_HOST, 'left-2 size-3.5')}>
          <ColorPicker
            className="inline-flex size-full shrink-0"
            value={value}
            label={t.pickColor}
            hexLabel={t.fmt.hex}
            hueLabel={t.pickColorHue}
            areaLabel={t.pickColorArea}
            modeLabel={t.pickColorMode}
            redLabel={t.pickColorRed}
            greenLabel={t.pickColorGreen}
            blueLabel={t.pickColorBlue}
            saturationLabel={t.pickColorSaturation}
            lightnessLabel={t.pickColorLightness}
            disabled={disabled}
            onCommit={pick}
          />
        </span>
      )}
      <Input
        type="text"
        disabled={disabled}
        value={editing ? (isColor ? colorHex(value) : value) : isColor ? colorHex(value) : shortSize(value, document.documentElement.lang)}
        placeholder={placeholder}
        onFocus={() => setEditing(true)}
        onChange={(e) => { onChange(e.target.value); }}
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
          className="absolute inset-0 w-full cursor-pointer bg-field text-foreground opacity-0"
        >
          <option value="?" hidden />
          <option value="">{inheritLabel}</option>
          {choices.map((c) => (
            <option key={c.name} value={c.name}>
              {romChoiceText(c.name, c.label, t.romChoices)}
            </option>
          ))}
        </select>
      </span>
    </div>{warning}</div>
  );
}

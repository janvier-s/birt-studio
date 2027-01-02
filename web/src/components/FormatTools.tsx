import { FieldHelp } from './ui/field-help';
import { actionFor, useKeys } from '../lib/shortcuts';
import { withKeys } from './ui/menu';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, ChevronDown, Grid2x2Plus, Italic, PaintBucket, Palette, Underline } from 'lucide-react';
import { api } from '../api';
import type { ElementInspector } from '../types';
import type { Messages } from '../i18n';
import { borderChanges, colorHex, fontSizeValue, FONT_SIZES, GENERIC_FONTS, isBold, unquote, usedValues, type Change, type Formatting } from '../lib/format';
import { IconButton } from './ui/icon-button';
import { Button } from './ui/button';
import { Popover } from './ui/popover';
import { ColorPicker } from './ui/color-picker';
import { useFonts } from '../lib/fonts';
import { FontWarning } from './FontWarning';
import { cn, FOCUS_RING } from '../lib/cn';

const FIELD = cn('h-6 min-w-0 rounded-control border border-border bg-field px-1.5 text-dense text-foreground', FOCUS_RING);
const STYLES = ['solid', 'dashed', 'dotted', 'double'];
/** The sides of a cell, with the line that is drawn thick */
function BorderIcon({ side }: { side: 'All' | 'Top' | 'Bottom' | 'Left' | 'Right' | 'None' }) {
  const on = (s: string) => side === 'All' || side === s;
  const line = (s: string, d: string) => <path d={d} strokeWidth={on(s) ? 2 : 1} strokeDasharray={on(s) ? undefined : '1 2'} opacity={on(s) ? 1 : 0.6} />;
  return (
    <svg aria-hidden viewBox="0 0 16 16" fill="none" stroke="currentColor">
      {line('Top', 'M2 2.5H14')}
      {line('Bottom', 'M2 13.5H14')}
      {line('Left', 'M2.5 2V14')}
      {line('Right', 'M13.5 2V14')}
    </svg>
  );
}

const WIDTHS = ['thin', 'medium', 'thick', '0.5pt', '1pt', '2pt'];

export function formatting(inspector: ElementInspector): Formatting {
  return {
    supported: inspector.properties.map((p) => p.name),
    local: Object.fromEntries(
      inspector.properties.filter((p) => p.isLocal && (p.localValue ?? p.value) != null).map((p) => [p.name, String(p.localValue ?? p.value)]),
    ),
  };
}

/** A field that takes any value, with the usual ones in a list; written on Enter or on leaving */
export function ValueField({ label, help, value, grey, options, width, listLabel, onCommit }: {
  label: string;
  help?: string;
  value: string;
  grey?: boolean;
  options?: string[];
  width: string;
  listLabel?: string;
  /** Resolves to false when the value is refused */
  onCommit: (text: string) => unknown;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  // Enter then leaving the field writes once
  const sent = useRef<string | null>(null);
  const commit = async () => {
    if (draft === value || draft === sent.current) return;
    sent.current = draft;
    const written = await onCommit(draft);
    sent.current = null;
    if (written === false) setDraft(value);
  };
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <FieldHelp text={help}>
        <input
          aria-label={label}
          title={help ? undefined : label}
          placeholder={label}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void commit();
            if (e.key === 'Escape') setDraft(value);
          }}
          className={cn(FIELD, width, options && 'pr-5', grey && 'text-muted-foreground')}
        />
      </FieldHelp>
      {options && (
        <>
          <ChevronDown aria-hidden className="pointer-events-none absolute right-1 size-3.5 text-muted-foreground" />
          <select aria-label={`${listLabel}: ${label}`} value="?" onChange={(e) => onCommit(e.target.value)} className="absolute right-0 h-full w-5 cursor-pointer opacity-0">
            <option value="?" hidden />
            {options.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </>
      )}
    </span>
  );
}

function ColorList({ value, used, t, onPick }: { value: string; used: string[]; t: Messages; onPick: (color: string) => void }) {
  const pick = (color: string) => onPick(color ? colorHex(color) : '');
  return (
    <>
      <div className="flex items-center gap-1.5">
        <span className="size-6 shrink-0">
          <ColorPicker
            className="inline-flex size-full shrink-0"
            value={value}
            label={t.fmt.picker}
            hexLabel={t.fmt.hex}
            hueLabel={t.pickColorHue}
            areaLabel={t.pickColorArea}
            modeLabel={t.pickColorMode}
            redLabel={t.pickColorRed}
            greenLabel={t.pickColorGreen}
            blueLabel={t.pickColorBlue}
            saturationLabel={t.pickColorSaturation}
            lightnessLabel={t.pickColorLightness}
            showHex={false}
            onCommit={pick}
          />
        </span>
        <ValueField label={t.fmt.hex} value={colorHex(value)} width="w-32" onCommit={pick} />
      </div>
      {used.length > 0 && (
        <div className="flex max-w-52 flex-wrap gap-1">
          {used.map((color) => (
            <button key={color} type="button" title={color} aria-label={color} onClick={() => pick(color)} style={{ background: color }} className={cn('size-5 cursor-pointer rounded border border-border', FOCUS_RING)} />
          ))}
        </div>
      )}
      <Button variant="outline" size="sm" tooltip={t.fmt.inheritHint} onClick={() => onPick('')}>{t.fmt.inherit}</Button>
    </>
  );
}

interface Options {
  inspector: ElementInspector | null;
  xml: string;
  t: Messages;
  onSetProperty: (id: number, name: string, value: unknown, clear?: boolean) => Promise<void>;
  /** Every selected element: with several, a change goes to all of them in one undo step */
  selectedIds: number[];
  onSetPropertyBatch: (edits: { id: number; name: string; value: unknown }[]) => Promise<void>;
}

/** The Format group of the Visual bar, for any element that has a font. */
export function useFormat({ inspector, xml, t, onSetProperty, selectedIds, onSetPropertyBatch }: Options) {
  const [error, setError] = useState<string | null>(null);
  const [border, setBorder] = useState({ style: 'solid', width: '1pt', color: 'black' });
  const several = selectedIds.length > 1;
  const activeInspector = inspector && (several ? selectedIds.includes(inspector.id) : inspector.id === selectedIds[0]) ? inspector : null;
  const available = several || !!activeInspector?.properties.some((p) => p.name === 'fontFamily');
  const prop = (name: string) => activeInspector?.properties.find((p) => p.name === name);
  /** The value in force, also when inherited */
  const value = (name: string) => String(prop(name)?.value ?? prop(name)?.defaultValue ?? '');
  const grey = (name: string) => !prop(name)?.isLocal;

  useEffect(() => setError(null), [activeInspector?.id]);
  const run = (edit: Promise<unknown>) => {
    setError(null);
    return edit.then(
      () => true,
      (e) => {
        setError(e.message);
        return false;
      },
    );
  };
  const setAll = (changes: Change[]) =>
    run(onSetPropertyBatch(selectedIds.flatMap((id) => changes.map(({ name, value, clear }) => ({ id, name, value: clear ? '' : (value ?? '') })))));
  const set = (name: string, next: string) => (several ? setAll([{ name, value: next }]) : activeInspector && run(onSetProperty(activeInspector.id, name, next, next === '')));
  const setMany = (changes: Change[]) => changes.length && (several ? setAll(changes) : activeInspector && run(api.setProperties(activeInspector.id, changes)));
  const keys = useKeys();
  const toggles = {
    bold: () => set('fontWeight', isBold(value('fontWeight')) ? 'normal' : 'bold'),
    italic: () => set('fontStyle', value('fontStyle') === 'italic' ? 'normal' : 'italic'),
    underline: () => set('textUnderline', value('textUnderline') === 'underline' ? 'none' : 'underline'),
  };

  useEffect(() => {
    if (!available) return;
    const onKey = (e: KeyboardEvent) => {
      const at = document.activeElement as HTMLElement | null;
      if (e.defaultPrevented || at?.closest('input, textarea, select, .monaco-editor, [contenteditable="true"]')) return;
      const toggle = toggles[actionFor(e, 'visual') as keyof typeof toggles];
      if (!toggle) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const installed = useFonts();
  const { fonts, colors } = useMemo(() => usedValues(xml), [xml]);
  function controls(): ReactNode {
    const aligns = [
      ['left', t.fmt.left, AlignLeft],
      ['center', t.fmt.center, AlignCenter],
      ['right', t.fmt.right, AlignRight],
      ['justify', t.fmt.justify, AlignJustify],
    ] as const;
    const current = aligns.find(([id]) => id === value('textAlign'))?.[2] ?? AlignLeft;
    const Current = current;
    return (
      <>
        <ValueField key={`font-${activeInspector?.id}`} label={t.fmt.font} help={t.romHelp('fontFamily', 'string')} listLabel={t.fmt.more} width="w-28" grey={grey('fontFamily')} value={unquote(value('fontFamily'))}
          options={[...new Set([...fonts, ...GENERIC_FONTS, ...(installed ?? [])])]} onCommit={(v) => set('fontFamily', v)} />
        <FontWarning value={value('fontFamily')} t={t} iconOnly />
        <ValueField key={`size-${activeInspector?.id}`} label={t.fmt.size} help={t.romHelp('fontSize', 'dimension')} listLabel={t.fmt.more} width="w-16" grey={grey('fontSize')} value={value('fontSize')}
          options={FONT_SIZES} onCommit={(v) => set('fontSize', fontSizeValue(v))} />
        <span className="flex shrink-0 items-center gap-0.5">
          <IconButton label={withKeys({ label: t.fmt.bold, shortcut: keys('bold') })} caption={t.fmt.bold} side="bottom" pressed={isBold(value('fontWeight'))} onClick={toggles.bold}><Bold aria-hidden /></IconButton>
          <IconButton label={withKeys({ label: t.fmt.italic, shortcut: keys('italic') })} caption={t.fmt.italic} side="bottom" pressed={value('fontStyle') === 'italic'} onClick={toggles.italic}><Italic aria-hidden /></IconButton>
          <IconButton label={withKeys({ label: t.fmt.underline, shortcut: keys('underline') })} caption={t.fmt.underline} side="bottom" pressed={value('textUnderline') === 'underline'} onClick={toggles.underline}><Underline aria-hidden /></IconButton>
          <Popover label={t.fmt.align} icon={<Current aria-hidden />}>
            {(close) => (
              <>
                <span className="flex gap-0.5">
                  {aligns.map(([id, label, Icon]) => (
                    <IconButton key={id} label={label} pressed={value('textAlign') === id} onClick={() => { set('textAlign', id); close(); }}><Icon aria-hidden /></IconButton>
                  ))}
                </span>
                {(activeInspector?.type === 'Cell' || activeInspector?.type === 'Row') && (
                  <span className="flex gap-0.5">
                    {(['top', 'middle', 'bottom'] as const).map((id) => (
                      <Button key={id} variant="ghost" size="sm" aria-pressed={value('verticalAlign') === id} onClick={() => { set('verticalAlign', id); close(); }}>{t.fmt[id]}</Button>
                    ))}
                  </span>
                )}
              </>
            )}
          </Popover>
          {([['color', t.fmt.color, Palette], ['backgroundColor', t.fmt.background, PaintBucket]] as const).map(([name, label, Icon]) => {
            const currentColor = value(name);
            return (
              <Popover
                key={name}
                label={label}
                icon={
                  <span className="relative inline-flex size-4 items-center justify-center">
                    <Icon aria-hidden />
                    {currentColor && (
                      <span
                        aria-hidden
                        style={{ backgroundColor: currentColor }}
                        className="pointer-events-none absolute -bottom-[3.5px] left-0 right-0 h-[2.5px] rounded-full ring-1 ring-border/70"
                      />
                    )}
                  </span>
                }
              >
                {(close) => <ColorList value={prop(name)?.isLocal ? value(name) : ''} used={colors} t={t} onPick={(v) => { set(name, v); close(); }} />}
              </Popover>
            );
          })}
          <Popover label={t.fmt.borders} icon={<Grid2x2Plus aria-hidden />}>
            {(close) => (
              <>
                <span className="flex gap-0.5">
                  {([['All', t.fmt.all], ['Top', t.fmt.top], ['Bottom', t.fmt.bottom], ['Left', t.fmt.left], ['Right', t.fmt.right], ['None', t.fmt.none]] as const).map(([side, label]) => (
                    <IconButton key={side} label={label} onClick={() => { setMany(borderChanges(side, border.style, border.width, border.color)); close(); }}><BorderIcon side={side} /></IconButton>
                  ))}
                </span>
                <span role="group" aria-label={t.fmt.style} className="flex gap-0.5">
                  {STYLES.map((style) => (
                    <IconButton key={style} label={t.fmt.lines[style as keyof typeof t.fmt.lines]} pressed={border.style === style} className="w-10" onClick={() => setBorder((b) => ({ ...b, style }))}>
                      <span aria-hidden className="w-6 border-foreground" style={{ borderTopStyle: style as 'solid', borderTopWidth: style === 'double' ? 4 : 2 }} />
                    </IconButton>
                  ))}
                </span>
                <span className="flex items-center gap-1.5">
                  <ValueField label={t.fmt.width} listLabel={t.fmt.more} width="w-20" value={border.width} options={WIDTHS} onCommit={(width) => setBorder((b) => ({ ...b, width }))} />
                  <ValueField label={t.fmt.lineColor} width="w-24" value={colorHex(border.color)} onCommit={(color) => setBorder((b) => ({ ...b, color: color ? colorHex(color) : '#000000' }))} />
                </span>
                <span role="group" aria-label={t.fmt.lineColor} className="flex max-w-52 flex-wrap gap-1">
                  {[...new Set(['black', 'gray', 'silver', ...colors])].map((color) => (
                    <button
                      key={color}
                      type="button"
                      title={colorHex(color)}
                      aria-label={colorHex(color)}
                      aria-pressed={colorHex(border.color) === colorHex(color)}
                      onClick={() => setBorder((b) => ({ ...b, color: colorHex(color) }))}
                      style={{ background: color }}
                      className={cn('size-5 cursor-pointer rounded border border-border aria-pressed:ring-2 aria-pressed:ring-primary', FOCUS_RING)}
                    />
                  ))}
                </span>
              </>
            )}
          </Popover>
        </span>
      </>
    );
  }

  return { available, controls, error, dismiss: () => setError(null), run, setMany };
}

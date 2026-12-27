// Adapted from Oleafly (src/components/settings/ThemeCustomization.tsx, commit fde5a8e), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useState, useSyncExternalStore } from 'react';
import { ChevronRight, RotateCcw } from 'lucide-react';
import type { Messages } from '../../i18n';
import { COLOR_NAMES, lookVariables, shownColor, type ColorName } from '../../lib/app-colors';
import { BIRTIE, BIRTIE_NAMES, BIRTIE_PRESETS, type BirtieName } from '../../lib/birtie-colors';
import { cn, FOCUS_RING } from '../../lib/cn';
import { BirtieIcon } from '../BirtieIcon';
import { isDark, watchLook } from '../../lib/look';
import { resetSome, useSetting } from '../../lib/settings';
import type { Mode } from '../../lib/themes';
import { Mascot } from '../Mascot';
import { Button } from '../ui/button';
import { IconButton } from '../ui/icon-button';
import { SegmentedControl } from '../ui/segmented-control';
import { SettingRow } from './SettingRow';

/** The settings few people need, folded until asked for */
/** `row`: the title is a whole row, clickable from edge to edge */
function Advanced({ title, row, children }: { title: string; row?: boolean; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className={cn('cursor-pointer text-dense text-muted-foreground hover:text-foreground', row ? 'flex list-none items-center justify-between gap-4 px-4 py-3 font-medium text-foreground' : 'w-fit rounded-control', FOCUS_RING, row && 'focus-visible:-outline-offset-2')}>
        {title}{row && <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />}
      </summary>
      <div className={row ? 'px-4 pb-3 pt-2' : 'mt-2'}>{children}</div>
    </details>
  );
}

/** Colours to pick, each with its way back */
function ColorList<N extends string>({ names, own, shown, labels, resetLabel, onChange }: { names: readonly N[]; own: Readonly<Partial<Record<N, string>>>; shown: (name: N) => string; labels: Record<N, string>; resetLabel: (name: string) => string; onChange: (name: N, color: string | null) => void }) {
  return (
    <ul className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-4 gap-y-1">
      {names.map((name) => (
        <li key={name} data-color={name} className="flex h-8 items-center gap-2">
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-dense">
            <span className="relative size-6 shrink-0 overflow-hidden rounded-control border border-border has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring" style={{ background: shown(name) }}>
              <input type="color" value={shown(name)} onChange={(e) => onChange(name, e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
            </span>
            <span className={cn('truncate', own[name] && 'font-semibold')}>{labels[name]}</span>
          </label>
          {own[name] && <IconButton label={resetLabel(labels[name])} onClick={() => onChange(name, null)}><RotateCcw aria-hidden /></IconButton>}
        </li>
      ))}
    </ul>
  );
}

/** Birtie, with the colours of the user */
export function BirtieColors({ t }: { t: Messages }) {
  const s = t.lookColors.birtie;
  const [own, setOwn] = useSetting('birtieColors');
  function put(name: BirtieName, color: string | null) {
    const { [name]: _, ...rest } = own;
    setOwn(color ? { ...rest, [name]: color } : rest);
  }
  return (
    <SettingRow title={s.title} hint={s.hint} control={<Button variant="outline" size="sm" disabled={!Object.keys(own).length} onClick={() => resetSome(['birtieColors'])}><RotateCcw aria-hidden />{s.reset}</Button>}>
      <div className="flex items-center gap-6 pl-2">
        <Mascot className="w-16 shrink-0" />
        <div role="group" aria-label={s.title} className="flex flex-wrap gap-1">
          {BIRTIE_PRESETS.map(({ id, skin }) => {
            const chosen = (own.skin ?? BIRTIE.skin) === skin && Object.keys(own).every((name) => name === 'skin');
            return (
              <button
                key={id}
                type="button"
                data-birtie={id}
                aria-pressed={chosen}
                onClick={() => (skin === BIRTIE.skin ? resetSome(['birtieColors']) : setOwn({ skin }))}
                className={cn('flex w-16 cursor-pointer flex-col items-center gap-1 rounded-card border border-transparent p-1.5 text-detail hover:bg-fill', FOCUS_RING, chosen && 'border-primary bg-fill font-semibold')}
              >
                <span style={{ '--birtie-skin': skin, '--birtie-eyes': BIRTIE.eyes, '--birtie-ink': BIRTIE.ink } as React.CSSProperties}><BirtieIcon className="size-8" /></span>
                {s.presets[id]}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-2 pl-2">
        <Advanced title={s.advanced}>
          <ColorList names={BIRTIE_NAMES} own={own} shown={(name) => own[name] ?? BIRTIE[name]} labels={s.names} resetLabel={s.resetOne} onChange={put} />
        </Advanced>
      </div>
    </SettingRow>
  );
}

/** Each colour of the theme, with the one of the user when there is one */
export function ThemeColors({ t }: { t: Messages }) {
  const s = t.lookColors;
  const shown: Mode = useSyncExternalStore(watchLook, isDark) ? 'dark' : 'light';
  const [chosen, setChosen] = useState<Mode | null>(null);
  const mode = chosen ?? shown;
  const setting = mode === 'dark' ? 'colorsDark' : 'colorsLight';
  const [own, setOwn] = useSetting(setting);
  const [theme] = useSetting(mode === 'dark' ? 'themeDark' : 'themeLight');
  const [accent] = useSetting('accent');
  const vars = lookVariables(theme, mode, accent, own);

  function put(name: ColorName, color: string | null) {
    const { [name]: _, ...rest } = own;
    setOwn(color ? { ...rest, [name]: color } : rest);
  }

  return (
    <div data-setting={s.title}>
    <Advanced row title={s.title}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-detail text-muted-foreground">{s.hint}</p>
        <SegmentedControl label={s.title} value={mode} onValueChange={setChosen} options={[{ value: 'light', label: t.settings.themeLight }, { value: 'dark', label: t.settings.themeDark }]} />
      </div>
      {mode !== shown && <p className="mb-2 text-detail text-muted-foreground">{s.otherMode[mode]}</p>}
      <ColorList names={COLOR_NAMES} own={own} shown={(name) => shownColor(name, vars, mode)} labels={s.names} resetLabel={s.resetOne} onChange={put} />
      <div className="mt-2 flex justify-end">
        <Button variant="outline" size="sm" disabled={!Object.keys(own).length} onClick={() => resetSome([setting])}><RotateCcw aria-hidden />{s.reset[mode]}</Button>
      </div>
    </Advanced>
    </div>
  );
}

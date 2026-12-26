import { useId } from 'react';
import Editor from '@monaco-editor/react';
import { RotateCcw } from 'lucide-react';
import type { Messages } from '../../i18n';
import { cn, FOCUS_RING } from '../../lib/cn';
import { useCodeOptions } from '../../lib/code-options';
import { useCodeTheme } from '../../lib/look';
import { useFonts } from '../../lib/fonts';
import { isDefault, resetSome, useSetting, type SettingName } from '../../lib/settings';
import { LOOK_TABS, SHOWN_ROWS, type LookTab, type RowName, type SettingControl, type SettingRowSpec } from '../../lib/settings-rows';
import { DARK_THEMES, LIGHT_THEMES, THEMES, themeNames, type Mode } from '../../lib/themes';
import { EDITOR_OPTIONS } from '../../monacoSetup';
import { Button } from '../ui/button';
import { IconButton } from '../ui/icon-button';
import { SegmentedControl } from '../ui/segmented-control';
import { Select } from '../ui/select';
import { Tabs } from '../ui/tabs';
import { SettingRow, Switch } from './SettingRow';
import { BirtieColors, ThemeColors } from './ThemeColors';

export function LookSection({ tab, onTab, t }: { tab: LookTab; onTab: (tab: LookTab) => void; t: Messages }) {
  const s = t.settings;
  const rows: readonly (SettingRowSpec & { name: RowName })[] = SHOWN_ROWS.filter((row) => row.tab === tab);
  const groups = [...new Set(rows.map((row) => row.group))];
  const names: SettingName[] = [...rows.map((row) => row.name), ...(tab === 'app' ? (['theme', 'themeLight', 'themeDark', 'colorsLight', 'colorsDark', 'birtieColors'] as const) : [])];
  return (
    <>
      <Tabs label={s.look} idBase="settings-look" value={tab} onValueChange={onTab} className="h-9 shrink-0 border-b border-border" tabs={LOOK_TABS.map((value) => ({ value, label: s.lookTabs[value] }))} />
      {tab === 'code' && <CodeSample label={s.sample} />}
      <div role="tabpanel" id={`settings-look-panel-${tab}`} className={cn('flex flex-col gap-2', tab === 'code' && 'min-h-0 flex-1 overflow-y-auto')}>
        {groups.map((group) => (
          <section key={group} className="flex flex-col gap-2">
            <h3 className="mt-2 text-detail font-semibold uppercase tracking-wide text-muted-foreground">{s.groups[group]}</h3>
            {tab === 'app' && group === 'theme' && <Theme t={t} />}
            {rows.filter((row) => row.group === group).map((row) => <Row key={row.name} row={row} t={t} />)}
            {tab === 'app' && group === 'theme' && <><ThemeColors t={t} /><BirtieColors t={t} /></>}
          </section>
        ))}
        <ResetPage names={names} t={t} />
      </div>
    </>
  );
}

function ResetPage({ names, t }: { names: SettingName[]; t: Messages }) {
  // Read again at each change: the parent has no reason to
  useSetting(names[0]);
  return (
    <div className="flex justify-end pt-1">
      <Button variant="outline" size="sm" onClick={() => resetSome(names)}><RotateCcw aria-hidden />{t.settings.resetPage}</Button>
    </div>
  );
}

function Theme({ t }: { t: Messages }) {
  const s = t.settings;
  const [theme, setTheme] = useSetting('theme');
  return (
    <SettingRow
      title={s.theme}
      hint={s.themeHint}
      control={<SegmentedControl label={s.theme} value={theme} onValueChange={setTheme} options={[{ value: 'system', label: s.themeSystem }, { value: 'light', label: s.themeLight }, { value: 'dark', label: s.themeDark }]} />}
    >
      <ThemeCards mode="light" label={s.themesLight} />
      <ThemeCards mode="dark" label={s.themesDark} />
    </SettingRow>
  );
}

/** The colours of index.css, for the card of BIRT Studio */
const OWN = {
  light: { bg: '#ffffff', desk: '#f5f5f5', border: '#d9d9d9', text: '#0a0a0a', accent: '#195be3', tag: '#116329', attr: '#953800', str: '#0a3069' },
  dark: { bg: '#0d0d0d', desk: '#121212', border: '#252525', text: '#fafafa', accent: '#195be3', tag: '#7ee787', attr: '#ffa657', str: '#a5d6ff' },
};

/** Each theme as a small picture of the app: a sidebar, a button and some code */
function ThemeCards({ mode, label }: { mode: Mode; label: string }) {
  const [value, setValue] = useSetting(mode === 'dark' ? 'themeDark' : 'themeLight');
  const names = themeNames(mode);
  return (
    <div className="mt-2">
      <div className="mb-1.5 text-detail font-medium text-muted-foreground">{label}</div>
      <div role="group" aria-label={label} className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
        {(mode === 'dark' ? DARK_THEMES : LIGHT_THEMES).map((id, i) => {
          const c = THEMES[mode][id] ?? OWN[mode];
          return (
            <button key={id} type="button" aria-pressed={value === id} onClick={() => setValue(id)} className={cn('cursor-pointer rounded-control text-left', FOCUS_RING)}>
              <span aria-hidden className={cn('flex h-14 overflow-hidden rounded-control border', value === id && 'outline-2 outline-offset-1 outline-ring')} style={{ background: c.bg, borderColor: c.border }}>
                <span className="flex w-7 flex-col gap-1 border-r p-1.5" style={{ background: c.desk, borderColor: c.border }}>
                  <i className="h-1.5 rounded-full" style={{ background: c.accent }} />
                  <i className="h-1 rounded-full opacity-50" style={{ background: c.text }} />
                  <i className="h-1 rounded-full opacity-50" style={{ background: c.text }} />
                </span>
                <span className="flex flex-1 flex-col justify-center gap-1.5 p-2">
                  <span className="flex gap-1"><i className="h-1 w-5 rounded-full" style={{ background: c.tag }} /><i className="h-1 w-4 rounded-full" style={{ background: c.attr }} /></span>
                  <span className="flex gap-1 pl-2"><i className="h-1 w-3 rounded-full" style={{ background: c.attr }} /><i className="h-1 w-7 rounded-full" style={{ background: c.str }} /></span>
                  <i className="h-1 w-9 rounded-full" style={{ background: c.text }} />
                </span>
              </span>
              <span className={cn('block truncate px-0.5 pt-1 text-detail', value === id ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{names[i]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Row({ row, t }: { row: SettingRowSpec & { name: RowName }; t: Messages }) {
  const [value, setValue] = useSetting(row.name) as unknown as [string | number, (value: string | number) => void];
  const text: { title: string; hint: string; options?: string[] } = t.settingRows[row.name];
  return (
    <SettingRow
      title={text.title}
      hint={row.name === 'codeLigatures' ? <>{text.hint} <Ligatures t={t} /></> : text.hint}
      control={
        <div className="flex max-w-full items-center gap-1">
          {!isDefault(row.name) && (
            <IconButton label={t.settings.resetOne} onClick={() => resetSome([row.name])}><RotateCcw aria-hidden /></IconButton>
          )}
          <Control label={text.title} options={text.options} control={row.control} value={value} onChange={setValue} t={t} />
        </div>
      }
    />
  );
}

/** What the signs become. The font of the app has no ligatures: drawn with other signs, and said. */
function Ligatures({ t }: { t: Messages }) {
  const [font] = useSetting('codeFont');
  return (
    <>
      <span className="mt-1 flex flex-wrap gap-x-4 font-mono text-dense text-foreground">
        {[['!=', '≠'], ['=>', '⇒'], ['>=', '≥']].map(([typed, drawn]) => <span key={typed}>{typed} <span className="text-muted-foreground">→</span> {drawn}</span>)}
      </span>
      {font === 'Geist Mono' && <span className="mt-1 block">{t.settings.noLigatures}</span>}
    </>
  );
}

const SWATCHES = ['#15803d', '#7c3aed', '#db2777', '#c2410c', '#0f766e'];
const MONOSPACE = /mono|\bcode\b|menlo|courier|consol|\bhack\b/i;
/** A weight or a variant is not another font: the weight has its own setting */
const VARIANT = / (thin|(extra|ultra|semi|demi)?-?(light|bold)|medium|black|heavy|retina|LC|NFP)$/i;

function Control({ label, options = [], control, value, onChange, t }: { label: string; options?: string[]; control: SettingControl; value: string | number; onChange: (value: string | number) => void; t: Messages }) {
  const s = t.settings;
  const installed = useFonts() ?? [];
  const id = useId();
  switch (control.type) {
    case 'switch':
      return <Switch label={label} checked={value === 'on'} onChange={(on) => onChange(on ? 'on' : 'off')} />;
    case 'choice':
      return control.values.length > 4 ? (
        <Select aria-label={label} className="w-56" value={value} onChange={(e) => onChange(e.target.value)}>
          {control.values.map((v, i) => <option key={v} value={v}>{options[i]}</option>)}
        </Select>
      ) : (
        <SegmentedControl label={label} value={String(value)} onValueChange={onChange} options={control.values.map((v, i) => ({ value: v, label: options[i] }))} />
      );
    case 'range':
      return (
        <>
          <input
            type="range"
            aria-label={label}
            aria-describedby={id}
            min={control.min}
            max={control.max}
            step={control.step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className={cn('w-40 cursor-pointer accent-primary', FOCUS_RING)}
          />
          <output id={id} className="w-12 text-right text-dense tabular-nums text-muted-foreground">{Number(value).toLocaleString(document.documentElement.lang)}{control.unit}</output>
        </>
      );
    case 'font': {
      const code = control.own === 'Geist Mono';
      const list = [...new Set([...(value === control.own || value === 'system' ? [] : [String(value)]), ...installed.filter((f) => f !== control.own && !VARIANT.test(f) && (!code || MONOSPACE.test(f)))])].sort((a, b) => a.localeCompare(b));
      return (
        <Select aria-label={label} className="w-56" value={value} onChange={(e) => onChange(e.target.value)}>
          {!code && <option value="system">{s.systemFont}</option>}
          <option value={control.own}>{control.own}</option>
          {list.map((f) => <option key={f} value={f}>{f}</option>)}
        </Select>
      );
    }
    case 'color': {
      const free = value !== '' && !SWATCHES.includes(String(value));
      const ring = (on: boolean) => cn('size-6 shrink-0 cursor-pointer rounded-full border border-border', on && 'outline-2 outline-offset-2 outline-foreground', FOCUS_RING);
      return (
        <div role="group" aria-label={label} className="flex items-center gap-2.5 p-1">
          {['', ...SWATCHES].map((c, i) => {
            const name = i ? s.swatches[i - 1] : s.accentOwn;
            return <button key={c} type="button" aria-pressed={value === c} aria-label={name} title={name} onClick={() => onChange(c)} className={ring(value === c)} style={{ background: c || control.own }} />;
          })}
          <label title={s.accentFree} className={cn(ring(free), 'relative overflow-hidden')} style={{ background: free ? String(value) : 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)' }}>
            <input type="color" aria-label={s.accentFree} value={String(value) || '#195be3'} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          </label>
        </div>
      );
    }
  }
}

const SAMPLE = `<table id="23" name="Factures">
    <property name="width">100%</property>
    <detail>
        <row id="31">
            <cell id="32">
                <data id="33" name="Total">
                    <expression name="valueExpr">row["TOTAL"] != null</expression>
                </data>
            </cell>
        </row>
    </detail>
</table>`;

/** A real editor, to see the settings at once */
function CodeSample({ label }: { label: string }) {
  const options = useCodeOptions();
  const theme = useCodeTheme();
  return (
    <div className="h-44 shrink-0 overflow-hidden rounded-card border border-border">
      <Editor height="100%" path="settings-sample.xml" language="xml" theme={theme} defaultValue={SAMPLE} options={{ ...EDITOR_OPTIONS, ...options, ariaLabel: label }} />
    </div>
  );
}

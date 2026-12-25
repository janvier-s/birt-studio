import { useId } from 'react';
import Editor from '@monaco-editor/react';
import { RotateCcw } from 'lucide-react';
import type { Messages } from '../../i18n';
import { cn, FOCUS_RING } from '../../lib/cn';
import { useCodeOptions } from '../../lib/code-options';
import { useFonts } from '../../lib/fonts';
import { isDefault, resetSome, useSetting, type SettingName } from '../../lib/settings';
import { LOOK_TABS, SETTING_ROWS, type LookTab, type RowName, type SettingControl, type SettingRowSpec } from '../../lib/settings-rows';
import { EDITOR_OPTIONS } from '../../monacoSetup';
import { Button } from '../ui/button';
import { IconButton } from '../ui/icon-button';
import { SegmentedControl } from '../ui/segmented-control';
import { Select } from '../ui/select';
import { Tabs } from '../ui/tabs';
import { SettingRow, Switch } from './SettingRow';

export function LookSection({ tab, onTab, t }: { tab: LookTab; onTab: (tab: LookTab) => void; t: Messages }) {
  const s = t.settings;
  const rows: readonly (SettingRowSpec & { name: RowName })[] = SETTING_ROWS.filter((row) => row.tab === tab);
  const groups = [...new Set(rows.map((row) => row.group))];
  const names: SettingName[] = [...rows.map((row) => row.name), ...(tab === 'app' ? (['theme'] as const) : [])];
  return (
    <>
      <Tabs label={s.look} idBase="settings-look" value={tab} onValueChange={onTab} className="h-9 shrink-0 border-b border-border" tabs={LOOK_TABS.map((value) => ({ value, label: s.lookTabs[value] }))} />
      {tab === 'code' && <CodeSample label={s.sample} />}
      <div role="tabpanel" id={`settings-look-panel-${tab}`} className={cn('flex flex-col gap-2', tab === 'code' && 'min-h-0 flex-1 overflow-y-auto')}>
        {groups.map((group) => (
          <section key={group} className="flex flex-col gap-2">
            <h3 className="mt-2 text-detail font-semibold uppercase tracking-wide text-muted-foreground">{s.groups[group]}</h3>
            {group === 'theme' && <Theme t={t} />}
            {rows.filter((row) => row.group === group).map((row) => <Row key={row.name} row={row} t={t} />)}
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
    />
  );
}

function Row({ row, t }: { row: SettingRowSpec & { name: RowName }; t: Messages }) {
  const [value, setValue] = useSetting(row.name) as unknown as [string | number, (value: string | number) => void];
  const text: { title: string; hint: string; options?: string[] } = t.settingRows[row.name];
  return (
    <SettingRow
      title={text.title}
      hint={text.hint}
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
          <option value={control.own}>{control.own}</option>
          {!code && <option value="system">{s.systemFont}</option>}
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
            return <button key={c} type="button" aria-pressed={value === c} aria-label={name} title={name} onClick={() => onChange(c)} className={ring(value === c)} style={{ background: c || '#195be3' }} />;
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
  const [theme] = useSetting('theme');
  const dark = theme === 'dark' || (theme === 'system' && document.documentElement.classList.contains('dark'));
  return (
    <div className="h-44 shrink-0 overflow-hidden rounded-card border border-border">
      <Editor height="100%" path="settings-sample.xml" language="xml" theme={dark ? 'birt-dark' : 'birt-light'} defaultValue={SAMPLE} options={{ ...EDITOR_OPTIONS, ...options, ariaLabel: label }} />
    </div>
  );
}

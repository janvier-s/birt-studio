import { useEffect, useMemo, useState } from 'react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, Underline } from 'lucide-react';
import type { ElementNode, ReportSnapshot } from '../types';
import type { Messages } from '../i18n';
import { api } from '../api';
import { birtToCss } from '../lib/canvas';
import { cn } from '../lib/cn';
import { colorHex, FONT_SIZES, GENERIC_FONTS } from '../lib/format';
import { emptyStyle, SIDES, styleChange, styleForm, styleTargets, type Side, type StyleForm } from '../lib/style-form';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { Select } from './ui/select';
import { ColorPicker } from './ui/color-picker';

const ALIGNS = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify };
const SECTION = 'space-y-2 border-t border-border pt-3 first:border-t-0 first:pt-0';

function ColorInput({ id, value, label, t, onChange }: { id: string; value: string; label: string; t: Messages; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(colorHex(value));
  const shown = colorHex(value);
  const [last, setLast] = useState(shown);
  if (shown !== last) {
    setLast(shown);
    setDraft(shown);
  }
  return (
    <span className="relative flex">
      <span className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2">
        <ColorPicker
          className="inline-flex size-full shrink-0"
          value={shown}
          label={`${label} : ${t.styling.pick}`}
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
          onCommit={onChange}
        />
      </span>
      <Input
        id={id}
        value={draft}
        placeholder={t.styling.unset}
        onChange={(e) => {
          setDraft(e.target.value);
          onChange(colorHex(e.target.value));
        }}
        onBlur={() => {
          const hex = colorHex(draft);
          setDraft(hex);
          onChange(hex);
        }}
        className="pl-7"
      />
    </span>
  );
}

/** Makes a named style, or changes one. `target`: the selected element, which can take the style in the same undo step. */
export function StyleDialog({ style, target, targetLabel, t, onSaved, onClose }: {
  style: ElementNode | null;
  target: ElementNode | null;
  targetLabel: string;
  t: Messages;
  onSaved: (report: ReportSnapshot) => void;
  onClose: () => void;
}) {
  const s = t.styling;
  const [before, setBefore] = useState<StyleForm | null>(style ? null : emptyStyle());
  const [form, setForm] = useState<StyleForm>(emptyStyle());
  const [names, setNames] = useState<string[]>([]);
  const [apply, setApply] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uses, setUses] = useState<{ count: number; byName?: boolean } | null>(null);

  useEffect(() => {
    api.predefinedStyles().then((r) => setNames(r.names), () => {});
    if (!style) return;
    api.getElement(style.id).then(
      (el) => {
        const read = styleForm(style.name ?? '', el.properties);
        setBefore(read);
        setForm(read);
      },
      (e) => setError(e.message),
    );
  }, [style?.id]);

  const set = (name: string, value: string) => setForm((f) => ({ ...f, values: { ...f.values, [name]: value } }));
  const change = useMemo(() => (before ? styleChange(before, form) : {}), [before, form]);
  const applying = !style && !!target && apply;
  const ready = !!before && !!form.name.trim() && (!style || Object.keys(change).length > 0) && !(form.stripes && !form.stripes.color.trim() && !form.stripes.textColor.trim());

  async function save(agreed = false) {
    setBusy(true);
    setError(null);
    try {
      const res = await api.saveStyle(style?.id ?? null, { ...change, ...(applying ? { applyTo: styleTargets(target!, !!form.stripes) } : {}) }, agreed);
      onSaved(res.report);
      onClose();
    } catch (e: any) {
      if (e.code === 'RENAME_USES') setUses(e.detail);
      else setError(e.message);
      setBusy(false);
    }
  }

  const text = birtToCss({
    ...Object.fromEntries(Object.entries(form.values).filter(([, v]) => v)),
    ...Object.fromEntries(form.border.sides.flatMap((side) => [[`border${side}Style`, form.border.line], [`border${side}Width`, form.border.width], [`border${side}Color`, form.border.color]])),
  });
  const colored = (i: number) => form.stripes && i % 2 === (form.stripes.start === 'first' ? 0 : 1);
  const toggle = (name: string, on: string, label: string, Icon: typeof Bold) => (
    <IconButton label={label} pressed={form.values[name] === on} onClick={() => set(name, form.values[name] === on ? '' : on)}>
      <Icon aria-hidden />
    </IconButton>
  );
  const color = (name: string, label: string) => (
    <Field label={label}>{(id) => <ColorInput id={id} label={label} value={form.values[name]} t={t} onChange={(v) => set(name, v)} />}</Field>
  );

  if (uses) {
    return (
      <Dialog
        title={s.renameTitle}
        closeLabel={t.closeDialog}
        onClose={() => { setUses(null); setBusy(false); }}
        closeOnBackdrop={false}
        className="max-w-md"
        footer={
          <>
            <Button variant="ghost" size="sm" autoFocus onClick={() => { setUses(null); setBusy(false); }}>{t.cancel}</Button>
            <Button variant="primary" size="sm" onClick={() => { setUses(null); void save(true); }}>{t.safety.rename}</Button>
          </>
        }
      >
        <p>{s.renameTo.replace('{old}', () => before?.name ?? '').replace('{name}', () => form.name.trim())} {uses.count > 0 && s.renameUses(uses.count)}</p>
        {uses.byName && <p className="mt-2 text-warning">{s.renameByName}</p>}
      </Dialog>
    );
  }

  return (
    <Dialog
      title={style ? `${s.editStyle} · ${style.name}` : s.newStyle}
      closeLabel={t.closeDialog}
      onClose={onClose}
      closeOnBackdrop={false}
      className="max-w-2xl"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" size="sm" disabled={!ready || busy} onClick={() => void save()}>{style ? s.save : s.create}</Button>
        </>
      }
    >
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (ready && !busy) void save(); }}>
        {error && <InlineAlert title={error} />}
        <div className={SECTION}>
          <Field label={s.name} hint={names.includes(form.name.trim()) ? s.byNameHint : s.nameHint}>
            {(id, hint) => (
              <Input id={id} aria-describedby={hint} autoFocus={!style} list="style-names" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            )}
          </Field>
          <datalist id="style-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
        </div>

        <fieldset className={SECTION}>
          <legend className="float-left mb-2 w-full text-dense font-semibold">{s.text}</legend>
          <div className="clear-both grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1fr_1.4fr]">
            <Field label={s.font} help={t.romHelp('fontFamily', 'string')}>{(id) => <Input id={id} list="style-fonts" value={form.values.fontFamily} placeholder={s.unset} onChange={(e) => set('fontFamily', e.target.value)} />}</Field>
            <Field label={s.size} help={t.romHelp('fontSize', 'dimension')}>{(id) => <Input id={id} list="style-sizes" value={form.values.fontSize} placeholder="10pt" onChange={(e) => set('fontSize', e.target.value)} />}</Field>
            {color('color', s.color)}
          </div>
          <datalist id="style-fonts">{['Arial', 'Helvetica', 'Times New Roman', 'Courier New', ...GENERIC_FONTS].map((f) => <option key={f} value={f} />)}</datalist>
          <datalist id="style-sizes">{FONT_SIZES.map((f) => <option key={f} value={f} />)}</datalist>
          <div className="flex flex-wrap items-center gap-0.5">
            {toggle('fontWeight', 'bold', s.bold, Bold)}
            {toggle('fontStyle', 'italic', s.italic, Italic)}
            {toggle('textUnderline', 'underline', s.underline, Underline)}
            <span aria-hidden className="mx-1 h-4 w-px bg-border" />
            {Object.entries(ALIGNS).map(([value, Icon]) => <span key={value}>{toggle('textAlign', value, s.aligns[value], Icon)}</span>)}
          </div>
        </fieldset>

        <div className={cn(SECTION, 'grid gap-3 sm:grid-cols-2')}>
          {color('backgroundColor', s.backgroundColor)}
          <div role="group" aria-label={s.spacing} className="flex flex-col gap-1">
            <span className="truncate text-dense font-medium">{s.spacing}</span>
            <div className="grid grid-cols-4 gap-1">
              {SIDES.map((side) => (
                <Input key={side} aria-label={`${s.spacing} : ${s.sides[side]}`} title={s.sides[side]} placeholder={s.sides[side]} value={form.values[`padding${side}`]} onChange={(e) => set(`padding${side}`, e.target.value)} />
              ))}
            </div>
          </div>
        </div>

        <fieldset className={SECTION}>
          <legend className="float-left mb-2 w-full text-dense font-semibold">{s.borders}</legend>
          <div className="clear-both flex flex-wrap gap-x-4 gap-y-1">
            {SIDES.map((side: Side) => (
              <label key={side} className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={form.border.sides.includes(side)}
                  onChange={(e) => setForm({ ...form, border: { ...form.border, sides: SIDES.filter((x) => (x === side ? e.target.checked : form.border.sides.includes(x))) } })}
                />
                {s.sides[side]}
              </label>
            ))}
          </div>
          {form.border.sides.length > 0 && (
            <div className="grid grid-cols-3 gap-3">
              <Field label={s.line}>
                {(id) => (
                  <Select id={id} value={form.border.line} onChange={(e) => setForm({ ...form, border: { ...form.border, line: e.target.value } })}>
                    {[...new Set([...Object.keys(s.lines), form.border.line])].map((l) => <option key={l} value={l}>{s.lines[l] ?? l}</option>)}
                  </Select>
                )}
              </Field>
              <Field label={s.width}>{(id) => <Input id={id} value={form.border.width} onChange={(e) => setForm({ ...form, border: { ...form.border, width: e.target.value } })} />}</Field>
              <Field label={s.color}>{(id) => <ColorInput id={id} label={s.borders} value={form.border.color} t={t} onChange={(v) => setForm({ ...form, border: { ...form.border, color: v } })} />}</Field>
            </div>
          )}
        </fieldset>

        <fieldset className={SECTION}>
          <legend className="float-left mb-2 w-full text-dense font-semibold">{s.stripes}</legend>
          <label className="clear-both flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={!!form.stripes} onChange={(e) => setForm({ ...form, stripes: e.target.checked ? (before?.stripes ?? { color: '#EEF2FF', textColor: '', start: 'second' }) : null })} />
            {s.stripesOn}
          </label>
          {form.stripes && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <Field label={s.stripesColor}>{(id) => <ColorInput id={id} label={s.stripesColor} value={form.stripes!.color} t={t} onChange={(v) => setForm({ ...form, stripes: { ...form.stripes!, color: v } })} />}</Field>
                <Field label={s.stripesText}>{(id) => <ColorInput id={id} label={s.stripesText} value={form.stripes!.textColor} t={t} onChange={(v) => setForm({ ...form, stripes: { ...form.stripes!, textColor: v } })} />}</Field>
                <Field label={s.stripesStart}>
                  {(id) => (
                    <Select id={id} value={form.stripes!.start} onChange={(e) => setForm({ ...form, stripes: { ...form.stripes!, start: e.target.value as 'first' | 'second' } })}>
                      {Object.entries(s.starts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </Select>
                  )}
                </Field>
              </div>
              {!(applying && target!.type === 'Table') && <p className="text-detail text-muted-foreground">{s.stripesHint}</p>}
            </>
          )}
        </fieldset>

        <div className={SECTION}>
          <span className="text-dense font-semibold">{s.sample}</span>
          {/* Like paper: the colours of the report, whatever the theme of the app */}
          <div className="rounded-control border border-border bg-white p-2 text-black" data-testid="style-sample">
            {(form.stripes ? [0, 1, 2, 3] : [0]).map((i) => (
              <div key={i} style={{ ...text, ...(colored(i) ? { ...(form.stripes!.color ? { backgroundColor: form.stripes!.color } : {}), ...(form.stripes!.textColor ? { color: form.stripes!.textColor } : {}) } : {}) }}>
                {s.sampleText} {i + 1}
              </div>
            ))}
          </div>
          {style && <p className="text-detail text-muted-foreground">{s.kept}</p>}
        </div>

        {!style && target && (
          <label className="flex cursor-pointer items-center gap-1.5 border-t border-border pt-3">
            <input type="checkbox" checked={apply} onChange={(e) => setApply(e.target.checked)} />
            {(form.stripes && target.type === 'Table' ? s.applyToRow : s.applyTo).replace('{what}', () => targetLabel)}
          </label>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

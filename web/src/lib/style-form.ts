// What the window of a style shows, read from the report and written back: only what the user changed is sent
import type { ElementNode, RomProperty, ValueOrigin } from '../types';

export const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;
export type Side = (typeof SIDES)[number];
export interface Border { sides: Side[]; line: string; width: string; color: string }
export interface Stripes { color: string; textColor: string; start: 'first' | 'second' }
export interface StyleForm {
  name: string;
  /** The simple settings, by their BIRT name. '' means "not set" */
  values: Record<string, string>;
  border: Border;
  stripes: Stripes | null;
}

export const SIMPLE = [
  'fontFamily', 'fontSize', 'color', 'fontWeight', 'fontStyle', 'textUnderline', 'textAlign', 'backgroundColor',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
] as const;

const EVERY_OTHER = /^\s*row(\["__rownum"\]|\.__rownum)\s*%\s*2\s*$/;

export const emptyStyle = (): StyleForm => ({
  name: '',
  values: Object.fromEntries(SIMPLE.map((name) => [name, ''])),
  border: { sides: [], line: 'solid', width: '1px', color: '#000000' },
  stripes: null,
});

export function styleForm(name: string, properties: RomProperty[]): StyleForm {
  const own = (property: string) => {
    const p = properties.find((x) => x.name === property);
    return p?.isLocal && typeof p.value === 'string' ? p.value : '';
  };
  const form = emptyStyle();
  form.name = name;
  for (const property of SIMPLE) form.values[property] = own(property);
  const sides = SIDES.filter((side) => !['', 'none'].includes(own(`border${side}Style`)));
  if (sides.length) {
    const of = (what: string) => own(`border${sides[0]}${what}`);
    form.border = { sides, line: of('Style'), width: of('Width') || 'medium', color: of('Color') || '#000000' };
  }
  const rules = properties.find((p) => p.name === 'highlightRules')?.value;
  const rule = (Array.isArray(rules) ? (rules as Record<string, unknown>[]) : []).find((r) => EVERY_OTHER.test(String(r.testExpr ?? '')));
  if (rule) {
    const value = Array.isArray(rule.value1) ? rule.value1[0] : rule.value1;
    form.stripes = { color: String(rule.backgroundColor ?? ''), textColor: String(rule.color ?? ''), start: String(value ?? '').replace(/["']/g, '') === '0' ? 'first' : 'second' };
  }
  return form;
}

export interface StyleChange { name?: string; properties?: Record<string, string | null>; stripes?: Partial<Stripes> | null; applyTo?: number[] }

/** Sides that do not share one line are only written again when the user changes the borders. */
export function styleChange(before: StyleForm, after: StyleForm): StyleChange {
  const properties: Record<string, string | null> = {};
  for (const name of SIMPLE) if (after.values[name].trim() !== before.values[name]) properties[name] = after.values[name].trim() || null;
  if (JSON.stringify(after.border) !== JSON.stringify(before.border)) {
    for (const side of SIDES) {
      const on = after.border.sides.includes(side);
      if (!on && !before.border.sides.includes(side)) continue;
      properties[`border${side}Style`] = on ? after.border.line : null;
      properties[`border${side}Width`] = on ? after.border.width.trim() || null : null;
      properties[`border${side}Color`] = on ? after.border.color.trim() || null : null;
    }
  }
  const change: StyleChange = {};
  const name = after.name.trim();
  if (name && name !== before.name) change.name = name;
  if (Object.keys(properties).length) change.properties = properties;
  if (JSON.stringify(after.stripes) !== JSON.stringify(before.stripes)) {
    change.stripes = after.stripes && { color: after.stripes.color.trim() || undefined, textColor: after.stripes.textColor.trim() || undefined, start: after.stripes.start };
  }
  return change;
}

/** Coloured rows only show on the repeated row: for a table, these rows take the style. */
export function styleTargets(node: ElementNode, stripes: boolean): number[] {
  if (!stripes || node.type !== 'Table') return [node.id];
  const rows = node.slots?.find((s) => s.name === 'detail')?.children.map((r) => r.id) ?? [];
  return rows.length ? rows : [node.id];
}

/** The note under a value: where it comes from, or what it replaces. Null when there is nothing to tell. */
export function originNote(origin: ValueOrigin | undefined): { kind: 'from' | 'over'; source: ValueOrigin } | null {
  if (!origin || origin.from === 'default') return null;
  if (origin.from !== 'own') return { kind: 'from', source: origin };
  return origin.over ? { kind: 'over', source: origin.over } : null;
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../api';
import type { Messages } from '../i18n';
import { compares, fieldName, HIDE_TESTS, readHideRule, writeHideRule, type HideCondition, type HideTest } from '../lib/hide-rule';
import type { ExpressionContext, ExpressionItem, ExpressionPlace } from '../types';
import { useOpenReport } from './ExpressionBuilder';
import { Input } from './ui/field';
import { Select } from './ui/select';

type Mode = 'always' | 'when' | 'script';

interface Props {
  /** The script of the rule */
  value: string;
  place: ExpressionPlace;
  t: Messages;
  onChange: (script: string) => void;
  /** The field of the script, shown for a rule that the form cannot say */
  children: ReactNode;
}

const NOTHING: HideCondition = { field: '', test: 'empty', value: '' };
const modeOf = (script: string): Mode => {
  const rule = readHideRule(script);
  return rule === null ? 'script' : typeof rule === 'object' ? 'when' : rule === 'always' ? 'always' : 'when';
};

/** "Hide when PRICE is empty": the script is written from the choices */
export function HideWhen({ value, place, t, onChange, children }: Props) {
  const h = t.hide;
  const report = useOpenReport();
  const [mode, setMode] = useState<Mode>(() => modeOf(value));
  const [condition, setCondition] = useState<HideCondition>(() => {
    const rule = readHideRule(value);
    return rule && typeof rule === 'object' ? rule : NOTHING;
  });
  const [context, setContext] = useState<ExpressionContext | null>(null);

  // The script changed elsewhere: by its own field, or by an edit of the BIRT
  const written = useRef(value);
  useEffect(() => {
    if (value === written.current) return;
    written.current = value;
    const rule = readHideRule(value);
    if (rule && typeof rule === 'object') setCondition(rule);
    // Someone who writes a script keeps the script field, whatever it says
    setMode((now) => (now === 'script' ? now : modeOf(value)));
  }, [value]);

  useEffect(() => {
    let left = false;
    api.expressionContext({ elementId: place.elementId, property: place.property, member: place.member, index: place.index }, report).then(
      (found) => !left && setContext(found),
      () => !left && setContext(null),
    );
    return () => void (left = true);
  }, [place.elementId, place.property, place.member, place.index, report]);

  const write = (script: string) => {
    written.current = script;
    onChange(script);
  };
  const change = (next: Partial<HideCondition>) => {
    const all = { ...condition, ...next };
    setCondition(all);
    write(writeHideRule(all));
  };
  function pickMode(next: Mode) {
    setMode(next);
    if (next === 'always') write('true');
    if (next === 'when') write(writeHideRule(condition));
  }

  const groups: [string, ExpressionItem[]][] = context ? [[h.columns, context.columns], [h.parameters, context.parameters], [h.variables, context.variables]] : [];
  const known = groups.some(([, items]) => items.some((item) => item.insert === condition.field));
  const empty = context !== null && groups.every(([, items]) => items.length === 0) && !condition.field;

  return (
    <div className="space-y-1.5">
      <Select value={mode} aria-label={h.when} onChange={(e) => pickMode(e.target.value as Mode)}>
        {(['always', 'when', 'script'] as const).map((name) => (
          <option key={name} value={name}>{h.modes[name]}</option>
        ))}
      </Select>
      {mode === 'when' && (
        <>
          <Select value={condition.field} aria-label={h.field} disabled={empty} onChange={(e) => change({ field: e.target.value })}>
            <option value="">{h.chooseField}</option>
            {condition.field && !known && <option value={condition.field}>{fieldName(condition.field)}</option>}
            {groups.map(([label, items]) => items.length > 0 && (
              <optgroup key={label} label={label}>
                {items.map((item) => (
                  <option key={item.insert} value={item.insert}>{item.name}</option>
                ))}
              </optgroup>
            ))}
          </Select>
          <Select value={condition.test} aria-label={h.test} disabled={empty} onChange={(e) => change({ test: e.target.value as HideTest })}>
            {HIDE_TESTS.map((test) => (
              <option key={test} value={test}>{h.tests[test]}</option>
            ))}
          </Select>
          {compares(condition.test) && (
            <Input type="text" value={condition.value} aria-label={h.value} placeholder={h.valueExample} disabled={empty} onChange={(e) => change({ value: e.target.value })} />
          )}
          {empty ? <p className="text-detail text-muted-foreground">{h.noFields}</p> : !writeHideRule(condition) && <p className="text-detail text-muted-foreground">{h.incomplete}</p>}
        </>
      )}
      {mode === 'script' && (
        <>
          {children}
          <p className="text-detail text-muted-foreground">{h.scriptHint}</p>
        </>
      )}
    </div>
  );
}

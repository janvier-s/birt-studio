import type { ParameterChoice, ParamValue } from '../types';
import type { ParameterChoices } from '../api';
import { cn, FOCUS_RING } from '../lib/cn';
import { fill } from '../lib/data-text';
import { parameterText } from '../lib/parameter-text';
import { allAnswers, oneAnswer } from '../lib/preview';
import { Select } from './ui/select';

/** Several answers at once: one box to tick for each. An answer that left the list stays visible, to be unticked. */
export function CheckList({ id, describedBy, label, choices, value, missing, onChange }: {
  id: string;
  describedBy?: string;
  label: string;
  choices: ParameterChoice[];
  value: string[];
  missing?: boolean;
  onChange: (value: string[]) => void;
}) {
  const gone = value.filter((v) => !choices.some((c) => c.value === v)).map((v) => ({ value: v, label: v }));
  return (
    <div
      id={id}
      role="group"
      aria-label={label}
      aria-describedby={describedBy}
      className={cn('max-h-40 min-w-0 overflow-auto rounded-control border border-border bg-field py-1', missing && 'border-warning ring-1 ring-warning')}
    >
      {[...choices, ...gone].map((c) => (
        <label key={c.value} className="flex min-h-6 cursor-pointer items-center gap-2 px-2 text-dense hover:bg-fill">
          <input
            type="checkbox"
            checked={value.includes(c.value)}
            onChange={(e) => onChange(e.target.checked ? [...value, c.value] : value.filter((v) => v !== c.value))}
            className={FOCUS_RING}
          />
          <span className="truncate" title={c.label}>{c.label}</span>
        </label>
      ))}
    </div>
  );
}

/** The answer to a parameter that has a list. `read`: what its query gave, for a list that is not fixed. */
export function ListAnswer({ id, name, multiple, choices, read, reading, value, missing, onChange }: {
  id: string;
  name: string;
  multiple: boolean;
  choices: ParameterChoice[];
  read?: ParameterChoices;
  reading: boolean;
  value: ParamValue | undefined;
  missing: boolean;
  onChange: (value: ParamValue) => void;
}) {
  const text = parameterText();
  const list = read?.choices ?? choices;
  // The person knows why nothing can be chosen yet
  const wait = read?.waitsFor ? fill(text.first, { name: read.waitsFor }) : reading && !list.length ? text.reading : read && !list.length ? text.emptyList : null;
  const more = read?.more && <p className="text-detail text-muted-foreground">{fill(text.listMore, { n: String(list.length) })}</p>;
  if (multiple && !wait) {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <CheckList id={id} label={name} choices={list} value={allAnswers(value)} missing={missing} onChange={onChange} />
        {more}
      </div>
    );
  }
  const chosen = oneAnswer(value);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Select id={id} aria-invalid={missing || undefined} disabled={!!wait} value={wait ? '' : chosen} onChange={(e) => onChange(e.target.value)}>
        <option value="">{wait ?? '--'}</option>
        {!wait && chosen && !list.some((c) => c.value === chosen) && <option value={chosen}>{chosen}</option>}
        {!wait && list.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
      </Select>
      {more}
    </div>
  );
}

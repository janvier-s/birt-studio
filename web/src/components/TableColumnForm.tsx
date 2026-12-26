import { useState, type ReactNode } from 'react';
import { Check, Plus } from 'lucide-react';
import type { Messages } from '../i18n';
import { formText, freeName } from '../lib/form-text';
import { columnOf } from '../lib/workbench-edit';
import { valueTypeName } from '../lib/parameter-text';
import type { BindTableColumnPayload, BoundColumnInfo, DataSetColumn, TableGroupInfo } from '../types';
import { ExpressionField } from './ExpressionField';
import { Button } from './ui/button';
import { Field, Input } from './ui/field';
import { SegmentedControl } from './ui/segmented-control';
import { Select } from './ui/select';

const CALCULATIONS = ['SUM', 'COUNT', 'COUNTDISTINCT', 'AVE', 'MIN', 'MAX', 'FIRST', 'LAST', 'CONCATENATE', 'RUNNINGSUM', 'RANK'] as const;
/** Another value on each row: shown in the repeated rows */
const EACH_ROW = ['RUNNINGSUM', 'RANK'];
/** The result is a value of the column itself */
const SAME_TYPE = ['MIN', 'MAX', 'FIRST', 'LAST'];
const WHOLE = ['COUNT', 'COUNTDISTINCT', 'RANK'];
const DATA_TYPES = ['string', 'integer', 'decimal', 'float', 'date', 'date-time', 'boolean'];
/** In the list of columns: a formula is written instead */
export const OTHER = '=expression';

/** The settings few people need, folded until asked for */
export function MoreOptions({ open, onToggle, children }: { open: boolean; onToggle: (open: boolean) => void; children: ReactNode }) {
  return (
    <details open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary className="w-fit cursor-pointer text-dense text-muted-foreground hover:text-foreground">{formText().more}</summary>
      <div className="mt-2.5 space-y-3">{children}</div>
    </details>
  );
}

/** Adds or changes a column, or a total, of a table: the name, the type and the formula come from the answers */
export function TableColumnForm({ t, columns, bound, groups, hasRoom, busy, entry, editing, onAdd, onSave, onCancel }: {
  t: Messages;
  columns: DataSetColumn[];
  bound: BoundColumnInfo[];
  groups: TableGroupInfo[];
  /** An empty cell waits in the repeated rows */
  hasRoom: boolean;
  busy: boolean;
  /** What the formula builder needs to know about a field */
  entry: (member: string, label: string) => Omit<Parameters<typeof ExpressionField>[0], 'value' | 'onChange' | 'onApply'>;
  /** The entry being changed: its name, its place and its title in the report stay */
  editing?: BoundColumnInfo;
  onAdd: (payload: BindTableColumnPayload) => void;
  onSave?: (fields: Record<string, string>, options: { separator?: string; ascending?: boolean }) => void;
  onCancel: () => void;
}) {
  const text = formText();
  const [mode, setMode] = useState<'column' | 'total'>(editing?.aggregateFunction ? 'total' : 'column');
  const [calculation, setCalculation] = useState<string>(editing?.aggregateFunction?.toUpperCase() ?? 'SUM');
  const was = editing?.expression ?? '';
  const wasColumn = columnOf(was);
  const written = !!editing && !wasColumn && !(editing.aggregateFunction?.toUpperCase() === 'COUNT' && was === '1');
  const [column, setColumn] = useState(written ? OTHER : wasColumn ?? '');
  const [group, setGroup] = useState('');
  const [title, setTitle] = useState('');
  const [show, setShow] = useState(true);
  const [more, setMore] = useState(written);
  const [filter, setFilter] = useState(editing?.filterExpr ?? '');
  const [separator, setSeparator] = useState(editing?.separator ?? ', ');
  // A new rank starts with the largest value; without an order in the report, BIRT starts with the smallest
  const [ascending, setAscending] = useState(editing?.aggregateFunction?.toUpperCase() === 'RANK' ? editing.ascending ?? true : false);
  // Empty: the value worked out from the answers is used
  const [ownName, setOwnName] = useState('');
  // The name of an entry that exists: changed everywhere it is used, after a question
  const [newName, setNewName] = useState(editing?.name ?? '');
  const [ownType, setOwnType] = useState('');
  const [ownFormula, setOwnFormula] = useState(written ? was : '');

  const total = mode === 'total';
  // The BIRT may not list the columns of its data: the table then knows at least its own
  const linked = bound.flatMap((b) => (b.aggregateFunction ? [] : columnOf(b.expression ?? '') ?? [])).map((name) => ({ name }) as DataSetColumn);
  const choices = columns.length > 0 || !total ? columns : linked;
  const onEachRow = !total || EACH_ROW.includes(calculation);
  const counting = total && calculation === 'COUNT';
  const byFormula = column === OTHER;
  const source = byFormula ? '' : column.trim();
  const known = choices.find((c) => c.name === source);
  const needsNumber = total && ['SUM', 'AVE', 'RUNNINGSUM'].includes(calculation);
  const unavailable = (c: DataSetColumn) => needsNumber && !!c.dataType &&
    ['string', 'boolean', 'date', 'date-time', 'datetime', 'time', 'blob'].includes(c.dataType.toLowerCase());
  const invalidColumn = !!known && unavailable(known) && !ownFormula.trim();

  const base = !total ? source : counting ? 'count' : source && `${calculation.toLowerCase()}_${source}`;
  const name = editing?.name || ownName.trim() || (base && freeName(base, bound.map((b) => b.name)));
  const sameType = !total || SAME_TYPE.includes(calculation);
  const type = ownType || (total && WHOLE.includes(calculation) ? 'integer' : calculation === 'CONCATENATE' && total ? 'string' : sameType ? known?.dataType || 'string' : 'decimal');
  const options: { separator?: string; ascending?: boolean } = !total ? {} : calculation === 'CONCATENATE' ? { separator } : calculation === 'RANK' ? { ascending } : {};
  // Counting rows needs no column: any value that is never empty will do
  const formula = ownFormula.trim() || (counting ? '1' : source && `dataSetRow[${JSON.stringify(source)}]`);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (invalidColumn || !name || !formula) return;
    if (editing) {
      onSave?.({
        ...(newName.trim() && newName.trim() !== editing.name ? { name: newName.trim() } : {}),
        ...(total ? { aggregateFunction: calculation } : {}),
        ...(formula !== was ? { [editing.expressionField || 'expression']: formula } : {}),
        ...(filter.trim() !== (editing.filterExpr ?? '') ? { filterExpr: filter.trim() } : {}),
        dataType: type,
      }, options);
      return;
    }
    const shown = title.trim();
    onAdd({
      columnName: source,
      bindingName: name,
      displayName: shown || (total ? name : known?.displayName || name),
      dataType: type,
      expression: formula,
      ...(onEachRow && show && hasRoom ? { createHeaderLabel: true } : {}),
      ...(total ? { aggregateFunction: calculation } : {}),
      ...(total && !onEachRow && show ? { showTotal: true, totalLabel: shown } : {}),
      ...(total && group ? { aggregateOn: group } : {}),
      ...options,
      ...(total && filter.trim() ? { filterExpr: filter.trim() } : {}),
    });
  }

  const tick = (checked: boolean, onChange: (checked: boolean) => void, label: string) => (
    <label className="flex cursor-pointer items-center gap-2 text-dense">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-primary" />
      {label}
    </label>
  );

  return (
    <form onSubmit={submit} className="space-y-3 rounded-card border border-border bg-background p-3.5">
      {!editing && <SegmentedControl<'column' | 'total'>
        label={t.workbenchTabBindings}
        value={mode}
        onValueChange={setMode}
        className="w-fit"
        options={[
          { value: 'column', label: t.workbenchBindingModeCol },
          { value: 'total', label: t.workbenchBindingModeAgg },
        ]}
      />}
      {editing ? <p className="font-medium">{text.edit} : <span className="font-mono">{editing.name}</span></p> : <p className="text-dense text-muted-foreground">{total ? text.total.intro : text.column.intro}</p>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {total && (
          <Field label={text.total.what}>
            {(id) => (
              <Select id={id} value={calculation} onChange={(e) => setCalculation(e.target.value)}>
                {CALCULATIONS.map((fn) => <option key={fn} value={fn}>{t.workbenchCalculations[fn]}</option>)}
              </Select>
            )}
          </Field>
        )}
        {!counting && (
          <Field label={total ? text.total.of : editing ? text.column.current : text.column.which}>
            {(id) =>
              choices.length > 0 ? (
                <Select
                  id={id}
                  required
                  value={column}
                  onChange={(e) => {
                    setColumn(e.target.value);
                    setOwnFormula('');
                    setOwnType('');
                    if (e.target.value === OTHER) setMore(true);
                  }}
                >
                  <option value="">{t.workbenchPickColumn}...</option>
                  {choices.map((c) => <option key={c.name} value={c.name} disabled={unavailable(c)}>{c.name}{unavailable(c) ? ` (${valueTypeName(c.dataType)})` : ''}</option>)}
                  <option value={OTHER}>{text.other}</option>
                </Select>
              ) : (
                <Input id={id} value={column} onChange={(e) => setColumn(e.target.value)} placeholder={t.workbenchExamples.column} className="font-mono" />
              )
            }
          </Field>
        )}
        {total && calculation === 'CONCATENATE' && (
          <Field label={text.total.separator} hint={text.total.separatorHint}>
            {(id, hint) => <Input id={id} aria-describedby={hint} value={separator} onChange={(e) => setSeparator(e.target.value)} />}
          </Field>
        )}
        {total && calculation === 'RANK' && (
          <Field label={text.total.rank}>
            {(id) => (
              <Select id={id} value={ascending ? 'up' : 'down'} onChange={(e) => setAscending(e.target.value === 'up')}>
                <option value="down">{text.total.largestFirst}</option>
                <option value="up">{text.total.smallestFirst}</option>
              </Select>
            )}
          </Field>
        )}
        {!editing && total && !onEachRow && (
          <Field label={text.total.where}>
            {(id) => (
              <Select id={id} value={group} onChange={(e) => setGroup(e.target.value)}>
                <option value="">{text.total.atEnd}</option>
                {groups.map((g) => <option key={g.id} value={g.name}>{text.total.atGroupEnd.replace('{name}', () => g.name)}</option>)}
              </Select>
            )}
          </Field>
        )}
        {!editing && <Field label={onEachRow ? text.column.title : text.total.label}>
          {(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={onEachRow ? text.column.titleExample : text.total.labelExample} />}
        </Field>}
      </div>

      {needsNumber && choices.some(unavailable) && (
        <p className={invalidColumn ? 'text-destructive' : 'text-muted-foreground'}>{text.total.numeric}</p>
      )}

      {!editing && onEachRow && (hasRoom ? tick(show, setShow, text.column.show) : <p className="text-detail text-muted-foreground">{text.column.noRoom}</p>)}

      {editing && (
        <Field label={text.name} hint={t.styling.renameHint}>
          {(id, hint) => <Input id={id} aria-describedby={hint} value={newName} onChange={(e) => setNewName(e.target.value)} />}
        </Field>
      )}

      <MoreOptions open={more} onToggle={setMore}>
        {!editing && total && !onEachRow && tick(!show, (hidden) => setShow(!hidden), text.total.hide)}
        <Field label={byFormula ? `${text.formula} *` : text.formula}>
          {(id) => (
            <ExpressionField
              id={id}
              {...entry('expression', text.formula)}
              value={ownFormula || formula}
              onChange={setOwnFormula}
              onApply={(edit) => setOwnFormula(edit.value)}
              placeholder='dataSetRow["..."]'
            />
          )}
        </Field>
        {total && (
          <Field label={text.onlySome} hint={text.onlySomeHint}>
            {(id) => (
              <ExpressionField id={id} {...entry('filterExpr', text.onlySome)} value={filter} onChange={setFilter} onApply={(edit) => setFilter(edit.value)} />
            )}
          </Field>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {!editing && <Field label={byFormula ? `${text.name} *` : text.name} hint={byFormula ? undefined : text.nameHint}>
            {(id, hint) => <Input id={id} aria-describedby={hint} value={ownName} onChange={(e) => setOwnName(e.target.value)} placeholder={base || t.workbenchExamples.name} className="font-mono" />}
          </Field>}
          <Field label={text.type}>
            {(id) => (
              <Select id={id} value={type} onChange={(e) => setOwnType(e.target.value)}>
                {[...new Set([...DATA_TYPES, type])].map((dt) => <option key={dt} value={dt}>{valueTypeName(dt)}</option>)}
              </Select>
            )}
          </Field>
        </div>
      </MoreOptions>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>{t.cancel}</Button>
        <Button variant="primary" size="sm" type="submit" disabled={busy || invalidColumn || !name || !formula}>
          {editing ? <Check aria-hidden /> : <Plus aria-hidden />}
          {busy ? t.workbenchSaving : editing ? text.save : text.add}
        </Button>
      </div>
    </form>
  );
}

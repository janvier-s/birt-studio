import { useState, type ReactNode } from 'react';
import { Filter, Pencil, Plus, Sigma, Trash2 } from 'lucide-react';
import { api, type ApiError, type DatasetColumnRule } from '../api';
import type { Messages } from '../i18n';
import type { ComputedColumnInfo, ElementNode, FilterCondInfo, ReportSnapshot } from '../types';
import { comfortText } from '../lib/data-comfort-text';
import { fill } from '../lib/data-text';
import { valueTypeName } from '../lib/parameter-text';
import { columnOf, filterEdit, filterValue, shownValue } from '../lib/workbench-edit';
import { ExpressionField } from './ExpressionField';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { Select } from './ui/select';
import { Tabs } from './ui/tabs';

const TYPES = ['string', 'integer', 'decimal', 'float', 'date', 'date-time', 'time', 'boolean'];
const OPERATORS = ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'like', 'not-like', 'between', 'not-between', 'in', 'not-in', 'is-null', 'is-not-null', 'is-true', 'is-false'];
const NO_VALUE = new Set(['is-null', 'is-not-null', 'is-true', 'is-false']);
const TWO_VALUES = new Set(['between', 'not-between']);
const OTHER = '\0other';

interface Props {
  dataSet: ElementNode;
  t: Messages;
  onClose: () => void;
  onChanged: (report: ReportSnapshot) => void;
}

/** The columns a data set computes and the rows it keeps, after its query. */
export function DatasetRulesDialog({ dataSet, t, onClose, onChanged }: Props) {
  const text = comfortText().rules;
  const [tab, setTab] = useState<'columns' | 'filters'>('columns');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** The entry in the form: its place in the list, or `new` */
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const columns = dataSet.computedColumns ?? [];
  const filters = dataSet.filters ?? [];

  async function run(change: () => Promise<{ report: ReportSnapshot }>) {
    setBusy(true);
    setError('');
    try {
      onChanged((await change()).report);
      setEditing(null);
    } catch (e) {
      const { code, detail } = e as ApiError;
      if (code === 'NAME_TAKEN') setError(comfortText().taken);
      else if (code === 'RENAME_LEFT') {
        const { name, ids } = detail as unknown as { name: string; ids: number[] };
        setError(fill(t.safety.renameLeftIn, { name, ids: ids.map((id) => `#${id}`).join(', ') }));
      } else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  const remove = (index: number) =>
    run(() => (tab === 'columns' ? api.changeComputedColumn(dataSet.id, { op: 'remove', index }) : api.changeDatasetFilter(dataSet.id, { op: 'remove', index })));

  const row = (index: number, name: string, content: ReactNode) => (
    <li key={index} className="flex items-center justify-between gap-2 px-3 py-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">{content}</div>
      <span className="flex shrink-0">
        <IconButton label={`${text.edit} · ${name}`} disabled={busy} onClick={() => setEditing(index)}><Pencil aria-hidden /></IconButton>
        <IconButton label={`${t.removeEntry} · ${name}`} disabled={busy} className="hover:text-destructive" onClick={() => void remove(index)}><Trash2 aria-hidden /></IconButton>
      </span>
    </li>
  );
  const list = (rows: ReactNode[], empty: string) =>
    rows.length ? <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">{rows}</ul>
      : <p className="rounded-card border border-dashed border-border p-4 text-center text-muted-foreground">{empty}</p>;

  const form = { dataSet, t, busy, onCancel: () => { setEditing(null); setError(''); } };
  return (
    <Dialog title={`${text.open} · ${dataSet.name ?? ''}`} closeLabel={t.closeDialog} onClose={onClose} closeOnBackdrop={editing === null} className="max-w-2xl">
      <div className="flex flex-col gap-3">
        <Tabs
          label={text.open}
          idBase="dataset-rules"
          value={tab}
          onValueChange={(next) => { setTab(next); form.onCancel(); }}
          tabs={[
            { value: 'columns', label: text.columns, count: columns.length, icon: <Sigma aria-hidden /> },
            { value: 'filters', label: text.filters, count: filters.length, icon: <Filter aria-hidden /> },
          ]}
        />
        <div role="tabpanel" id={`dataset-rules-panel-${tab}`} aria-labelledby={`dataset-rules-tab-${tab}`} className="flex flex-col gap-3">
          <p className="text-muted-foreground">{tab === 'columns' ? text.columnsIntro : text.filtersIntro}</p>
          {tab === 'columns'
            ? list(columns.map((c, i) => row(i, c.name, (
              <>
                <span className="font-medium">{c.name}</span>
                <span className="text-detail text-muted-foreground">{valueTypeName(c.dataType)}</span>
                <span className="break-all font-mono text-link">{c.aggregateFunction ? `${c.aggregateFunction}(${c.expression ?? ''})` : c.expression}</span>
              </>
            ))), text.noColumn)
            : list(filters.map((f, i) => row(i, columnOf(f.expr) ?? f.expr, (
              <>
                <span className={columnOf(f.expr) ? 'font-medium' : 'break-all font-mono'}>{columnOf(f.expr) ?? f.expr}</span>
                <span className="text-muted-foreground">{t.data.filter.ops[f.operator] ?? f.operator}</span>
                {f.value1 && <span className="break-all font-mono text-link">{shownValue(f.value1)}</span>}
                {f.value2 && <span className="text-muted-foreground">{t.data.filter.and}</span>}
                {f.value2 && <span className="break-all font-mono text-link">{shownValue(f.value2)}</span>}
              </>
            ))), text.noFilter)}
          {error && <InlineAlert title={error} />}
          {editing === null ? (
            <Button variant="outline" size="sm" className="self-start" onClick={() => setEditing('new')}>
              <Plus aria-hidden />
              {tab === 'columns' ? text.addColumn : text.addFilter}
            </Button>
          ) : tab === 'columns' ? (
            <ColumnForm
              key={editing}
              {...form}
              index={editing === 'new' ? undefined : editing}
              known={editing === 'new' ? undefined : columns[editing]}
              onSave={(rule) => void run(() => api.changeComputedColumn(dataSet.id, rule))}
            />
          ) : (
            <FilterForm
              key={editing}
              {...form}
              index={editing === 'new' ? undefined : editing}
              known={editing === 'new' ? undefined : filters[editing]}
              onSave={(rule) => void run(() => api.changeDatasetFilter(dataSet.id, { op: editing === 'new' ? 'add' : 'update', ...(editing === 'new' ? {} : { index: editing }), ...rule }))}
            />
          )}
        </div>
      </div>
    </Dialog>
  );
}

interface FormProps {
  dataSet: ElementNode;
  index?: number;
  busy: boolean;
  t: Messages;
  onCancel: () => void;
}
const FORM_CLASS = 'flex flex-col gap-2.5 rounded-card border border-border bg-background p-3.5';

function FormButtons({ t, busy, ready, isNew, onCancel }: { t: Messages; busy: boolean; ready: boolean; isNew: boolean; onCancel: () => void }) {
  return (
    <div className="flex justify-end gap-2">
      <Button variant="ghost" size="sm" onClick={onCancel}>{t.cancel}</Button>
      <Button variant="primary" size="sm" type="submit" disabled={busy || !ready}>{isNew ? t.add : comfortText().rules.save}</Button>
    </div>
  );
}

function ColumnForm({ dataSet, index, known, busy, t, onCancel, onSave }: FormProps & { known?: ComputedColumnInfo; onSave: (rule: DatasetColumnRule) => void }) {
  const text = comfortText().rules;
  const [name, setName] = useState(known?.name ?? '');
  const [dataType, setDataType] = useState(known?.dataType ?? 'decimal');
  const [expression, setExpression] = useState(known?.expression ?? '');
  const [total, setTotal] = useState(known?.aggregateFunction ?? '');
  const [condition, setCondition] = useState(known?.filterExpression ?? '');
  const place = (member: string) => ({ elementId: dataSet.id, property: 'computedColumns', member, index });

  function chooseTotal(next: string) {
    setTotal(next);
    if (next === 'COUNT' || next === 'RANK') setDataType('integer');
    if (next === 'CONCATENATE') setDataType('string');
  }

  return (
    <form
      className={FORM_CLASS}
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ op: known ? 'update' : 'add', index, name: name.trim(), dataType, expression, aggregateFunction: total, filterExpression: total ? condition : '' });
      }}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Field label={text.name}>{(id) => <Input id={id} autoFocus required value={name} onChange={(e) => setName(e.target.value)} placeholder={text.nameExample} className="font-mono" />}</Field>
        <Field label={text.type}>
          {(id) => (
            <Select id={id} value={dataType} onChange={(e) => setDataType(e.target.value)}>
              {TYPES.map((type) => <option key={type} value={type}>{valueTypeName(type)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={text.total}>
          {(id) => (
            <Select id={id} value={total} onChange={(e) => chooseTotal(e.target.value)}>
              {/* Eclipse has more of them */}
              {[...Object.keys(text.totals), ...(total && !(total in text.totals) ? [total] : [])].map((fn) => <option key={fn} value={fn}>{text.totals[fn] ?? fn}</option>)}
            </Select>
          )}
        </Field>
      </div>
      <Field label={text.expression} hint={total ? text.totalHint : undefined}>
        {(id) => (
          <ExpressionField
            id={id} t={t} label={text.expression} place={place('expression')} javascriptOnly className="font-mono"
            required={total !== 'COUNT'} value={expression} onChange={setExpression} onApply={(edit) => setExpression(edit.value)}
            placeholder='row["PRICE"] * row["QUANTITY"]'
          />
        )}
      </Field>
      {total && (
        <Field label={text.condition}>
          {(id) => (
            <ExpressionField
              id={id} t={t} label={text.condition} place={place('filterExpr')} javascriptOnly className="font-mono"
              value={condition} onChange={setCondition} onApply={(edit) => setCondition(edit.value)}
            />
          )}
        </Field>
      )}
      <FormButtons t={t} busy={busy} isNew={!known} onCancel={onCancel} ready={!!name.trim() && (!!expression.trim() || total === 'COUNT')} />
    </form>
  );
}

function FilterForm({ dataSet, index, known, busy, t, onCancel, onSave }: FormProps & { known?: FilterCondInfo; onSave: (rule: FilterCondInfo) => void }) {
  const text = t.data.filter;
  const columns = (dataSet.columns ?? []).map((c) => c.name);
  const [expr, setExpr] = useState(known?.expr ?? '');
  const [byExpr, setByExpr] = useState(columns.length === 0 || (!!known && !columns.includes(columnOf(known.expr) ?? '')));
  const [operator, setOperator] = useState(known?.operator ?? 'eq');
  const [value1, setValue1] = useState(shownValue(known?.value1 ?? ''));
  const [value2, setValue2] = useState(shownValue(known?.value2 ?? ''));
  const place = (member: string) => ({ elementId: dataSet.id, property: 'filter', member, index });
  const one = !NO_VALUE.has(operator);
  const two = TWO_VALUES.has(operator);

  const value = (label: string, member: string, now: string, set: (value: string) => void) => (
    <Field label={label}>
      {(id) => (
        <ExpressionField
          id={id} t={t} label={label} place={place(member)} javascriptOnly className="font-mono"
          value={now} onChange={set} onApply={(edit) => set(edit.value)}
        />
      )}
    </Field>
  );

  return (
    <form
      className={FORM_CLASS}
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          expr: expr.trim(),
          operator,
          value1: one ? filterEdit(value1, operator, known?.value1) : null,
          value2: two ? filterEdit(value2, operator, known?.value2) : null,
        });
      }}
    >
      <span className="font-semibold">{text.keep}</span>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Field label={text.column}>
          {(id) => (
            <Select
              id={id}
              value={byExpr ? OTHER : columnOf(expr) ?? ''}
              onChange={(e) => {
                const column = e.target.value;
                setByExpr(column === OTHER);
                if (column !== OTHER) setExpr(column && `row[${JSON.stringify(column)}]`);
              }}
            >
              <option value="">{text.chooseColumn}</option>
              {columns.map((c) => <option key={c} value={c}>{c}</option>)}
              <option value={OTHER}>{text.otherExpression}</option>
            </Select>
          )}
        </Field>
        <Field label={t.workbenchFilterOp}>
          {(id) => (
            <Select id={id} value={operator} onChange={(e) => setOperator(e.target.value)}>
              {[...OPERATORS, ...(OPERATORS.includes(operator) ? [] : [operator])].map((op) => <option key={op} value={op}>{text.ops[op] ?? op}</option>)}
            </Select>
          )}
        </Field>
      </div>
      {byExpr && (
        <ExpressionField
          t={t} label={t.workbenchFilterTarget} place={place('expr')} javascriptOnly className="font-mono"
          required value={expr} onChange={setExpr} onApply={(edit) => setExpr(edit.value)} placeholder='row["COUNTRY"]'
        />
      )}
      {one && (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {value(two ? text.valueFrom : text.value, 'value1', value1, setValue1)}
            {two && value(text.valueTo, 'value2', value2, setValue2)}
          </div>
          <p className="text-detail text-muted-foreground">
            {text.quotes} {operator.endsWith('in') ? text.list : operator.endsWith('like') ? text.like : ''}
          </p>
        </>
      )}
      <FormButtons t={t} busy={busy} isNew={!known} onCancel={onCancel} ready={!!expr.trim() && (!one || !!filterValue(value1, operator)) && (!two || !!filterValue(value2, operator))} />
    </form>
  );
}

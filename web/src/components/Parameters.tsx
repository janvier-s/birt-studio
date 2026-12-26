import { useEffect, useState } from 'react';
import { Link2 } from 'lucide-react';
import type { Messages } from '../i18n';
import type { ElementNode, ReportSnapshot } from '../types';
import { api, type ApiError, type NewParameter, type QueryInput, type QueryInputs } from '../api';
import { cn, FOCUS_RING } from '../lib/cn';
import { fill } from '../lib/data-text';
import { parameterText } from '../lib/parameter-text';
import { formText } from '../lib/form-text';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input } from './ui/field';
import { InlineAlert } from './ui/inline-alert';
import { Select } from './ui/select';

type Changed = (res: { report: ReportSnapshot; columnsError?: string }, select?: number) => void;

function messageOf(e: unknown): string {
  const code = (e as ApiError).code;
  return (code && parameterText().errors[code]) || (e instanceof Error ? e.message : String(e));
}

/** The value as the BIRT keeps it: the same in every language */
function written(type: string, value: string): string {
  if (type === 'dateTime' && value) return `${value.replace('T', ' ')}${value.length === 16 ? ':00' : ''}`;
  if (type === 'time' && value.length === 5) return `${value}:00`;
  if (type === 'decimal' || type === 'float') return value.trim().replace(',', '.');
  return value;
}

export function NewParameterDialog({ axelor, t, onClose, onCreated }: { axelor: boolean; t: Messages; onClose: () => void; onCreated: (name: string, id: number, report: ReportSnapshot) => void }) {
  const text = parameterText();
  const words = formText().parameter;
  const [draft, setDraft] = useState<Required<NewParameter>>({ name: '', promptText: '', dataType: 'string', defaultValue: '', required: true, hidden: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (change: Partial<NewParameter>) => setDraft((d) => ({ ...d, ...change }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const name = draft.name.trim();
      const res = await api.createParameter({ ...draft, name, defaultValue: written(draft.dataType, draft.defaultValue) });
      onCreated(name, res.id, res.report);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  const kind = { date: 'date', dateTime: 'datetime-local', time: 'time' }[draft.dataType] ?? 'text';
  const tick = (key: 'required' | 'hidden', label: string) => (
    <label className="flex items-center gap-2 text-dense">
      <input type="checkbox" checked={draft[key]} onChange={(e) => set({ [key]: e.target.checked })} className={FOCUS_RING} />
      {label}
    </label>
  );

  return (
    <Dialog
      title={text.newParameter}
      closeLabel={t.closeDialog}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" size="sm" type="submit" form="new-parameter" disabled={!draft.name.trim() || busy}>{busy ? t.creating : t.create}</Button>
        </>
      }
    >
      <form id="new-parameter" onSubmit={submit} className="flex flex-col gap-3">
        <p className="text-dense text-muted-foreground">{text.intro}</p>
        <Field label={`${text.name} *`} hint={axelor ? words.nameAxelor : words.name}>
          {(id, hint) => <Input id={id} aria-describedby={hint} autoFocus required placeholder={text.nameExample} value={draft.name} onChange={(e) => set({ name: e.target.value })} />}
        </Field>
        <Field label={text.question} hint={text.questionHint}>
          {(id, hint) => <Input id={id} aria-describedby={hint} placeholder={text.questionExample} value={draft.promptText} onChange={(e) => set({ promptText: e.target.value })} />}
        </Field>
        <Field label={text.type}>
          {(id) => (
            <Select id={id} value={draft.dataType} onChange={(e) => set({ dataType: e.target.value, defaultValue: '' })}>
              {Object.entries(text.types).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          )}
        </Field>
        <Field label={text.test} hint={text.testHint}>
          {(id, hint) =>
            draft.dataType === 'boolean' ? (
              <Select id={id} aria-describedby={hint} value={draft.defaultValue} onChange={(e) => set({ defaultValue: e.target.value })}>
                <option value="">{text.none}</option>
                <option value="true">{text.yes}</option>
                <option value="false">{text.no}</option>
              </Select>
            ) : (
              <Input id={id} aria-describedby={hint} type={kind} placeholder={text.examples[draft.dataType]} step={kind === 'text' ? undefined : 1} value={draft.defaultValue} onChange={(e) => set({ defaultValue: e.target.value })} />
            )
          }
        </Field>
        {tick('required', text.required)}
        {tick('hidden', axelor ? words.hiddenAxelor : words.hidden)}
        {error && <InlineAlert title={error} />}
      </form>
    </Dialog>
  );
}

/** What a list shows as chosen: "p:Name", "c:COLUMN", "keep" for a formula written by hand, or nothing */
const choiceOf = (one: QueryInput) => (one.parameter ? `p:${one.parameter}` : one.column ? `c:${one.column}` : one.formula ? 'keep' : '');

/** The words just before a "?", such as "id > ?". Nothing when a "?" of the query is only text. */
function wordsBefore(sql: string, position: number, count: number): string | null {
  const parts = sql.split('?');
  if (parts.length - 1 !== count) return null;
  const words = parts[position - 1].trim().split(/\s+/).slice(-2).join(' ');
  return words ? `${words} ?` : null;
}

/** Says where each "?" of a query takes its value */
export function QueryInputsDialog({ axelor, dataSet, parameters, t, onClose, onChanged }: {
  axelor: boolean;
  dataSet: ElementNode;
  parameters: ElementNode[];
  t: Messages;
  onClose: () => void;
  onChanged: Changed;
}) {
  const text = parameterText();
  const [query, setQuery] = useState<QueryInputs | null>(null);
  const [chosen, setChosen] = useState<Record<number, string>>({});
  /** The "?" that waits for a parameter being created */
  const [creatingFor, setCreatingFor] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    api.queryInputs(dataSet.id).then(
      (res) => {
        if (!current) return;
        setQuery(res);
        setChosen(Object.fromEntries(res.inputs.map((one) => [one.position, choiceOf(one)])));
      },
      (e) => current && setError(messageOf(e)),
    );
    return () => {
      current = false;
    };
  }, [dataSet.id]);

  const changes = (query?.inputs ?? []).filter((one) => chosen[one.position] && chosen[one.position] !== choiceOf(one));

  const retry = changes.length === 0 && !!query && !dataSet.columns?.length &&
    !dataSet.hasDdlStatements && query.inputs.every((one) => choiceOf(one));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || (!changes.length && !retry)) return;
    setBusy(true);
    setError(null);
    try {
      const inputs = changes.map(({ position }) => {
        const value = chosen[position].slice(2);
        return chosen[position].startsWith('p:') ? { position, parameter: value } : { position, column: value };
      });
      onChanged(await api.connectQuery(dataSet.id, inputs));
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  if (creatingFor !== null) {
    return (
      <NewParameterDialog
        axelor={axelor}
        t={t}
        onClose={() => setCreatingFor(null)}
        onCreated={(name, _id, report) => {
          onChanged({ report });
          setChosen((c) => ({ ...c, [creatingFor]: `p:${name}` }));
          setCreatingFor(null);
        }}
      />
    );
  }

  return (
    <Dialog
      title={fill(text.connectTitle, { name: dataSet.name ?? '' })}
      closeLabel={t.closeDialog}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" size="sm" type="submit" form="connect-query" disabled={(!changes.length && !retry) || busy}>{retry ? text.retryColumns : text.save}</Button>
        </>
      }
    >
      <form id="connect-query" onSubmit={submit} className="flex flex-col gap-3">
        <p className="text-dense text-muted-foreground">{text.connectIntro}</p>
        {dataSet.queryText && (
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-control border border-border bg-field p-2 font-mono text-detail">{dataSet.queryText.trim()}</pre>
        )}
        {!query && !error && <p className="text-dense text-muted-foreground">{text.loading}</p>}
        {query?.inputs.map((one) => {
          const words = wordsBefore(dataSet.queryText ?? '', one.position, query.inputs.length);
          return (
          <Field key={one.position} label={words ? fill(text.markIn, { text: words }) : fill(text.mark, { n: String(one.position) })}>
            {(id) => (
              <Select
                id={id}
                value={chosen[one.position] ?? ''}
                onChange={(e) => (e.target.value === 'new' ? setCreatingFor(one.position) : setChosen((c) => ({ ...c, [one.position]: e.target.value })))}
              >
                {!choiceOf(one) && <option value="">{text.choose}</option>}
                {one.formula && <option value="keep">{fill(text.formula, { text: one.formula })}</option>}
                <optgroup label={text.parameters}>
                  {parameters.map((p) => <option key={p.id} value={`p:${p.name}`}>{p.name}</option>)}
                  <option value="new">{text.createOne}</option>
                </optgroup>
                {query.columns.length > 0 && (
                  <optgroup label={text.columns}>
                    {query.columns.map((c) => <option key={c.name} value={`c:${c.name}`}>{c.name}</option>)}
                  </optgroup>
                )}
              </Select>
            )}
          </Field>
          );
        })}
        {error && <InlineAlert title={error} />}
      </form>
    </Dialog>
  );
}

/** On the row of a data set whose query has "?": orange while a value is missing */
export function ConnectQueryButton({ dataSet, onClick }: { dataSet: ElementNode; onClick: () => void }) {
  const text = parameterText();
  if (!dataSet.inputCount) return null;
  const label = dataSet.missingInputs ? fill(text.connectMissing, { n: String(dataSet.missingInputs) }) : text.connect;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      title={label}
      aria-label={`${label} : ${dataSet.name || dataSet.id}`}
      className={cn('rounded-control p-0.5 hover:bg-accent', dataSet.missingInputs ? 'text-warning' : 'text-muted-foreground', FOCUS_RING)}
    >
      <Link2 aria-hidden className="size-3.5" />
    </button>
  );
}

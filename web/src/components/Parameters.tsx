import { useEffect, useState } from 'react';
import { Link2, X } from 'lucide-react';
import type { Messages } from '../i18n';
import type { ElementNode, ReportSnapshot } from '../types';
import { api, type ApiError, type NewParameter, type QueryAmong, type QueryInput, type QueryInputs } from '../api';
import { cn, FOCUS_RING } from '../lib/cn';
import { fill } from '../lib/data-text';
import { parameterText } from '../lib/parameter-text';
import { formText } from '../lib/form-text';
import { CheckList } from './ParameterAnswer';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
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

type How = 'free' | 'fixed' | 'query' | 'keep';
type Choice = { value: string; label: string };

/** The types of the columns, as the parameters call them */
const typeOfColumn = (type: string) => (type === 'date-time' ? 'dateTime' : type);
const NO_CHOICE: Choice = { value: '', label: '' };

/** A list that BIRT reads with a formula cannot be shown here as a column */
const byFormula = (p: ElementNode) => !!p.list && (p.list.valueColumn === null || p.list.labelColumn === null);
const listsOf = (parameters: ElementNode[]) => parameters.filter((p) => p.list && !p.multiple);

/** Creates a parameter, or changes what an existing one asks. Its name and its type then stay: the BIRT reads them. */
export function ParameterDialog({ axelor, param, dataSets, parameters, oneOnly = false, t, onClose, onDone }: {
  axelor: boolean;
  /** The parameter to change */
  param?: ElementNode;
  dataSets: ElementNode[];
  parameters: ElementNode[];
  /** It takes the place of a "?": several answers do not fit */
  oneOnly?: boolean;
  t: Messages;
  onClose: () => void;
  onDone: (name: string, id: number, report: ReportSnapshot) => void;
}) {
  const text = parameterText();
  const words = formText().parameter;
  const [draft, setDraft] = useState(() => ({
    name: param?.name ?? '',
    promptText: param?.promptText ?? '',
    dataType: param?.dataType ?? 'string',
    defaultValue: param?.defaultValue ?? '',
    defaultValues: param?.defaultValues ?? [],
    required: param ? !!param.isRequired : true,
    hidden: !!param?.notAsked,
    multiple: !!param?.multiple,
    how: (param && byFormula(param) ? 'keep' : param?.list ? 'query' : param?.choices?.length ? 'fixed' : 'free') as How,
    choices: (param?.choices?.length ? param.choices.map((c) => ({ value: c.value, label: c.label === c.value ? '' : c.label })) : [NO_CHOICE, NO_CHOICE]) as Choice[],
    dataSet: param?.list?.dataSet ?? '',
    valueColumn: param?.list?.valueColumn ?? '',
    labelColumn: param?.list?.labelColumn ?? '',
    after: param?.after ?? '',
  }));
  const [first] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (change: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...change }));

  const how = draft.dataType === 'boolean' ? 'free' : draft.how;
  const multiple = draft.multiple && how !== 'free' && !oneOnly;
  const choices = draft.choices.filter((c) => c.value.trim() || c.label.trim()).map((c) => ({ value: written(draft.dataType, c.value.trim()), label: c.label.trim() || c.value.trim() }));
  const query = dataSets.find((d) => d.name === draft.dataSet);
  const columns = query?.columns ?? [];
  // Neither itself, nor a list that already waits for it
  const chain = param?.group?.cascading ? parameters.filter((p) => p.group?.id === param.group!.id) : [];
  const later = chain.slice(chain.findIndex((p) => p.id === param?.id) + 1);
  const earlier = listsOf(parameters).filter((p) => p.id !== param?.id && !later.some((l) => l.id === p.id));

  function chooseQuery(name: string) {
    // The query may already say which answer it waits for
    const waits = dataSets.find((d) => d.name === name)?.inputParameters ?? [];
    set({ dataSet: name, valueColumn: '', labelColumn: '', after: earlier.filter((p) => waits.includes(p.name ?? '')).at(-1)?.name ?? '' });
  }

  function chooseValue(name: string) {
    const type = typeOfColumn(columns.find((c) => c.name === name)?.dataType ?? '');
    set({ valueColumn: name, ...(!param && type in text.types && type !== 'boolean' && type !== draft.dataType ? { dataType: type, defaultValue: '' } : {}) });
  }

  /** What the list becomes, or nothing when it did not change */
  function listAsked(): Pick<NewParameter, 'choices' | 'list'> {
    const same = (keys: (keyof typeof draft)[]) => param && keys.every((k) => JSON.stringify(draft[k]) === JSON.stringify(first[k]));
    if (how === 'keep') return {};
    if (how === 'fixed') return same(['how', 'choices']) ? {} : { choices };
    if (how === 'query') {
      if (same(['how', 'dataSet', 'valueColumn', 'labelColumn', 'after'])) return {};
      return { list: { dataSet: draft.dataSet, valueColumn: draft.valueColumn, labelColumn: draft.labelColumn || undefined, after: draft.after || undefined } };
    }
    return !param || first.how === 'free' ? {} : { list: null };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const name = draft.name.trim();
      const { promptText, required, hidden } = draft;
      const answers = {
        promptText, required, hidden, multiple, ...listAsked(),
        // Not asked here for several answers read by a query: what the BIRT has stays
        ...(multiple ? (how === 'fixed' ? { defaultValues: draft.defaultValues.filter((v) => choices.some((c) => c.value === v)) } : {}) : { defaultValue: written(draft.dataType, draft.defaultValue) }),
      };
      const res = param ? await api.changeParameter(param.id, answers) : await api.createParameter({ ...answers, name, dataType: draft.dataType });
      onDone(name, res.id, res.report);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  const kind = { date: 'date', dateTime: 'datetime-local', time: 'time' }[draft.dataType] ?? 'text';
  const tick = (key: 'required' | 'hidden' | 'multiple', label: string) => (
    <label className="flex items-center gap-2 text-dense">
      <input type="checkbox" checked={draft[key]} onChange={(e) => set({ [key]: e.target.checked })} className={FOCUS_RING} />
      {label}
    </label>
  );
  const setChoice = (at: number, change: Partial<Choice>) => set({ choices: draft.choices.map((c, i) => (i === at ? { ...c, ...change } : c)) });
  const ready = draft.name.trim() && (how !== 'fixed' || choices.length > 0) && (how !== 'query' || (query && draft.valueColumn));

  return (
    <Dialog
      title={param ? fill(text.editTitle, { name: param.name ?? '' }) : text.newParameter}
      closeLabel={t.closeDialog}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" size="sm" type="submit" form="new-parameter" disabled={!ready || busy}>{param ? text.save : busy ? t.creating : t.create}</Button>
        </>
      }
    >
      <form id="new-parameter" onSubmit={submit} className="flex flex-col gap-3">
        {!param && <p className="text-dense text-muted-foreground">{text.intro}</p>}
        {!param && (
          <Field label={`${text.name} *`} hint={axelor ? words.nameAxelor : words.name}>
            {(id, hint) => <Input id={id} aria-describedby={hint} autoFocus required placeholder={text.nameExample} value={draft.name} onChange={(e) => set({ name: e.target.value })} />}
          </Field>
        )}
        <Field label={text.question} help={text.questionHint}>
          {(id, hint) => <Input id={id} aria-describedby={hint} placeholder={text.questionExample} value={draft.promptText} onChange={(e) => set({ promptText: e.target.value })} />}
        </Field>
        {!param && (
          <Field label={text.type}>
            {(id) => (
              <Select id={id} value={draft.dataType} onChange={(e) => set({ dataType: e.target.value, defaultValue: '', defaultValues: [] })}>
                {Object.entries(text.types).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            )}
          </Field>
        )}
        {draft.dataType !== 'boolean' && (
          <Field label={text.how}>
            {(id) => (
              <Select id={id} value={how} onChange={(e) => set({ how: e.target.value as How })}>
                {(['free', 'fixed', 'query', ...(first.how === 'keep' ? ['keep'] : [])]).map((one) => <option key={one} value={one}>{text.hows[one]}</option>)}
              </Select>
            )}
          </Field>
        )}

        {how === 'fixed' && (
          <Field label={text.choices} help={text.choicesHint}>
            {(id, hint) => (
              <div id={id} role="group" aria-label={text.choices} aria-describedby={hint} className="flex flex-col gap-1.5">
                {draft.choices.map((c, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <Input aria-label={`${text.choiceValue} ${i + 1}`} placeholder={i ? text.choiceValue : text.choiceValueExample} type={kind} step={kind === 'text' ? undefined : 1} value={c.value} onChange={(e) => setChoice(i, { value: e.target.value })} />
                    <Input aria-label={`${text.choiceLabel} ${i + 1}`} placeholder={i ? text.choiceLabel : text.choiceLabelExample} value={c.label} onChange={(e) => setChoice(i, { label: e.target.value })} />
                    <IconButton label={text.removeChoice} disabled={draft.choices.length === 1} onClick={() => set({ choices: draft.choices.filter((_, at) => at !== i) })}><X aria-hidden /></IconButton>
                  </div>
                ))}
                <Button variant="outline" size="sm" className="self-start" onClick={() => set({ choices: [...draft.choices, NO_CHOICE] })}>{text.addChoice}</Button>
              </div>
            )}
          </Field>
        )}

        {how === 'query' && (dataSets.length === 0 ? <InlineAlert tone="warning" title={text.noListQuery} /> : (
          <>
            <Field label={`${text.listQuery} *`} hint={text.listQueryHint}>
              {(id, hint) => (
                <Select id={id} aria-describedby={hint} value={draft.dataSet} onChange={(e) => chooseQuery(e.target.value)}>
                  <option value="">{text.choose}</option>
                  {dataSets.map((d) => (
                    <option key={d.id} value={d.name ?? ''} disabled={!d.columns?.length}>{d.columns?.length ? d.name : fill(text.unread, { name: d.name ?? '' })}</option>
                  ))}
                </Select>
              )}
            </Field>
            {query && (
              <>
                <Field label={`${text.valueColumn} *`} hint={text.valueColumnHint}>
                  {(id, hint) => (
                    <Select id={id} aria-describedby={hint} value={draft.valueColumn} onChange={(e) => chooseValue(e.target.value)}>
                      <option value="">{text.choose}</option>
                      {columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </Select>
                  )}
                </Field>
                <Field label={text.labelColumn}>
                  {(id) => (
                    <Select id={id} value={draft.labelColumn} onChange={(e) => set({ labelColumn: e.target.value })}>
                      <option value="">{text.sameColumn}</option>
                      {columns.filter((c) => c.name !== draft.valueColumn).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </Select>
                  )}
                </Field>
                {earlier.length > 0 && (
                  <Field label={text.after} hint={text.afterHint}>
                    {(id, hint) => (
                      <Select id={id} aria-describedby={hint} value={draft.after} onChange={(e) => set({ after: e.target.value })}>
                        <option value="">{text.afterNo}</option>
                        {earlier.map((p) => <option key={p.id} value={p.name ?? ''}>{fill(text.afterYes, { name: p.name ?? '' })}</option>)}
                      </Select>
                    )}
                  </Field>
                )}
              </>
            )}
          </>
        ))}

        {how !== 'free' && !oneOnly && (
          <div className="flex flex-col gap-1">
            {tick('multiple', text.multiple)}
            {multiple && <p className="text-detail text-muted-foreground">{text.multipleHint}</p>}
          </div>
        )}

        {!(multiple && how !== 'fixed') && (how !== 'fixed' || choices.length > 0) && (
          <Field label={text.test} hint={how === 'query' || how === 'keep' ? text.testValueHint : text.testHint}>
            {(id, hint) =>
              how === 'fixed' && multiple ? (
                <CheckList id={id} describedBy={hint} label={text.test} choices={choices} value={draft.defaultValues.filter((v) => choices.some((c) => c.value === v))} onChange={(defaultValues) => set({ defaultValues })} />
              ) : how === 'fixed' ? (
                <Select id={id} aria-describedby={hint} value={choices.some((c) => c.value === draft.defaultValue) ? draft.defaultValue : ''} onChange={(e) => set({ defaultValue: e.target.value })}>
                  <option value="">{text.none}</option>
                  {choices.map((c, i) => <option key={i} value={c.value}>{c.label}</option>)}
                </Select>
              ) : draft.dataType === 'boolean' ? (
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
        )}
        {tick('required', text.required)}
        {tick('hidden', axelor ? words.hiddenAxelor : words.hidden)}
        {error && <InlineAlert title={error} />}
      </form>
    </Dialog>
  );
}

/** What a list shows as chosen: "p:Name", "c:COLUMN", "keep" for a formula written by hand, or nothing */
const choiceOf = (one: QueryInput) => (one.parameter ? `p:${one.parameter}` : one.column ? `c:${one.column}` : one.formula ? 'keep' : '');

const keptOf = (among: QueryAmong[]) => Object.fromEntries([...among].reverse().map((one) => [one.parameter, one.column]));

/** The words just before a "?", such as "id > ?". Nothing when a "?" of the query is only text. */
function wordsBefore(sql: string, position: number, count: number): string | null {
  const parts = sql.split('?');
  if (parts.length - 1 !== count) return null;
  const words = parts[position - 1].trim().split(/\s+/).slice(-2).join(' ');
  return words ? `${words} ?` : null;
}

/** Says where each "?" of a query takes its value */
export function QueryInputsDialog({ axelor, dataSet, dataSets, parameters, t, onClose, onChanged }: {
  axelor: boolean;
  dataSet: ElementNode;
  dataSets: ElementNode[];
  parameters: ElementNode[];
  t: Messages;
  onClose: () => void;
  onChanged: Changed;
}) {
  const text = parameterText();
  const [query, setQuery] = useState<QueryInputs | null>(null);
  const [chosen, setChosen] = useState<Record<number, string>>({});
  /** For each parameter with several answers, the column to compare */
  const [kept, setKept] = useState<Record<string, string>>({});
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
        setKept(keptOf(res.among));
      },
      (e) => current && setError(messageOf(e)),
    );
    return () => {
      current = false;
    };
  }, [dataSet.id]);

  const changes = (query?.inputs ?? []).filter((one) => chosen[one.position] && chosen[one.position] !== choiceOf(one));

  const several = parameters.filter((p) => p.multiple || (query && keptOf(query.among)[p.name ?? '']));
  const keptChanged = !!query && several.some((p) => (kept[p.name ?? ''] ?? '') !== (keptOf(query.among)[p.name ?? ''] ?? ''));
  const changed = changes.length > 0 || keptChanged;

  const retry = !changed && !!query && query.inputs.length > 0 && !dataSet.columns?.length &&
    !dataSet.hasDdlStatements && query.inputs.every((one) => choiceOf(one));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !query || (!changed && !retry)) return;
    setBusy(true);
    setError(null);
    try {
      const inputs = changes.map(({ position }) => {
        const value = chosen[position].slice(2);
        return chosen[position].startsWith('p:') ? { position, parameter: value } : { position, column: value };
      });
      // A second column for the same parameter was written elsewhere: it is not touched unless this one changes
      const same = query.among.filter((one) => (kept[one.parameter] ?? '') === keptOf(query.among)[one.parameter]);
      const added = Object.entries(kept).filter(([name, column]) => column && !same.some((one) => one.parameter === name)).map(([parameter, column]) => ({ column, parameter }));
      onChanged(await api.connectQuery(dataSet.id, inputs, keptChanged ? [...same, ...added] : undefined));
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  if (creatingFor !== null) {
    return (
      <ParameterDialog
        axelor={axelor}
        dataSets={dataSets}
        parameters={parameters}
        oneOnly
        t={t}
        onClose={() => setCreatingFor(null)}
        onDone={(name, _id, report) => {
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
          <Button variant="primary" size="sm" type="submit" form="connect-query" disabled={(!changed && !retry) || busy}>{retry ? text.retryColumns : text.save}</Button>
        </>
      }
    >
      <form id="connect-query" onSubmit={submit} className="flex flex-col gap-3">
        <p className="text-dense text-muted-foreground">{dataSet.inputCount ? text.connectIntro : text.amongIntro}</p>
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
                  {parameters.map((p) => <option key={p.id} value={`p:${p.name}`} disabled={p.multiple}>{p.multiple ? fill(text.several, { name: p.name ?? '' }) : p.name}</option>)}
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
        {query && !!dataSet.columns?.length && several.map((p) => p.list?.dataSet === dataSet.name ? (
          <p key={p.id} className="text-dense text-muted-foreground">{fill(text.ownList, { name: p.name ?? '' })}</p>
        ) : (
          <Field key={p.id} label={fill(text.among, { name: p.name ?? '' })} hint={text.amongHint}>
            {(id, hint) => (
              <Select id={id} aria-describedby={hint} value={kept[p.name ?? ''] ?? ''} onChange={(e) => setKept((k) => ({ ...k, [p.name ?? '']: e.target.value }))}>
                <option value="">{text.amongNone}</option>
                {dataSet.columns!.map((c) => <option key={c.name} value={c.name}>{fill(text.amongColumn, { name: c.name })}</option>)}
              </Select>
            )}
          </Field>
        ))}
        {error && <InlineAlert title={error} />}
      </form>
    </Dialog>
  );
}

/** On the row of a data set whose query has "?", or whose rows a parameter with several answers can choose: orange while a value is missing */
export function ConnectQueryButton({ dataSet, parameters, onClick }: { dataSet: ElementNode; parameters: ElementNode[]; onClick: () => void }) {
  const text = parameterText();
  const several = !!dataSet.columns?.length && dataSet.extensionId !== 'script' && parameters.some((p) => p.multiple);
  if (!dataSet.inputCount && !several) return null;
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

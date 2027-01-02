import { ProblemText } from './ProblemText';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpAZ,
  Check,
  Database,
  Filter,
  FolderTree,
  Pencil,
  Plus,
  Sigma,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { api, NOT_RENAMED } from '../api';
import { columnOf, filterValue, otherDirection, shownValue } from '../lib/workbench-edit';
import { valueTypeName } from '../lib/parameter-text';
import { formText, freeName } from '../lib/form-text';
import { MoreOptions, OTHER, TableColumnForm } from './TableColumnForm';
import type { Messages } from '../i18n';
import type {
  BindTableColumnPayload,
  BoundColumnInfo,
  DataSetColumn,
  ElementNode,
  ExpressionEdit,
  FilterCondInfo,
  ManageTableGroupPayload,
  ReportSnapshot,
  SortKeyInfo,
  TableGroupInfo,
} from '../types';
import { ExpressionButton, ExpressionField } from './ExpressionField';
import { readsDatabase } from '../lib/database';
import { queryReason } from '../lib/data-text';
import { elementName, typeName } from '../lib/element-name';
import { bindingUses, hasEmptyDetailCell, unboundColumns } from '../lib/table-bindings';
import { Modal } from './Modal';
import { cn } from '../lib/cn';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Field, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { Select } from './ui/select';
import { Tabs } from './ui/tabs';

interface Props {
  table: ElementNode;
  report: ReportSnapshot;
  t: Messages;
  onClose: () => void;
  onBindTableColumn: (tableId: number, payload: BindTableColumnPayload) => Promise<void>;
  onManageTableGroup: (tableId: number, payload: ManageTableGroupPayload) => Promise<void>;
  onSetDataSet: (tableId: number, name: string) => Promise<void>;
  onMutateStructure: (
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) => Promise<void>;
}

type TabKey = 'bindings' | 'groups' | 'sorting' | 'filtering';

const PAGE_BREAK_BEFORE_OPTS = ['auto', 'always', 'always-excluding-first', 'avoid'];
const PAGE_BREAK_AFTER_OPTS = ['auto', 'always', 'always-excluding-last', 'avoid'];
const FILTER_OPERATORS = ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'like', 'not-like', 'between', 'not-between', 'in', 'not-in', 'is-null', 'is-not-null', 'is-true', 'is-false'];
const UNARY_OPS = new Set(['is-null', 'is-not-null', 'is-true', 'is-false']);
const RANGE_OPS = new Set(['between', 'not-between']);

export function TableDataWorkbench({
  table,
  report,
  t,
  onClose,
  onBindTableColumn,
  onManageTableGroup,
  onSetDataSet,
  onMutateStructure,
}: Props) {
  const [tab, setTab] = useState<TabKey>('bindings');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggleSortLabel = t.workbenchToggleSort;

  const boundColumns: BoundColumnInfo[] = table.boundDataColumns || [];
  const tableGroups: TableGroupInfo[] = table.tableGroups || [];
  const sortKeys: SortKeyInfo[] = table.sortKeys || [];
  const filterConds: FilterCondInfo[] = table.filterConds || [];

  const linkedDataSet = useMemo(() => {
    if (!table.dataSet) return null;
    return report.dataSets.find((ds) => ds.name === table.dataSet) || null;
  }, [report.dataSets, table.dataSet]);

  // Many reports do not keep the columns of a data set: read them without writing anything in the report.
  // A database is asked only when the user wants it.
  const [readCols, setReadCols] = useState<{ id: number; columns: DataSetColumn[] } | null>(null);
  const askId = linkedDataSet && !linkedDataSet.columns?.length && !linkedDataSet.hasDdlStatements ? linkedDataSet.id : null;
  const askFirst = linkedDataSet != null && readsDatabase(report, linkedDataSet);
  const [asked, setAsked] = useState<number | null>(null);
  const [readError, setReadError] = useState('');
  const readId = askFirst && asked !== askId ? null : askId;
  useEffect(() => {
    if (readId == null) return;
    setReadError('');
    let gone = false;
    api
      .previewDataSet(readId, { mode: 'live', maxRows: 1 })
      .then((res) => !gone && res.ok && setReadCols({ id: readId, columns: res.columns }))
      .catch((e) => {
        if (gone || !askFirst) return;
        setReadError(e instanceof Error ? queryReason(e.message) : String(e));
        setAsked(null);
      });
    return () => {
      gone = true;
    };
  }, [readId]);
  const dataSetCols: DataSetColumn[] = askId != null ? (readCols?.id === askId ? readCols.columns : []) : linkedDataSet?.columns || [];

  /** row["X"] only works once X is linked to the table: link the columns of the data set that an expression needs */
  async function bindMissing(...expressions: string[]) {
    for (const col of unboundColumns(expressions, boundColumns, dataSetCols)) {
      await onBindTableColumn(table.id, { columnName: col.name, displayName: col.displayName || col.name, dataType: col.dataType });
    }
  }

  const exampleColumn = boundColumns.find((b) => !b.aggregateFunction)?.name ?? dataSetCols[0]?.name;
  const rowExample = exampleColumn ? `row[${JSON.stringify(exampleColumn)}]` : 'row["..."]';
  const emptyDetailCell = hasEmptyDetailCell(table);
  // The linked column whose removal waits for an answer
  const [removing, setRemoving] = useState<{ index: number; name: string; uses: string[] } | null>(null);

  // The form that adds an entry stays folded until asked for
  const [adding, setAdding] = useState(false);
  // The linked column or total whose questions are asked again
  const [editingName, setEditingName] = useState<string | null>(null);
  const addButton = (label: string) => (
    <Button variant="outline" size="sm" tooltip={t.newEntryHint} onClick={() => setAdding(true)}>
      <Plus aria-hidden />
      {label}
    </Button>
  );

  // Groups form state
  const [grpName, setGrpName] = useState('');
  const [grpKeyExpr, setGrpKeyExpr] = useState('');
  const [grpByFormula, setGrpByFormula] = useState(false);
  const [grpMore, setGrpMore] = useState(false);
  const [grpSortDir, setGrpSortDir] = useState<'asc' | 'desc'>('asc');
  const [grpHeader, setGrpHeader] = useState(true);
  const [grpFooter, setGrpFooter] = useState(true);
  const [grpRepeatHeader, setGrpRepeatHeader] = useState(true);
  const [grpBreakBefore, setGrpBreakBefore] = useState('auto');
  const [grpBreakAfter, setGrpBreakAfter] = useState('auto');
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [editGrpKeyExpr, setEditGrpKeyExpr] = useState('');
  const [editGrpSortDir, setEditGrpSortDir] = useState<'asc' | 'desc'>('asc');

  // Sort form state
  const [sortKey, setSortKey] = useState('');
  const [sortByFormula, setSortByFormula] = useState(false);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Filter form state
  const [filterExpr, setFilterExpr] = useState('');
  const [filterByExpr, setFilterByExpr] = useState(false);
  const [filterOp, setFilterOp] = useState('eq');
  const [filterVal1, setFilterVal1] = useState('');
  const [filterVal2, setFilterVal2] = useState('');

  async function runAction(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e: any) {
      if (e?.code !== NOT_RENAMED) setError(e instanceof Error ? e.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddBinding(payload: BindTableColumnPayload) {
    // The daemon would rewrite the binding that has this name, and every item that shows it
    if (boundColumns.some((b) => b.name === payload.bindingName)) {
      setError(t.workbenchNameTaken.replace('{name}', () => payload.bindingName ?? ''));
      return;
    }
    await runAction(async () => {
      await onBindTableColumn(table.id, { ...payload, ...(table.dataSet ? { dataSetName: table.dataSet } : {}) });
      onClose();
    });
  }

  async function handleAddGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!grpKeyExpr.trim()) return;
    await runAction(async () => {
      await bindMissing(grpKeyExpr);
      await onManageTableGroup(table.id, {
        action: 'add',
        name: grpName.trim() || grpAutoName,
        keyExpr: grpKeyExpr.trim(),
        sortDirection: grpSortDir,
        addHeaderRow: grpHeader,
        addFooterRow: grpFooter,
        repeatHeader: grpRepeatHeader,
        ...(grpBreakBefore !== 'auto' ? { pageBreakBefore: grpBreakBefore } : {}),
        ...(grpBreakAfter !== 'auto' ? { pageBreakAfter: grpBreakAfter } : {}),
      });
      setGrpName('');
      setGrpKeyExpr('');
      setAdding(false);
    });
  }

  async function saveGroup(g: TableGroupInfo, keyExpr: string | ExpressionEdit) {
    await onManageTableGroup(table.id, {
      action: 'update',
      groupId: g.id,
      name: g.name,
      keyExpr,
      ...(editingGroupId === g.id ? { sortDirection: editGrpSortDir } : {}),
    });
    setEditingGroupId(null);
  }

  /** The builder's button for one field of an entry already in the report */
  const entryButton = (property: string, member: string, index: number, value: string | null | undefined, label: string) => (
    <ExpressionButton
      value={value || ''}
      place={{ elementId: table.id, property, member, index }}
      label={label}
      t={t}
      onApply={(edit) => onMutateStructure(table.id, property, 'update', { index, item: { [member]: edit } })}
    />
  );

  /** The builder for one field of an entry being added */
  const newEntry = (property: string, member: string, label: string) => ({
    place: { elementId: table.id, property, member },
    label,
    t,
    javascriptOnly: true,
    className: 'font-mono',
  });

  async function handleAddSort(e: React.FormEvent) {
    e.preventDefault();
    if (!sortKey.trim()) return;
    await runAction(async () => {
      await bindMissing(sortKey);
      await onMutateStructure(table.id, 'sort', 'add', {
        item: { key: sortKey.trim(), direction: sortDir },
      });
      setSortKey('');
      setAdding(false);
    });
  }

  async function handleAddFilter(e: React.FormEvent) {
    e.preventDefault();
    if (!filterExpr.trim()) return;
    await runAction(async () => {
      const item: Record<string, unknown> = {
        expr: filterExpr.trim(),
        operator: filterOp,
      };
      if (!UNARY_OPS.has(filterOp) && filterVal1.trim()) {
        item.value1 = filterValue(filterVal1, filterOp);
      }
      if (RANGE_OPS.has(filterOp) && filterVal2.trim()) {
        item.value2 = filterValue(filterVal2, filterOp);
      }
      await bindMissing(filterExpr, filterVal1, filterVal2);
      await onMutateStructure(table.id, 'filter', 'add', { item });
      setFilterExpr('');
      setFilterByExpr(false);
      setFilterVal1('');
      setFilterVal2('');
      setAdding(false);
    });
  }

  const quickRowExprOptions = useMemo(() => {
    const names = new Set<string>();
    for (const b of boundColumns) names.add(b.name);
    for (const c of dataSetCols) names.add(c.name);
    return Array.from(names);
  }, [boundColumns, dataSetCols]);
  const byExpr = filterByExpr || quickRowExprOptions.length === 0;
  const text = formText();
  const grpAutoName = freeName(text.group.auto.replace('{name}', () => columnOf(grpKeyExpr) ?? String(tableGroups.length + 1)), tableGroups.map((g) => g.name));

  /** Which column of the rows a group or a sort reads, or a formula */
  const columnField = (label: string, value: string, set: (value: string) => void, byFormula: boolean, setByFormula: (on: boolean) => void) => {
    const writing = byFormula || quickRowExprOptions.length === 0;
    return (
      <Field label={label}>
        {(id) => (
          <div className="space-y-1.5">
            {quickRowExprOptions.length > 0 && (
              <Select
                id={id}
                value={writing ? OTHER : columnOf(value) ?? ''}
                onChange={(e) => {
                  const column = e.target.value;
                  setByFormula(column === OTHER);
                  if (column !== OTHER) set(column && `row[${JSON.stringify(column)}]`);
                }}
              >
                <option value="">{t.workbenchPickColumn}...</option>
                {quickRowExprOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                <option value={OTHER}>{text.other}</option>
              </Select>
            )}
            {/* A group does not exist yet: a sort key of the table reads the same rows */}
            {writing && (
              <ExpressionField {...newEntry('sort', 'key', label)} required value={value} onChange={set} onApply={(edit) => set(edit.value)} placeholder={rowExample} />
            )}
          </div>
        )}
      </Field>
    );
  };

  /** Under a column: where its value comes from, unless its name already says it */
  const rowNote = (bc: BoundColumnInfo) => {
    const from = columnOf(bc.expression ?? '');
    const value = bc.aggregateFunction === 'COUNT' && bc.expression === '1' ? '' : from === bc.name ? '' : from ?? bc.expression ?? '';
    return [value, bc.filterExpr && `${text.onlySome} (${bc.filterExpr})`].filter(Boolean).join(' · ');
  };

  const orderField = (label: string, value: 'asc' | 'desc', set: (value: 'asc' | 'desc') => void) => (
    <Field label={label}>
      {(id) => (
        <Select id={id} value={value} onChange={(e) => set(e.target.value as 'asc' | 'desc')}>
          <option value="asc">{t.workbenchSortAsc}</option>
          <option value="desc">{t.workbenchSortDesc}</option>
        </Select>
      )}
    </Field>
  );

  const tick = (checked: boolean, set: (checked: boolean) => void, label: string) => (
    <label className="flex cursor-pointer items-center gap-2 text-dense">
      <input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} className="accent-primary" />
      {label}
    </label>
  );

  const addButtons = (incomplete: boolean) => (
    <div className="flex justify-end gap-2">
      <Button variant="ghost" size="sm" tooltip={t.cancelEntryHint} onClick={() => setAdding(false)}>{t.cancel}</Button>
      <Button variant="primary" size="sm" type="submit" tooltip={t.addEntryHint} disabled={busy || incomplete}>
        <Plus aria-hidden />
        {busy ? t.workbenchSaving : text.add}
      </Button>
    </div>
  );

  return (
    <Modal label={t.workbenchTitle} onClose={onClose}>
      <div className="flex max-h-[calc(86*var(--vh))] w-full max-w-3xl flex-col overflow-hidden rounded-dialog border border-border bg-raised text-foreground shadow-float">
        {/* Header */}
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border pl-5 pr-3">
          <Table2 aria-hidden className="size-4 shrink-0 text-link" />
          <h2 className="truncate text-ui font-semibold">{t.workbenchTitle}</h2>
          <Badge className="font-mono">
            {typeName(t, table.type)} #{table.id}
            {table.name ? ` · ${table.name}` : ''}
          </Badge>
          {table.dataSet || report.dataSets.length === 0 ? (
            <Badge className="min-w-0 shrink">
              <Database aria-hidden className="size-3 shrink-0" />
              <span className="truncate">{table.dataSet || t.workbenchNoDataSet}</span>
            </Badge>
          ) : (
            <Select
              value=""
              aria-label={t.workbenchPickDataSet}
              disabled={busy}
              onChange={(e) => {
                const name = e.target.value;
                if (name) void runAction(() => onSetDataSet(table.id, name));
              }}
              className="w-56"
            >
              <option value="">{t.workbenchPickDataSet}</option>
              {report.dataSets.map((ds) => (
                <option key={ds.id} value={ds.name || ''}>
                  {ds.name}
                </option>
              ))}
            </Select>
          )}
          <span className="flex-1" />
          <IconButton label={t.closeDialog} onClick={onClose}>
            <X aria-hidden />
          </IconButton>
        </div>

        {/* 4 Tabs */}
        <Tabs<TabKey>
          label={t.workbenchTitle}
          value={tab}
          onValueChange={(key) => {
            setTab(key);
            setAdding(false);
            setError(null);
          }}
          className="h-9 shrink-0 border-b border-border px-3"
          tabs={[
            { value: 'bindings', label: t.workbenchTabBindings, count: boundColumns.length, icon: <Sigma aria-hidden /> },
            { value: 'groups', label: t.workbenchTabGroups, count: tableGroups.length, icon: <FolderTree aria-hidden /> },
            { value: 'sorting', label: t.workbenchTabSorting, count: sortKeys.length, icon: <ArrowUpAZ aria-hidden /> },
            { value: 'filtering', label: t.workbenchTabFiltering, count: filterConds.length, icon: <Filter aria-hidden /> },
          ]}
        />

        {askFirst && askId != null && readCols?.id !== askId && (
          <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-1.5 text-dense">
            <span role={readError ? 'alert' : undefined} className={`min-w-0 flex-1 break-words ${readError ? 'text-destructive' : 'text-muted-foreground'}`}>
              {readError ? <ProblemText key={readError} message={readError} t={t} /> : t.safety.columnsUnknown}
            </span>
            <Button variant="outline" size="sm" disabled={asked === askId} onClick={() => setAsked(askId)}>{t.safety.readColumns}</Button>
          </div>
        )}
        {error && (
          <div role="alert" className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-destructive/10 px-5 py-1 text-dense text-destructive">
            <span><ProblemText key={error} message={error} t={t} /></span>
            <IconButton label={t.cancel} onClick={() => setError(null)}>
              <X aria-hidden />
            </IconButton>
          </div>
        )}

        {/* Tab Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-dense">
          <p className="text-muted-foreground">{t.workbenchIntros[tab]}</p>
          {/* TAB 1: Bindings & Aggregations */}
          {tab === 'bindings' && (
            <>
              <div className="space-y-1.5">
                {boundColumns.length === 0 ? (
                  <div className="rounded-card border border-dashed border-border p-4 text-center text-muted-foreground">
                    {t.workbenchNoBindings}
                  </div>
                ) : (
                  <div className="divide-y divide-border overflow-hidden rounded-card border border-border">
                    {boundColumns.map((bc, idx) => (
                      <div
                        key={`${bc.name}-${idx}`}
                        className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-fill"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-semibold">
                              {bc.name}
                            </span>
                            {bc.displayName && bc.displayName !== bc.name && (
                              <span className="text-muted-foreground">
                                ({bc.displayName})
                              </span>
                            )}
                            {bc.dataType && (
                              <Badge className="font-mono">
                                {valueTypeName(bc.dataType)}
                              </Badge>
                            )}
                            {bc.aggregateFunction && (
                              <Badge tone="accent">
                                {t.workbenchCalculations[bc.aggregateFunction] ?? bc.aggregateFunction}
                                {bc.aggregateOn ? ` · ${bc.aggregateOn}` : ''}
                              </Badge>
                            )}
                          </div>
                          {rowNote(bc) && <div className="truncate text-detail text-muted-foreground">{rowNote(bc)}</div>}
                        </div>
                        <div className="ml-auto flex items-center gap-1 shrink-0">
                          {entryButton('boundDataColumns', bc.expressionField || 'expression', idx, bc.expression, `${bc.name} · ${t.workbenchExpression}`)}
                          {bc.filterExpr && entryButton('boundDataColumns', 'filterExpr', idx, bc.filterExpr, `${bc.name} · ${t.workbenchFilterExpr}`)}
                        </div>
                        <IconButton
                          disabled={busy}
                          pressed={editingName === bc.name}
                          onClick={() => setEditingName(editingName === bc.name ? null : bc.name)}
                          label={`${text.edit} ${bc.name}`}
                        >
                          <Pencil aria-hidden />
                        </IconButton>
                        <IconButton
                          disabled={busy}
                          onClick={() => {
                            const uses = bindingUses(table, bc.name).map((u) => (typeof u === 'string' ? t.workbenchUses[u] : elementName(t, u)));
                            if (uses.length > 0) setRemoving({ index: idx, name: bc.name, uses });
                            else void runAction(() => onMutateStructure(table.id, 'boundDataColumns', 'remove', { index: idx }));
                          }}
                          label={t.removeEntry}
                          className="hover:text-destructive"
                        >
                          <Trash2 aria-hidden />
                        </IconButton>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {removing && boundColumns[removing.index]?.name === removing.name && (
                <InlineAlert
                  tone="warning"
                  title={t.workbenchStillUsed.replace('{name}', () => removing.name)}
                  actions={
                    <>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          setRemoving(null);
                          void runAction(() => onMutateStructure(table.id, 'boundDataColumns', 'remove', { index: removing.index }));
                        }}
                      >
                        {t.workbenchRemoveAnyway}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setRemoving(null)}>
                        {t.cancel}
                      </Button>
                    </>
                  }
                >
                  {removing.uses.slice(0, 5).join(', ')}
                  {removing.uses.length > 5 ? ` (+ ${removing.uses.length - 5})` : ''}
                </InlineAlert>
              )}

              {boundColumns.map((bc, index) => bc.name === editingName && (
                <TableColumnForm
                  key={bc.name}
                  t={t}
                  editing={bc}
                  columns={dataSetCols}
                  bound={boundColumns}
                  groups={tableGroups}
                  hasRoom={false}
                  busy={busy}
                  entry={(member, label) => newEntry('boundDataColumns', member, label)}
                  onAdd={() => {}}
                  onSave={(item, options) => void runAction(async () => {
                    // The formula needs a column that has the new name: linking it would overwrite this one
                    const taken = unboundColumns(Object.values(item), boundColumns, dataSetCols).some((c) => c.name === item.name);
                    if (taken) throw new Error(t.workbenchNameTaken.replace('{name}', () => item.name));
                    // It may ask about a new name: nothing else is written before the answer
                    await onMutateStructure(table.id, 'boundDataColumns', 'update', { index, item: { ...item, ...options } });
                    await bindMissing(...Object.values(item));
                    setEditingName(null);
                  })}
                  onCancel={() => setEditingName(null)}
                />
              ))}

              {/* Add Binding or Aggregation Form */}
              {!adding && addButton(t.workbenchAddBinding)}
              {adding && (
                <TableColumnForm
                  t={t}
                  columns={dataSetCols}
                  bound={boundColumns}
                  groups={tableGroups}
                  hasRoom={emptyDetailCell}
                  busy={busy}
                  entry={(member, label) => newEntry('boundDataColumns', member, label)}
                  onAdd={(payload) => void handleAddBinding(payload)}
                  onCancel={() => setAdding(false)}
                />
              )}
            </>
          )}

          {/* TAB 2: Groups */}
          {tab === 'groups' && (
            <>
              <div className="space-y-2">
                {tableGroups.length === 0 ? (
                  <div className="rounded-card border border-dashed border-border p-4 text-center text-muted-foreground">
                    {t.workbenchNoGroups}
                  </div>
                ) : (
                  tableGroups.map((g) => {
                    const isEditing = editingGroupId === g.id;
                    return (
                      <div
                        key={g.id}
                        className="space-y-2 rounded-card border border-border p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <FolderTree className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            <span className="font-semibold">
                              {g.name}
                            </span>
                            <span className="text-detail font-mono text-muted-foreground">#{g.id}</span>
                            <Badge tone="accent">
                              {g.sortDirection === 'desc' ? t.workbenchSortDesc : t.workbenchSortAsc}
                            </Badge>
                            {g.pageBreakBefore && g.pageBreakBefore !== 'auto' && (
                              <Badge>
                                {t.workbenchPageBreakBefore}: {t.workbenchBreaks[g.pageBreakBefore] || g.pageBreakBefore}
                              </Badge>
                            )}
                            {g.pageBreakAfter && g.pageBreakAfter !== 'auto' && (
                              <Badge>
                                {t.workbenchPageBreakAfter}: {t.workbenchBreaks[g.pageBreakAfter] || g.pageBreakAfter}
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <IconButton
                              disabled={busy}
                              onClick={() => {
                                if (isEditing) {
                                  setEditingGroupId(null);
                                } else {
                                  setEditingGroupId(g.id);
                                  setEditGrpKeyExpr(g.keyExpr || '');
                                  setEditGrpSortDir(
                                    (g.sortDirection || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc',
                                  );
                                }
                              }}
                              label={t.editEntry}
                            >
                              <Pencil aria-hidden />
                            </IconButton>
                            <IconButton
                              disabled={busy}
                              onClick={() =>
                                runAction(() =>
                                  onManageTableGroup(table.id, {
                                    action: 'remove',
                                    groupId: g.id,
                                    name: g.name,
                                  }),
                                )
                              }
                              label={t.removeEntry}
                              className="hover:text-destructive"
                            >
                              <Trash2 aria-hidden />
                            </IconButton>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border">
                            <div className="flex-1 min-w-[180px]">
                              <ExpressionField
                                value={editGrpKeyExpr}
                                place={{ elementId: g.id, property: 'keyExpr' }}
                                label={`${g.name} · ${t.workbenchKeyExpr}`}
                                t={t}
                                onChange={setEditGrpKeyExpr}
                                onApply={(edit) => saveGroup(g, edit)}
                                className="font-mono"
                              />
                            </div>
                            <Select
                              value={editGrpSortDir}
                              onChange={(e) => setEditGrpSortDir(e.target.value as 'asc' | 'desc')}
                              className="w-32"
                            >
                              <option value="asc">{t.workbenchSortAsc}</option>
                              <option value="desc">{t.workbenchSortDesc}</option>
                            </Select>
                            <Button
                              variant="primary"
                              size="sm"
                              type="button"
                              tooltip={t.saveEntryHint}
                              disabled={busy}
                              onClick={() => runAction(() => saveGroup(g, editGrpKeyExpr.trim() || g.keyExpr || ''))}
                            >
                              <Check aria-hidden />
                              {t.saveEntry}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              type="button"
                              tooltip={t.cancelEntryHint}
                              onClick={() => setEditingGroupId(null)}
                            >
                              {t.cancel}
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 font-mono text-detail text-muted-foreground">
                            <span className="min-w-0 break-words">{columnOf(g.keyExpr ?? '') ?? g.keyExpr}</span>
                            <ExpressionButton
                              value={g.keyExpr || ''}
                              place={{ elementId: g.id, property: 'keyExpr' }}
                              label={`${g.name} · ${t.workbenchKeyExpr}`}
                              t={t}
                              onApply={(edit) => saveGroup(g, edit)}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Add Group Form */}
              {!adding && addButton(t.workbenchAddGroup)}
              {adding && (
              <form
                onSubmit={handleAddGroup}
                className="space-y-3 rounded-card border border-border bg-background p-3.5"
              >
                <p className="text-dense text-muted-foreground">{text.group.intro}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {columnField(text.group.by, grpKeyExpr, setGrpKeyExpr, grpByFormula, setGrpByFormula)}
                  {orderField(text.group.order, grpSortDir, setGrpSortDir)}
                </div>
                {tick(grpHeader, setGrpHeader, text.group.header)}
                {tick(grpFooter, setGrpFooter, text.group.footer)}

                <MoreOptions open={grpMore} onToggle={setGrpMore}>
                  <Field label={text.group.name} hint={text.nameHint}>
                    {(id, hint) => (
                      <Input id={id} aria-describedby={hint} value={grpName} onChange={(e) => setGrpName(e.target.value)} placeholder={grpAutoName || t.workbenchGroupNamePlaceholder} />
                    )}
                  </Field>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label={t.workbenchPageBreakBefore}>
                      {(id) => (
                        <Select id={id} value={grpBreakBefore} onChange={(e) => setGrpBreakBefore(e.target.value)}>
                          {PAGE_BREAK_BEFORE_OPTS.map((o) => <option key={o} value={o}>{t.workbenchBreaks[o] || o}</option>)}
                        </Select>
                      )}
                    </Field>
                    <Field label={t.workbenchPageBreakAfter}>
                      {(id) => (
                        <Select id={id} value={grpBreakAfter} onChange={(e) => setGrpBreakAfter(e.target.value)}>
                          {PAGE_BREAK_AFTER_OPTS.map((o) => <option key={o} value={o}>{t.workbenchBreaks[o] || o}</option>)}
                        </Select>
                      )}
                    </Field>
                  </div>
                  {tick(grpRepeatHeader, setGrpRepeatHeader, t.workbenchRepeatHeader)}
                </MoreOptions>

                {addButtons(!grpKeyExpr.trim())}
              </form>
              )}
            </>
          )}

          {/* TAB 3: Sorting */}
          {tab === 'sorting' && (
            <>
              <div className="space-y-1.5">
                {sortKeys.length === 0 ? (
                  <div className="rounded-card border border-dashed border-border p-4 text-center text-muted-foreground">
                    {t.workbenchNoSort}
                  </div>
                ) : (
                  <div className="divide-y divide-border overflow-hidden rounded-card border border-border">
                    {sortKeys.map((sk, idx) => {
                      const isDesc = (sk.direction || 'asc').toLowerCase() === 'desc';
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-detail font-mono text-muted-foreground w-4">{idx + 1}.</span>
                            {isDesc ? (
                              <ArrowDownAZ className="w-3.5 h-3.5 text-warning shrink-0" />
                            ) : (
                              <ArrowUpAZ className="w-3.5 h-3.5 text-link shrink-0" />
                            )}
                            <span className="font-mono truncate">
                              {columnOf(sk.key) ?? sk.key}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              title={toggleSortLabel}
                              aria-label={toggleSortLabel}
                              onClick={() =>
                                runAction(() =>
                                  onMutateStructure(table.id, 'sort', 'update', {
                                    index: idx,
                                    item: { direction: otherDirection(sk.direction) },
                                  }),
                                )
                              }
                            >
                              <Badge className="font-mono uppercase shrink-0 cursor-pointer hover:bg-accent">
                                {sk.direction || 'asc'}
                              </Badge>
                            </button>
                          </div>
                          <div className="ml-auto shrink-0">{entryButton('sort', 'key', idx, sk.key, t.workbenchSortExpr)}</div>
                          <IconButton
                            disabled={busy}
                            onClick={() =>
                              runAction(() =>
                                onMutateStructure(table.id, 'sort', 'remove', { index: idx }),
                              )
                            }
                            label={t.removeEntry}
                            className="hover:text-destructive"
                          >
                            <Trash2 aria-hidden />
                          </IconButton>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {!adding && addButton(t.workbenchAddSort)}
              {adding && (
              <form
                onSubmit={handleAddSort}
                className="space-y-3 rounded-card border border-border bg-background p-3.5"
              >
                <p className="text-dense text-muted-foreground">{text.sort.intro}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {columnField(text.sort.by, sortKey, setSortKey, sortByFormula, setSortByFormula)}
                  {orderField(text.sort.order, sortDir, setSortDir)}
                </div>
                {addButtons(!sortKey.trim())}
              </form>
              )}
            </>
          )}

          {/* TAB 4: Filtering */}
          {tab === 'filtering' && (
            <>
              <div className="space-y-1.5">
                {filterConds.length === 0 ? (
                  <div className="rounded-card border border-dashed border-border p-4 text-center text-muted-foreground">
                    {t.workbenchNoFilter}
                  </div>
                ) : (
                  <div className="divide-y divide-border overflow-hidden rounded-card border border-border">
                    {filterConds.map((fc, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 px-3 py-2"
                      >
                        <div className="flex items-center gap-2 flex-wrap min-w-0 font-mono">
                          <span className={cn(columnOf(fc.expr) != null && 'font-sans font-medium')}>{columnOf(fc.expr) ?? fc.expr}</span>
                          {entryButton('filter', 'expr', idx, fc.expr, t.workbenchFilterTarget)}
                          <span className="font-sans text-muted-foreground">{t.data.filter.ops[fc.operator] ?? fc.operator}</span>
                          {fc.value1 != null && fc.value1 !== '' && (
                            <>
                              <span className="text-link">{shownValue(fc.value1)}</span>
                              {/* The first value: IN can hold several */}
                              {entryButton('filter', 'value1.0', idx, fc.value1, t.workbenchFilterVal1)}
                            </>
                          )}
                          {fc.value2 != null && fc.value2 !== '' && (
                            <>
                              <span className="font-sans text-muted-foreground">{t.data.filter.and}</span>
                              <span className="text-link">{shownValue(fc.value2)}</span>
                              {entryButton('filter', 'value2', idx, fc.value2, t.workbenchFilterVal2)}
                            </>
                          )}
                        </div>
                        <IconButton
                          disabled={busy}
                          onClick={() =>
                            runAction(() =>
                              onMutateStructure(table.id, 'filter', 'remove', { index: idx }),
                            )
                          }
                          label={t.removeEntry}
                          className="hover:text-destructive"
                        >
                          <Trash2 aria-hidden />
                        </IconButton>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {!adding && addButton(t.workbenchAddFilter)}
              {adding && (
              <form
                onSubmit={handleAddFilter}
                className="space-y-2.5 rounded-card border border-border bg-background p-3.5"
              >
                <span className="block font-semibold">{t.data.filter.keep}</span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Field label={t.data.filter.column}>
                    {(id) => (
                      <Select
                        id={id}
                        value={byExpr ? OTHER : columnOf(filterExpr) ?? ''}
                        onChange={(e) => {
                          const column = e.target.value;
                          setFilterByExpr(column === OTHER);
                          if (column !== OTHER) setFilterExpr(column && `row[${JSON.stringify(column)}]`);
                        }}
                      >
                        <option value="">{t.data.filter.chooseColumn}</option>
                        {quickRowExprOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                        <option value={OTHER}>{t.data.filter.otherExpression}</option>
                      </Select>
                    )}
                  </Field>
                  <Field label={t.workbenchFilterOp}>
                    {(id) => (
                      <Select id={id} value={filterOp} onChange={(e) => setFilterOp(e.target.value)}>
                        {FILTER_OPERATORS.map((op) => <option key={op} value={op}>{t.data.filter.ops[op]}</option>)}
                      </Select>
                    )}
                  </Field>
                </div>
                {byExpr && (
                  <ExpressionField
                    {...newEntry('filter', 'expr', t.workbenchFilterTarget)}
                    required
                    value={filterExpr}
                    onChange={setFilterExpr}
                    onApply={(edit) => setFilterExpr(edit.value)}
                    placeholder='row["COUNTRY"]'
                  />
                )}

                {!UNARY_OPS.has(filterOp) && (
                  <div className="space-y-1">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <Field label={RANGE_OPS.has(filterOp) ? t.data.filter.valueFrom : t.data.filter.value}>
                        {(id) => (
                          <ExpressionField
                            id={id}
                            {...newEntry('filter', 'value1', RANGE_OPS.has(filterOp) ? t.data.filter.valueFrom : t.data.filter.value)}
                            value={filterVal1}
                            onChange={setFilterVal1}
                            onApply={(edit) => setFilterVal1(edit.value)}
                          />
                        )}
                      </Field>
                      {RANGE_OPS.has(filterOp) && (
                        <Field label={t.data.filter.valueTo}>
                          {(id) => (
                            <ExpressionField
                              id={id}
                              {...newEntry('filter', 'value2', t.data.filter.valueTo)}
                              value={filterVal2}
                              onChange={setFilterVal2}
                              onApply={(edit) => setFilterVal2(edit.value)}
                            />
                          )}
                        </Field>
                      )}
                    </div>
                    <p className="text-detail text-muted-foreground">
                      {t.data.filter.quotes} {filterOp.endsWith('in') ? t.data.filter.list : filterOp.endsWith('like') ? t.data.filter.like : ''}
                    </p>
                  </div>
                )}

                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" className="ml-auto" tooltip={t.cancelEntryHint} onClick={() => setAdding(false)}>
                    {t.cancel}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    type="submit"
                    tooltip={t.addEntryHint}
                    disabled={busy || !filterExpr.trim() || (!UNARY_OPS.has(filterOp) && !filterVal1.trim()) || (RANGE_OPS.has(filterOp) && !filterVal2.trim())}
                  >
                    <Plus aria-hidden />
                    {t.add}
                  </Button>
                </div>
              </form>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

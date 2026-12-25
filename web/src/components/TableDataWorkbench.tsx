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
import { api } from '../api';
import { filterValue, otherDirection } from '../lib/workbench-edit';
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
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { CONTROL_CLASS, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { SegmentedControl } from './ui/segmented-control';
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

const AGG_FUNCTIONS = ['SUM', 'COUNT', 'AVE', 'MIN', 'MAX', 'RUNNINGSUM'] as const;
const DATA_TYPES = ['string', 'integer', 'decimal', 'float', 'date', 'date-time', 'boolean'];
const PAGE_BREAK_BEFORE_OPTS = ['auto', 'always', 'always-excluding-first', 'avoid'];
const PAGE_BREAK_AFTER_OPTS = ['auto', 'always', 'always-excluding-last', 'avoid'];
const FILTER_OPERATORS = [
  { value: 'eq', label: '= (eq)' },
  { value: 'ne', label: '!= (ne)' },
  { value: 'lt', label: '< (lt)' },
  { value: 'le', label: '<= (le)' },
  { value: 'gt', label: '> (gt)' },
  { value: 'ge', label: '>= (ge)' },
  { value: 'like', label: 'LIKE (like)' },
  { value: 'not-like', label: 'NOT LIKE (not-like)' },
  { value: 'between', label: 'BETWEEN (between)' },
  { value: 'not-between', label: 'NOT BETWEEN (not-between)' },
  { value: 'in', label: 'IN (in)' },
  { value: 'not-in', label: 'NOT IN (not-in)' },
  { value: 'is-null', label: 'IS NULL (is-null)' },
  { value: 'is-not-null', label: 'IS NOT NULL (is-not-null)' },
  { value: 'is-true', label: 'IS TRUE (is-true)' },
  { value: 'is-false', label: 'IS FALSE (is-false)' },
];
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
  const addButton = (label: string) => (
    <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
      <Plus aria-hidden />
      {label}
    </Button>
  );

  // Bindings / Aggregation form state
  const [bindingMode, setBindingMode] = useState<'column' | 'aggregation'>('column');
  const [colName, setColName] = useState('');
  const [bindingName, setBindingName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [dataType, setDataType] = useState('string');
  const [expression, setExpression] = useState('');
  const [aggFunc, setAggFunc] = useState<string>('SUM');
  const [aggOn, setAggOn] = useState<string>('');
  const [aggFilterExpr, setAggFilterExpr] = useState('');
  const [createHeaderLabel, setCreateHeaderLabel] = useState(false);

  // Groups form state
  const [grpName, setGrpName] = useState('');
  const [grpKeyExpr, setGrpKeyExpr] = useState('');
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
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Filter form state
  const [filterExpr, setFilterExpr] = useState('');
  const [filterOp, setFilterOp] = useState('eq');
  const [filterVal1, setFilterVal1] = useState('');
  const [filterVal2, setFilterVal2] = useState('');

  async function runAction(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  }

  function handlePickDataSetColumn(selectedColName: string) {
    setColName(selectedColName);
    const col = dataSetCols.find((c) => c.name === selectedColName);
    if (!col) return;
    const prefix = bindingMode === 'aggregation' ? `${aggFunc.toLowerCase()}_` : '';
    setBindingName(`${prefix}${col.name}`);
    setDisplayName(
      bindingMode === 'aggregation'
        ? `${aggFunc} ${col.displayName || col.name}`
        : col.displayName || col.name,
    );
    if (bindingMode === 'aggregation') {
      setDataType(aggFunc === 'COUNT' ? 'integer' : 'decimal');
    } else {
      setDataType(col.dataType || 'string');
    }
    setExpression(`dataSetRow[${JSON.stringify(col.name)}]`);
  }

  async function handleAddBinding(e: React.FormEvent) {
    e.preventDefault();
    const resolvedCol = colName.trim() || bindingName.trim();
    if (!resolvedCol && !expression.trim()) return;
    // The daemon would rewrite the binding that has this name, and every item that shows it
    const name = bindingName.trim() || resolvedCol;
    if (boundColumns.some((b) => b.name === name)) {
      setError(t.workbenchNameTaken.replace('{name}', name));
      return;
    }
    await runAction(async () => {
      const payload: BindTableColumnPayload = {
        columnName: resolvedCol || 'col',
        bindingName: bindingName.trim() || resolvedCol,
        displayName: displayName.trim() || bindingName.trim() || resolvedCol,
        dataType,
        expression: expression.trim() || `dataSetRow[${JSON.stringify(resolvedCol)}]`,
        ...(table.dataSet ? { dataSetName: table.dataSet } : {}),
        ...(createHeaderLabel && emptyDetailCell && bindingMode === 'column' ? { createHeaderLabel: true } : {}),
      };
      if (bindingMode === 'aggregation') {
        payload.aggregateFunction = aggFunc;
        if (aggOn) payload.aggregateOn = aggOn;
        if (aggFilterExpr.trim()) payload.filterExpr = aggFilterExpr.trim();
      }
      await onBindTableColumn(table.id, payload);
      setColName('');
      setBindingName('');
      setDisplayName('');
      setExpression('');
      setAggFilterExpr('');
      setAdding(false);
    });
  }

  async function handleAddGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!grpName.trim() || !grpKeyExpr.trim()) return;
    await runAction(async () => {
      await bindMissing(grpKeyExpr);
      await onManageTableGroup(table.id, {
        action: 'add',
        name: grpName.trim(),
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

  return (
    <Modal label={t.workbenchTitle} onClose={onClose}>
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-dialog border border-border bg-raised text-foreground shadow-float">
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
          <IconButton label={t.cancel} onClick={onClose}>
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
              {readError || t.safety.columnsUnknown}
            </span>
            <Button variant="outline" size="sm" disabled={asked === askId} onClick={() => setAsked(askId)}>{t.safety.readColumns}</Button>
          </div>
        )}
        {error && (
          <div role="alert" className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-destructive/10 px-5 py-1 text-dense text-destructive">
            <span>{error}</span>
            <IconButton label={t.cancel} onClick={() => setError(null)}>
              <X aria-hidden />
            </IconButton>
          </div>
        )}

        {/* Tab Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-dense">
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
                                {bc.dataType}
                              </Badge>
                            )}
                            {bc.aggregateFunction && (
                              <Badge tone="accent">
                                {bc.aggregateFunction}
                                {bc.aggregateOn ? ` (${bc.aggregateOn})` : ''}
                              </Badge>
                            )}
                          </div>
                          <div className="text-detail font-mono text-muted-foreground truncate">
                            {bc.expression || `dataSetRow["${bc.name}"]`}
                            {bc.filterExpr ? ` | filter: ${bc.filterExpr}` : ''}
                          </div>
                        </div>
                        <div className="ml-auto flex items-center gap-1 shrink-0">
                          {entryButton('boundDataColumns', bc.expressionField || 'expression', idx, bc.expression, `${bc.name} · ${t.workbenchExpression}`)}
                          {bc.filterExpr && entryButton('boundDataColumns', 'filterExpr', idx, bc.filterExpr, `${bc.name} · ${t.workbenchFilterExpr}`)}
                        </div>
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

              {/* Add Binding or Aggregation Form */}
              {!adding && addButton(t.workbenchAddBinding)}
              {adding && (
              <form
                onSubmit={handleAddBinding}
                className="space-y-3 rounded-card border border-border bg-background p-3.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <SegmentedControl<'column' | 'aggregation'>
                    label={t.workbenchTabBindings}
                    value={bindingMode}
                    onValueChange={(mode) => {
                      setBindingMode(mode);
                      if (mode === 'aggregation') setDataType(aggFunc === 'COUNT' ? 'integer' : 'decimal');
                    }}
                    options={[
                      { value: 'column', label: t.workbenchBindingModeCol },
                      { value: 'aggregation', label: t.workbenchBindingModeAgg },
                    ]}
                  />

                  {dataSetCols.length > 0 && (
                    <Select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handlePickDataSetColumn(e.target.value);
                      }}
                      className="w-56"
                    >
                      <option value="">{t.workbenchPickColumn}...</option>
                      {dataSetCols.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} ({c.dataType})
                        </option>
                      ))}
                    </Select>
                  )}
                </div>

                {bindingMode === 'aggregation' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block truncate text-dense font-medium">
                        {t.workbenchAggFunction}
                      </label>
                      <Select
                        value={aggFunc}
                        onChange={(e) => {
                          setAggFunc(e.target.value);
                          setDataType(e.target.value === 'COUNT' ? 'integer' : 'decimal');
                        }}
                      >
                        {AGG_FUNCTIONS.map((fn) => (
                          <option key={fn} value={fn}>
                            {fn === 'AVE' ? 'AVG' : fn}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="block truncate text-dense font-medium">
                        {t.workbenchAggOn}
                      </label>
                      <Select
                        value={aggOn}
                        onChange={(e) => setAggOn(e.target.value)}
                      >
                        <option value="">{t.workbenchAggTableOverall}</option>
                        {tableGroups.map((g) => (
                          <option key={g.id} value={g.name}>
                            {t.workbenchAggGroupPrefix} {g.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchColumnName}
                    </label>
                    <Input
                      type="text"
                      value={colName}
                      onChange={(e) => {
                        setColName(e.target.value);
                        if (!bindingName) setBindingName(e.target.value);
                      }}
                      placeholder="QUANTITYORDERED"
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchBindingName} *
                    </label>
                    <Input
                      required
                      type="text"
                      value={bindingName}
                      onChange={(e) => setBindingName(e.target.value)}
                      placeholder={bindingMode === 'aggregation' ? 'total_qty_sum' : 'product_name'}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchDisplayName}
                    </label>
                    <Input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Total Qty"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchDataType}
                    </label>
                    <Select
                      value={dataType}
                      onChange={(e) => setDataType(e.target.value)}
                    >
                      {DATA_TYPES.map((dt) => (
                        <option key={dt} value={dt}>
                          {dt}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchExpression}
                    </label>
                    <ExpressionField
                      {...newEntry('boundDataColumns', 'expression', t.workbenchExpression)}
                      value={expression}
                      onChange={setExpression}
                      onApply={(edit) => setExpression(edit.value)}
                      placeholder='dataSetRow["QUANTITYORDERED"]'
                    />
                  </div>

                  {bindingMode === 'aggregation' && (
                    <div className="space-y-1">
                      <label className="block truncate text-dense font-medium">
                        {t.workbenchFilterExpr}
                      </label>
                      <ExpressionField
                        {...newEntry('boundDataColumns', 'filterExpr', t.workbenchFilterExpr)}
                        value={aggFilterExpr}
                        onChange={setAggFilterExpr}
                        onApply={(edit) => setAggFilterExpr(edit.value)}
                        placeholder='row["STATUS"] == "Shipped"'
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1">
                  {bindingMode === 'column' && emptyDetailCell && (
                    <label className="inline-flex items-center gap-1.5 text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={createHeaderLabel}
                        onChange={(e) => setCreateHeaderLabel(e.target.checked)}
                        className="accent-primary"
                      />
                      {t.workbenchCreateHeader}
                    </label>
                  )}
                  <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setAdding(false)}>
                    {t.cancel}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    type="submit"
                    disabled={busy || (!bindingName.trim() && !colName.trim())}
                  >
                    <Plus aria-hidden />
                    {busy
                      ? t.workbenchSaving
                      : bindingMode === 'aggregation'
                        ? t.workbenchAddAggregation
                        : t.workbenchAddBinding}
                  </Button>
                </div>
              </form>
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
                            <Badge tone="accent" className="font-mono uppercase">
                              {g.sortDirection || 'asc'}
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
                              onClick={() => setEditingGroupId(null)}
                            >
                              {t.cancel}
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 font-mono text-detail text-muted-foreground">
                            <span className="min-w-0 break-words">{g.keyExpr || '(no keyExpr)'}</span>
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
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {t.workbenchAddGroup}
                  </span>
                  {quickRowExprOptions.length > 0 && (
                    <Select
                      value=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        setGrpKeyExpr(`row[${JSON.stringify(e.target.value)}]`);
                        if (!grpName) setGrpName(`By_${e.target.value}`);
                      }}
                      className="w-56"
                    >
                      <option value="">{t.workbenchPickColumn}...</option>
                      {quickRowExprOptions.map((c) => (
                        <option key={c} value={c}>
                          row["{c}"]
                        </option>
                      ))}
                    </Select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchGroupName} *
                    </label>
                    <Input
                      required
                      type="text"
                      value={grpName}
                      onChange={(e) => setGrpName(e.target.value)}
                      placeholder={t.workbenchGroupNamePlaceholder}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchKeyExpr} *
                    </label>
                    {/* The group does not exist yet: a sort key of the table reads the same rows */}
                    <ExpressionField
                      {...newEntry('sort', 'key', t.workbenchKeyExpr)}
                      required
                      value={grpKeyExpr}
                      onChange={setGrpKeyExpr}
                      onApply={(edit) => setGrpKeyExpr(edit.value)}
                      placeholder={rowExample}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchSortDir}
                    </label>
                    <Select
                      value={grpSortDir}
                      onChange={(e) => setGrpSortDir(e.target.value as 'asc' | 'desc')}
                    >
                      <option value="asc">{t.workbenchSortAsc}</option>
                      <option value="desc">{t.workbenchSortDesc}</option>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchPageBreakBefore}
                    </label>
                    <Select
                      value={grpBreakBefore}
                      onChange={(e) => setGrpBreakBefore(e.target.value)}
                    >
                      {PAGE_BREAK_BEFORE_OPTS.map((o) => (
                        <option key={o} value={o}>
                          {t.workbenchBreaks[o] || o}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchPageBreakAfter}
                    </label>
                    <Select
                      value={grpBreakAfter}
                      onChange={(e) => setGrpBreakAfter(e.target.value)}
                    >
                      {PAGE_BREAK_AFTER_OPTS.map((o) => (
                        <option key={o} value={o}>
                          {t.workbenchBreaks[o] || o}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grpHeader}
                        onChange={(e) => setGrpHeader(e.target.checked)}
                        className="accent-primary"
                      />
                      {t.workbenchAddHeaderRow}
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grpFooter}
                        onChange={(e) => setGrpFooter(e.target.checked)}
                        className="accent-primary"
                      />
                      {t.workbenchAddFooterRow}
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grpRepeatHeader}
                        onChange={(e) => setGrpRepeatHeader(e.target.checked)}
                        className="accent-primary"
                      />
                      {t.workbenchRepeatHeader}
                    </label>
                  </div>

                  <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setAdding(false)}>
                    {t.cancel}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    type="submit"
                    disabled={busy || !grpName.trim() || !grpKeyExpr.trim()}
                  >
                    <Plus aria-hidden />
                    {busy ? t.workbenchSaving : t.workbenchAddGroup}
                  </Button>
                </div>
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
                              {sk.key}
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
                className="space-y-2.5 rounded-card border border-border bg-background p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {t.workbenchAddSort}
                  </span>
                  {quickRowExprOptions.length > 0 && (
                    <Select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setSortKey(`row[${JSON.stringify(e.target.value)}]`);
                      }}
                      className="w-56"
                    >
                      <option value="">{t.workbenchPickColumn}...</option>
                      {quickRowExprOptions.map((c) => (
                        <option key={c} value={c}>
                          row["{c}"]
                        </option>
                      ))}
                    </Select>
                  )}
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-[200px] space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchSortExpr} *
                    </label>
                    <ExpressionField
                      {...newEntry('sort', 'key', t.workbenchSortExpr)}
                      required
                      value={sortKey}
                      onChange={setSortKey}
                      onApply={(edit) => setSortKey(edit.value)}
                      placeholder='row["TOTAL_SALES"]'
                    />
                  </div>
                  <div className="w-40 space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchSortDir}
                    </label>
                    <Select
                      value={sortDir}
                      onChange={(e) => setSortDir(e.target.value as 'asc' | 'desc')}
                    >
                      <option value="asc">{t.workbenchSortAsc}</option>
                      <option value="desc">{t.workbenchSortDesc}</option>
                    </Select>
                  </div>
                  <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setAdding(false)}>
                    {t.cancel}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    type="submit"
                    disabled={busy || !sortKey.trim()}
                  >
                    <Plus aria-hidden />
                    {t.add}
                  </Button>
                </div>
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
                          <span>{fc.expr}</span>
                          {entryButton('filter', 'expr', idx, fc.expr, t.workbenchFilterTarget)}
                          <Badge tone="warning">
                            {fc.operator}
                          </Badge>
                          {fc.value1 != null && fc.value1 !== '' && (
                            <>
                              <span className="text-link">{fc.value1}</span>
                              {/* The first value: IN can hold several */}
                              {entryButton('filter', 'value1.0', idx, fc.value1, t.workbenchFilterVal1)}
                            </>
                          )}
                          {fc.value2 != null && fc.value2 !== '' && (
                            <>
                              <span className="text-muted-foreground">.. {fc.value2}</span>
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
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {t.workbenchAddFilter}
                  </span>
                  {quickRowExprOptions.length > 0 && (
                    <Select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setFilterExpr(`row[${JSON.stringify(e.target.value)}]`);
                      }}
                      className="w-56"
                    >
                      <option value="">{t.workbenchPickColumn}...</option>
                      {quickRowExprOptions.map((c) => (
                        <option key={c} value={c}>
                          row["{c}"]
                        </option>
                      ))}
                    </Select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchFilterTarget} *
                    </label>
                    <ExpressionField
                      {...newEntry('filter', 'expr', t.workbenchFilterTarget)}
                      required
                      value={filterExpr}
                      onChange={setFilterExpr}
                      onApply={(edit) => setFilterExpr(edit.value)}
                      placeholder='row["COUNTRY"]'
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block truncate text-dense font-medium">
                      {t.workbenchFilterOp}
                    </label>
                    <Select
                      value={filterOp}
                      onChange={(e) => setFilterOp(e.target.value)}
                    >
                      {FILTER_OPERATORS.map((op) => (
                        <option key={op.value} value={op.value}>
                          {op.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                {!UNARY_OPS.has(filterOp) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="block truncate text-dense font-medium">
                        {t.workbenchFilterVal1}
                      </label>
                      <ExpressionField
                        {...newEntry('filter', 'value1', t.workbenchFilterVal1)}
                        value={filterVal1}
                        onChange={setFilterVal1}
                        onApply={(edit) => setFilterVal1(edit.value)}
                        placeholder='"USA"'
                      />
                    </div>
                    {RANGE_OPS.has(filterOp) && (
                      <div className="space-y-1">
                        <label className="block truncate text-dense font-medium">
                          {t.workbenchFilterVal2}
                        </label>
                        <ExpressionField
                          {...newEntry('filter', 'value2', t.workbenchFilterVal2)}
                          value={filterVal2}
                          onChange={setFilterVal2}
                          onApply={(edit) => setFilterVal2(edit.value)}
                          placeholder="1000"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setAdding(false)}>
                    {t.cancel}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    type="submit"
                    disabled={busy || !filterExpr.trim()}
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

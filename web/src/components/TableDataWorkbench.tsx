import { useMemo, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpAZ,
  Check,
  Database,
  Filter,
  FolderTree,
  Layers,
  Pencil,
  Plus,
  Sigma,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type { Messages } from '../i18n';
import type {
  BindTableColumnPayload,
  BoundColumnInfo,
  ElementNode,
  ExpressionEdit,
  FilterCondInfo,
  ManageTableGroupPayload,
  ReportSnapshot,
  SortKeyInfo,
  TableGroupInfo,
} from '../types';
import { ExpressionButton, ExpressionField } from './ExpressionField';
import { Modal } from './Modal';

interface Props {
  table: ElementNode;
  report: ReportSnapshot;
  t: Messages;
  onClose: () => void;
  onBindTableColumn: (tableId: number, payload: BindTableColumnPayload) => Promise<void>;
  onManageTableGroup: (tableId: number, payload: ManageTableGroupPayload) => Promise<void>;
  onMutateStructure: (
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) => Promise<void>;
}

type TabKey = 'bindings' | 'groups' | 'sorting' | 'filtering';

const AGG_FUNCTIONS = ['SUM', 'COUNT', 'AVG', 'MIN', 'MAX', 'RUNNINGSUM'] as const;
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
  onMutateStructure,
}: Props) {
  const [tab, setTab] = useState<TabKey>('bindings');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const boundColumns: BoundColumnInfo[] = table.boundDataColumns || [];
  const tableGroups: TableGroupInfo[] = table.tableGroups || [];
  const sortKeys: SortKeyInfo[] = table.sortKeys || [];
  const filterConds: FilterCondInfo[] = table.filterConds || [];

  const linkedDataSet = useMemo(() => {
    if (!table.dataSet) return null;
    return report.dataSets.find((ds) => ds.name === table.dataSet) || null;
  }, [report.dataSets, table.dataSet]);

  const dataSetCols = linkedDataSet?.columns || [];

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
  const [grpRepeatHeader, setGrpRepeatHeader] = useState(false);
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
    setExpression(`dataSetRow["${col.name}"]`);
  }

  async function handleAddBinding(e: React.FormEvent) {
    e.preventDefault();
    const resolvedCol = colName.trim() || bindingName.trim();
    if (!resolvedCol && !expression.trim()) return;
    await runAction(async () => {
      const payload: BindTableColumnPayload = {
        columnName: resolvedCol || 'col',
        bindingName: bindingName.trim() || resolvedCol,
        displayName: displayName.trim() || bindingName.trim() || resolvedCol,
        dataType,
        expression: expression.trim() || `dataSetRow["${resolvedCol}"]`,
        ...(table.dataSet ? { dataSetName: table.dataSet } : {}),
        ...(createHeaderLabel ? { createHeaderLabel: true } : {}),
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
    });
  }

  async function handleAddGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!grpName.trim() || !grpKeyExpr.trim()) return;
    await runAction(async () => {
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
    className: 'px-2.5 py-1.5 font-mono rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100',
  });

  async function handleAddSort(e: React.FormEvent) {
    e.preventDefault();
    if (!sortKey.trim()) return;
    await runAction(async () => {
      await onMutateStructure(table.id, 'sort', 'add', {
        item: { key: sortKey.trim(), direction: sortDir },
      });
      setSortKey('');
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
        item.value1 = filterVal1.trim();
      }
      if (RANGE_OPS.has(filterOp) && filterVal2.trim()) {
        item.value2 = filterVal2.trim();
      }
      await onMutateStructure(table.id, 'filter', 'add', { item });
      setFilterExpr('');
      setFilterVal1('');
      setFilterVal2('');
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
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 shrink-0 gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Table2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {t.workbenchTitle}
            </span>
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 shrink-0">
              Table #{table.id}
              {table.name ? ` · ${table.name}` : ''}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 truncate">
              <Database className="w-3 h-3 shrink-0" />
              {table.dataSet || t.workbenchNoDataSet}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Tabs */}
        <div className="flex items-center gap-1 px-4 pt-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 overflow-x-auto shrink-0">
          {(
            [
              { key: 'bindings', label: t.workbenchTabBindings, count: boundColumns.length, icon: Sigma },
              { key: 'groups', label: t.workbenchTabGroups, count: tableGroups.length, icon: FolderTree },
              { key: 'sorting', label: t.workbenchTabSorting, count: sortKeys.length, icon: ArrowUpAZ },
              { key: 'filtering', label: t.workbenchTabFiltering, count: filterConds.length, icon: Filter },
            ] as { key: TabKey; label: string; count: number; icon: typeof Layers }[]
          ).map(({ key, label, count, icon: Icon }) => (
            <button
              key={key}
              onClick={() => {
                setTab(key);
                setError(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs border-b-2 transition whitespace-nowrap ${
                tab === key
                  ? 'border-blue-600 text-blue-700 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
              <span className="px-1.5 py-0.2 text-[10px] rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                {count}
              </span>
            </button>
          ))}
        </div>

        {error && (
          <div className="px-4 py-2 text-xs bg-red-50 dark:bg-red-950/70 text-red-700 dark:text-red-200 border-b border-red-200 dark:border-red-800 flex items-center justify-between gap-2 shrink-0">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* TAB 1: Bindings & Aggregations */}
          {tab === 'bindings' && (
            <>
              <div className="space-y-1.5">
                {boundColumns.length === 0 ? (
                  <div className="p-4 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                    {t.workbenchNoBindings}
                  </div>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {boundColumns.map((bc, idx) => (
                      <div
                        key={`${bc.name}-${idx}`}
                        className="flex items-center justify-between gap-3 px-3 py-2 bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {bc.name}
                            </span>
                            {bc.displayName && bc.displayName !== bc.name && (
                              <span className="text-slate-500 dark:text-slate-400">
                                ({bc.displayName})
                              </span>
                            )}
                            {bc.dataType && (
                              <span className="px-1.5 py-0.2 text-[10px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {bc.dataType}
                              </span>
                            )}
                            {bc.aggregateFunction && (
                              <span className="px-1.5 py-0.2 text-[10px] font-semibold rounded bg-violet-100 dark:bg-violet-950/80 text-violet-800 dark:text-violet-300">
                                {bc.aggregateFunction}
                                {bc.aggregateOn ? ` (${bc.aggregateOn})` : ''}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {bc.expression || `dataSetRow["${bc.name}"]`}
                            {bc.filterExpr ? ` | filter: ${bc.filterExpr}` : ''}
                          </div>
                        </div>
                        <div className="ml-auto flex items-center gap-1 shrink-0">
                          {entryButton('boundDataColumns', bc.expressionField || 'expression', idx, bc.expression, `${bc.name} · ${t.workbenchExpression}`)}
                          {bc.filterExpr && entryButton('boundDataColumns', 'filterExpr', idx, bc.filterExpr, `${bc.name} · ${t.workbenchFilterExpr}`)}
                        </div>
                        <button
                          disabled={busy}
                          onClick={() =>
                            runAction(() =>
                              onMutateStructure(table.id, 'boundDataColumns', 'remove', { index: idx }),
                            )
                          }
                          title={t.removeEntry}
                          className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Add Binding or Aggregation Form */}
              <form
                onSubmit={handleAddBinding}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="inline-flex p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setBindingMode('column')}
                      className={`px-2.5 py-1 text-xs rounded-md transition ${
                        bindingMode === 'column'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t.workbenchBindingModeCol}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBindingMode('aggregation');
                        setDataType(aggFunc === 'COUNT' ? 'integer' : 'decimal');
                      }}
                      className={`px-2.5 py-1 text-xs rounded-md transition ${
                        bindingMode === 'aggregation'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t.workbenchBindingModeAgg}
                    </button>
                  </div>

                  {dataSetCols.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handlePickDataSetColumn(e.target.value);
                      }}
                      className="px-2 py-1 text-xs rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <option value="">{t.workbenchPickColumn}...</option>
                      {dataSetCols.map((c) => (
                        <option key={c.name} value={c.name}>
                          {c.name} ({c.dataType})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {bindingMode === 'aggregation' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block font-medium text-slate-700 dark:text-slate-300">
                        {t.workbenchAggFunction}
                      </label>
                      <select
                        value={aggFunc}
                        onChange={(e) => {
                          setAggFunc(e.target.value);
                          setDataType(e.target.value === 'COUNT' ? 'integer' : 'decimal');
                        }}
                        className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                      >
                        {AGG_FUNCTIONS.map((fn) => (
                          <option key={fn} value={fn}>
                            {fn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block font-medium text-slate-700 dark:text-slate-300">
                        {t.workbenchAggOn}
                      </label>
                      <select
                        value={aggOn}
                        onChange={(e) => setAggOn(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                      >
                        <option value="">{t.workbenchAggTableOverall}</option>
                        {tableGroups.map((g) => (
                          <option key={g.id} value={g.name}>
                            {t.workbenchAggGroupPrefix} {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchColumnName}
                    </label>
                    <input
                      type="text"
                      value={colName}
                      onChange={(e) => {
                        setColName(e.target.value);
                        if (!bindingName) setBindingName(e.target.value);
                      }}
                      placeholder="QUANTITYORDERED"
                      className="w-full px-2 py-1.5 font-mono rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchBindingName} *
                    </label>
                    <input
                      required
                      type="text"
                      value={bindingName}
                      onChange={(e) => setBindingName(e.target.value)}
                      placeholder={bindingMode === 'aggregation' ? 'total_qty_sum' : 'product_name'}
                      className="w-full px-2 py-1.5 font-mono rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchDisplayName}
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Total Qty"
                      className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchDataType}
                    </label>
                    <select
                      value={dataType}
                      onChange={(e) => setDataType(e.target.value)}
                      className="w-full px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      {DATA_TYPES.map((dt) => (
                        <option key={dt} value={dt}>
                          {dt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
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
                      <label className="block font-medium text-slate-700 dark:text-slate-300">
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
                  <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createHeaderLabel}
                      onChange={(e) => setCreateHeaderLabel(e.target.checked)}
                      className="accent-blue-600"
                    />
                    {t.workbenchCreateHeader}
                  </label>
                  <button
                    type="submit"
                    disabled={busy || (!bindingName.trim() && !colName.trim())}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {busy
                      ? t.workbenchSaving
                      : bindingMode === 'aggregation'
                        ? t.workbenchAddAggregation
                        : t.workbenchAddBinding}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* TAB 2: Groups */}
          {tab === 'groups' && (
            <>
              <div className="space-y-2">
                {tableGroups.length === 0 ? (
                  <div className="p-4 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                    {t.workbenchNoGroups}
                  </div>
                ) : (
                  tableGroups.map((g) => {
                    const isEditing = editingGroupId === g.id;
                    return (
                      <div
                        key={g.id}
                        className="p-3 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <FolderTree className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {g.name}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">#{g.id}</span>
                            <span className="px-1.5 py-0.2 text-[10px] font-mono font-semibold rounded bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 uppercase">
                              {g.sortDirection || 'asc'}
                            </span>
                            {g.pageBreakBefore && g.pageBreakBefore !== 'auto' && (
                              <span className="px-1.5 py-0.2 text-[10px] rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                before:{g.pageBreakBefore}
                              </span>
                            )}
                            {g.pageBreakAfter && g.pageBreakAfter !== 'auto' && (
                              <span className="px-1.5 py-0.2 text-[10px] rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                after:{g.pageBreakAfter}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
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
                              title={t.editEntry}
                              className="p-1.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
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
                              title={t.removeEntry}
                              className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                            <div className="flex-1 min-w-[180px]">
                              <ExpressionField
                                value={editGrpKeyExpr}
                                place={{ elementId: g.id, property: 'keyExpr' }}
                                label={`${g.name} · ${t.workbenchKeyExpr}`}
                                t={t}
                                onChange={setEditGrpKeyExpr}
                                onApply={(edit) => saveGroup(g, edit)}
                                className="px-2 py-1 font-mono rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                              />
                            </div>
                            <select
                              value={editGrpSortDir}
                              onChange={(e) => setEditGrpSortDir(e.target.value as 'asc' | 'desc')}
                              className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                            >
                              <option value="asc">{t.workbenchSortAsc}</option>
                              <option value="desc">{t.workbenchSortDesc}</option>
                            </select>
                            <button
                              disabled={busy}
                              onClick={() => runAction(() => saveGroup(g, editGrpKeyExpr.trim() || g.keyExpr || ''))}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white"
                            >
                              <Check className="w-3 h-3" />
                              {t.saveEntry}
                            </button>
                            <button
                              onClick={() => setEditingGroupId(null)}
                              className="px-2 py-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {t.cancel}
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-400">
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
              <form
                onSubmit={handleAddGroup}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {t.workbenchAddGroup}
                  </span>
                  {quickRowExprOptions.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        setGrpKeyExpr(`row["${e.target.value}"]`);
                        if (!grpName) setGrpName(`By_${e.target.value}`);
                      }}
                      className="px-2 py-1 text-xs rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <option value="">{t.workbenchPickColumn}...</option>
                      {quickRowExprOptions.map((c) => (
                        <option key={c} value={c}>
                          row["{c}"]
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchGroupName} *
                    </label>
                    <input
                      required
                      type="text"
                      value={grpName}
                      onChange={(e) => setGrpName(e.target.value)}
                      placeholder={t.workbenchGroupNamePlaceholder}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchKeyExpr} *
                    </label>
                    {/* The group does not exist yet: a sort key of the table reads the same rows */}
                    <ExpressionField
                      {...newEntry('sort', 'key', t.workbenchKeyExpr)}
                      required
                      value={grpKeyExpr}
                      onChange={setGrpKeyExpr}
                      onApply={(edit) => setGrpKeyExpr(edit.value)}
                      placeholder='row["PRODUCTLINE"]'
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchSortDir}
                    </label>
                    <select
                      value={grpSortDir}
                      onChange={(e) => setGrpSortDir(e.target.value as 'asc' | 'desc')}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      <option value="asc">{t.workbenchSortAsc}</option>
                      <option value="desc">{t.workbenchSortDesc}</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchPageBreakBefore}
                    </label>
                    <select
                      value={grpBreakBefore}
                      onChange={(e) => setGrpBreakBefore(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      {PAGE_BREAK_BEFORE_OPTS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchPageBreakAfter}
                    </label>
                    <select
                      value={grpBreakAfter}
                      onChange={(e) => setGrpBreakAfter(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      {PAGE_BREAK_AFTER_OPTS.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-4 text-slate-700 dark:text-slate-300">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grpHeader}
                        onChange={(e) => setGrpHeader(e.target.checked)}
                        className="accent-blue-600"
                      />
                      {t.workbenchAddHeaderRow}
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grpFooter}
                        onChange={(e) => setGrpFooter(e.target.checked)}
                        className="accent-blue-600"
                      />
                      {t.workbenchAddFooterRow}
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grpRepeatHeader}
                        onChange={(e) => setGrpRepeatHeader(e.target.checked)}
                        className="accent-blue-600"
                      />
                      {t.workbenchRepeatHeader}
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || !grpName.trim() || !grpKeyExpr.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {busy ? t.workbenchSaving : t.workbenchAddGroup}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* TAB 3: Sorting */}
          {tab === 'sorting' && (
            <>
              <div className="space-y-1.5">
                {sortKeys.length === 0 ? (
                  <div className="p-4 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                    {t.workbenchNoSort}
                  </div>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {sortKeys.map((sk, idx) => {
                      const isDesc = (sk.direction || 'asc').toLowerCase() === 'desc';
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-slate-900/60"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] font-mono text-slate-400 w-4">{idx + 1}.</span>
                            {isDesc ? (
                              <ArrowDownAZ className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            ) : (
                              <ArrowUpAZ className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            )}
                            <span className="font-mono text-slate-900 dark:text-slate-100 truncate">
                              {sk.key}
                            </span>
                            <span className="px-1.5 py-0.2 text-[10px] font-mono uppercase rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                              {sk.direction || 'asc'}
                            </span>
                          </div>
                          <div className="ml-auto shrink-0">{entryButton('sort', 'key', idx, sk.key, t.workbenchSortExpr)}</div>
                          <button
                            disabled={busy}
                            onClick={() =>
                              runAction(() =>
                                onMutateStructure(table.id, 'sort', 'remove', { index: idx }),
                              )
                            }
                            title={t.removeEntry}
                            className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleAddSort}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {t.workbenchAddSort}
                  </span>
                  {quickRowExprOptions.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setSortKey(`row["${e.target.value}"]`);
                      }}
                      className="px-2 py-1 text-xs rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <option value="">{t.workbenchPickColumn}...</option>
                      {quickRowExprOptions.map((c) => (
                        <option key={c} value={c}>
                          row["{c}"]
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-[200px] space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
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
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchSortDir}
                    </label>
                    <select
                      value={sortDir}
                      onChange={(e) => setSortDir(e.target.value as 'asc' | 'desc')}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      <option value="asc">{t.workbenchSortAsc}</option>
                      <option value="desc">{t.workbenchSortDesc}</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !sortKey.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t.add}
                  </button>
                </div>
              </form>
            </>
          )}

          {/* TAB 4: Filtering */}
          {tab === 'filtering' && (
            <>
              <div className="space-y-1.5">
                {filterConds.length === 0 ? (
                  <div className="p-4 text-center text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                    {t.workbenchNoFilter}
                  </div>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {filterConds.map((fc, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-slate-900/60"
                      >
                        <div className="flex items-center gap-2 flex-wrap min-w-0 font-mono">
                          <span className="text-slate-900 dark:text-slate-100">{fc.expr}</span>
                          {entryButton('filter', 'expr', idx, fc.expr, t.workbenchFilterTarget)}
                          <span className="px-1.5 py-0.2 text-[10px] font-semibold rounded bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300">
                            {fc.operator}
                          </span>
                          {fc.value1 != null && fc.value1 !== '' && (
                            <>
                              <span className="text-blue-700 dark:text-blue-300">{fc.value1}</span>
                              {/* The first value: IN can hold several */}
                              {entryButton('filter', 'value1.0', idx, fc.value1, t.workbenchFilterVal1)}
                            </>
                          )}
                          {fc.value2 != null && fc.value2 !== '' && (
                            <>
                              <span className="text-slate-500 dark:text-slate-400">.. {fc.value2}</span>
                              {entryButton('filter', 'value2', idx, fc.value2, t.workbenchFilterVal2)}
                            </>
                          )}
                        </div>
                        <button
                          disabled={busy}
                          onClick={() =>
                            runAction(() =>
                              onMutateStructure(table.id, 'filter', 'remove', { index: idx }),
                            )
                          }
                          title={t.removeEntry}
                          className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={handleAddFilter}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {t.workbenchAddFilter}
                  </span>
                  {quickRowExprOptions.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) setFilterExpr(`row["${e.target.value}"]`);
                      }}
                      className="px-2 py-1 text-xs rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      <option value="">{t.workbenchPickColumn}...</option>
                      {quickRowExprOptions.map((c) => (
                        <option key={c} value={c}>
                          row["{c}"]
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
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
                    <label className="block font-medium text-slate-700 dark:text-slate-300">
                      {t.workbenchFilterOp}
                    </label>
                    <select
                      value={filterOp}
                      onChange={(e) => setFilterOp(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    >
                      {FILTER_OPERATORS.map((op) => (
                        <option key={op.value} value={op.value}>
                          {op.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {!UNARY_OPS.has(filterOp) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="block font-medium text-slate-700 dark:text-slate-300">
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
                        <label className="block font-medium text-slate-700 dark:text-slate-300">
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
                  <button
                    type="submit"
                    disabled={busy || !filterExpr.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t.add}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

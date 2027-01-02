import { ProblemText } from './ProblemText';
import { useEffect, useState } from 'react';
import {
  Box,
  AlertTriangle,
  Code2,
  Copy,
  Compass,
  Database,
  FileCode2,
  Play,
  Plus,
  Search,
  Server,
  Table2,
  Trash2,
  Variable,
  Calendar,
  Hash,
  Calculator,
  Pencil,
  SlidersHorizontal,
  ToggleLeft,
  Type,
} from 'lucide-react';
import type { Messages } from '../i18n';
import type {
  CreateDataSetPayload,
  CreateDataSourcePayload,
  DraggedColumnData,
  ElementNode,
  ReportSnapshot,
  UpdateDataSetPayload,
} from '../types';
import { ConnectionTest } from './ConnectionTest';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { DatasetRulesDialog } from './DatasetRulesDialog';
import { DbSchemaDialog } from './DbSchemaBrowser';
import { PageVariablesDialog, RemoveVariableDialog } from './PageVariablesDialog';
import { ConnectQueryButton, ParameterDialog, QueryInputsDialog } from './Parameters';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { InlineAlert } from './ui/inline-alert';
import { SegmentedControl } from './ui/segmented-control';
import { Select } from './ui/select';
import { IconButton } from './ui/icon-button';
import { CONTROL_CLASS, Field, Input } from './ui/field';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { TreeRow } from './ui/tree-row';
import { cn, FOCUS_RING } from '../lib/cn';
import { api, type ApiError } from '../api';
import { isJdbc } from '../lib/database';
import { comfortText } from '../lib/data-comfort-text';
import { fill } from '../lib/data-text';
import { parameterText, shortTypeName, valueTypeName } from '../lib/parameter-text';
import { formText, isAxelorReport } from '../lib/form-text';
import { MoreOptions } from './TableColumnForm';
import { multiText } from '../lib/multi-annot-text';
import type { UsageTarget } from '../lib/where-used';

interface Props {
  report: ReportSnapshot;
  selectedId: number | null;
  t: Messages;
  onSelect: (id: number) => void;
  /** Selects the element and shows its script in the Code panel */
  onOpenScript: (id: number) => void;
  onPreviewDataSet: (dataSet: ElementNode) => void;
  onCreateDataSource: (payload: CreateDataSourcePayload) => Promise<void>;
  onCreateDataSet: (payload: CreateDataSetPayload) => Promise<void>;
  onUpdateDataSet: (id: number, payload: UpdateDataSetPayload) => Promise<void>;
  /** A parameter was created or a query connected */
  onDataChanged: (res: { report: ReportSnapshot; columnsError?: string }, select?: number) => void;
  /** Shows where the report uses it */
  onFindUses: (target: UsageTarget) => void;
}

const COLUMN_DATA_TYPES = [
  'string',
  'integer',
  'decimal',
  'float',
  'date',
  'date-time',
  'boolean',
];

const JDBC_PRESETS = [
  { label: 'PostgreSQL', driver: 'org.postgresql.Driver', url: 'jdbc:postgresql://localhost:5432/demo' },
  { label: 'MySQL', driver: 'com.mysql.cj.jdbc.Driver', url: 'jdbc:mysql://localhost:3306/demo' },
  { label: 'SQLite', driver: 'org.sqlite.JDBC', url: 'jdbc:sqlite:/path/to/demo.db' },
  { label: 'H2', driver: 'org.h2.Driver', url: 'jdbc:h2:mem:demo' },
];

function getDataSourceKindLabel(ds: ElementNode, t: Messages): string {
  const ext = (ds.extensionId || '').toLowerCase();
  const type = (ds.type || '').toLowerCase();
  if (type.includes('script')) return t.dsKindScript;
  if (ext.includes('jdbc')) return t.dsKindJdbc;
  if (ext.includes('flatfile')) return t.dsKindFlatFile;
  if (ext.includes('xml')) return t.dsKindXml;
  if (ext.includes('sampledb')) return t.dsKindJdbc;
  return ds.type || 'ODA';
}

function columnIcon(dataType: string) {
  const dt = (dataType || '').toLowerCase();
  const Icon = ['integer', 'decimal', 'float', 'double'].includes(dt)
    ? Hash
    : dt.includes('date') || dt.includes('time')
      ? Calendar
      : dt === 'boolean'
        ? ToggleLeft
        : Type;
  return <Icon className="text-muted-foreground" />;
}

/** A small action at the end of a row. Neither the click nor the keys reach the row. */
function RowButton({ label, name, danger, onClick, children }: { label: string; name: string; danger?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      title={label}
      aria-label={`${label} : ${name}`}
      className={cn('inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-control hover:bg-selected [&_svg]:size-3.5', danger ? 'hover:text-destructive' : 'hover:text-link', FOCUS_RING)}
    >
      {children}
    </button>
  );
}

export function DataExplorer({
  report,
  selectedId,
  t,
  onSelect,
  onOpenScript,
  onPreviewDataSet,
  onCreateDataSource,
  onCreateDataSet,
  onUpdateDataSet,
  onDataChanged,
  onFindUses,
}: Props) {
  const [filter, setFilter] = useState('');
  const [expandedDsIds, setExpandedDsIds] = useState<Record<number, boolean>>({});
  const [createSourceOpen, setCreateSourceOpen] = useState(false);
  const [createDataSetOpen, setCreateDataSetOpen] = useState(false);
  const [editDataSetId, setEditDataSetId] = useState<number | null>(null);
  const editingDataSet = report.dataSets.find((d) => d.id === editDataSetId);
  const [createParameterOpen, setCreateParameterOpen] = useState(false);
  const [editParameterId, setEditParameterId] = useState<number | null>(null);
  const editing = report.parameters.find((p) => p.id === editParameterId);
  const [connectId, setConnectId] = useState<number | null>(null);
  const connecting = report.dataSets.find((d) => d.id === connectId);
  const comfort = comfortText();
  const [browseId, setBrowseId] = useState<number | null>(null);
  const browsing = report.dataSources.find((d) => d.id === browseId);
  const [rulesId, setRulesId] = useState<number | null>(null);
  const ruled = report.dataSets.find((d) => d.id === rulesId);
  const [menu, setMenu] = useState<{ x: number; y: number; title: string; items: ContextMenuItem[] } | null>(null);
  /** The name of the variable to change, or a new one */
  const [variableOpen, setVariableOpen] = useState<{ name?: string } | null>(null);
  const [variableInUse, setVariableInUse] = useState<{ name: string; count: number } | null>(null);
  const [variableError, setVariableError] = useState('');
  const variables = report.pageVariables ?? [];
  function removeVariable(name: string) {
    setVariableError('');
    api.changeVariable({ op: 'remove', oldName: name }).then(
      (res) => onDataChanged({ report: res.report }),
      (e: ApiError) => (e.code === 'IN_USE' ? setVariableInUse({ name, count: (e.detail as { ids?: number[] })?.ids?.length ?? 1 }) : setVariableError(e.message)),
    );
  }
  const openMenu = (e: React.MouseEvent, title: string, items: ContextMenuItem[]) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, title, items });
  };
  /** A new query with "?" asks at once where the values come from */
  const [justCreated, setJustCreated] = useState<string | null>(null);
  useEffect(() => {
    const made = justCreated && report.dataSets.find((d) => d.name === justCreated);
    if (!made) return;
    setJustCreated(null);
    if (made.missingInputs) setConnectId(made.id);
  }, [justCreated, report.dataSets]);

  const q = filter.trim().toLowerCase();

  const filteredSources = report.dataSources.filter((ds) => {
    if (!q) return true;
    const hay = `${ds.name || ''} ${ds.displayLabel || ''} ${ds.extensionId || ''} ${ds.odaDriverClass || ''} ${ds.odaURL || ''}`.toLowerCase();
    return hay.includes(q);
  });

  const filteredDataSets = report.dataSets.filter((ds) => {
    if (!q) return true;
    const hay = `${ds.name || ''} ${ds.displayLabel || ''} ${ds.dataSource || ''}`.toLowerCase();
    if (hay.includes(q)) return true;
    return (ds.columns || []).some((c) =>
      `${c.name} ${c.displayName || ''} ${c.dataType}`.toLowerCase().includes(q),
    );
  });

  const filteredParams = report.parameters.filter((p) => {
    if (!q) return true;
    return `${p.name || ''} ${p.displayLabel || ''} ${p.dataType || ''} ${p.promptText || ''}`
      .toLowerCase()
      .includes(q);
  });

  const filteredCubes = report.cubes.filter((c) => !q || `${c.name || ''} ${c.displayLabel || ''} ${c.dataSet || ''}`.toLowerCase().includes(q));

  function isDataSetExpanded(id: number): boolean {
    if (q) return true;
    if (id in expandedDsIds) return expandedDsIds[id];
    return report.dataSets.length <= 3;
  }

  function toggleDataSet(id: number) {
    setExpandedDsIds((prev) => ({
      ...prev,
      [id]: !isDataSetExpanded(id),
    }));
  }

  const addButton = (label: string, onClick: () => void) => (
    <IconButton label={label} side="right" onClick={onClick}>
      <Plus aria-hidden />
    </IconButton>
  );
  const heading = (title: string, action?: React.ReactNode, tour?: string) => (
    <div data-tour={tour} className="flex h-7 items-center justify-between pl-3 pr-2">
      <h4 className={cn(SECTION_TITLE_CLASS, 'truncate text-muted-foreground')}>{title}</h4>
      {action}
    </div>
  );
  /** Shown on the row under the pointer, or with the focus in it */
  const usesButton = (target: UsageTarget) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onFindUses(target);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      title={multiText().used.find}
      aria-label={`${multiText().used.find} ${target.name}`}
      className={cn('hidden cursor-pointer rounded-control p-1 hover:bg-selected hover:text-link group-focus-within:inline-flex group-hover:inline-flex', FOCUS_RING)}
    >
      <Compass aria-hidden className="size-3.5" />
    </button>
  );
  // With a filter, there may be some that it hides
  const none = (text: string) => empty(filter.trim() ? t.shortcuts.none : text);
  const empty = (text: string) => <p className="px-3 py-1 text-detail italic text-muted-foreground">{text}</p>;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative mx-2 my-2 shrink-0">
        <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t.filterDataExplorer}
          aria-label={t.filterDataExplorer}
          title={t.dragColumnHint}
          className="h-[30px] pl-8"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-2">
        {heading(t.dataSources, addButton(t.newDataSource, () => setCreateSourceOpen(true)), 'data-sources')}
        {filteredSources.length === 0 ? (
          none(t.noDataSources)
        ) : (
          <div role="tree" aria-label={t.dataSources} className="space-y-px">
            {filteredSources.map((ds, i) => (
              <TreeRow
                key={ds.id}
                depth={0}
                data-ref-id={ds.id}
                    tabIndex={selectedId === ds.id || i === 0 ? 0 : -1}
                selected={selectedId === ds.id}
                icon={<Server className="text-kind-data" />}
                label={ds.name || ds.displayLabel || `#${ds.id}`}
                title={[ds.odaURL || ds.odaDriverClass, ds.hasPropertyBindings && t.propertyBindings].filter(Boolean).join('\n')}
                meta={
                  <span className="flex items-center gap-1">
                    {getDataSourceKindLabel(ds, t)}
                    {isJdbc(ds) && <RowButton label={comfort.schema.browse} name={ds.name || String(ds.id)} onClick={() => setBrowseId(ds.id)}><Table2 aria-hidden /></RowButton>}
                  </span>
                }
                onClick={() => onSelect(ds.id)}
                onContextMenu={isJdbc(ds) ? (e) => openMenu(e, ds.name ?? '', [{ label: comfort.schema.browse, icon: <Table2 aria-hidden className="size-4" />, onClick: () => setBrowseId(ds.id) }]) : undefined}
              />
            ))}
          </div>
        )}

        {heading(t.dataSets, addButton(t.newDataSet, () => setCreateDataSetOpen(true)), 'data-sets')}
        {filteredDataSets.length === 0 ? (
          none(t.noDataSets)
        ) : (
          <div role="tree" aria-label={t.dataSets} className="space-y-px">
            {filteredDataSets.map((ds, i) => {
              const expanded = isDataSetExpanded(ds.id);
              const cols = (ds.columns || []).filter((col) => {
                if (!q) return true;
                const dsMatch = `${ds.name || ''} ${ds.dataSource || ''}`.toLowerCase().includes(q);
                if (dsMatch) return true;
                return `${col.name} ${col.displayName || ''} ${col.dataType}`.toLowerCase().includes(q);
              });

              return (
                <div key={ds.id}>
                  <TreeRow
                    className="group"
                    depth={0}
                    data-ref-id={ds.id}
                    tabIndex={selectedId === ds.id || i === 0 ? 0 : -1}
                    selected={selectedId === ds.id}
                    expanded={expanded}
                    onToggle={() => toggleDataSet(ds.id)}
                    icon={<Database className="text-kind-data" />}
                    label={ds.name || ds.displayLabel || `#${ds.id}`}
                    title={[ds.dataSource, `${(ds.columns || []).length} ${t.cols}`].filter(Boolean).join(' · ')}
                    onClick={() => onSelect(ds.id)}
                    onContextMenu={(e) => openMenu(e, ds.name ?? '', [
                      ...(isEditableDataSet(ds) ? [{ label: t.editDataSet, icon: <Pencil aria-hidden className="size-4" />, onClick: () => setEditDataSetId(ds.id) }] : []),
                      { label: comfort.rules.open, icon: <Calculator aria-hidden className="size-4" />, onClick: () => setRulesId(ds.id) },
                      { label: t.previewData, icon: <Play aria-hidden className="size-4" />, onClick: () => onPreviewDataSet(ds) },
                    ])}
                    meta={
                      <span className="flex items-center gap-1">
                        {(ds.hasScript ?? ds.hasBeforeOpenScript) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenScript(ds.id);
                            }}
                            onKeyDown={(e) => e.stopPropagation()}
                            title={t.openScript}
                            aria-label={`${t.openScript} : ${ds.name || ds.id}`}
                            className={cn('flex cursor-pointer items-center gap-1 rounded-control px-1 py-0.5 font-sans text-link hover:bg-selected', FOCUS_RING)}
                          >
                            <Code2 aria-hidden className="size-3.5" />
                            {t.scriptBadge}
                          </button>
                        )}
                        {ds.hasDdlStatements && (
                          <span title={t.ddlBadgeTitle} aria-label={t.ddlBadge} className="text-warning">
                            <AlertTriangle className="size-3.5" />
                          </span>
                        )}
                        <ConnectQueryButton dataSet={ds} parameters={report.parameters} onClick={() => setConnectId(ds.id)} />
                        {ds.name && usesButton({ kind: 'dataSet', name: ds.name })}
                        {(ds.columns || []).length}
                        {isEditableDataSet(ds) && (
                          <RowButton label={t.editDataSet} name={ds.name || String(ds.id)} onClick={() => setEditDataSetId(ds.id)}><Pencil aria-hidden /></RowButton>
                        )}
                        <RowButton label={comfort.rules.open} name={ds.name || String(ds.id)} onClick={() => setRulesId(ds.id)}><Calculator aria-hidden /></RowButton>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPreviewDataSet(ds);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          title={t.previewData}
                          aria-label={`${t.previewData} : ${ds.name || ds.id}`}
                          className={cn('inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-control hover:bg-selected hover:text-link', FOCUS_RING)}
                        >
                          <Play className="size-3.5" />
                        </button>
                      </span>
                    }
                  />
                  {expanded && (
                    <div role="group" className="space-y-px pt-px">
                      {cols.length === 0 && empty(t.noColumns)}
                      {cols.map((col) => {
                        const dragPayload: DraggedColumnData = {
                          dataSetName: ds.name || '',
                          columnName: col.name,
                          displayName: col.displayName || col.name,
                          dataType: col.dataType,
                        };
                        return (
                          <TreeRow
                            key={col.name}
                            depth={1}
                            icon={columnIcon(col.dataType)}
                            label={col.name}
                            labelFirst
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              e.dataTransfer.effectAllowed = 'copy';
                              e.dataTransfer.setData('application/x-birt-column', JSON.stringify(dragPayload));
                              e.dataTransfer.setData('text/plain', col.name);
                            }}
                            title={`${col.name} (${valueTypeName(col.dataType)}) - ${t.dragColumnHint}`}
                            className="group cursor-grab active:cursor-grabbing"
                            meta={
                              <span className="flex items-center gap-1">
                                {usesButton({ kind: 'column', name: col.name, dataSet: ds.name ?? undefined })}
                                {col.isComputed && (
                                  <span title={col.expression || t.computed} className="min-w-0 truncate text-link">
                                    {t.computed}
                                  </span>
                                )}
                                <span className="min-w-0 truncate">{shortTypeName(col.dataType)}</span>
                              </span>
                            }
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {filteredCubes.length > 0 && (
          <>
            {heading(t.safety.cubes)}
            <div role="tree" aria-label={t.safety.cubes} className="space-y-px">
              {filteredCubes.map((cube, i) => (
                <TreeRow
                  key={cube.id}
                  depth={0}
                  data-ref-id={cube.id}
                    tabIndex={selectedId === cube.id || i === 0 ? 0 : -1}
                  selected={selectedId === cube.id}
                  icon={<Box className="text-kind-data" />}
                  label={cube.name || cube.displayLabel || `#${cube.id}`}
                  meta={cube.dataSet}
                  onClick={() => onSelect(cube.id)}
                />
              ))}
            </div>
          </>
        )}

        {heading(t.parameters, addButton(parameterText().newParameter, () => setCreateParameterOpen(true)), 'data-parameters')}
        {filteredParams.length === 0 ? (
          none(t.noParameters)
        ) : (
          <div role="tree" aria-label={t.parameters} className="space-y-px">
            {filteredParams.map((param, i) => (
              <TreeRow
                key={param.id}
                className="group"
                depth={param.after ? 1 : 0}
                data-ref-id={param.id}
                    tabIndex={selectedId === param.id || i === 0 ? 0 : -1}
                selected={selectedId === param.id}
                icon={<SlidersHorizontal className="text-link" />}
                label={
                  <>
                    {param.name || param.displayLabel || `#${param.id}`}
                    {param.isRequired && <span className="text-destructive" title={t.canvasRequired}> *</span>}
                  </>
                }
                title={param.defaultValue ? `= ${param.defaultValue}` : undefined}
                meta={
                  <span className="flex items-center gap-1">
                    {param.name && usesButton({ kind: 'parameter', name: param.name })}
                    <span title={valueTypeName(param.dataType)}>{shortTypeName(param.dataType)}</span>
                    {param.type === 'ScalarParameter' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditParameterId(param.id);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        title={parameterText().edit}
                        aria-label={`${parameterText().edit} : ${param.name || param.id}`}
                        className={cn('cursor-pointer rounded-control p-1 hover:bg-selected hover:text-link', FOCUS_RING)}
                      >
                        <Pencil aria-hidden className="size-3.5" />
                      </button>
                    )}
                  </span>
                }
                onClick={() => onSelect(param.id)}
              />
            ))}
          </div>
        )}

        {heading(comfort.variables.title, addButton(comfort.variables.add, () => setVariableOpen({})), 'data-variables')}
        {variableError && <InlineAlert className="mx-2" title={variableError} />}
        {variables.length === 0 ? (
          none(comfort.variables.none)
        ) : (
          <div role="tree" aria-label={comfort.variables.title} className="space-y-px">
            {variables.filter((v) => !q || `${v.name} ${v.value ?? ''}`.toLowerCase().includes(q)).map((v, i) => {
              const read = `vars[${JSON.stringify(v.name)}]`;
              return (
                <TreeRow
                  key={v.name}
                  className="group"
                  depth={0}
                  tabIndex={i === 0 ? 0 : -1}
                  icon={<Variable className="text-link" />}
                  label={v.name}
                  title={v.value ? `${read} = ${v.value}` : read}
                  onClick={() => setVariableOpen({ name: v.name })}
                  meta={
                    <span className="flex items-center gap-0.5">
                      <Badge title={v.type === 'page' ? comfort.variables.pageHint : comfort.variables.reportHint}>{comfort.variables[v.type]}</Badge>
                      {usesButton({ kind: 'variable', name: v.name })}
                      <RowButton label={fill(comfort.variables.copy, { text: read })} name={v.name} onClick={() => void navigator.clipboard?.writeText(read).catch(() => {})}><Copy aria-hidden /></RowButton>
                      <RowButton label={comfort.variables.edit} name={v.name} onClick={() => setVariableOpen({ name: v.name })}><Pencil aria-hidden /></RowButton>
                      <RowButton danger label={comfort.variables.remove} name={v.name} onClick={() => removeVariable(v.name)}><Trash2 aria-hidden /></RowButton>
                    </span>
                  }
                />
              );
            })}
          </div>
        )}
      </div>

      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
      {browsing && <DbSchemaDialog source={browsing} t={t} onClose={() => setBrowseId(null)} />}
      {ruled && <DatasetRulesDialog key={ruled.id} dataSet={ruled} t={t} onClose={() => setRulesId(null)} onChanged={(next) => onDataChanged({ report: next })} />}
      {variableOpen && (
        <PageVariablesDialog
          reportId={report.id}
          variable={variables.find((v) => v.name === variableOpen.name)}
          t={t}
          onClose={() => setVariableOpen(null)}
          onChanged={(next) => onDataChanged({ report: next })}
        />
      )}
      {variableInUse && <RemoveVariableDialog {...variableInUse} t={t} onClose={() => setVariableInUse(null)} onChanged={(next) => onDataChanged({ report: next })} />}

      {createParameterOpen && (
        <ParameterDialog
          axelor={isAxelorReport(report)}
          dataSets={report.dataSets}
          parameters={report.parameters}
          t={t}
          onClose={() => setCreateParameterOpen(false)}
          onDone={(_name, id, next) => {
            setCreateParameterOpen(false);
            onDataChanged({ report: next }, id);
          }}
        />
      )}
      {editing && (
        <ParameterDialog
          key={editing.id}
          axelor={isAxelorReport(report)}
          param={editing}
          dataSets={report.dataSets}
          parameters={report.parameters}
          t={t}
          onClose={() => setEditParameterId(null)}
          onDone={(_name, id, next) => {
            setEditParameterId(null);
            onDataChanged({ report: next }, id);
          }}
        />
      )}
      {connecting && (
        <QueryInputsDialog
          axelor={isAxelorReport(report)} key={connecting.id} dataSet={connecting} dataSets={report.dataSets} parameters={report.parameters} t={t} onClose={() => setConnectId(null)} onChanged={onDataChanged} />
      )}

      {/* Create Data Source Modal */}
      {createSourceOpen && (
        <CreateDataSourceModal
          axelor={isAxelorReport(report)}
          taken={report.dataSources.map((d) => d.name ?? '')}
          t={t}
          onClose={() => setCreateSourceOpen(false)}
          onSubmit={async (payload) => {
            await onCreateDataSource(payload);
            setCreateSourceOpen(false);
          }}
        />
      )}

      {/* Create Data Set Modal */}
      {createDataSetOpen && (
        <DataSetDialog
          dataSources={report.dataSources}
          t={t}
          onClose={() => setCreateDataSetOpen(false)}
          onCreate={async (payload) => {
            await onCreateDataSet(payload);
            setCreateDataSetOpen(false);
            setJustCreated(payload.name);
          }}
          onUpdate={onUpdateDataSet}
        />
      )}
      {editingDataSet && (
        <DataSetDialog
          key={editingDataSet.id}
          dataSources={report.dataSources}
          dataSet={editingDataSet}
          t={t}
          onClose={() => setEditDataSetId(null)}
          onCreate={onCreateDataSet}
          onUpdate={async (id, payload) => {
            await onUpdateDataSet(id, payload);
            setEditDataSetId(null);
          }}
        />
      )}
    </div>
  );
}

function CreateDataSourceModal({
  taken,
  axelor,
  t,
  onClose,
  onSubmit,
}: {
  /** Names already used: BIRT would add a number without a word */
  taken: string[];
  /** This BIRT is made for Axelor */
  axelor: boolean;
  t: Messages;
  onClose: () => void;
  onSubmit: (payload: CreateDataSourcePayload) => Promise<void>;
}) {
  const text = formText();
  const [more, setMore] = useState(false);
  const [kind, setKind] = useState<CreateDataSourcePayload['kind']>('jdbc');
  const [name, setName] = useState('');
  const [odaDriverClass, setOdaDriverClass] = useState('org.postgresql.Driver');
  const [odaURL, setOdaURL] = useState('jdbc:postgresql://localhost:5432/demo');
  const [odaUser, setOdaUser] = useState('');
  const [odaPassword, setOdaPassword] = useState('');
  const [xmlFile, setXmlFile] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Where to put the driver of this database, when it is not installed */
  const [driverFolder, setDriverFolder] = useState<string | null>(null);

  useEffect(() => {
    setDriverFolder(null);
    if (kind !== 'jdbc' || !odaDriverClass.trim()) return;
    let current = true;
    const timer = setTimeout(() => {
      api
        .dataDriver(odaDriverClass.trim())
        .then((res) => current && !res.installed && setDriverFolder(res.folder))
        .catch(() => {});
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [kind, odaDriverClass]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    if (taken.includes(name.trim())) return setError(fill(t.sourceNameTaken, { name: name.trim() }));
    setBusy(true);
    setError(null);
    try {
      const payload: CreateDataSourcePayload = {
        kind,
        name: name.trim(),
      };
      if (kind === 'jdbc') {
        if (odaDriverClass.trim()) payload.odaDriverClass = odaDriverClass.trim();
        if (odaURL.trim()) payload.odaURL = odaURL.trim();
        if (odaUser.trim()) payload.odaUser = odaUser.trim();
        if (odaPassword) payload.odaPassword = odaPassword;
      } else if (kind === 'xml') {
        if (xmlFile.trim()) payload.xmlFile = xmlFile.trim();
      }
      await onSubmit(payload);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create data source');
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={t.newDataSource}
      closeLabel={t.closeDialog}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" size="sm" type="submit" form="new-data-source" disabled={!name.trim() || busy}>
            {busy ? t.creating : t.create}
          </Button>
        </>
      }
    >
      <form id="new-data-source" onSubmit={handleSubmit} className="flex flex-col gap-3">
        <p className="text-dense text-muted-foreground">{axelor ? text.source.introAxelor : text.source.intro}</p>
        <SegmentedControl
          label={t.newDataSource}
          value={kind}
          onValueChange={setKind}
          className="self-start"
          options={[
            { value: 'jdbc', label: t.dsKindJdbc },
            { value: 'xml', label: t.dsKindXml },
            { value: 'script', label: t.dsKindScript },
          ]}
        />

        <Field label={`${text.source.name} *`}>
          {(id) => <Input id={id} autoFocus required value={name} onChange={(e) => setName(e.target.value)} placeholder={axelor ? text.source.nameExampleAxelor : text.source.nameExample} />}
        </Field>

        {kind === 'jdbc' && (
          <>
            <div className="flex flex-col gap-1">
              <span className="text-dense font-medium text-foreground">{text.source.kind}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {JDBC_PRESETS.map((p) => (
                  <Button
                    key={p.label}
                    variant={odaDriverClass === p.driver ? 'primary' : 'outline'}
                    size="sm"
                    className="h-6 rounded-full"
                    aria-pressed={odaDriverClass === p.driver}
                    onClick={() => {
                      setOdaDriverClass(p.driver);
                      setOdaURL(p.url);
                    }}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            </div>
            {driverFolder && <InlineAlert title={fill(t.data.driverMissing, { folder: driverFolder })} />}
            <Field label={text.source.url} help={t.dsJdbcHint}>
              {(id, hint) => <Input id={id} aria-describedby={hint} className="font-mono" value={odaURL} onChange={(e) => setOdaURL(e.target.value)} />}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={text.source.user}>
                {(id) => <Input id={id} value={odaUser} onChange={(e) => setOdaUser(e.target.value)} />}
              </Field>
              <Field label={t.dsPassword} hint={<span className="text-warning">{t.dsPasswordWarning}</span>}>
                {(id, hint) => <Input id={id} type="password" aria-describedby={hint} value={odaPassword} onChange={(e) => setOdaPassword(e.target.value)} />}
              </Field>
            </div>
            <ConnectionTest t={t} source={{ odaDriverClass, odaURL, odaUser, odaPassword }} watch={[odaDriverClass, odaURL, odaUser, odaPassword].join('\n')} />
            <MoreOptions open={more} onToggle={setMore}>
              <Field label={t.dsDriverClass} hint={t.dsDriverHint}>
                {(id, hint) => <Input id={id} aria-describedby={hint} className="font-mono" value={odaDriverClass} onChange={(e) => setOdaDriverClass(e.target.value)} />}
              </Field>
            </MoreOptions>
          </>
        )}


        {kind === 'xml' && (
          <Field label={t.dsXmlFile}>
            {(id) => <Input id={id} className="font-mono" value={xmlFile} onChange={(e) => setXmlFile(e.target.value)} placeholder={t.dsXmlFilePlaceholder} />}
          </Field>
        )}

        {kind === 'script' && (
          <p className="flex items-start gap-2 text-detail text-muted-foreground">
            <FileCode2 aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t.dsScriptNote}
          </p>
        )}

        {error && <InlineAlert title={<ProblemText key={error} message={error} t={t} />} />}
      </form>
    </Dialog>
  );
}

const SCRIPT_COLUMNS = [
  { name: 'id', dataType: 'integer' },
  { name: 'label', dataType: 'string' },
];

/** Only a query or a script data set has what this dialog edits. */
function isEditableDataSet(ds: ElementNode): boolean {
  return ds.type === 'OdaDataSet' || ds.type === 'ScriptDataSet' || ds.extensionId === 'script';
}

function DataSetDialog({
  dataSources,
  dataSet,
  t,
  onClose,
  onCreate,
  onUpdate,
}: {
  dataSources: ElementNode[];
  /** The data set to change; missing when creating a new one */
  dataSet?: ElementNode;
  t: Messages;
  onClose: () => void;
  onCreate: (payload: CreateDataSetPayload) => Promise<void>;
  onUpdate: (id: number, payload: UpdateDataSetPayload) => Promise<void>;
}) {
  const editing = !!dataSet;
  const initialKind: 'oda' | 'script' = dataSet?.extensionId === 'script' || dataSet?.type === 'ScriptDataSet' ? 'script' : 'oda';
  const initialColumns = (dataSet?.columns || []).filter((c) => !c.isComputed).map((c) => ({ name: c.name, dataType: c.dataType }));
  const [more, setMore] = useState(false);
  const [kind, setKind] = useState<'oda' | 'script'>(initialKind);
  const [name, setName] = useState(dataSet?.name ?? '');
  const [dataSource, setDataSource] = useState(dataSet?.dataSource || dataSources[0]?.name || '');
  const [queryText, setQueryText] = useState(dataSet?.queryText ?? '');
  // A script must name its columns; those of a query are read from it
  const [columns, setColumns] = useState(initialColumns);
  const [firstColumns] = useState(initialColumns);
  function changeKind(next: 'oda' | 'script') {
    if (editing) return;
    setKind(next);
    setColumns(next === 'script' ? SCRIPT_COLUMNS : []);
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !dataSource.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const validCols = columns
        .map((c) => ({ name: c.name.trim(), dataType: c.dataType }))
        .filter((c) => c.name.length > 0);
      if (dataSet) {
        const payload: UpdateDataSetPayload = {
          name: name.trim(),
          dataSource: dataSource.trim(),
        };
        if (kind === 'oda') {
          payload.queryText = queryText;
          // Left out when untouched, so a new query reads its columns again
          if (JSON.stringify(validCols) !== JSON.stringify(firstColumns)) payload.columns = validCols;
        } else {
          payload.columns = validCols;
        }
        await onUpdate(dataSet.id, payload);
      } else {
        const payload: CreateDataSetPayload = {
          kind,
          name: name.trim(),
          dataSource: dataSource.trim(),
        };
        if (kind === 'oda') {
          payload.queryText = queryText;
          if (validCols.length > 0) payload.columns = validCols;
        } else {
          payload.columns = validCols;
        }
        await onCreate(payload);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save data set');
      setBusy(false);
    }
  }

  const columnList = (
    <div role="group" aria-label={t.dsetInitialColumns} className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-dense font-medium">{t.dsetInitialColumns}</span>
        <Button variant="ghost" size="sm" onClick={() => setColumns((prev) => [...prev, { name: '', dataType: 'string' }])}>
          {t.dsetAddColumn}
        </Button>
      </div>
      {kind === 'oda' && columns.length === 0 && <p className="text-detail text-muted-foreground">{t.data.columnsAuto}</p>}
      {columns.map((col, idx) => (
        <div key={idx} className="flex items-center gap-1.5">
          <Input
            aria-label={`${t.dsetColName} ${idx + 1}`}
            value={col.name}
            onChange={(e) => setColumns((prev) => prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)))}
            placeholder={t.dsetColName}
            className="flex-1 font-mono"
          />
          <Select
            aria-label={`${t.workbenchDataType} ${idx + 1}`}
            value={col.dataType}
            onChange={(e) => setColumns((prev) => prev.map((c, i) => (i === idx ? { ...c, dataType: e.target.value } : c)))}
            className="w-32"
          >
            {[...new Set([...COLUMN_DATA_TYPES, col.dataType])].map((dt) => (
              <option key={dt} value={dt}>
                {valueTypeName(dt)}
              </option>
            ))}
          </Select>
          <IconButton label={t.dsetRemoveColumn} className="hover:text-destructive" onClick={() => setColumns((prev) => prev.filter((_, i) => i !== idx))}>
            <Trash2 aria-hidden />
          </IconButton>
        </div>
      ))}
    </div>
  );

  const sourceNames = dataSources.map((ds) => ds.name || '');

  return (
    <Dialog
      title={editing ? t.editDataSet : t.newDataSet}
      closeLabel={t.closeDialog}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" size="sm" type="submit" form="data-set" disabled={!name.trim() || !dataSource.trim() || (kind === 'oda' && !queryText.trim()) || busy}>
            {editing ? (busy ? t.saving : t.save) : busy ? t.creating : t.create}
          </Button>
        </>
      }
    >
      <form id="data-set" onSubmit={handleSubmit} className="flex flex-col gap-3">
        <p className="text-dense text-muted-foreground">{formText().set.intro}</p>
        <SegmentedControl
          label={editing ? t.editDataSet : t.newDataSet}
          value={kind}
          onValueChange={changeKind}
          disabled={editing}
          className="self-start"
          options={[
            { value: 'oda', label: t.dsetKindOda },
            { value: 'script', label: t.dsetKindScript },
          ]}
        />

        <div className="grid grid-cols-2 gap-3">
          <Field label={`${formText().set.name} *`}>
            {(id) => <Input id={id} autoFocus required value={name} onChange={(e) => setName(e.target.value)} placeholder={t.dsetNamePlaceholder} />}
          </Field>
          <Field label={`${formText().set.source} *`}>
            {(id) =>
              dataSources.length > 0 ? (
                <Select id={id} value={dataSource} onChange={(e) => setDataSource(e.target.value)}>
                  {dataSource && !sourceNames.includes(dataSource) && <option value={dataSource}>{dataSource}</option>}
                  {dataSources.map((ds) => (
                    <option key={ds.id} value={ds.name || ''}>
                      {ds.name || `#${ds.id}`}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input id={id} required value={dataSource} onChange={(e) => setDataSource(e.target.value)} />
              )
            }
          </Field>
        </div>

        {kind === 'oda' && (
          <Field label={t.dsetQuerySql} help={t.dsetQueryHint}>
            {(id) => (
              <textarea
                id={id}
                rows={4}
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={t.dsetQueryPlaceholder}
                className={cn(CONTROL_CLASS, 'h-auto py-1.5 font-mono')}
              />
            )}
          </Field>
        )}

        {/* A script must say its columns; a query gives them itself */}
        {kind === 'script' ? columnList : <MoreOptions open={more} onToggle={setMore}>{columnList}</MoreOptions>}

        {error && <InlineAlert title={<ProblemText key={error} message={error} t={t} />} />}
      </form>
    </Dialog>
  );
}

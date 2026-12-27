import { ProblemText } from './ProblemText';
import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Braces,
  AlertTriangle,
  Code2,
  Compass,
  Database,
  FileCode2,
  Play,
  Plus,
  Search,
  Server,
  Trash2,
  Calendar,
  Hash,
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
} from '../types';
import { ConnectionTest } from './ConnectionTest';
import { ConnectQueryButton, ParameterDialog, QueryInputsDialog } from './Parameters';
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
import { api } from '../api';
import { fill } from '../lib/data-text';
import { parameterText, valueTypeName } from '../lib/parameter-text';
import { formText, isAxelorReport } from '../lib/form-text';
import { MoreOptions } from './TableColumnForm';
import { multiText } from '../lib/multi-annot-text';
import { reportVariables, type UsageTarget } from '../lib/where-used';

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

export function DataExplorer({
  report,
  selectedId,
  t,
  onSelect,
  onOpenScript,
  onPreviewDataSet,
  onCreateDataSource,
  onCreateDataSet,
  onDataChanged,
  onFindUses,
}: Props) {
  const variables = useMemo(() => reportVariables(report.xml), [report.xml]);
  const [filter, setFilter] = useState('');
  const [expandedDsIds, setExpandedDsIds] = useState<Record<number, boolean>>({});
  const [createSourceOpen, setCreateSourceOpen] = useState(false);
  const [createDataSetOpen, setCreateDataSetOpen] = useState(false);
  const [createParameterOpen, setCreateParameterOpen] = useState(false);
  const [editParameterId, setEditParameterId] = useState<number | null>(null);
  const editing = report.parameters.find((p) => p.id === editParameterId);
  const [connectId, setConnectId] = useState<number | null>(null);
  const connecting = report.dataSets.find((d) => d.id === connectId);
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
          empty(t.noDataSources)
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
                meta={getDataSourceKindLabel(ds, t)}
                onClick={() => onSelect(ds.id)}
              />
            ))}
          </div>
        )}

        {heading(t.dataSets, addButton(t.newDataSet, () => setCreateDataSetOpen(true)), 'data-sets')}
        {filteredDataSets.length === 0 ? (
          empty(t.noDataSets)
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
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPreviewDataSet(ds);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          title={t.previewData}
                          aria-label={`${t.previewData} : ${ds.name || ds.id}`}
                          className={cn('cursor-pointer rounded-control p-1 hover:bg-selected hover:text-link', FOCUS_RING)}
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
                                  <span title={col.expression || t.computed} className="mr-1 text-link">
                                    {t.computed}
                                  </span>
                                )}
                                {valueTypeName(col.dataType)}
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
          empty(t.noParameters)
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
                    {valueTypeName(param.dataType)}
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

        {variables.length > 0 && (
          <>
            {heading(multiText().used.variables)}
            <div role="tree" aria-label={multiText().used.variables} className="space-y-px">
              {variables.filter((name) => !q || name.toLowerCase().includes(q)).map((name, i) => (
                <TreeRow
                  key={name}
                  className="group"
                  depth={0}
                  tabIndex={i === 0 ? 0 : -1}
                  icon={<Braces className="text-link" />}
                  label={name}
                  title={multiText().used.find}
                  meta={usesButton({ kind: 'variable', name })}
                  onClick={() => onFindUses({ kind: 'variable', name })}
                />
              ))}
            </div>
          </>
        )}
      </div>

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
        <CreateDataSetModal
          taken={report.dataSets.map((d) => d.name ?? '')}
          dataSources={report.dataSources}
          t={t}
          onClose={() => setCreateDataSetOpen(false)}
          onSubmit={async (payload) => {
            await onCreateDataSet(payload);
            setCreateDataSetOpen(false);
            setJustCreated(payload.name);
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
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-detail text-muted-foreground">{text.source.kind}</span>
              {JDBC_PRESETS.map((p) => (
                <Button
                  key={p.label}
                  variant="outline"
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
            {driverFolder && <InlineAlert title={fill(t.data.driverMissing, { folder: driverFolder })} />}
            <Field label={text.source.url} hint={t.dsJdbcHint}>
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

function CreateDataSetModal({
  taken,
  dataSources,
  t,
  onClose,
  onSubmit,
}: {
  taken: string[];
  dataSources: ElementNode[];
  t: Messages;
  onClose: () => void;
  onSubmit: (payload: CreateDataSetPayload) => Promise<void>;
}) {
  const [more, setMore] = useState(false);
  const [kind, setKind] = useState<'oda' | 'script'>('oda');
  const [name, setName] = useState('');
  const [dataSource, setDataSource] = useState(dataSources[0]?.name || '');
  const [queryText, setQueryText] = useState('');
  // A script must name its columns; those of a query are read from it
  const [columns, setColumns] = useState<{ name: string; dataType: string }[]>([]);
  function changeKind(next: 'oda' | 'script') {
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
      await onSubmit(payload);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create data set');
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
            {COLUMN_DATA_TYPES.map((dt) => (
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

  return (
    <Dialog
      title={t.newDataSet}
      closeLabel={t.closeDialog}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" size="sm" type="submit" form="new-data-set" disabled={!name.trim() || !dataSource.trim() || (kind === 'oda' && !queryText.trim()) || busy}>
            {busy ? t.creating : t.create}
          </Button>
        </>
      }
    >
      <form id="new-data-set" onSubmit={handleSubmit} className="flex flex-col gap-3">
        <p className="text-dense text-muted-foreground">{formText().set.intro}</p>
        <SegmentedControl
          label={t.newDataSet}
          value={kind}
          onValueChange={changeKind}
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
          <Field label={t.dsetQuerySql} hint={t.dsetQueryHint}>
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

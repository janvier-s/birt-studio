import { useState } from 'react';
import {
  AlertTriangle,
  Code2,
  Database,
  FileCode2,
  Play,
  Plus,
  Search,
  Server,
  Trash2,
  X,
  Calendar,
  Hash,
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
import { Modal } from './Modal';
import { IconButton } from './ui/icon-button';
import { Input } from './ui/field';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { TreeRow } from './ui/tree-row';
import { cn, FOCUS_RING } from '../lib/cn';

interface Props {
  report: ReportSnapshot;
  selectedId: number | null;
  t: Messages;
  onSelect: (id: number) => void;
  onPreviewDataSet: (dataSet: ElementNode) => void;
  onCreateDataSource: (payload: CreateDataSourcePayload) => Promise<void>;
  onCreateDataSet: (payload: CreateDataSetPayload) => Promise<void>;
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

function getDataSourceKindLabel(ds: ElementNode): string {
  const ext = (ds.extensionId || '').toLowerCase();
  const type = (ds.type || '').toLowerCase();
  if (type.includes('script')) return 'Script';
  if (ext.includes('jdbc')) return 'JDBC';
  if (ext.includes('flatfile')) return 'FlatFile';
  if (ext.includes('xml')) return 'XML';
  if (ext.includes('sampledb')) return 'SampleDB';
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
  onPreviewDataSet,
  onCreateDataSource,
  onCreateDataSet,
}: Props) {
  const [filter, setFilter] = useState('');
  const [expandedDsIds, setExpandedDsIds] = useState<Record<number, boolean>>({});
  const [createSourceOpen, setCreateSourceOpen] = useState(false);
  const [createDataSetOpen, setCreateDataSetOpen] = useState(false);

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
  const heading = (title: string, action?: React.ReactNode) => (
    <div className="flex h-7 items-center justify-between pl-3 pr-2">
      <h4 className={cn(SECTION_TITLE_CLASS, 'truncate text-muted-foreground')}>{title}</h4>
      {action}
    </div>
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
        {heading(t.dataSources, addButton(t.newDataSource, () => setCreateSourceOpen(true)))}
        {filteredSources.length === 0 ? (
          empty(t.noDataSources)
        ) : (
          <div role="tree" aria-label={t.dataSources} className="space-y-px">
            {filteredSources.map((ds, i) => (
              <TreeRow
                key={ds.id}
                depth={0}
                tabIndex={selectedId === ds.id || i === 0 ? 0 : -1}
                selected={selectedId === ds.id}
                icon={<Server className="text-success" />}
                label={ds.name || ds.displayLabel || `#${ds.id}`}
                title={[ds.odaURL || ds.odaDriverClass, ds.hasPropertyBindings && t.propertyBindings].filter(Boolean).join('\n')}
                meta={getDataSourceKindLabel(ds)}
                onClick={() => onSelect(ds.id)}
              />
            ))}
          </div>
        )}

        {heading(t.dataSets, addButton(t.newDataSet, () => setCreateDataSetOpen(true)))}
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
                    depth={0}
                    tabIndex={selectedId === ds.id || i === 0 ? 0 : -1}
                    selected={selectedId === ds.id}
                    expanded={expanded}
                    onToggle={() => toggleDataSet(ds.id)}
                    icon={<Database className="text-link" />}
                    label={ds.name || ds.displayLabel || `#${ds.id}`}
                    title={[ds.dataSource, `${(ds.columns || []).length} ${t.cols}`].filter(Boolean).join(' · ')}
                    onClick={() => onSelect(ds.id)}
                    meta={
                      <span className="flex items-center gap-1">
                        {ds.hasBeforeOpenScript && (
                          <span title={t.beforeOpen} aria-label={t.beforeOpen} className="text-link">
                            <Code2 className="size-3.5" />
                          </span>
                        )}
                        {ds.hasDdlStatements && (
                          <span title={t.ddlBadgeTitle} aria-label={t.ddlBadge} className="text-warning">
                            <AlertTriangle className="size-3.5" />
                          </span>
                        )}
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
                            title={`${col.name} (${col.dataType}) - ${t.dragColumnHint}`}
                            className="cursor-grab active:cursor-grabbing"
                            meta={
                              <>
                                {col.isComputed && (
                                  <span title={col.expression || t.computed} className="mr-1 text-link">
                                    {t.computed}
                                  </span>
                                )}
                                {col.dataType}
                              </>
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

        {heading(t.parameters)}
        {filteredParams.length === 0 ? (
          empty(t.noParameters)
        ) : (
          <div role="tree" aria-label={t.parameters} className="space-y-px">
            {filteredParams.map((param, i) => (
              <TreeRow
                key={param.id}
                depth={0}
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
                meta={param.dataType}
                onClick={() => onSelect(param.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Create Data Source Modal */}
      {createSourceOpen && (
        <CreateDataSourceModal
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
          dataSources={report.dataSources}
          t={t}
          onClose={() => setCreateDataSetOpen(false)}
          onSubmit={async (payload) => {
            await onCreateDataSet(payload);
            setCreateDataSetOpen(false);
          }}
        />
      )}
    </div>
  );
}

function CreateDataSourceModal({
  t,
  onClose,
  onSubmit,
}: {
  t: Messages;
  onClose: () => void;
  onSubmit: (payload: CreateDataSourcePayload) => Promise<void>;
}) {
  const [kind, setKind] = useState<CreateDataSourcePayload['kind']>('jdbc');
  const [name, setName] = useState('');
  const [odaDriverClass, setOdaDriverClass] = useState('org.postgresql.Driver');
  const [odaURL, setOdaURL] = useState('jdbc:postgresql://localhost:5432/demo');
  const [odaUser, setOdaUser] = useState('');
  const [odaPassword, setOdaPassword] = useState('');
  const [homeFolder, setHomeFolder] = useState('');
  const [xmlFile, setXmlFile] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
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
      } else if (kind === 'flatfile') {
        if (homeFolder.trim()) payload.homeFolder = homeFolder.trim();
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
    <Modal label={t.newDataSource} onClose={onClose}>
      <form
        onSubmit={handleSubmit}
        className="bg-field border border-border rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-link" />
            <span className="text-sm font-semibold text-foreground">
              {t.newDataSource}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          {/* Kind Switch */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-fill border border-border">
            {(
              [
                { id: 'jdbc', label: t.dsKindJdbc },
                { id: 'flatfile', label: t.dsKindFlatFile },
                { id: 'xml', label: t.dsKindXml },
                { id: 'script', label: t.dsKindScript },
              ] as { id: CreateDataSourcePayload['kind']; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKind(opt.id)}
                className={`py-1.5 rounded-md text-xs transition ${
                  kind === opt.id
                    ? 'bg-field text-foreground font-medium shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <label className="block font-medium text-foreground">
              {t.dsNameLabel} *
            </label>
            <input
              autoFocus
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.dsNamePlaceholder}
              className="w-full px-2.5 py-1.5 rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
            />
          </div>

          {kind === 'jdbc' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-muted-foreground">
                  {t.dsDriverPresets}:
                </span>
                {JDBC_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setOdaDriverClass(p.driver);
                      setOdaURL(p.url);
                    }}
                    className="px-2 py-0.5 text-[10px] rounded border border-border bg-fill hover:border-primary text-foreground"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-foreground">
                  {t.dsDriverClass}
                </label>
                <input
                  type="text"
                  value={odaDriverClass}
                  onChange={(e) => setOdaDriverClass(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-foreground">
                  {t.dsJdbcUrl}
                </label>
                <input
                  type="text"
                  value={odaURL}
                  onChange={(e) => setOdaURL(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block font-medium text-foreground">
                    {t.dsUser}
                  </label>
                  <input
                    type="text"
                    value={odaUser}
                    onChange={(e) => setOdaUser(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-medium text-foreground">
                    {t.dsPassword}
                  </label>
                  <input
                    type="password"
                    value={odaPassword}
                    aria-describedby="ds-password-warning"
                    onChange={(e) => setOdaPassword(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
                  />
                  <p id="ds-password-warning" className="text-[11px] leading-snug text-warning">
                    {t.dsPasswordWarning}
                  </p>
                </div>
              </div>
            </div>
          )}

          {kind === 'flatfile' && (
            <div className="space-y-1">
              <label className="block font-medium text-foreground">
                {t.dsHomeFolder}
              </label>
              <input
                type="text"
                value={homeFolder}
                onChange={(e) => setHomeFolder(e.target.value)}
                placeholder={t.dsHomeFolderPlaceholder}
                className="w-full px-2.5 py-1.5 font-mono rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
              />
            </div>
          )}

          {kind === 'xml' && (
            <div className="space-y-1">
              <label className="block font-medium text-foreground">
                {t.dsXmlFile}
              </label>
              <input
                type="text"
                value={xmlFile}
                onChange={(e) => setXmlFile(e.target.value)}
                placeholder={t.dsXmlFilePlaceholder}
                className="w-full px-2.5 py-1.5 font-mono rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
              />
            </div>
          )}

          {kind === 'script' && (
            <div className="p-2.5 rounded-lg bg-fill border border-border text-[11px] text-muted-foreground flex items-start gap-2">
              <FileCode2 className="w-4 h-4 text-link shrink-0 mt-0.5" />
              <span>{t.dsScriptNote}</span>
            </div>
          )}

          {error && (
            <div className="p-2 rounded bg-destructive/10 border border-destructive text-destructive">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded text-muted-foreground hover:bg-fill"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={!name.trim() || busy}
              className="px-3 py-1.5 rounded bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground font-medium"
            >
              {busy ? t.creating : t.create}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function CreateDataSetModal({
  dataSources,
  t,
  onClose,
  onSubmit,
}: {
  dataSources: ElementNode[];
  t: Messages;
  onClose: () => void;
  onSubmit: (payload: CreateDataSetPayload) => Promise<void>;
}) {
  const [kind, setKind] = useState<'oda' | 'script'>('oda');
  const [name, setName] = useState('');
  const [dataSource, setDataSource] = useState(dataSources[0]?.name || '');
  const [queryText, setQueryText] = useState('SELECT 1 AS id');
  const [columns, setColumns] = useState<{ name: string; dataType: string }[]>([
    { name: 'id', dataType: 'integer' },
    { name: 'label', dataType: 'string' },
  ]);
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

  return (
    <Modal label={t.newDataSet} onClose={onClose}>
      <form
        onSubmit={handleSubmit}
        className="bg-field border border-border rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-link" />
            <span className="text-sm font-semibold text-foreground">
              {t.newDataSet}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-fill border border-border">
            <button
              type="button"
              onClick={() => setKind('oda')}
              className={`py-1.5 rounded-md text-xs transition ${
                kind === 'oda'
                  ? 'bg-field text-foreground font-medium shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.dsetKindOda}
            </button>
            <button
              type="button"
              onClick={() => setKind('script')}
              className={`py-1.5 rounded-md text-xs transition ${
                kind === 'script'
                  ? 'bg-field text-foreground font-medium shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.dsetKindScript}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block font-medium text-foreground">
                {t.dsNameLabel} *
              </label>
              <input
                autoFocus
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.dsetNamePlaceholder}
                className="w-full px-2.5 py-1.5 rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-foreground">
                {t.dsetDataSource} *
              </label>
              {dataSources.length > 0 ? (
                <select
                  value={dataSource}
                  onChange={(e) => setDataSource(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
                >
                  {dataSources.map((ds) => (
                    <option key={ds.id} value={ds.name || ''}>
                      {ds.name || `#${ds.id}`}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  required
                  type="text"
                  value={dataSource}
                  onChange={(e) => setDataSource(e.target.value)}
                  placeholder="DataSourceName"
                  className="w-full px-2.5 py-1.5 rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
                />
              )}
            </div>
          </div>

          {kind === 'oda' && (
            <div className="space-y-1">
              <label className="block font-medium text-foreground">
                {t.dsetQuerySql}
              </label>
              <textarea
                rows={4}
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={t.dsetQueryPlaceholder}
                className="w-full px-2.5 py-1.5 font-mono rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
              />
            </div>
          )}

          {/* Columns builder (primary for Scripted, optional hint for ODA) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-foreground">
                {t.dsetInitialColumns}
              </label>
              <button
                type="button"
                onClick={() => setColumns((prev) => [...prev, { name: '', dataType: 'string' }])}
                className="px-2 py-0.5 text-[11px] rounded bg-fill hover:bg-fill text-foreground"
              >
                {t.dsetAddColumn}
              </button>
            </div>
            <div className="space-y-1.5">
              {columns.map((col, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={col.name}
                    onChange={(e) =>
                      setColumns((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, name: e.target.value } : c)),
                      )
                    }
                    placeholder={t.dsetColName}
                    className="flex-1 px-2 py-1 font-mono rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
                  />
                  <select
                    value={col.dataType}
                    onChange={(e) =>
                      setColumns((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, dataType: e.target.value } : c)),
                      )
                    }
                    className="w-28 px-2 py-1 rounded bg-fill border border-border text-foreground focus:outline-none focus:border-primary"
                  >
                    {COLUMN_DATA_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setColumns((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-2 rounded bg-destructive/10 border border-destructive text-destructive">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded text-muted-foreground hover:bg-fill"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={!name.trim() || !dataSource.trim() || busy}
              className="px-3 py-1.5 rounded bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground font-medium"
            >
              {busy ? t.creating : t.create}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

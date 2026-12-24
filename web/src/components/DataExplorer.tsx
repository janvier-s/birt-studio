import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Code2,
  Database,
  FileCode2,
  GripVertical,
  Play,
  Plus,
  Search,
  Server,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import type { Messages } from '../i18n';
import type {
  CreateDataSetPayload,
  CreateDataSourcePayload,
  DraggedColumnData,
  ElementNode,
  ReportSnapshot,
} from '../types';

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

function getTypePillClass(dataType: string): string {
  const dt = (dataType || '').toLowerCase();
  if (dt === 'integer' || dt === 'decimal' || dt === 'float' || dt === 'double') {
    return 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300';
  }
  if (dt.includes('date') || dt.includes('time')) {
    return 'bg-violet-100 text-violet-800 dark:bg-violet-950/80 dark:text-violet-300';
  }
  if (dt === 'boolean') {
    return 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300';
  }
  return 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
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

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Filter Header */}
      <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 space-y-1.5 shrink-0">
        <div className="relative">
          <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t.filterDataExplorer}
            className="w-full pl-6 pr-2 py-1 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
          />
        </div>
        <div className="text-[10px] text-slate-400 dark:text-slate-500">{t.dragColumnHint}</div>
      </div>

      {/* Scrollable Explorer Sections */}
      <div className="flex-1 overflow-y-auto p-2 space-y-3 min-h-0">
        {/* 1. Data Sources */}
        <section className="space-y-1">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <Server className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{t.dataSources}</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                {report.dataSources.length}
              </span>
            </div>
            <button
              onClick={() => setCreateSourceOpen(true)}
              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400"
              title={t.newDataSource}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {filteredSources.length === 0 ? (
            <div className="px-2 py-1.5 text-[11px] text-slate-400 dark:text-slate-500 italic">
              {t.noDataSources}
            </div>
          ) : (
            <div className="space-y-1">
              {filteredSources.map((ds) => {
                const isSelected = selectedId === ds.id;
                const kindLabel = getDataSourceKindLabel(ds);
                return (
                  <button
                    key={ds.id}
                    onClick={() => onSelect(ds.id)}
                    className={`w-full text-left px-2 py-1.5 rounded border text-xs transition ${
                      isSelected
                        ? 'bg-blue-600/15 dark:bg-blue-600/25 border-blue-500/50 text-blue-900 dark:text-blue-100'
                        : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-medium truncate text-[11px]">
                        {ds.name || ds.displayLabel || `#${ds.id}`}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {ds.hasPropertyBindings && (
                          <span className="px-1 py-0.2 text-[9px] rounded bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300">
                            {t.propertyBindings}
                          </span>
                        )}
                        <span className="px-1.5 py-0.2 text-[9px] font-semibold rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300">
                          {kindLabel}
                        </span>
                      </div>
                    </div>
                    {(ds.odaURL || ds.odaDriverClass) && (
                      <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 truncate mt-0.5">
                        {ds.odaURL || ds.odaDriverClass}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Data Sets */}
        <section className="space-y-1">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <Database className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>{t.dataSets}</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                {report.dataSets.length}
              </span>
            </div>
            <button
              onClick={() => setCreateDataSetOpen(true)}
              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400"
              title={t.newDataSet}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {filteredDataSets.length === 0 ? (
            <div className="px-2 py-1.5 text-[11px] text-slate-400 dark:text-slate-500 italic">
              {t.noDataSets}
            </div>
          ) : (
            <div className="space-y-1.5">
              {filteredDataSets.map((ds) => {
                const isSelected = selectedId === ds.id;
                const expanded = isDataSetExpanded(ds.id);
                const cols = (ds.columns || []).filter((col) => {
                  if (!q) return true;
                  const dsMatch = `${ds.name || ''} ${ds.dataSource || ''}`.toLowerCase().includes(q);
                  if (dsMatch) return true;
                  return `${col.name} ${col.displayName || ''} ${col.dataType}`.toLowerCase().includes(q);
                });

                return (
                  <div
                    key={ds.id}
                    className={`rounded-lg border overflow-hidden transition ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-500/60'
                        : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {/* Dataset Card Header */}
                    <div
                      onClick={() => onSelect(ds.id)}
                      className="px-2 py-1.5 cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/50 space-y-1"
                    >
                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleDataSet(ds.id);
                          }}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
                        >
                          {expanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate flex-1">
                          {ds.name || ds.displayLabel || `#${ds.id}`}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onPreviewDataSet(ds);
                          }}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded bg-teal-600/15 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300 hover:bg-teal-600/25 dark:hover:bg-teal-500/30 shrink-0"
                          title={t.previewData}
                        >
                          <Play className="w-2.5 h-2.5" />
                          {t.previewData}
                        </button>
                      </div>

                      <div className="flex items-center flex-wrap gap-1 pl-4">
                        {ds.dataSource && (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[130px]">
                            {ds.dataSource}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                          {(ds.columns || []).length} {t.cols}
                        </span>
                        {ds.hasBeforeOpenScript && (
                          <span className="inline-flex items-center gap-0.5 px-1 py-0.2 text-[9px] font-mono font-medium rounded bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300">
                            <Code2 className="w-2.5 h-2.5" />
                            {t.beforeOpen}
                          </span>
                        )}
                        {ds.hasDdlStatements && (
                          <span
                            title={t.ddlBadgeTitle}
                            className="inline-flex items-center gap-0.5 px-1 py-0.2 text-[9px] font-semibold rounded bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700"
                          >
                            <AlertTriangle className="w-2.5 h-2.5" />
                            {t.ddlBadge}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Expandable Columns List (Draggable) */}
                    {expanded && (
                      <div className="border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-1.5 py-1 space-y-0.5">
                        {cols.length === 0 ? (
                          <div className="px-2 py-1 text-[10px] text-slate-400 italic">
                            {t.noColumns}
                          </div>
                        ) : (
                          cols.map((col) => {
                            const dragPayload: DraggedColumnData = {
                              dataSetName: ds.name || '',
                              columnName: col.name,
                              displayName: col.displayName || col.name,
                              dataType: col.dataType,
                            };
                            return (
                              <div
                                key={col.name}
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  e.dataTransfer.effectAllowed = 'copy';
                                  e.dataTransfer.setData(
                                    'application/x-birt-column',
                                    JSON.stringify(dragPayload),
                                  );
                                  e.dataTransfer.setData('text/plain', col.name);
                                }}
                                title={`${col.name} (${col.dataType}) - ${t.dragColumnHint}`}
                                className="group flex items-center gap-1 px-1.5 py-1 rounded text-[11px] cursor-grab active:cursor-grabbing hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-300 transition"
                              >
                                <GripVertical className="w-3 h-3 text-slate-300 dark:text-slate-600 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 shrink-0" />
                                <span className="font-mono text-[10.5px] truncate flex-1">
                                  {col.name}
                                </span>
                                {col.isComputed && (
                                  <span
                                    title={col.expression || 'Computed column'}
                                    className="px-1 py-0.2 text-[9px] font-mono font-semibold rounded bg-violet-100 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 shrink-0"
                                  >
                                    {t.computed}
                                  </span>
                                )}
                                <span
                                  className={`px-1 py-0.2 text-[9px] font-mono rounded shrink-0 ${getTypePillClass(
                                    col.dataType,
                                  )}`}
                                >
                                  {col.dataType}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Parameters */}
        <section className="space-y-1">
          <div className="flex items-center gap-1.5 px-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <Sliders className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            <span>{t.parameters}</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              {report.parameters.length}
            </span>
          </div>

          {filteredParams.length === 0 ? (
            <div className="px-2 py-1 text-[11px] text-slate-400 dark:text-slate-500 italic">
              {t.noParameters}
            </div>
          ) : (
            <div className="space-y-1">
              {filteredParams.map((param) => {
                const isSelected = selectedId === param.id;
                return (
                  <button
                    key={param.id}
                    onClick={() => onSelect(param.id)}
                    className={`w-full text-left flex items-center justify-between gap-1.5 px-2 py-1.5 rounded border text-[11px] transition ${
                      isSelected
                        ? 'bg-blue-600/15 dark:bg-blue-600/25 border-blue-500/50 text-blue-900 dark:text-blue-100'
                        : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {param.isRequired && (
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" title="Required" />
                      )}
                      <span className="font-mono truncate">
                        {param.name || param.displayLabel || `#${param.id}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {param.defaultValue && (
                        <span className="text-[10px] text-slate-400 truncate max-w-[70px]">
                          ={param.defaultValue}
                        </span>
                      )}
                      {param.dataType && (
                        <span
                          className={`px-1 py-0.2 text-[9px] font-mono rounded ${getTypePillClass(
                            param.dataType,
                          )}`}
                        >
                          {param.dataType}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.newDataSource}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          {/* Kind Switch */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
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
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <label className="block font-medium text-slate-700 dark:text-slate-300">
              {t.dsNameLabel} *
            </label>
            <input
              autoFocus
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.dsNamePlaceholder}
              className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          {kind === 'jdbc' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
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
                    className="px-2 py-0.5 text-[10px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 text-slate-700 dark:text-slate-300"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-slate-700 dark:text-slate-300">
                  {t.dsDriverClass}
                </label>
                <input
                  type="text"
                  value={odaDriverClass}
                  onChange={(e) => setOdaDriverClass(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-slate-700 dark:text-slate-300">
                  {t.dsJdbcUrl}
                </label>
                <input
                  type="text"
                  value={odaURL}
                  onChange={(e) => setOdaURL(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block font-medium text-slate-700 dark:text-slate-300">
                    {t.dsUser}
                  </label>
                  <input
                    type="text"
                    value={odaUser}
                    onChange={(e) => setOdaUser(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-medium text-slate-700 dark:text-slate-300">
                    {t.dsPassword}
                  </label>
                  <input
                    type="password"
                    value={odaPassword}
                    onChange={(e) => setOdaPassword(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>
          )}

          {kind === 'flatfile' && (
            <div className="space-y-1">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                {t.dsHomeFolder}
              </label>
              <input
                type="text"
                value={homeFolder}
                onChange={(e) => setHomeFolder(e.target.value)}
                placeholder={t.dsHomeFolderPlaceholder}
                className="w-full px-2.5 py-1.5 font-mono rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          {kind === 'xml' && (
            <div className="space-y-1">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                {t.dsXmlFile}
              </label>
              <input
                type="text"
                value={xmlFile}
                onChange={(e) => setXmlFile(e.target.value)}
                placeholder={t.dsXmlFilePlaceholder}
                className="w-full px-2.5 py-1.5 font-mono rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          {kind === 'script' && (
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2">
              <FileCode2 className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
              <span>{t.dsScriptNote}</span>
            </div>
          )}

          {error && (
            <div className="p-2 rounded bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={!name.trim() || busy}
              className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium"
            >
              {busy ? t.creating : t.create}
            </button>
          </div>
        </div>
      </form>
    </div>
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.newDataSet}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setKind('oda')}
              className={`py-1.5 rounded-md text-xs transition ${
                kind === 'oda'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.dsetKindOda}
            </button>
            <button
              type="button"
              onClick={() => setKind('script')}
              className={`py-1.5 rounded-md text-xs transition ${
                kind === 'script'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.dsetKindScript}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                {t.dsNameLabel} *
              </label>
              <input
                autoFocus
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.dsetNamePlaceholder}
                className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                {t.dsetDataSource} *
              </label>
              {dataSources.length > 0 ? (
                <select
                  value={dataSource}
                  onChange={(e) => setDataSource(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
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
                  className="w-full px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              )}
            </div>
          </div>

          {kind === 'oda' && (
            <div className="space-y-1">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                {t.dsetQuerySql}
              </label>
              <textarea
                rows={4}
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={t.dsetQueryPlaceholder}
                className="w-full px-2.5 py-1.5 font-mono rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          {/* Columns builder (primary for Scripted, optional hint for ODA) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-medium text-slate-700 dark:text-slate-300">
                {t.dsetInitialColumns}
              </label>
              <button
                type="button"
                onClick={() => setColumns((prev) => [...prev, { name: '', dataType: 'string' }])}
                className="px-2 py-0.5 text-[11px] rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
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
                    className="flex-1 px-2 py-1 font-mono rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                  <select
                    value={col.dataType}
                    onChange={(e) =>
                      setColumns((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, dataType: e.target.value } : c)),
                      )
                    }
                    className="w-28 px-2 py-1 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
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
                    className="p-1 text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-2 rounded bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={!name.trim() || !dataSource.trim() || busy}
              className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium"
            >
              {busy ? t.creating : t.create}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

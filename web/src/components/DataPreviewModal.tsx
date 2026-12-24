import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Info,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { Messages } from '../i18n';
import type { DataPreviewResult, ElementNode } from '../types';

interface Props {
  dataSet: ElementNode;
  t: Messages;
  onClose: () => void;
}

type PreviewMode = 'auto' | 'live' | 'mock';

const NUMERIC_TYPES = new Set(['integer', 'decimal', 'float', 'double', 'number']);

function getCellValue(
  row: Record<string, unknown> | unknown[],
  colName: string,
  colIndex: number,
): unknown {
  if (Array.isArray(row)) {
    return row[colIndex];
  }
  return row[colName];
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export function DataPreviewModal({ dataSet, t, onClose }: Props) {
  const [mode, setMode] = useState<PreviewMode>('auto');
  const [maxRows, setMaxRows] = useState<number>(25);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DataPreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runPreview = useCallback(
    async (reqMode: PreviewMode, reqMaxRows: number, allowDdl = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.previewDataSet(dataSet.id, {
          mode: reqMode,
          maxRows: reqMaxRows,
          allowDdl,
        });
        setResult(res);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Preview failed';
        setError(msg);
        setResult(null);
      } finally {
        setLoading(false);
      }
    },
    [dataSet.id],
  );

  useEffect(() => {
    runPreview(mode, maxRows, false);
  }, [mode, maxRows, runPreview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const columns = result?.columns ?? [];
  const allRows = result?.rows ?? [];

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allRows;
    return allRows.filter((row) =>
      columns.some((col, idx) =>
        formatCellValue(getCellValue(row, col.name, idx)).toLowerCase().includes(q),
      ),
    );
  }, [allRows, columns, search]);

  const isDdlBlocked = Boolean(result?.ddlBlocked);

  const extraWarnings = useMemo(() => {
    if (!result || !result.ok) return [];
    const list: string[] = [];
    if (Array.isArray(result.warnings)) {
      for (const w of result.warnings) {
        if (typeof w === 'string' && w.trim()) list.push(w.trim());
      }
    }
    if (typeof result.warning === 'string' && result.warning.trim()) {
      list.push(result.warning.trim());
    }
    const fallback = (result.fallbackReason || '').trim();
    return Array.from(new Set(list)).filter((w) => w !== fallback);
  }, [result]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-5xl max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 shrink-0 gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Database className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {t.previewTitle}: {dataSet.name || dataSet.displayLabel || `#${dataSet.id}`}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 shrink-0">
              #{dataSet.id}
            </span>
            {dataSet.dataSource && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                ({dataSet.dataSource})
              </span>
            )}
            {dataSet.hasDdlStatements && (
              <span
                title={t.ddlBadgeTitle}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shrink-0"
              >
                <AlertTriangle className="w-3 h-3" />
                {t.ddlBadge}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Mode Segmented Switch */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: 'auto', label: t.previewModeAuto },
                  { id: 'live', label: t.previewModeLive },
                  { id: 'mock', label: t.previewModeMock },
                ] as { id: PreviewMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  className={`px-2.5 py-1 text-xs rounded-md transition ${
                    mode === m.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Max Rows Selector */}
            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              <span>{t.previewMaxRows}:</span>
              <select
                value={maxRows}
                onChange={(e) => setMaxRows(Number(e.target.value))}
                className="px-2 py-1 text-xs rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.previewSearchPlaceholder}
                className="pl-8 pr-2.5 py-1 text-xs w-48 rounded bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>

            <button
              onClick={() => runPreview(mode, maxRows, false)}
              disabled={loading}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-medium"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {t.previewRefresh}
            </button>
          </div>
        </div>

        {/* Status / Metadata Strip */}
        {result && result.ok && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                  result.mode === 'live'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                    : 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300 border border-sky-300 dark:border-sky-800'
                }`}
              >
                {result.mode === 'live' ? t.previewModeLive : t.previewModeMock}
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                {search.trim()
                  ? t.previewShowingRows
                      .replace('{shown}', String(filteredRows.length))
                      .replace('{total}', String(allRows.length))
                  : `${allRows.length} ${t.previewRowsCount}`}
              </span>
              {typeof result.elapsedMs === 'number' && (
                <span className="text-slate-400 dark:text-slate-500 font-mono">
                  {result.elapsedMs} ms
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {columns.length} {t.cols}
            </span>
          </div>
        )}

        {/* Auto Fallback Notice */}
        {result && result.ok && result.fallbackReason && (
          <div className="flex items-center gap-2 px-4 py-2 text-xs bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200 border-b border-sky-200 dark:border-sky-900 shrink-0">
            <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>
              <strong>{t.previewFallbackPrefix}</strong> {result.fallbackReason}
            </span>
          </div>
        )}

        {/* Warning Notices (non-blocking) */}
        {extraWarnings.length > 0 && (
          <div className="px-4 py-2 text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-b border-amber-200 dark:border-amber-900 space-y-1 shrink-0">
            {extraWarnings.map((w, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* DDL Safety Guard Banner */}
        {isDdlBlocked && (
          <div className="m-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-semibold">{t.previewDdlTitle}</div>
                <p className="text-xs text-amber-900/90 dark:text-amber-200/90">{t.previewDdlDesc}</p>
                {result?.error && (
                  <div className="text-[11px] font-mono bg-amber-100/80 dark:bg-amber-900/50 px-2 py-1 rounded border border-amber-200 dark:border-amber-800 break-words">
                    {result.error}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-8">
              <button
                onClick={() => setMode('mock')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-sky-600 hover:bg-sky-500 text-white"
              >
                {t.previewSwitchMock}
              </button>
              <button
                onClick={() => runPreview('live', maxRows, true)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-600 hover:bg-amber-500 text-white"
              >
                {t.previewRunAnyway}
              </button>
            </div>
          </div>
        )}

        {/* Generic Error Banner */}
        {error && !isDdlBlocked && (
          <div className="m-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 text-xs flex items-center justify-between gap-3">
            <span className="break-words">{error}</span>
            <button
              onClick={() => runPreview(mode, maxRows, false)}
              className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white shrink-0"
            >
              {t.previewRetry}
            </button>
          </div>
        )}

        {/* Data Table Body */}
        <div className="flex-1 min-h-[260px] overflow-auto bg-white dark:bg-slate-950">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-64 gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600 dark:text-blue-400" />
              <span>{t.previewLoading}</span>
            </div>
          ) : isDdlBlocked || error ? null : columns.length === 0 || allRows.length === 0 ? (
            <div className="flex items-center justify-center h-64 text-xs text-slate-500 dark:text-slate-400">
              {t.previewNoRows}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="flex items-center justify-center h-64 text-xs text-slate-500 dark:text-slate-400">
              {t.previewNoMatchingRows}
            </div>
          ) : (
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-2.5 py-2 text-left text-[10px] font-mono text-slate-400 border-r border-slate-200 dark:border-slate-800 w-10">
                    #
                  </th>
                  {columns.map((col) => (
                    <th
                      key={col.name}
                      className="px-3 py-2 text-left font-semibold text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>{col.displayName || col.name}</span>
                        <span className="px-1.5 py-0.2 text-[9px] font-mono font-normal rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {col.dataType}
                        </span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {filteredRows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="hover:bg-blue-50/50 dark:hover:bg-slate-900/70 transition-colors"
                  >
                    <td className="px-2.5 py-1.5 font-mono text-[10px] text-slate-400 border-r border-slate-200/70 dark:border-slate-800/70">
                      {rIdx + 1}
                    </td>
                    {columns.map((col, cIdx) => {
                      const val = getCellValue(row, col.name, cIdx);
                      const isNull = val === null || val === undefined;
                      const isNumeric = NUMERIC_TYPES.has((col.dataType || '').toLowerCase());
                      return (
                        <td
                          key={col.name}
                          className={`px-3 py-1.5 border-r border-slate-200/60 dark:border-slate-800/60 whitespace-nowrap max-w-[320px] truncate ${
                            isNumeric ? 'text-right font-mono' : 'text-left'
                          } ${
                            isNull
                              ? 'italic text-slate-400 dark:text-slate-600'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                          title={isNull ? 'null' : formatCellValue(val)}
                        >
                          {isNull ? 'null' : formatCellValue(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

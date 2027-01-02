import { ProblemText } from './ProblemText';
import { readOnlyMessage } from './Connections';
import { getSetting, useSetting } from '../lib/settings';
import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import {
  AlertTriangle,
  Database,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { api } from '../api';
import { currentReportIdentity } from '../lib/page-key';
import { askTrust } from '../lib/trust';
import { fill, queryReason } from '../lib/data-text';
import { InlineAlert } from './ui/inline-alert';
import { cleanNumber } from '../lib/numbers';
import { valueTypeName } from '../lib/parameter-text';
import type { Messages } from '../i18n';
import type { DataPreviewResult, ElementNode, ParamValue } from '../types';
import { Modal } from './Modal';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { SegmentedControl } from './ui/segmented-control';
import { Select } from './ui/select';

interface Props {
  dataSet: ElementNode;
  /** Its real rows are in a database: nothing connects to it until asked */
  database: boolean;
  /** The values typed for the preview of the report */
  params: Record<string, ParamValue>;
  t: Messages;
  onClose: () => void;
}

type PreviewMode = 'auto' | 'live' | 'mock';

const NO_ROWS: NonNullable<DataPreviewResult['rows']> = [];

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
  // 85328.56999999998 is a rounding of the computer, not a value of the database
  if (typeof val === 'number' && !Number.isInteger(val)) return String(Number(val.toPrecision(15)));
  return String(val);
}

export function DataPreviewModal({ dataSet, database, params, t, onClose }: Props) {
  const [mode, setMode] = useState<PreviewMode>(() => {
    const chosen = getSetting('dataPreviewMode');
    return database && chosen === 'auto' ? 'live' : chosen;
  });
  const [keptRows, keepRows] = useSetting('dataPreviewRows');
  const maxRows = Number(keptRows);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DataPreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);

  const typed = useRef(params);
  const runPreview = useCallback(
    async (reqMode: PreviewMode, reqMaxRows: number, allowDdl = false) => {
      const trustOrigin = currentReportIdentity();
      setLoading(true);
      setError(null);
      try {
        const res = await api.previewDataSet(dataSet.id, {
          mode: reqMode,
          maxRows: reqMaxRows,
          allowDdl,
          params: typed.current,
        });
        setResult(res);
      } catch (e: unknown) {
        const readOnly = (e as { code?: string }).code === 'READ_ONLY_CONNECTION';
        const msg = readOnly ? await readOnlyMessage() : e instanceof Error ? e.message : 'Preview failed';
        setRefused(readOnly);
        setError(msg);
        setResult(null);
        askTrust(e, () => void runPreview(reqMode, reqMaxRows, allowDdl), trustOrigin);
      } finally {
        setLoading(false);
      }
    },
    [dataSet.id],
  );

  useEffect(() => {
    runPreview(mode, maxRows, false);
  }, [mode, maxRows, runPreview]);

  const columns = result?.columns ?? [];
  // Made-up rows look real: after a failed query they are shown only on demand
  const failed = result?.ok && result.mode === 'mock' ? result.fallbackReason : null;
  const allRows = failed ? NO_ROWS : result?.rows ?? NO_ROWS;
  const [keeping, setKeeping] = useState(false);
  const queryColumns = result?.mode === 'live' ? columns.filter((c) => !(c as { isComputed?: boolean }).isComputed) : [];
  const listed = (dataSet.columns ?? []).filter((c) => !c.isComputed).map((c) => c.name);
  const differs = queryColumns.length > 0 && queryColumns.map((c) => c.name).join('\n') !== listed.join('\n');
  async function keepColumns() {
    setKeeping(true);
    try {
      await api.keepColumns(dataSet.id, queryColumns);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setKeeping(false);
    }
  }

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
    <Modal label={t.previewTitle} onClose={onClose}>
      <div className="flex max-h-[calc(86*var(--vh))] w-full max-w-5xl flex-col overflow-hidden rounded-dialog border border-border bg-raised text-foreground shadow-float">
        {/* Header */}
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border pl-5 pr-3">
          <Database aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <h2 className="truncate text-ui font-semibold">
            {t.previewTitle}: {dataSet.name || dataSet.displayLabel || `#${dataSet.id}`}
          </h2>
          <Badge className="font-mono">#{dataSet.id}</Badge>
          {dataSet.dataSource && <span className="truncate text-detail text-muted-foreground">({dataSet.dataSource})</span>}
          {dataSet.hasDdlStatements && (
            <Badge tone="warning" title={t.ddlBadgeTitle}>
              <AlertTriangle aria-hidden className="size-3" />
              {t.ddlBadge}
            </Badge>
          )}
          <span className="flex-1" />
          <IconButton label={t.cancel} onClick={onClose}>
            <X aria-hidden />
          </IconButton>
        </div>

        {/* Controls Bar */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-1">
          <SegmentedControl<PreviewMode>
            label={t.previewTitle}
            value={mode}
            onValueChange={setMode}
            options={[
              { value: 'auto', label: t.previewModeAuto },
              { value: 'live', label: t.previewModeLive },
              { value: 'mock', label: t.previewModeMock },
            ]}
          />
          <label className="flex items-center gap-1.5 text-dense text-muted-foreground">
            <span>{t.previewMaxRows}:</span>
            <Select value={maxRows} onChange={(e) => keepRows(e.target.value as typeof keptRows)} className="w-20">
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
          <span className="flex-1" />
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.previewSearchPlaceholder}
              aria-label={t.previewSearchPlaceholder}
              className="w-56 pl-8"
            />
          </div>
          <Button variant="primary" size="sm" onClick={() => runPreview(mode, maxRows, false)} disabled={loading}>
            <RefreshCw aria-hidden className={loading ? 'animate-spin' : ''} />
            {t.previewRefresh}
          </Button>
        </div>

        {/* Status / Metadata Strip */}
        {result && result.ok && !failed && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-5 py-1.5 text-dense">
            <Badge tone={result.mode === 'live' ? 'success' : 'accent'}>
              {result.mode === 'live' ? t.previewModeLive : t.previewModeMockOffline}
            </Badge>
            <span>
              {search.trim()
                ? t.previewShowingRows.replace('{shown}', String(filteredRows.length)).replace('{total}', String(allRows.length))
                : `${allRows.length} ${t.previewRowsCount}`}
            </span>
            {typeof result.elapsedMs === 'number' && <span className="font-mono text-detail text-muted-foreground">{result.elapsedMs} ms</span>}
            <span className="ml-auto text-detail text-muted-foreground">
              {columns.length} {t.cols}
            </span>
          </div>
        )}

        {/* Auto Fallback Notice */}
        {failed && (
          <InlineAlert
            className="m-4"
            title={<>{fill(t.data.previewFailed, { reason: '' })}<ProblemText key={failed} message={queryReason(failed)} t={t} /></>}
            actions={<Button variant="outline" size="sm" onClick={() => setMode('mock')}>{t.data.showSample}</Button>}
          />
        )}
        {result?.ok && result.mode === 'mock' && !failed && columns.length > 0 && (
          <p className="shrink-0 border-b border-border px-5 py-1.5 text-dense text-warning">{database ? t.safety.previewAsk : t.data.sampleRows}</p>
        )}
        {differs && (
          <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-1.5 text-dense">
            <span className="min-w-0 flex-1">{t.data.keepColumnsHint}</span>
            <Button variant="outline" size="sm" disabled={keeping} onClick={keepColumns}>{t.data.keepColumns}</Button>
          </div>
        )}
        {/* Warning Notices (non-blocking) */}
        {!failed && extraWarnings.length > 0 && (
          <div className="shrink-0 space-y-1 border-b border-border bg-warning/10 px-5 py-2 text-dense">
            {extraWarnings.map((w, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* DDL Safety Guard Banner */}
        {isDdlBlocked && (
          <div className="m-4 space-y-3 rounded-card border border-warning/40 bg-warning/10 p-4">
            <div className="flex items-start gap-3">
              <ShieldAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
              <div className="min-w-0 space-y-1">
                <div className="text-ui font-semibold">{t.previewDdlTitle}</div>
                <p className="text-dense">{t.previewDdlDesc}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-8">
              <Button variant="primary" size="sm" onClick={() => setMode('mock')}>
                {t.previewSwitchMock}
              </Button>
              <Button variant="outline" size="sm" onClick={() => runPreview('live', maxRows, true)}>
                {t.previewRunAnyway}
              </Button>
            </div>
          </div>
        )}

        {/* Generic Error Banner */}
        {error && !isDdlBlocked && (
          <div role="alert" className="m-4 flex items-center justify-between gap-3 rounded-card border border-destructive/40 bg-destructive/10 p-3 text-dense text-destructive">
            <span className="break-words">{refused ? error : <ProblemText key={error} message={error} t={t} />}</span>
            {!refused && (
              <Button variant="outline" size="sm" onClick={() => runPreview(mode, maxRows, false)}>
                {t.previewRetry}
              </Button>
            )}
          </div>
        )}

        {/* Data Table Body */}
        <div className="min-h-[260px] flex-1 overflow-auto bg-background">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-64 gap-2 text-dense text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin text-link" />
              <span>{t.previewLoading}</span>
            </div>
          ) : isDdlBlocked || error || failed ? null : columns.length === 0 || allRows.length === 0 ? (
            <div className="flex h-64 items-center justify-center px-8 text-center text-dense text-muted-foreground">
              {result?.mode === 'mock' && columns.length === 0 ? (dataSet.hasDdlStatements ? t.safety.noColumnsWrites : database ? t.safety.noColumnsDatabase : t.safety.noColumns) : t.previewNoRows}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="flex items-center justify-center h-64 text-dense text-muted-foreground">
              {t.previewNoMatchingRows}
            </div>
          ) : (
            <table className="w-full border-collapse text-dense">
              <thead className="sticky top-0 z-10 border-b border-border bg-fill">
                <tr>
                  <th className="w-10 border-r border-border px-2.5 py-2 text-left font-mono text-detail font-medium text-muted-foreground">
                    #
                  </th>
                  {columns.map((col) => (
                    <th
                      key={col.name}
                      className="whitespace-nowrap border-r border-border px-3 py-2 text-left font-semibold"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>{col.displayName || col.name}</span>
                        <span className="rounded bg-background px-1.5 font-mono text-detail font-normal text-muted-foreground">
                          {valueTypeName(col.dataType)}
                        </span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredRows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="hover:bg-fill"
                  >
                    <td className="border-r border-border px-2.5 py-1.5 font-mono text-detail text-muted-foreground">
                      {rIdx + 1}
                    </td>
                    {columns.map((col, cIdx) => {
                      const val = getCellValue(row, col.name, cIdx);
                      const isNull = val === null || val === undefined;
                      const isNumeric = NUMERIC_TYPES.has((col.dataType || '').toLowerCase());
                      return (
                        <td
                          key={col.name}
                          className={`px-3 py-1.5 border-r border-border whitespace-nowrap max-w-[320px] truncate ${
                            isNumeric ? 'text-right font-mono' : 'text-left'
                          } ${
                            isNull
                              ? 'italic text-muted-foreground'
                              : ''
                          }`}
                          title={isNull ? 'null' : formatCellValue(val)}
                        >
                          {isNull ? 'null' : isNumeric ? cleanNumber(val) : formatCellValue(val)}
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
    </Modal>
  );
}

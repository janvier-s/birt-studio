import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, Copy, Download, Eye, EyeOff, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../../api';
import type { Lang, Messages } from '../../i18n';
import { APP_COMMIT, APP_DIRTY, APP_VERSION } from '../../lib/about';
import { cn, FOCUS_RING } from '../../lib/cn';
import { fill } from '../../lib/data-text';
import { useLog } from '../../lib/log';
import {
  FEATURE_GROUPS,
  buildFeedbackBundle,
  coarsePlatform,
  feedbackBundleText,
  flushTrackedFeatures,
  type FeatureUsageSummary,
} from '../../lib/usage';
import { usageText } from '../../lib/usage-text';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty';
import { SegmentedControl } from '../ui/segmented-control';
import { Spinner } from '../ui/spinner';
import { GROUP_CARD, SettingGroup, SettingHeading, SettingRow, Switch } from './SettingRow';

type Period = '7' | '30' | '90';

export function UsageSection({ lang, birtVersion, t }: { lang: Lang; birtVersion?: string; t: Messages }) {
  const u = usageText(lang);
  const log = useLog();
  const [period, setPeriod] = useState<Period>('30');
  const [data, setData] = useState<FeatureUsageSummary | null>(null);
  const [failed, setFailed] = useState('');
  const [note, setNote] = useState('');
  const [includeLog, setIncludeLog] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed('');
    flushTrackedFeatures()
      .then(() => api.featureUsage(Number(period)))
      .then((res) => { if (alive) setData(res); }, (err: Error) => { if (alive) setFailed(err.message); });
    return () => { alive = false; };
  }, [period]);

  const bundleText = useMemo(() => {
    if (!data) return '';
    const bundle = buildFeedbackBundle({
      usage: data,
      app: {
        version: APP_VERSION || t.settings.unknown,
        commit: APP_COMMIT || t.settings.unknown,
        dirty: APP_DIRTY,
        birtVersion: birtVersion || t.settings.unknown,
        lang,
        platform: coarsePlatform(),
      },
      log,
      includeLog: includeLog && log.length > 0,
      note,
    });
    return feedbackBundleText(bundle);
  }, [data, birtVersion, lang, log, includeLog, note, t.settings.unknown]);

  const formatNum = (n: number) => n.toLocaleString(lang);

  function downloadBundle() {
    if (!bundleText) return;
    const day = (data?.until || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]/g, '');
    const url = URL.createObjectURL(new Blob([bundleText], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `birt-studio-feedback-${day}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function copyBundle() {
    if (!bundleText) return;
    navigator.clipboard.writeText(bundleText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }, () => {});
  }

  function handleClear() {
    if (!clearing) return setClearing(true);
    setClearing(false);
    api.clearFeatureUsage(Number(period)).then(setData, (err: Error) => setFailed(err.message));
  }

  const usedEntries = data ? Object.entries(data.features) : [];
  const totalActions = usedEntries.reduce((sum, [, n]) => sum + n, 0);
  const maxCount = usedEntries.reduce((m, [, n]) => Math.max(m, n), 1);
  const totalKnown = data?.knownFeatures.length ?? 0;
  const timings = data ? Object.entries(data.timings) : [];
  const errors = data ? Object.entries(data.errors).sort((a, b) => b[1] - a[1]) : [];

  return (
    <>
      <div data-setting={u.privacyTitle} className="flex shrink-0 items-start gap-3 rounded-card border border-border bg-fill/40 px-4 py-3 text-dense">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-foreground">{u.privacyTitle}</p>
          <p className="mt-0.5 text-detail text-muted-foreground">{u.privacyHint}</p>
        </div>
      </div>

      {failed && <p role="alert" className="shrink-0 text-dense text-destructive">{failed}</p>}

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          label={u.period}
          value={period}
          onValueChange={(v) => setPeriod(v as Period)}
          options={[
            { value: '7', label: u.days7 },
            { value: '30', label: u.days30 },
            { value: '90', label: u.days90 },
          ]}
        />
        {data && (
          <div className="flex flex-wrap gap-4 text-dense">
            <div>
              <span className="text-detail text-muted-foreground">{u.summaryDays}</span>
              <p className="font-semibold tabular-nums">{formatNum(data.activeDays)}</p>
            </div>
            <div>
              <span className="text-detail text-muted-foreground">{u.summaryUsed}</span>
              <p className="font-semibold tabular-nums">{formatNum(usedEntries.length)} / {formatNum(totalKnown)}</p>
            </div>
            <div>
              <span className="text-detail text-muted-foreground">{u.summaryActions}</span>
              <p className="font-semibold tabular-nums">{formatNum(totalActions)}</p>
            </div>
          </div>
        )}
      </div>

      <SettingGroup title={u.exportHeading}>
        <SettingRow title={u.exportHeading} hint={u.exportHint}>
          <label className="mt-1 block text-detail font-medium text-foreground" htmlFor="usage-feedback-note">{u.noteLabel}</label>
          <textarea
            id="usage-feedback-note"
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={u.notePlaceholder}
            className={cn('mt-1 block w-full resize-y rounded-control border border-border bg-field px-2.5 py-1.5 text-dense text-foreground placeholder:text-muted-foreground', FOCUS_RING)}
          />
        </SettingRow>
        <SettingRow
          title={fill(u.includeLog, { n: formatNum(log.length) })}
          hint={u.includeLogHint}
          control={
            <Switch
              label={fill(u.includeLog, { n: formatNum(log.length) })}
              checked={includeLog && log.length > 0}
              disabled={log.length === 0}
              onChange={setIncludeLog}
            />
          }
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Button variant="ghost" size="sm" disabled={!data} onClick={() => setPreviewOpen((v) => !v)}>
            {previewOpen ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            {previewOpen ? u.hidePreview : u.previewButton}
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={!data} onClick={copyBundle}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? u.copied : u.copyButton}
            </Button>
            <Button variant="primary" size="sm" disabled={!data} onClick={downloadBundle}>
              <Download aria-hidden />
              {u.downloadButton}
            </Button>
          </div>
        </div>
        {previewOpen && data && (
          <div className="border-t border-border px-4 py-3">
            <textarea
              readOnly
              aria-label={u.exportHeading}
              value={bundleText}
              rows={12}
              className="w-full resize-y rounded-control border border-border bg-field p-2.5 font-mono text-detail text-muted-foreground"
            />
          </div>
        )}
      </SettingGroup>

      {!data ? (
        <div className="flex justify-center py-6"><Spinner /></div>
      ) : usedEntries.length === 0 && timings.length === 0 && errors.length === 0 ? (
        <EmptyState compact title={u.empty} />
      ) : (
        <>
          {FEATURE_GROUPS.map((group) => {
            const rows = group.features
              .map((id) => ({ id, count: data.features[id] || 0 }))
              .filter((r) => r.count > 0)
              .sort((a, b) => b.count - a.count);
            if (!rows.length) return null;
            return (
              <section key={group.id} className="flex shrink-0 flex-col gap-2">
                <SettingHeading>{u.groups[group.id]}</SettingHeading>
                <div className={GROUP_CARD}>
                  {rows.map((row) => (
                    <div key={row.id} className="flex items-center justify-between gap-4 border-b border-border-soft px-4 py-2 text-dense last:border-b-0">
                      <span className="min-w-0 flex-1 truncate">{u.features[row.id] ?? row.id}</span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span aria-hidden className="h-1.5 w-24 overflow-hidden rounded-full bg-fill">
                          <span className="block h-full min-w-1.5 rounded-full bg-link" style={{ width: `${(100 * row.count) / maxCount}%` }} />
                        </span>
                        <span className="w-12 text-right font-medium tabular-nums">{formatNum(row.count)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

          {timings.length > 0 && (
            <section className="flex shrink-0 flex-col gap-2">
              <SettingHeading>{u.timingsTitle}</SettingHeading>
              <div className={GROUP_CARD}>
                <table className="w-full text-left text-dense">
                  <thead className="text-detail text-muted-foreground">
                    <tr className="[&>th]:border-b [&>th]:border-border [&>th]:px-4 [&>th]:py-2 [&>th]:font-medium">
                      <th>{u.groups.preview}</th>
                      <th className="text-right">{u.timingsCount}</th>
                      <th className="text-right">{u.timingsAvg}</th>
                      <th className="text-right">{u.timingsMax}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {timings.map(([id, timing]) => (
                      <tr key={id} className="[&>td]:border-b [&>td]:border-border-soft [&>td]:px-4 [&>td]:py-2 last:[&>td]:border-b-0">
                        <td>{u.features[id] ?? id}</td>
                        <td className="text-right tabular-nums">{formatNum(timing.count)}</td>
                        <td className="text-right tabular-nums">{formatNum(timing.avgMs)} ms</td>
                        <td className="text-right tabular-nums">{formatNum(timing.maxMs)} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {errors.length > 0 && (
            <section className="flex shrink-0 flex-col gap-2">
              <SettingHeading>{u.errorsTitle}</SettingHeading>
              <div className={GROUP_CARD}>
                {errors.map(([code, count]) => (
                  <div key={code} className="flex items-center justify-between gap-4 border-b border-border-soft px-4 py-2 text-dense last:border-b-0">
                    <span className="font-mono text-detail text-foreground">{code}</span>
                    <span className="font-medium tabular-nums">{formatNum(count)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {data && data.unusedFeatures.length > 0 && (
        <details className={cn('group shrink-0', GROUP_CARD)}>
          <summary className={cn('flex cursor-pointer list-none items-center justify-between gap-4 rounded-card px-4 py-3 text-dense font-medium', FOCUS_RING, 'focus-visible:-outline-offset-2')}>
            {fill(u.unusedToggle, { n: formatNum(data.unusedFeatures.length) })}
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
          </summary>
          <ul className="grid grid-cols-1 gap-x-4 gap-y-1 border-t border-border px-4 py-3 text-detail text-muted-foreground @lg:grid-cols-2">
            {data.unusedFeatures.map((id) => (
              <li key={id} className="truncate">{u.features[id] ?? id}</li>
            ))}
          </ul>
        </details>
      )}

      <SettingGroup>
        <SettingRow
          title={u.clearTitle}
          hint={u.clearHint}
          control={
            <Button
              variant={clearing ? 'destructive' : 'outline'}
              size="sm"
              disabled={!data || (usedEntries.length === 0 && timings.length === 0 && errors.length === 0)}
              onBlur={() => setClearing(false)}
              onClick={handleClear}
            >
              <Trash2 aria-hidden />
              {clearing ? u.clearConfirm : u.clearButton}
            </Button>
          }
        />
      </SettingGroup>
    </>
  );
}

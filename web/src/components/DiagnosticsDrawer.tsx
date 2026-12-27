import { useEffect, useState } from 'react';
import { AlertTriangle, CircleCheck, CircleX, Info, RefreshCw, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { Lang, Messages } from '../i18n';
import type { ChatRef } from '../lib/chat-refs';
import { cn, FOCUS_RING } from '../lib/cn';
import { diagnosticsText, findingRef, fixPromptOf, messageOf } from '../lib/diagnostics-text';
import type { DiagnosticsState } from '../lib/use-diagnostics';
import type { DiagnosticFinding, Severity, Diagnostics } from '../types';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { EmptyState, LoadingState } from './ui/empty';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';

const LOOKS: Record<Severity, { Icon: typeof Info; tone: string }> = {
  error: { Icon: CircleX, tone: 'text-destructive' },
  warning: { Icon: AlertTriangle, tone: 'text-warning' },
  info: { Icon: Info, tone: 'text-muted-foreground' },
};
const FILTERS = ['all', 'error', 'warning', 'info'] as const;

/** In the top bar. Once the report is checked, it says how many problems are left. */
export function CheckButton({ result, open, disabled, onClick, lang }: { result: Diagnostics | null; open: boolean; disabled: boolean; onClick: () => void; lang: Lang }) {
  const text = diagnosticsText(lang);
  const { error = 0, warning = 0 } = result?.counts ?? {};
  const label = result ? text.summary.replace('{check}', text.check).replace('{errors}', String(error)).replace('{warnings}', String(warning)) : text.check;
  return (
    <Button variant="ghost" size="sm" className="mr-1 shrink-0 px-2 under-960:hidden" aria-label={label} title={label} aria-expanded={open} disabled={disabled} onClick={onClick}>
      <ShieldCheck aria-hidden />
      <span className="under-1280:hidden">{text.check}</span>
      {error + warning > 0 && <Badge tone={error ? undefined : 'warning'} className={cn('tabular-nums', error > 0 && 'bg-destructive/10 text-destructive')}>{error || warning}</Badge>}
      {result && error + warning === 0 && <CircleCheck aria-hidden className="text-success" />}
    </Button>
  );
}

/** What to correct before delivery. It lies over the right side without closing the page: an element clicked here is seen behind. */
export function DiagnosticsDrawer({ state, onClose, onSelect, nameOf, referenceOf, onFix, lang, t }: {
  state: DiagnosticsState;
  onClose: () => void;
  onSelect: (id: number) => void;
  nameOf: (id: number) => string | null;
  referenceOf: (id: number) => string | null;
  /** Sends the finding to the AI, which corrects it */
  onFix: (refs: ChatRef[], request: string) => void;
  lang: Lang;
  t: Messages;
}) {
  const text = diagnosticsText(lang);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const { result, busy, error, run } = state;
  // On each opening
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void run(), []);
  const findings = result?.findings ?? [];
  const shown = findings.filter((f) => filter === 'all' || f.severity === filter);
  const refOf = (finding: DiagnosticFinding) => findingRef(finding, lang, finding.elementId === undefined ? null : referenceOf(finding.elementId));
  return (
    <aside
      role="region"
      aria-label={text.title}
      aria-busy={busy}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
      className="fixed bottom-0 right-0 top-12 z-40 flex w-[26rem] max-w-[calc(100*var(--vw))] flex-col border-l border-border bg-raised text-foreground shadow-float"
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-border py-2 pl-4 pr-2">
        <h2 className="min-w-0 flex-1 truncate text-ui font-semibold">{text.title}</h2>
        <Button variant="outline" size="sm" autoFocus disabled={busy} onClick={() => void run()}>
          <RefreshCw aria-hidden className={cn(busy && 'animate-spin motion-reduce:animate-none')} />
          {text.again}
        </Button>
        <IconButton label={t.closeDialog} onClick={onClose}><X aria-hidden /></IconButton>
      </header>
      {result && findings.length > 0 && (
        <div role="group" aria-label={text.filter} className="flex shrink-0 flex-wrap gap-1.5 border-b border-border px-4 py-2">
          {FILTERS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={cn('cursor-pointer rounded-full border px-2.5 py-0.5 text-detail font-medium', filter === id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-fill', FOCUS_RING)}
            >
              {id === 'all' ? text.all : text.severities[id]} <span className="tabular-nums">{id === 'all' ? findings.length : result.counts[id]}</span>
            </button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error && <InlineAlert className="m-3" title={text.failed}>{error}</InlineAlert>}
        {!result && !error && <LoadingState label={text.checking} />}
        {result && !error && findings.length === 0 && (
          <EmptyState className="h-full [&>span]:border-success/40 [&>span]:bg-success/10 [&>span]:text-success" icon={<CircleCheck />} title={text.none} description={text.noneHint} />
        )}
        {findings.length > 0 && shown.length === 0 && <EmptyState compact title={text.noneHere} />}
        {shown.length > 1 && (
          <div className="border-b border-border px-4 py-2">
            <Button variant="outline" size="sm" onClick={() => onFix(shown.map(refOf), text.fixAllPrompt)}>
              <Sparkles aria-hidden className="text-link" />
              {text.fixAll}
            </Button>
          </div>
        )}
        <ul className="divide-y divide-border">
          {shown.map((finding) => {
            const { Icon, tone } = LOOKS[finding.severity];
            const id = finding.elementId;
            const name = id === undefined ? null : nameOf(id) ?? finding.elementName;
            return (
              <li key={finding.id} data-finding={finding.category} className="flex gap-2.5 px-4 py-3 text-dense">
                <Icon role="img" aria-label={text.severity[finding.severity]} className={cn('mt-0.5 size-4 shrink-0', tone)} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge>{text.categories[finding.category] ?? finding.category}</Badge>
                    {id !== undefined && (
                      <button type="button" title={text.show.replace('{name}', name ?? `#${id}`)} onClick={() => onSelect(id)} className={cn('min-w-0 cursor-pointer rounded-full', FOCUS_RING)}>
                        <Badge tone="accent" className="max-w-56"><span className="truncate">{name ?? `#${id}`}</span></Badge>
                      </button>
                    )}
                  </div>
                  <p className="mt-1 select-text break-words">{messageOf(finding, lang)}</p>
                  <Button variant="ghost" size="sm" className="-ml-2 mt-1 text-link" onClick={() => onFix([refOf(finding)], fixPromptOf(finding, lang))}>
                    <Sparkles aria-hidden />
                    {text.fix}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}

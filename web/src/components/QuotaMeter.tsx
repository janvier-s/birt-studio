import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Lang, Messages } from '../i18n';
import { cn, FOCUS_RING } from '../lib/cn';
import { quotaColor, quotaSummary, tightest, windowsFor } from '../lib/quota';
import { QuotaList } from './settings/Quota';
import { Button } from './ui/button';
import { Popover } from './ui/popover';
import type { AgentQuota } from '../types';

const EVERY = 5 * 60_000;

/** A small ring under the message: the most used limit of the agent, for the chosen model. Nothing when the agent does not say. */
export function QuotaMeter({ agent, model, busy, onOpen, lang, t }: { agent: string | undefined; model: string; busy: boolean; onOpen: () => void; lang: Lang; t: Messages }) {
  const [quota, setQuota] = useState<AgentQuota | null>(null);
  useEffect(() => {
    // Asked again when an answer has ended
    if (!agent || busy) return;
    let live = true;
    const ask = () => {
      if (document.hidden) return;
      api.aiQuota({ agent }).then((res) => live && setQuota(res.agents[0] ?? null), () => live && setQuota(null));
    };
    ask();
    const timer = setInterval(ask, EVERY);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [agent, busy]);
  if (!quota || quota.id !== agent) return null;
  const windows = windowsFor(quota.windows, model);
  const most = tightest(windows);
  if (!most) return null;
  const title = quotaSummary(quota, windows, t);
  return (
    <Popover
      label={t.settings.quota}
      button={(props) => (
        <button type="button" title={title} aria-label={title} {...props} className={cn('flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-control px-1.5 tabular-nums hover:bg-fill aria-expanded:bg-fill', FOCUS_RING)}>
          <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 -rotate-90">
            <circle cx="8" cy="8" r="6" fill="none" strokeWidth="3" stroke="var(--border)" />
            <circle cx="8" cy="8" r="6" fill="none" strokeWidth="3" stroke={quotaColor(most.used)} pathLength={100} strokeDasharray={`${most.used} 100`} />
          </svg>
          {most.used} %
        </button>
      )}
    >
      {(close) => (
        <div className="flex max-h-[min(32rem,calc(80*var(--vh)))] w-80 flex-col gap-2 overflow-y-auto p-1 text-foreground">
          <QuotaList small first={agent} lang={lang} t={t} />
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => { close(); onOpen(); }}>{t.settings.quotaMore}</Button>
        </div>
      )}
    </Popover>
  );
}

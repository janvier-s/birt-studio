import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../../api';
import type { Lang, Messages } from '../../i18n';
import { cn } from '../../lib/cn';
import { quotaColor, resetText, windowName } from '../../lib/quota';
import type { AgentQuota } from '../../types';
import { AgentLogo } from '../AgentLogo';
import { IconButton } from '../ui/icon-button';
import { GROUP_CARD } from './SettingRow';
import { Spinner } from '../ui/spinner';

/** What is left of each subscription, as the agents themselves say it. */
export function QuotaList({ first, small, lang, t }: { /** This agent comes first */ first?: string; small?: boolean; lang: Lang; t: Messages }) {
  const s = t.settings;
  const [agents, setAgents] = useState<AgentQuota[] | null>(null);
  const [failed, setFailed] = useState('');
  const [asking, setAsking] = useState(true);
  const ask = useCallback((fresh: boolean) => {
    setAsking(true);
    api.aiQuota({ fresh }).then((res) => { setAgents(res.agents); setFailed(''); }, (e) => setFailed(e.message)).finally(() => setAsking(false));
  }, []);
  useEffect(() => ask(false), [ask]);
  const known = agents?.filter((a) => a.state === 'ok').sort((a, b) => Number(b.id === first) - Number(a.id === first)) ?? [];
  const silent = agents?.filter((a) => a.state !== 'ok') ?? [];
  return (
    <section data-setting={s.quota} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h3 className="text-ui font-semibold">{s.quota}</h3>
        <span className="flex-1" />
        <IconButton label={s.quotaRefresh} disabled={asking} onClick={() => ask(true)}><RefreshCw aria-hidden className={cn(asking && 'animate-spin')} /></IconButton>
      </div>
      {failed && <p role="alert" className="text-dense text-destructive">{failed}</p>}
      {!agents && !failed && <div className="flex justify-center py-6"><Spinner /></div>}
      {known.length > 0 && <div className={GROUP_CARD}>{known.map((a) => (
        <div key={a.id} className={small ? 'px-3 py-2.5' : 'px-4 py-3'}>
          <div className="mb-1.5 flex items-baseline gap-2">
            <AgentLogo id={a.id} label={a.label} className="self-center" />
            <span className="text-dense font-medium">{a.label}</span>
            {a.plan && <span className="rounded-full bg-fill px-2 text-detail capitalize text-muted-foreground">{a.plan}</span>}
          </div>
          <div className="flex flex-col gap-2">
            {a.windows.map((w) => {
              const name = windowName(w, t);
              return (
                <div key={name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-detail">
                  <span className="truncate" title={name}>{name}</span>
                  <span className="tabular-nums text-muted-foreground">{s.quotaLeft.replace('{n}', String(100 - w.used))}</span>
                  <div role="progressbar" aria-label={`${a.label}, ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={w.used} aria-valuetext={s.quotaUsed.replace('{n}', String(w.used))} className="col-span-2 h-1.5 overflow-hidden rounded-full bg-fill">
                    <div className="h-full rounded-full" style={{ width: `${w.used}%`, background: quotaColor(w.used) }} />
                  </div>
                  <span className="col-span-2 text-muted-foreground">{[s.quotaUsed.replace('{n}', String(w.used)), resetText(w.resets, lang, t)].filter(Boolean).join(' · ')}</span>
                </div>
              );
            })}
          </div>
        </div>
      ))}</div>}
      {!small && silent.length > 0 && <p className="text-detail text-muted-foreground">{s.quotaSilent.replace('{names}', silent.map((a) => a.label).join(', '))}</p>}
      {!small && <p className="text-detail text-muted-foreground">{s.quotaNote}</p>}
    </section>
  );
}

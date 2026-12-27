import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Download, KeyRound, Sparkles, X } from 'lucide-react';
import { usePolledStatus } from '../hooks/usePolledStatus';
import { api, type AiSetupState } from '../api';
import type { Lang } from '../i18n';
import { fill } from '../lib/data-text';
import { aiSetupText } from '../lib/ai-setup-text';
import { Mascot } from './Mascot';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { openForAgent } from '../lib/run-in-terminal';

/** What the chat shows when no agent can answer yet. `onReady`: one may, look again. `search`: also for new programs */
export function AiSetup({ lang, onReady }: { lang: Lang; onReady: (search: boolean) => Promise<boolean> }) {
  const s = aiSetupText(lang);
  const [step, setStep] = useState<'choose' | 'free' | 'paid'>('choose');
  const { state, failed, setFailed, show } = usePolledStatus<AiSetupState>();
  const [asked, setAsked] = useState(false);
  const [terminal, setTerminal] = useState<{ opened: boolean; command: string } | null>(null);
  const [looking, setLooking] = useState(false);
  const [missing, setMissing] = useState(false);

  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    void show(api.aiSetup());
    return () => { live.current = false; };
  }, []);
  const working = Boolean(state?.step);
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => void show(api.aiSetup()), 600);
    return () => clearInterval(timer);
  }, [working]);

  // The installation this page asked for has just ended well
  const ended = asked && !working && Boolean(state?.installed && !state.problem);
  const ready = useRef(onReady);
  ready.current = onReady;
  useEffect(() => {
    if (ended && state?.model?.private) void ready.current(false);
  }, [ended, state?.model?.private]);

  const install = async () => {
    setAsked(true);
    await show(api.aiSetup('install'));
  };
  const open = async (id: string, action: 'install' | 'login') => {
    setMissing(false);
    try {
      const result = await openForAgent(id, action);
      if (live.current) setTerminal(result);
    } catch (e) {
      if (live.current) setFailed((e as Error).message);
    }
  };
  const look = async () => {
    setLooking(true);
    const found = await onReady(true).catch(() => false);
    if (!live.current) return;
    setLooking(false);
    setMissing(!found);
    if (!found) void show(api.aiSetup());
  };

  const size = state?.size ? new Intl.NumberFormat(lang, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 0 }).format(state.size / 1e6) : '';
  const done = state?.size ? Math.min(1, (state.done ?? 0) / state.size) : 0;
  const problem = failed || (state?.problem && (s.failures[state.problem] ?? s.failures.network));

  return (
    <section aria-label={s.title} className="mx-auto flex min-h-full max-w-96 flex-col justify-center gap-4">
      {step === 'choose' ? (
        <>
          <div className="space-y-1.5 text-center">
            <Mascot className="mx-auto mb-3 w-[90px] [@media(max-height:700px)]:w-16" />
            <h2 className="text-balance text-2xl font-semibold leading-tight tracking-tight text-foreground">{s.title}</h2>
            <p className="text-balance text-dense text-muted-foreground">{s.intro}</p>
          </div>
          <div className="divide-y divide-border-soft overflow-hidden rounded-card border border-border">
            {([['free', s.free, s.freeHint, Sparkles], ['paid', s.paid, s.paidHint, KeyRound]] as const).map(([id, label, hint, Icon]) => (
              <button key={id} type="button" onClick={() => setStep(id)} className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-fill focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                <Icon aria-hidden className="size-4 shrink-0 text-link" />
                <span className="min-w-0 flex-1">
                  <span className="block text-dense font-medium text-foreground">{label}</span>
                  <span className="block text-detail text-muted-foreground">{hint}</span>
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="space-y-3 text-dense text-muted-foreground">
          <Button variant="ghost" size="sm" className="-ml-2" disabled={working} onClick={() => { setStep('choose'); setTerminal(null); setMissing(false); }}>
            <ArrowLeft aria-hidden />
            {s.back}
          </Button>
          <h2 className="text-lg font-semibold text-foreground">{step === 'free' ? s.free : s.paid}</h2>
          {step === 'free' ? (
            <>
              <p>{fill(s.freeWhat, { size })}</p>
              <p>{s.freeWhere}</p>
              <p>{s.freeLimit}</p>
              {state && !state.possible && !state.installed && <p role="alert">{s.impossible}</p>}
              {working ? (
                <div className="space-y-1.5" role="status">
                  <span className="block text-foreground">{s.steps[state!.step!]}</span>
                  <span className="flex items-center gap-2">
                    <progress aria-label={s.steps[state!.step!]} {...(state!.step === 'download' && { value: done, max: 1 })} className="h-1.5 flex-1 appearance-none overflow-hidden rounded-full bg-fill [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-fill [&::-webkit-progress-value]:bg-primary" />
                    {state!.step === 'download' && <span className="w-9 text-right text-detail tabular-nums">{new Intl.NumberFormat(lang, { style: 'percent' }).format(done)}</span>}
                    {state!.step === 'download' && <IconButton label={s.stop} onClick={() => { setAsked(false); void show(api.aiSetup('stop')); }}><X aria-hidden /></IconButton>}
                  </span>
                </div>
              ) : ended && state?.model && !state.model.private ? (
                <>
                  <p role="alert" className="text-foreground">{fill(s.notPrivate, { model: state.model.label })}</p>
                  <Button variant="outline" size="sm" onClick={() => void onReady(false)}>{fill(s.useAnyway, { model: state.model.label })}</Button>
                </>
              ) : (
                <>
                  {ended && !state?.model && <p role="alert" className="text-destructive">{s.noModel}</p>}
                  <Button variant="primary" disabled={!state?.possible && !state?.installed} onClick={() => void install()}>
                    <Download aria-hidden />
                    {problem || ended ? s.again : s.install}
                  </Button>
                </>
              )}
            </>
          ) : (
            <>
              <p>{s.paidWhat}</p>
              <ul className="divide-y divide-border-soft rounded-card border border-border">
                {state?.agents.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-foreground">{a.label}</span>
                      <span className="block text-detail">{a.installed ? s.installed : a.canInstall ? s.notInstalled : s.byHand}</span>
                    </span>
                    {a.installed && <Button variant="outline" size="sm" onClick={() => void open(a.id, 'login')}>{s.signIn}</Button>}
                    {!a.installed && a.canInstall && <Button variant="outline" size="sm" onClick={() => void open(a.id, 'install')}>{s.install}</Button>}
                  </li>
                ))}
              </ul>
              {terminal && <p role="status" className="text-foreground">{terminal.opened ? s.opened : s.copy}</p>}
              {terminal && !terminal.opened && <code className="block select-text overflow-x-auto rounded-control bg-muted px-2 py-1.5 font-mono text-detail text-foreground">{terminal.command}</code>}
              {missing && <p role="alert">{s.missing}</p>}
              <Button variant="primary" disabled={looking} onClick={() => void look()}>{s.done}</Button>
              <p className="text-detail">{s.codex}</p>
            </>
          )}
          {problem && <p role="alert" className="text-destructive">{problem}</p>}
        </div>
      )}
    </section>
  );
}

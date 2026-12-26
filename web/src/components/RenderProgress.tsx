// The stages are adapted from Oleafly (src/components/preview/preview-startup.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleStop, CircleX, FileText, Minus } from 'lucide-react';
import type { Messages } from '../i18n';
import { api } from '../api';
import { cn } from '../lib/cn';
import { renderStages, stageOf, stageText, type RenderEnd, type RenderStage, type StageStatus } from '../lib/render-stages';
import { waitText, type RenderStatus } from '../lib/render-wait';
import { Button } from './ui/button';
import { Spinner } from './ui/spinner';

const ASK_MS = 500;
/** Over pages already shown, a short render only shows its small mark: they are made again at each change */
const COVER_AFTER = 2;

const TEXT: Record<StageStatus, string> = {
  done: 'text-success',
  running: 'text-link',
  queued: 'text-muted-foreground',
  skipped: 'text-muted-foreground',
  stopped: 'text-warning',
  failed: 'text-destructive',
};
const FILL: Record<StageStatus, string> = {
  done: 'bg-success',
  running: 'bg-primary',
  queued: 'bg-muted-foreground/25',
  skipped: 'bg-muted-foreground/25',
  stopped: 'bg-warning',
  failed: 'bg-destructive',
};

function StageIcon({ status }: { status: StageStatus }) {
  if (status === 'done') return <CircleCheck className="size-4 text-success" />;
  if (status === 'running') return <Spinner className="text-link" />;
  if (status === 'failed') return <CircleX className="size-4 text-destructive" />;
  if (status === 'stopped') return <CircleStop className="size-4 text-warning" />;
  if (status === 'skipped') return <Minus className="size-4 text-muted-foreground" />;
  return <span className="block size-1.5 rounded-full bg-muted-foreground/50" />;
}

function Stages({ stages, format, now, meta, children }: {
  stages: RenderStage[];
  format: string;
  /** What the running stage does */
  now?: string;
  /** Shown at the end of the counts */
  meta?: string;
  children?: React.ReactNode;
}) {
  const text = stageText(document.documentElement.lang);
  const titleOf = (stage: RenderStage) => text.title[stage.key].replace('{format}', format);
  const detailOf = ({ key, status }: RenderStage) => {
    if (status === 'failed' || status === 'stopped' || status === 'skipped') return text.detail[status];
    return (status === 'running' && now) || text.detail[key][status];
  };
  const current = stages.find((stage) => stage.status === 'running');
  const end = stages.find((stage) => stage.status === 'failed' || stage.status === 'stopped')?.status as RenderEnd | undefined;
  const done = stages.filter((stage) => stage.status === 'done').length;
  const counts = (['running', 'queued', 'failed', 'stopped'] as const)
    .map((status) => ({ status, count: stages.filter((stage) => stage.status === status).length }))
    .filter(({ count }) => count > 0)
    .map(({ status, count }) => `${count} ${text.status[status]}`);
  return (
    <section aria-label={text.progress} className="w-full max-w-lg text-left text-foreground">
      <div className="flex items-center gap-2.5">
        <FileText aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        {/* Read aloud when the stage changes, not at each page */}
        <h2 role="status" className="min-w-0 truncate text-ui font-semibold">{current ? titleOf(current) : end && text.heading[end]}</h2>
        {current && <span aria-hidden className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />}
        <span className="ml-auto shrink-0 font-mono text-detail tabular-nums text-muted-foreground">
          {text.count.replace('{done}', String(done)).replace('{total}', String(stages.length))}
        </span>
      </div>
      <div aria-hidden className="mt-2.5 flex gap-1">
        {stages.map(({ key, status }) => (
          <span key={key} className={cn('h-1 flex-1 rounded-full transition-colors duration-500', FILL[status], status === 'running' && 'animate-pulse motion-reduce:animate-none')} />
        ))}
      </div>
      <p className="mt-1.5 flex justify-between gap-3 font-mono text-detail tabular-nums text-muted-foreground">
        <span>{counts.join(' · ')}</span>
        {meta && <span>{meta}</span>}
      </p>
      <ol className="mt-2 divide-y divide-border-soft">
        {stages.map((stage) => (
          <li key={stage.key} aria-current={stage.status === 'running' ? 'step' : undefined} className="flex min-w-0 items-center gap-3 py-2.5">
            <span aria-hidden className="flex size-5 shrink-0 items-center justify-center"><StageIcon status={stage.status} /></span>
            <span className="min-w-0 flex-1">
              <span className={cn('block truncate text-dense font-medium', (stage.status === 'queued' || stage.status === 'skipped') && 'text-muted-foreground', stage.status === 'failed' && 'text-destructive')}>
                {titleOf(stage)}
              </span>
              <span className="mt-0.5 block truncate text-detail text-muted-foreground">{detailOf(stage)}</span>
            </span>
            <span className={cn('shrink-0 font-mono text-detail uppercase tracking-wide', TEXT[stage.status])}>{text.status[stage.status]}</span>
          </li>
        ))}
      </ol>
      {children}
    </section>
  );
}

const PLACE = 'absolute inset-0 z-10 flex overflow-auto p-6 [&>section]:m-auto';

/** A render that ended without pages: the stage where it ended */
export function RenderEnded({ at, end, format }: { at: number; end: RenderEnd; format: string }) {
  return <div className={PLACE}><Stages stages={renderStages(at, end)} format={format} /></div>;
}

/** While pages are made: the stage the engine really is in, for how long, and a way to stop it. */
export function RenderProgress({ id, since, format, over, onStage, onStop, t }: {
  id: string;
  since: number;
  format: string;
  /** Pages of an earlier render are shown under it */
  over: boolean;
  onStage: (at: number) => void;
  onStop: () => void;
  t: Messages;
}) {
  const [now, setNow] = useState(since);
  const [status, setStatus] = useState<RenderStatus | null>(null);
  const [at, setAt] = useState(0);
  const [stopping, setStopping] = useState(false);
  const tell = useRef(onStage);
  tell.current = onStage;
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    let live = true;
    let timer = 0;
    let reached = 0;
    const ask = async () => {
      const answer = await api.renderStatus(id).catch(() => null);
      if (!live) return;
      // Not running: not begun yet, or over and its answer is on the way. Neither says anything new.
      if (answer?.running) {
        reached = Math.max(reached, stageOf(answer.phase));
        setStatus(answer);
        setAt(reached);
        tell.current(reached);
      }
      timer = window.setTimeout(ask, ASK_MS);
    };
    void ask();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id]);

  if (over && seconds < COVER_AFTER) {
    return (
      <div className="absolute right-4 top-2 z-10 flex max-w-[calc(100%-2rem)] items-center gap-1.5 rounded-full border border-border bg-raised px-2.5 py-1 text-detail text-link shadow-float">
        <Spinner className="size-3.5" />
        <span role="status" className="truncate">{t.rendering}</span>
      </div>
    );
  }
  const told = status?.phase && status.phase !== 'run' ? waitText(status, t.renderWait) : undefined;
  const stages = (
    <Stages
      stages={renderStages(at)}
      format={format}
      now={stopping ? t.renderWait.stopping : told}
      meta={`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}
    >
      <div className="mt-1 flex justify-end">
        <Button
          variant="outline"
          size="sm"
          disabled={stopping}
          onClick={() => {
            setStopping(true);
            onStop();
          }}
        >
          {t.renderWait.stop}
        </Button>
      </div>
    </Stages>
  );
  if (!over) return <div className={PLACE}>{stages}</div>;
  return <div className="absolute inset-x-3 top-3 z-10 mx-auto max-w-md rounded-card border border-border bg-raised p-4 shadow-float">{stages}</div>;
}

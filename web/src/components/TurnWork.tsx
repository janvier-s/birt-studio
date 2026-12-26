// The fold and the moving light are adapted from Oleafly (src/components/ai/work/TurnWork.tsx, src/components/ai/acp/acp-panel-sections.tsx and src/styles/globals.css, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useId, useState } from 'react';
import { Check, ChevronRight, CircleSlash, X } from 'lucide-react';
import type { Messages } from '../i18n';
import type { ChatMessage } from '../types';
import { cn, FOCUS_RING } from '../lib/cn';
import { durationText, type TurnStep, type WorkRow } from '../lib/turn-work';
import { AgentLogo } from './AgentLogo';
import { ChatText } from './ChatText';
import { UiChip } from './UiChip';
import { Spinner } from './ui/spinner';

/** What the agent is doing now, with its own logo. Only shown for what the bridge has really said. */
export function AgentActivity({ agent, phase, t }: { agent: { id: string; label: string }; phase: 'starting' | 'working'; t: Messages }) {
  return (
    <div role="status" className="flex min-w-0 items-center gap-2 text-dense">
      <AgentLogo id={agent.id} label={agent.label} />
      <span className="ai-shimmer truncate">{t.turn[phase](agent.label)}</span>
    </div>
  );
}

function StepRow({ step, t }: { step: TurnStep; t: Messages }) {
  const name = t.turn.tools[step.tool] ?? (t.aiTools as Record<string, string>)[step.tool] ?? step.tool;
  const bad = step.state === 'refused' || step.state === 'failed';
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-dense text-muted-foreground [&>svg]:size-3.5 [&>svg]:shrink-0">
      {step.state === 'running' ? <Spinner /> : step.state === 'done' ? <Check aria-hidden /> : step.state === 'refused' ? <CircleSlash aria-hidden className="text-warning" /> : <X aria-hidden className="text-destructive" />}
      <span className={cn(step.state === 'running' && 'ai-shimmer')}>{name}</span>
      {step.target !== undefined && <UiChip kind="el" id={String(step.target)} />}
      {bad && <span>({t.turn.states[step.state as 'refused' | 'failed']})</span>}
    </div>
  );
}

function Rows({ rows, t }: { rows: WorkRow[]; t: Messages }) {
  return rows.map((row, i) => (row.step ? <StepRow key={row.step.id} step={row.step} t={t} /> : <div key={i} className="text-muted-foreground"><ChatText text={row.text} t={t} /></div>));
}

/** Everything before the answer: in sight while the agent works, then folded under the time it took. */
export function TurnWork({ message: m, rows, live, t }: { message: ChatMessage; rows: WorkRow[]; live: boolean; t: Messages }) {
  // An answer that was cut short: its steps say how far it went
  const [chosen, setChosen] = useState<boolean | null>(null);
  const id = useId();
  if (live) return rows.length > 0 && <div className="space-y-1.5"><Rows rows={rows} t={t} /></div>;
  if (m.ms === undefined && !rows.length) return null;
  const open = chosen ?? Boolean(m.error || m.stopped);
  const label = m.ms === undefined ? t.turn.steps : t.turn[m.stopped ? 'stoppedAfter' : 'workedFor'](durationText(m.ms, t.turn));
  const line = 'flex h-6 max-w-full items-center gap-1 rounded-control text-dense tabular-nums text-muted-foreground';
  return (
    <div>
      <div className="border-b border-border-soft pb-2">
        {rows.length ? (
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setChosen(!open)} className={cn(line, 'cursor-pointer hover:text-foreground', FOCUS_RING)}>
            <span className="truncate">{label}</span>
            <ChevronRight aria-hidden className={cn('size-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-90')} />
          </button>
        ) : <p className={line}>{label}</p>}
      </div>
      <div id={id} role="group" aria-label={t.turn.steps} hidden={!open} className={cn('space-y-1.5 border-b border-border-soft py-2.5', !open && 'hidden')}>
        {open && <Rows rows={rows} t={t} />}
      </div>
    </div>
  );
}

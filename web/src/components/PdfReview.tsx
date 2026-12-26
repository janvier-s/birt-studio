// The AI proofreads the PDF. How it runs, stops and ends follows Oleafly (src/features/pdf-review/ai-review-run.ts,
// commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { api } from '../api';
import type { Messages } from '../i18n';
import { REVIEW_PAGES, reviewAgent, reviewAgents, reviewRange, type Finding, type ReviewAgent, type ReviewPage } from '../lib/pdf-review';
import { reviewText } from '../lib/review-text';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { SegmentedControl } from './ui/segmented-control';
import { Select } from './ui/select';
import { Spinner } from './ui/spinner';

type State =
  | { step: 'running'; agent: string; pages: number }
  | { step: 'done'; added: number; dropped: number }
  | { step: 'failed'; error: string };

/** One review at a time. It stops when the user leaves this BIRT. */
export function useReview(report: string | undefined) {
  const [state, setState] = useState<State | null>(null);
  const run = useRef<AbortController | null>(null);
  function stop() {
    run.current?.abort();
    run.current = null;
    setState(null);
  }
  useEffect(() => stop, [report]);

  /** `keep` writes the notes, and says whether it could */
  async function start(agent: ReviewAgent, numbers: number[], read: (page: number, picture: boolean) => Promise<ReviewPage | undefined>, keep: (findings: Finding[]) => Promise<boolean>) {
    stop();
    const own = new AbortController();
    run.current = own;
    setState({ step: 'running', agent: agent.label, pages: numbers.length });
    try {
      const pages: ReviewPage[] = [];
      for (const number of numbers) {
        const page = await read(number, agent.sees);
        if (own.signal.aborted) return;
        if (page) pages.push(page);
      }
      const { findings, dropped } = await api.reviewPdf({ provider: agent.id, model: agent.model, effort: agent.effort, lang: document.documentElement.lang, pages }, own.signal);
      if (own.signal.aborted) return;
      const kept = await keep(findings);
      if (own.signal.aborted) return;
      setState(kept ? { step: 'done', added: findings.length, dropped } : null);
    } catch (e) {
      if (!own.signal.aborted) setState({ step: 'failed', error: (e as Error).message });
    } finally {
      if (run.current === own) run.current = null;
    }
  }
  return { state, start, stop, close: () => setState(null) };
}

/** What the AI will read, and who it goes to. Nothing is sent before the button. */
export function ReviewDialog({ current, total, replaces, onStart, onClose, t }: {
  current: number;
  total: number;
  /** Notes of an earlier review wait on the PDF */
  replaces: boolean;
  onStart: (agent: ReviewAgent, pages: number[]) => void;
  onClose: () => void;
  t: Messages;
}) {
  const s = reviewText();
  const [agents, setAgents] = useState<ReviewAgent[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [scope, setScope] = useState<'one' | 'all'>(total > 1 ? 'all' : 'one');
  useEffect(() => {
    let live = true;
    const kept = (key: string) => localStorage.getItem(key);
    api.chatProviders().then(({ providers }) => {
      if (!live) return;
      const list = reviewAgents(providers).map((agent) => reviewAgent(agent, kept));
      setAgents(list);
      // The one of the chat, whether it sees or not: the user is told
      setChosen((list.find((one) => one.id === kept('birt-studio-ai-provider')) ?? list.find((one) => one.sees) ?? list[0])?.id ?? '');
    }, () => live && setAgents([]));
    return () => { live = false; };
  }, []);
  const agent = agents?.find((one) => one.id === chosen);
  const most = reviewRange(current, total, true);
  const group = (label: string, list: ReviewAgent[]) => list.length > 0 && (
    <optgroup label={label}>{list.map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}</optgroup>
  );
  return (
    <Dialog
      title={s.open}
      closeLabel={t.closeDialog}
      onClose={onClose}
      className="max-w-md"
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>{t.cancel}</Button>
          <Button variant="primary" disabled={!agent} onClick={() => agent && onStart(agent, reviewRange(current, total, scope === 'all'))}><Sparkles aria-hidden />{s.start}</Button>
        </>
      )}
    >
      <div className="space-y-4">
        <p>{s.intro}</p>
        {!agents && <p className="flex items-center gap-2 text-muted-foreground"><Spinner />{s.loading}</p>}
        {agents?.length === 0 && <InlineAlert tone="warning" title={s.noAgent} />}
        {agents && agent && (
          <Field label={s.agent} hint={agent.sees ? s.seesHint(agent.label) : s.readsHint(agent.label)}>
            {(id, hint) => (
              <Select id={id} aria-describedby={hint} value={chosen} onChange={(e) => setChosen(e.target.value)}>
                {group(s.sees, agents.filter((one) => one.sees))}
                {group(s.reads, agents.filter((one) => !one.sees))}
              </Select>
            )}
          </Field>
        )}
        {total > 1 && (
          <div className="flex flex-col items-start gap-1.5">
            <SegmentedControl
              label={s.pages}
              value={scope}
              onValueChange={setScope}
              options={[{ value: 'one', label: s.thisPage(current) }, { value: 'all', label: s.somePages(most[0], most[most.length - 1]) }]}
            />
            {total > REVIEW_PAGES && <p className="text-detail text-muted-foreground">{s.limit(REVIEW_PAGES)}</p>}
          </div>
        )}
        <p className="text-detail text-muted-foreground">{s.privacy}{replaces && ` ${s.replaces}`}</p>
      </div>
    </Dialog>
  );
}

/** Above the pages, while the AI reads and once it is done */
export function ReviewStatus({ state, onStop, onClose, t }: { state: State; onStop: () => void; onClose: () => void; t: Messages }) {
  const s = reviewText();
  if (state.step === 'failed') {
    return <InlineAlert title={s.failed} actions={<Button variant="ghost" size="sm" onClick={onClose}>{t.closeDialog}</Button>}>{state.error}</InlineAlert>;
  }
  return (
    <div role="status" className="flex shrink-0 items-center gap-2 border-b border-border bg-raised px-3 py-1 text-dense">
      {state.step === 'running' ? <Spinner /> : <Sparkles aria-hidden className="size-3.5 shrink-0 text-kind-media" />}
      <span className="min-w-0 flex-1">
        {state.step === 'running' ? s.running(state.agent, state.pages) : `${state.added ? s.added(state.added) : state.dropped ? '' : s.nothing} ${state.dropped ? s.dropped(state.dropped) : ''}`.trim()}
      </span>
      {state.step === 'running'
        ? <Button variant="ghost" size="sm" onClick={onStop}>{s.stop}</Button>
        : <IconButton label={t.closeDialog} onClick={onClose}><X aria-hidden /></IconButton>}
    </div>
  );
}

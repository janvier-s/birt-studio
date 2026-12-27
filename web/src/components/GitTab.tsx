// Timeline adapted from Oleafly (src/components/editor/VersioningModal.tsx and CheckpointsPanel.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GitBranch, GitCommitHorizontal, GitCompare, RotateCcw, SquareTerminal } from 'lucide-react';
import { api, type ApiError } from '../api';
import type { Lang, Messages } from '../i18n';
import type { ReportSnapshot } from '../types';
import { cn } from '../lib/cn';
import { suggestMessage } from '../lib/commit-message';
import { fill } from '../lib/data-text';
import { byDay, clock, problemText, type GitState, type ReportCommit, type VersionList } from '../lib/versions';
import { Button } from './ui/button';
import { EmptyState, LoadingState } from './ui/empty';
import { Input } from './ui/field';
import { InlineAlert } from './ui/inline-alert';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { Spinner } from './ui/spinner';

/** A yes already given goes with the next question: each is asked once for one commit */
type Allowed = { allowSecrets?: boolean; allowPrograms?: boolean };
type Question = { what: 'allowSecrets' | 'allowPrograms'; names: string[]; allowed: Allowed };
export type CommitDraft = {
  /** Null: the suggested one */
  message: string | null;
  question: Question | null;
  refusal: { code: string; said?: string } | null;
};
export const NO_DRAFT: CommitDraft = { message: null, question: null, refusal: null };

/** The message of each report until it is committed, while the app is open: the window closes for the terminal */
const messages = new Map<string, string>();
export const keptDraft = (path: string): CommitDraft => ({ ...NO_DRAFT, message: messages.get(path) ?? null });
export function keepMessage(path: string, message: string | null) {
  if (message === null) messages.delete(path);
  else messages.set(path, message);
}

const IDENTITY = ['git config --global user.name "Your name"', 'git config --global user.email "you@example.com"'];

interface Props {
  report: Pick<ReportSnapshot, 'path' | 'fileName' | 'needsSave'>;
  /** Something is not in the file: not saved, or typed and not applied */
  dirty: boolean;
  /** Read again: the state of Git is too */
  list: VersionList;
  lang: Lang;
  t: Messages;
  now: number;
  busy: string;
  draft: CommitDraft;
  setDraft: (draft: CommitDraft) => void;
  matches: (...words: string[]) => boolean;
  /** Shown when the search finds nothing. Null without a search */
  noMatches: ReactNode;
  run: (what: string, work: () => Promise<unknown>) => Promise<void>;
  whenReady: (work: () => Promise<unknown>) => Promise<void>;
  onFailed: (text: string) => void;
  onNotice: (text: string) => void;
  onChanged: () => Promise<void>;
  onSave: () => Promise<boolean>;
  onCommand: (command: string) => void;
  onCompare: (commit: ReportCommit) => void;
  /** The commit whose restoring is being asked about */
  asked: string | null;
  onAsk: (commit: ReportCommit) => void;
  question: (commit: ReportCommit) => ReactNode;
}

export function GitTab({ report, dirty, list, lang, t, now, busy, draft, setDraft, matches, noMatches, run, whenReady, onFailed, onNotice, onChanged, onSave, onCommand, onCompare, asked, onAsk, question }: Props) {
  const own = t.versions;
  const { path } = report;
  const [state, setState] = useState<GitState | null>(null);
  const [commits, setCommits] = useState<ReportCommit[] | null>(null);
  const [unread, setUnread] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const [wait, setWait] = useState<'checking' | 'stopping' | null>(null);
  useEffect(() => {
    if (busy !== 'commit') return;
    const timers = [setTimeout(setWait, 4000, 'checking'), setTimeout(setWait, 61_000, 'stopping')];
    return () => {
      timers.forEach(clearTimeout);
      setWait(null);
    };
  }, [busy]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const seen = await api.gitState(path);
      const all = seen.repository && seen.state !== 'new' ? (await api.reportCommits(path)).commits : [];
      if (!active) return;
      setState(seen);
      setCommits(all);
      setUnread(false);
    })().catch((e) => {
      if (!active) return;
      setUnread(true);
      onFailed(problemText(t, (e as ApiError).code));
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, list, t]);
  // A yes is never one keystroke away. Once the work ends: a button that is off takes no focus
  useEffect(() => {
    if (draft.question && !busy) cancel.current?.focus();
  }, [draft.question, busy]);

  if (!state) return unread ? null : <LoadingState className="h-40" label={own.loading} />;

  const start = () => run('start', async () => {
    await api.gitStart();
    onNotice(own.started);
    await onChanged();
  });
  if (!state.repository) return (
    <EmptyState className="h-full" icon={<GitBranch />} title={own.noRepo} description={state.canStart ? fill(own.startHint, { folder: state.folder }) : own.noRepoHint}>
      {state.canStart && <Button variant="primary" disabled={!!busy} onClick={() => void start()}>{busy === 'start' ? <Spinner /> : <GitBranch aria-hidden />}{own.start}</Button>}
    </EmptyState>
  );

  // What is not saved yet is a change too
  const blocked = state.blocked === 'UNCHANGED' && dirty ? null : state.blocked;
  // What is typed and not applied is in no summary, and a filter hides what changed
  const unnamed = state.state === 'unknown' || (state.state === 'same' && !report.needsSave);
  const message = draft.message ?? (blocked === 'UNCHANGED' ? '' : unnamed ? fill(own.commitUpdate, { name: report.fileName }) : suggestMessage(state.summary, report.fileName, lang, t));
  const commit = (allowed: Allowed = {}) => run('commit', () => whenReady(async () => {
    // From here the text is the user's: saving or refusing must not change it
    const kept = { ...NO_DRAFT, message };
    setDraft(kept);
    // Asked now: what was typed has just been applied
    if ((await api.getReport()).needsSave && !(await onSave())) return onFailed(own.notSaved);
    try {
      const { id } = await api.gitCommit({ message, ...allowed });
      setDraft(NO_DRAFT);
      onNotice(fill(own.committed, { id: id.slice(0, 8) }));
    } catch (e) {
      const { code = '', said, secrets = [], programs = [] } = e as ApiError;
      if (code === 'ASK_SECRETS') setDraft({ ...kept, question: { what: 'allowSecrets', names: secrets.flatMap((s) => s.names).map((name) => name || own.secretsRest), allowed } });
      else if (code === 'ASK_PROGRAMS') setDraft({ ...kept, question: { what: 'allowPrograms', names: programs, allowed } });
      // The state, read again, says it with its commands
      else if (code !== 'NO_IDENTITY') setDraft({ ...kept, refusal: { code, said } });
    }
    await onChanged();
  }));

  const rows = commits?.filter((v) => matches(v.id, v.subject, v.author));
  const { question: ask, refusal } = draft;
  return (
    <>
      <div className="mb-4 rounded-card border border-border bg-background px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="flex min-w-0 items-center gap-2">
            <GitBranch aria-hidden className="size-4 shrink-0 text-link" />
            <span className="min-w-0 select-text truncate font-mono font-medium" title={state.repository.branch}>{state.repository.branch || own.noBranch}</span>
          </span>
          <p className="flex items-center gap-2"><span aria-hidden className={cn('size-2 shrink-0 rounded-full', state.state === 'same' ? 'bg-success' : 'bg-warning')} />{own.states[state.state]}</p>
        </div>
        <form className="mt-2.5 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (!blocked && !ask && message.trim()) void commit(); }}>
          <Input aria-label={own.message} placeholder={own.messagePlaceholder} value={message} disabled={!!busy || !!ask} onChange={(e) => setDraft({ ...draft, message: e.target.value })} className="min-w-48 flex-1" />
          <Button type="submit" variant="primary" size="sm" disabled={!!busy || !!blocked || !!ask || !message.trim()}>
            {busy === 'commit' ? <Spinner /> : <GitCommitHorizontal aria-hidden />}{busy === 'commit' ? own.committing : dirty ? own.saveCommit : own.commit}
          </Button>
        </form>
        {wait && <p role="status" className="mt-2 text-detail text-muted-foreground">{wait === 'checking' ? own.checking : own.stopping}</p>}
        {blocked && !busy && !ask && <p role="status" className="mt-2 text-detail text-muted-foreground">{problemText(t, blocked)}</p>}
        {blocked === 'NO_IDENTITY' && (
          <div className="mt-2">
            <p className="text-detail text-muted-foreground">{own.identityHint}</p>
            <pre className="my-2 select-text overflow-x-auto rounded-control bg-fill px-2 py-1.5 font-mono text-detail">{IDENTITY.join('\n')}</pre>
            {/* ";" is the one separator that every shell knows */}
            <Button variant="outline" size="sm" disabled={!!busy} onClick={() => onCommand(IDENTITY.join('; '))}><SquareTerminal aria-hidden />{own.runInTerminal}</Button>
          </div>
        )}
        {ask && (
          <div role="alertdialog" aria-label={problemText(t, ask.what === 'allowSecrets' ? 'ASK_SECRETS' : 'ASK_PROGRAMS')} className="mt-2.5 rounded-control border border-warning/40 bg-warning/5 px-3 py-2">
            <p className="break-words">{fill(ask.what === 'allowSecrets' ? own.secretsAsk : own.programsAsk, { names: ask.names.join(', ') })}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button ref={cancel} variant="outline" size="sm" disabled={!!busy} onClick={() => setDraft({ ...draft, question: null })}>{t.cancel}</Button>
              <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => void commit({ ...ask.allowed, [ask.what]: true })}>{ask.what === 'allowSecrets' ? own.secretsYes : own.programsYes}</Button>
            </div>
          </div>
        )}
        {refusal && refusal.code !== blocked && (
          <InlineAlert className="mt-2.5" title={problemText(t, refusal.code)}>
            {refusal.code === 'REFUSED' && <pre tabIndex={0} className="mt-1 max-h-40 select-text overflow-auto whitespace-pre-wrap break-words font-mono text-detail">{refusal.said || own.saidNothing}</pre>}
          </InlineAlert>
        )}
      </div>
      <h3 className="font-semibold">{own.commits}</h3>
      <p className="mb-3 mt-0.5 text-detail text-muted-foreground">{own.gitHint}</p>
      {rows?.length === 0 && (noMatches ?? <EmptyState icon={<GitCommitHorizontal />} title={own.noCommits} />)}
      {rows && byDay(rows, now, lang, t).map(({ day, versions }) => (
        <section key={day} aria-label={day} className="mb-3">
          <h4 className={cn(SECTION_TITLE_CLASS, 'mb-1 text-muted-foreground')}>{day}</h4>
          <ol>
            {versions.map((v) => {
              const name = v.subject || v.id.slice(0, 8);
              return (
                <li key={v.id} data-commit={v.id} className="rounded-control px-2 py-2.5 hover:bg-fill">
                  <div className="flex flex-wrap items-center gap-2">
                    <GitCommitHorizontal aria-hidden className="size-4 text-link" />
                    <div className="min-w-40 flex-1 break-words">
                      <p className="font-medium">{name}</p>
                      <p className="mt-0.5 text-detail text-muted-foreground">
                        <code title={v.id} className="select-text text-link">{v.id.slice(0, 8)}</code> · {v.author} · {clock(v.at, lang)}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" aria-label={fill(own.compareFor, { name })} disabled={!!busy} onClick={() => onCompare(v)}><GitCompare aria-hidden />{own.compare}</Button>
                    <Button variant="ghost" size="sm" aria-label={fill(own.restoreFor, { name })} aria-expanded={asked === v.id} disabled={!!busy} onClick={() => onAsk(v)}><RotateCcw aria-hidden />{own.restore}</Button>
                  </div>
                  {asked === v.id && question(v)}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </>
  );
}

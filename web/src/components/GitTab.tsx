// Timeline adapted from Oleafly (src/components/editor/VersioningModal.tsx and CheckpointsPanel.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GitBranch, GitCommitHorizontal, GitCompare, RotateCcw, SquareTerminal } from 'lucide-react';
import { api, type ApiError } from '../api';
import type { Lang, Messages } from '../i18n';
import type { ReportSnapshot } from '../types';
import { cn } from '../lib/cn';
import { suggestForMany, suggestMessage } from '../lib/commit-message';
import { fill } from '../lib/data-text';
import { firstChoice, keepChoice, withOpen, type Choice } from '../lib/git-choice';
import { prepare, wanted, type Order } from '../lib/git-commit';
import type { ShareView } from '../lib/git-share';
import { byDay, clock, problemText, type BothSides, type GitChange, type GitChanges as Changes, type GitState, type ReportCommit, type VersionList } from '../lib/versions';
import { GitChanges } from './GitChanges';
import { GitShare } from './GitShare';
import { Button } from './ui/button';
import { EmptyState, LoadingState } from './ui/empty';
import { Input } from './ui/field';
import { InlineAlert } from './ui/inline-alert';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { SegmentedControl } from './ui/segmented-control';
import { Spinner } from './ui/spinner';

/** A yes already given goes with the next question: each is asked once for one commit */
type Allowed = { allowSecrets?: boolean; allowPrograms?: boolean };
/** `names`: the programs, or where the passwords are in the open report. `files`: where they are in each file. `order`: the commit it is about */
type Question = { what: 'allowSecrets' | 'allowPrograms'; names: string[]; files?: { path: string; names: string[] }[]; order: Order; allowed: Allowed };
export type CommitDraft = {
  /** Null: the suggested one */
  message: string | null;
  question: Question | null;
  refusal: { code: string; said?: string; paths?: string[] } | null;
};
/** The list as it was read last for this report, and what is ticked in it. `whole`: of the whole repository */
export type Picked = { path: string; whole: boolean; changes: Changes; choice: Choice };
export const NO_DRAFT: CommitDraft = { message: null, question: null, refusal: null };

/** The message of each report until it is committed, while the app is open: the window closes for the terminal */
const messages = new Map<string, string>();
export const keptDraft = (path: string): CommitDraft => ({ ...NO_DRAFT, message: messages.get(path) ?? null });
export function keepMessage(path: string, message: string | null) {
  if (message === null) messages.delete(path);
  else messages.set(path, message);
}

const WHOLE = 'birt-studio-git-whole';
/** Refusals that name files */
const NAMED = ['FILES_CHANGED', 'NOT_IN_LIST', 'CASE_RENAMED', 'IS_FOLDER', 'TOO_LARGE'];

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
  picked: Picked | null;
  setPicked: (next: (now: Picked | null) => Picked | null) => void;
  matches: (...words: string[]) => boolean;
  /** Shown when the search finds nothing. Null without a search */
  noMatches: ReactNode;
  run: (what: string, work: () => Promise<unknown>) => Promise<void>;
  whenReady: (work: () => Promise<unknown>) => Promise<void>;
  onFailed: (text: string) => void;
  onNotice: (text: string) => void;
  onChanged: () => Promise<void>;
  onSave: () => Promise<boolean>;
  /** What is asked and shown about the server of the team */
  shared: ShareView;
  setShared: (next: (now: ShareView) => ShareView) => void;
  /** Reads the open report again */
  onReload: () => Promise<void>;
  onCompareSides: (side: BothSides) => void;
  onCommand: (command: string) => void;
  onCompare: (commit: ReportCommit) => void;
  onCompareChange: (change: GitChange) => void;
  /** The commit whose restoring is being asked about */
  asked: string | null;
  onAsk: (commit: ReportCommit) => void;
  question: (commit: ReportCommit) => ReactNode;
}

export function GitTab({ report, dirty, list, lang, t, now, busy, draft, setDraft, picked, setPicked, matches, noMatches, run, whenReady, onFailed, onNotice, onChanged, onSave, shared, setShared, onReload, onCompareSides, onCommand, onCompare, onCompareChange, asked, onAsk, question }: Props) {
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
  const [whole, setWhole] = useState(() => localStorage.getItem(WHOLE) === 'on');
  /** The list is on its way, or could not be read */
  const [reading, setReading] = useState<'now' | 'failed' | null>('now');
  // At the same time as the state: without a repository it fails, and the tab shows something else
  useEffect(() => {
    let active = true;
    setReading('now');
    api.gitChanges(path, whole).then((changes) => {
      if (!active) return;
      setPicked((now) => ({ path, whole, changes, choice: now?.path === path ? keepChoice(now.choice, now.changes, changes) : firstChoice(changes, changes.open) }));
      setReading(null);
    }, () => active && setReading('failed'));
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, list, whole]);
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

  // Never read, the open report can still be committed alone. Read before, the list stays: each file goes in as it was seen, or not at all
  const seen = picked?.path === path ? picked : null;
  const isLeftOut = state.blocked === 'IGNORED' || state.blocked === 'CASE_RENAMED' || state.blocked === 'IS_FOLDER';
  const changes = seen && (dirty && !isLeftOut ? withOpen(seen.changes, state) : seen.changes);
  const going = wanted(changes && seen && { changes, choice: seen.choice });
  const { isList, files, hasOpen } = going;
  const mustSave = dirty && hasOpen;
  // What is not saved yet is a change too
  const blocked = isList ? state.repositoryBlocked : state.blocked === 'UNCHANGED' && dirty ? state.repositoryBlocked : state.blocked;
  // What is typed and not applied is in no summary, and with a filter there is none
  const unnamed = state.state === 'unknown' || (state.state !== 'new' && !state.summary) || (state.state === 'same' && !report.needsSave);
  const message = draft.message ?? (isList ? suggestForMany(files, lang, t) : blocked === 'UNCHANGED' ? '' : unnamed ? fill(own.commitUpdate, { name: report.fileName }) : suggestMessage(state.summary, report.fileName, lang, t));
  const canCommit = !blocked && !draft.question && !!message.trim() && reading !== 'now' && (!isList || files.length > 0);
  /** Exactly this order: nothing is saved or chosen again after a question */
  const sendNow = async (order: Order, allowed: Allowed) => {
    // Refusing must not change the text of the user. With a list, the suggested one still follows the ticks
    const kept = { ...NO_DRAFT, message: isList ? draft.message : order.message };
    setDraft(kept);
    try {
      const { id } = await api.gitCommit({ message: order.message, ...(order.files && { files: order.files }), ...allowed });
      setDraft(NO_DRAFT);
      onNotice(fill(own.committed, { id: id.slice(0, 8) }));
    } catch (e) {
      const { code = '', said, paths, secrets = [], programs = [] } = e as ApiError;
      if (code === 'ASK_SECRETS') setDraft({ ...kept, question: { what: 'allowSecrets', names: secrets.flatMap((s) => s.names).map((name) => name || own.secretsRest), ...(order.isList && { files: secrets }), order, allowed } });
      else if (code === 'ASK_PROGRAMS') setDraft({ ...kept, question: { what: 'allowPrograms', names: programs, order, allowed } });
      // The state, read again, says it with its commands
      else if (code !== 'NO_IDENTITY') setDraft({ ...kept, refusal: { code: order.isList && code === 'FILE_CHANGED' ? 'FILES_CHANGED' : code, said, paths } });
    }
    await onChanged();
  };
  const send = (order: Order, allowed: Allowed) => run('commit', () => sendNow(order, allowed));
  // What is typed or not saved belongs to the open report: left alone when it is not ticked
  const commit = () => run('commit', () => (hasOpen ? whenReady : (work: () => Promise<unknown>) => work())(async () => {
    // From here the text is the user's: saving must not change it
    const kept = { ...NO_DRAFT, message: isList ? draft.message : message };
    setDraft(kept);
    // Asked now: what was typed has just been applied
    const ready = await prepare(going, message, { needsSave: async () => (await api.getReport()).needsSave ?? false, save: onSave, changes: () => api.gitChanges(path, seen?.whole ?? whole) });
    if ('order' in ready) return sendNow(ready.order, {});
    if (ready.stop === 'notSaved') return onFailed(own.notSaved);
    await onChanged();
    if (ready.stop === 'listChanged') onFailed(own.listChanged);
    else setDraft({ ...kept, refusal: { code: ready.stop } });
  }));

  const rows = commits?.filter((v) => matches(v.id, v.subject, v.author));
  const { question: ask, refusal } = draft;
  const count = changes ? changes.files.length + changes.more : 0;
  const outside = new Map<string, { file: string; reason: keyof typeof own.outside; by: string[] }>();
  for (const { path: file, usedBy, reason } of changes?.outside ?? []) {
    const line = outside.get(`${reason} ${file}`) ?? { file, reason, by: [] };
    line.by.push(usedBy.slice(usedBy.lastIndexOf('/') + 1));
    outside.set(`${reason} ${file}`, line);
  }
  return (
    <>
      <div className="mb-4 rounded-card border border-border bg-background px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="flex min-w-0 items-center gap-2">
            <GitBranch aria-hidden className="size-4 shrink-0 text-link" />
            <span className="min-w-0 select-text truncate font-mono font-medium" title={state.repository.branch}>{state.repository.branch || own.noBranch}</span>
          </span>
          <p className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2 shrink-0 rounded-full', state.state === 'same' && !isList ? 'bg-success' : 'bg-warning')} />
            {isList && changes ? (seen?.whole || !changes.folder ? own.changesAll(count) : own.changesIn(count, changes.folder.slice(changes.folder.lastIndexOf('/') + 1))) : own.states[state.state]}
          </p>
          {changes && changes.folder !== '' && (
            <SegmentedControl className="ml-auto" label={own.where} value={whole ? 'whole' : 'folder'} options={[{ value: 'folder', label: own.thisFolder }, { value: 'whole', label: own.wholeRepository }]} onValueChange={(next) => {
              if (busy || ask) return;
              localStorage.setItem(WHOLE, next === 'whole' ? 'on' : 'off');
              setWhole(next === 'whole');
            }} />
          )}
        </div>
        <GitShare path={path} list={list} lang={lang} t={t} now={now} busy={busy} view={shared} setView={setShared} run={run} whenReady={whenReady} onNotice={onNotice} onChanged={onChanged} onReload={onReload} onCommand={onCommand} onCompare={onCompareSides} />
        {isList && changes && seen && (
          <div className="mt-2">
            <GitChanges report={path} changes={changes} choice={seen.choice} lang={lang} t={t} disabled={!!busy || !!ask} onChoice={(choice) => setPicked((now) => now && { ...now, choice })} onCompare={onCompareChange} />
          </div>
        )}
        {changes && (isList || changes.outside.length > 0) && (
          <div className="mt-1.5 space-y-0.5 text-detail text-muted-foreground">
            {isList && changes.more > 0 && <p>{own.moreFiles(changes.more)}</p>}
            {isList && changes.others > 0 && <p>{own.otherFiles(changes.others)}</p>}
            {isList && isLeftOut && state.blocked === 'IGNORED' && <p>{report.fileName}{lang === 'fr' ? ' : ' : ': '}{problemText(t, state.blocked)}</p>}
            {[...outside].map(([key, { file, reason, by }]) => <p key={key} className="break-words">{fill(own.outside[reason], { file, names: by.join(', ') })}</p>)}
          </div>
        )}
        {reading === 'now' && <p role="status" className="mt-2 flex items-center gap-2 text-detail text-muted-foreground"><Spinner />{own.changesLoading}</p>}
        {reading === 'failed' && <p role="status" className="mt-2 text-detail text-warning">{seen ? own.changesOld : own.changesFailed}</p>}
        <form className="mt-2.5 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (canCommit) void commit(); }}>
          <Input aria-label={own.message} placeholder={own.messagePlaceholder} value={message} disabled={!!busy || !!ask} onChange={(e) => setDraft({ ...draft, message: e.target.value })} className="min-w-48 flex-1" />
          <Button type="submit" variant="primary" size="sm" disabled={!!busy || !canCommit}>
            {busy === 'commit' ? <Spinner /> : <GitCommitHorizontal aria-hidden />}{busy === 'commit' ? own.committing : isList && files.length ? (mustSave ? own.saveCommitFiles : own.commitFiles)(files.length) : mustSave ? own.saveCommit : own.commit}
          </Button>
        </form>
        {wait && <p role="status" className="mt-2 text-detail text-muted-foreground">{wait === 'checking' ? own.checking : own.stopping}</p>}
        {blocked && !busy && !ask && <p role="status" className="mt-2 text-detail text-muted-foreground">{problemText(t, blocked)}</p>}
        {isList && !blocked && !busy && !files.length && <p role="status" className="mt-2 text-detail text-muted-foreground">{own.tickOne}</p>}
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
            <p className="break-words">{ask.files ? own.secretsAskMany : fill(ask.what === 'allowSecrets' ? own.secretsAsk : own.programsAsk, { names: ask.names.join(', ') })}</p>
            {ask.files && (
              <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">
                {ask.files.map((f) => <li key={f.path} className="break-words"><span className="font-medium">{f.path}</span>{lang === 'fr' ? ' : ' : ': '}{f.names.map((name) => name || own.secretsInFile).join(', ')}</li>)}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button ref={cancel} variant="outline" size="sm" disabled={!!busy} onClick={() => setDraft({ ...draft, question: null })}>{t.cancel}</Button>
              <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => void send(ask.order, { ...ask.allowed, [ask.what]: true })}>{ask.what === 'allowSecrets' ? own.secretsYes : own.programsYes}</Button>
            </div>
          </div>
        )}
        {refusal && refusal.code !== blocked && (
          <InlineAlert className="mt-2.5" title={problemText(t, refusal.code)}>
            {NAMED.includes(refusal.code) && !!refusal.paths?.length && <p className="mt-1 max-h-40 overflow-y-auto break-words font-medium">{refusal.paths.join(', ')}</p>}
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

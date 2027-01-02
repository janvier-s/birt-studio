// Timeline adapted from Oleafly (src/components/editor/VersioningModal.tsx and CheckpointsPanel.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, Check, ExternalLink, Files, GitBranch, GitCommitHorizontal, Waypoints, GitCompare, HardDrive, MoreHorizontal, Pencil, RefreshCw, RotateCcw, Save, Search, Settings, Trash2, TriangleAlert, X } from 'lucide-react';
import { api, type ApiError } from '../api';
import type { Lang, Messages } from '../i18n';
import type { ReportSnapshot } from '../types';
import { cn } from '../lib/cn';
import { useCodeOptions } from '../lib/code-options';
import { fill } from '../lib/data-text';
import { NO_VIEW, shareProblem, type ShareView } from '../lib/git-share';
import { useCodeTheme } from '../lib/look';
import { agoText, blobOf, byDay, clock, problemText, sizeText, summaryLines, VERSIONS_CHANGED, versionTitle, type BothSides, type GitChange, type ReportCommit, type SavedVersion, type VersionList, type VersionSummary } from '../lib/versions';
import { CodeDiff } from './CodeDiff';
import { GitTab, keepMessage, keptDraft, type CommitDraft, type Picked } from './GitTab';
import { Modal } from './Modal';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { EmptyState, LoadingState } from './ui/empty';
import { Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { Menu } from './ui/menu';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { SegmentedControl } from './ui/segmented-control';
import { Spinner } from './ui/spinner';

interface Props {
  report: Pick<ReportSnapshot, 'path' | 'fileName' | 'xml' | 'needsSave'>;
  /** Not saved, or typed and not applied yet */
  dirty: boolean;
  lang: Lang;
  t: Messages;
  /** Applies what is typed and not in the BIRT yet. False when something could not be: nothing may be replaced then. */
  onReady: () => Promise<boolean>;
  /** Puts this text in the place of the BIRT on screen, as an edit that can be undone */
  onRestore: (xml: string) => Promise<void>;
  /** Writes the file. False when it could not, or when the user has a question to answer first */
  onSave: () => Promise<boolean>;
  /** Reads the file again: Git has just replaced it */
  onReload: () => Promise<void>;
  /** Types a command in the terminal, for the user to run */
  onCommand: (command: string) => void;
  onSettings: () => void;
  onClose: () => void;
}

type Asked = { id: string; what: 'restore' | 'remove' | 'name' } | null;
type Seen = { xml: string; current: string; summary: VersionSummary | null; /** A password changed: it is not in the texts */ hidden?: boolean };
type Compared = { version: SavedVersion | ReportCommit; change?: undefined; seen: Seen | null } | { change: GitChange; version?: undefined; seen: Seen | null } | { side: BothSides; change?: undefined; version?: undefined; seen: Seen | null };

export default function VersionsDialog({ report, dirty, lang, t, onReady, onRestore, onSave, onReload, onCommand, onSettings, onClose }: Props) {
  const own = t.versions;
  const [all, setAll] = useState<VersionList | null>(null);
  const [now, setNow] = useState(Date.now());
  const [currentBlob, setCurrentBlob] = useState('');
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState('');
  const [asked, setAsked] = useState<Asked>(null);
  const [naming, setNaming] = useState<string | null>(null); // The name of the version to save, while it is typed
  const [compared, setCompared] = useState<Compared | null>(null);
  const [source, setSource] = useState<'local' | 'git'>('local');
  const [query, setQuery] = useState('');
  const [named, setNamed] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef(0);
  const local = source === 'local';
  const root = useRef<HTMLDivElement>(null);
  const { path } = report;
  const [draft, showDraft] = useState<CommitDraft>(() => keptDraft(path)); // Kept here: a comparison takes the place of the tab
  const [picked, setPicked] = useState<Picked | null>(null); // Here for the same reason
  const [shared, setShared] = useState<ShareView>(NO_VIEW); // And this too
  const setDraft = (next: CommitDraft) => {
    keepMessage(path, next.message);
    showDraft(next);
  };

  const load = useCallback(async () => {
    const number = ++request.current;
    try {
      const data = await api.versions(path);
      if (number !== request.current) return;
      setAll(data);
      setNow(Date.now());
    } catch (e) {
      if (number === request.current) setFailed(problemText(t, (e as ApiError).code));
    }
  }, [path, t]);
  useEffect(() => void load(), [load]);
  const repository = all?.repository;
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const again = (event: Event) => {
      const report = (event as CustomEvent).detail?.report;
      if (!report || report === path) void load();
    };
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    addEventListener(VERSIONS_CHANGED, again);
    return () => {
      clearInterval(timer);
      removeEventListener(VERSIONS_CHANGED, again);
    };
  }, [load, path]);
  useEffect(() => {
    let mine = true;
    void blobOf(report.xml).then((blob) => mine && setCurrentBlob(blob));
    return () => void (mine = false);
  }, [report.xml]);

  // The menu gives the focus back to its button when it closes: the question takes it after that
  useEffect(() => {
    if (!asked) return;
    const timer = setTimeout(() => root.current?.querySelector<HTMLElement>('[data-first]')?.focus(), 60);
    return () => clearTimeout(timer);
  }, [asked]);

  async function run(what: string, work: () => Promise<unknown>) {
    if (busy) return;
    setBusy(what);
    setFailed('');
    setNotice('');
    try {
      await work();
    } catch (e) {
      setFailed(problemText(t, (e as ApiError).code));
    } finally {
      setBusy('');
    }
  }
  /** What is typed in the code belongs to the state of now */
  const whenReady = async (work: () => Promise<unknown>) => {
    if (await onReady()) await work();
    else setFailed(own.notReady);
  };
  const saveNow = () => run('save', () => whenReady(async () => {
    const saved = await api.saveVersion(naming ?? '');
    setNotice(saved.isNew ? own.saved : own.kept);
    setQuery('');
    setNamed(false);
    setNaming(null);
    await load();
  }));
  const restore = (v: SavedVersion | ReportCommit) => run(`restore ${v.id}`, () => whenReady(async () => {
    const { xml } = await ('kind' in v ? api.restoreVersion : api.restoreCommit)(v.id);
    await onRestore(xml);
    onClose();
  }));
  const rename = (v: SavedVersion, name: string) => run('name', async () => {
    await api.nameVersion(v.id, name);
    setAsked(null);
    await load();
  });
  const remove = (v: SavedVersion) => run('remove', async () => {
    await api.deleteVersion(path, v.id);
    setAsked(null);
    await load();
  });
  async function compare(version: SavedVersion | ReportCommit) {
    setAsked(null);
    setFailed('');
    const pending = { version, seen: null };
    setCompared(pending);
    try {
      if (!(await onReady())) {
        setCompared(null);
        setFailed(own.notReady);
        return;
      }
      const seen = 'kind' in version ? await api.compareVersion(path, version.id) : await api.compareCommit(path, version.id);
      setCompared((c) => (c === pending ? { version, seen } : c));
    } catch (e) {
      setCompared((c) => (c === pending ? null : c));
      setFailed(problemText(t, (e as ApiError).code));
    }
  }

  /** A report of the list of the Git tab, from the last commit to its file. It may not be the open one. */
  async function compareChange(change: GitChange) {
    setFailed('');
    const pending: Compared = { change, seen: null };
    setCompared(pending);
    try {
      const seen = await api.compareChange(path, change.path);
      setCompared((c) => (c === pending ? { change, seen } : c));
    } catch (e) {
      setCompared((c) => (c === pending ? null : c));
      setFailed(problemText(t, (e as ApiError).code));
    }
  }

  /** The two versions of a report that this side and the team changed, both from Git */
  async function compareSides(side: BothSides) {
    setFailed('');
    const pending: Compared = { side, seen: null };
    setCompared(pending);
    try {
      const { mine, theirs, summary, hidden } = await api.compareSides(path, side.path);
      setCompared((c) => (c === pending ? { side, seen: { xml: mine, current: theirs, summary, hidden } } : c));
    } catch (e) {
      setCompared((c) => (c === pending ? null : c));
      setFailed(shareProblem(t, 'receive', (e as ApiError).code));
    }
  }

  /** Escape leaves the smallest thing first: a question, a name, the comparison, and only then the window */
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !(asked || draft.question || shared.question || shared.panel || naming !== null || compared || query || busy)) return false;
    e.preventDefault();
    e.stopPropagation();
    if (busy) return true;
    if (asked) setAsked(null);
    else if (draft.question && !compared) setDraft({ ...draft, question: null });
    else if (shared.question && !compared) setShared({ ...shared, question: null });
    else if (naming !== null) setNaming(null);
    else if (compared) setCompared(null);
    else if (shared.panel) setShared({ ...shared, panel: null });
    else setQuery('');
    root.current?.focus();
    return true;
  };

  const restoreQuestion = (v: SavedVersion | ReportCommit) => (
    <div role="status" className="mt-2 rounded-control border border-border bg-fill px-3 py-2">
      <p>{own.restoreAsk}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button variant="primary" size="sm" data-first disabled={!!busy} onClick={() => void restore(v)}>{busy.startsWith('restore') ? <Spinner /> : <RotateCcw aria-hidden />}{own.restoreYes}</Button>
        <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => setAsked(null)}>{t.cancel}</Button>
      </div>
    </div>
  );

  const entry = (v: SavedVersion) => {
    const title = versionTitle(v, lang, t);
    const isCurrent = v.blob === currentBlob;
    const question = asked?.id === v.id ? asked.what : null;
    const kind = fill(own.kinds[v.kind], { from: v.from });
    const ago = agoText(v.at, now, lang, t);
    const Marker = v.errors ? TriangleAlert : isCurrent ? Check : v.name ? Bookmark : v.kind === 'restore' ? RotateCcw : GitCommitHorizontal;
    return (
      <li key={v.id} data-version={v.id} aria-current={isCurrent || undefined} className={cn('relative rounded-control py-3 pl-10 pr-2 hover:bg-fill before:absolute before:left-[15px] before:top-6 before:h-full before:w-px before:bg-border last:before:hidden', isCurrent && 'bg-primary/5')}>
        <span aria-hidden className={cn('absolute left-1.5 top-3 flex size-5 items-center justify-center rounded-full', v.errors ? 'bg-raised text-warning' : isCurrent ? 'bg-primary text-primary-foreground' : v.name ? 'bg-raised text-link' : 'bg-raised text-muted-foreground')}>
          <Marker className="size-3.5" />
        </span>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <div className="min-w-36 flex-1 sm:min-w-48">
            {question === 'name' ? (
              <NameField label={own.nameLabel} placeholder={own.namePlaceholder} first={v.name} busy={!!busy} save={own.rename} cancel={t.cancel} onSave={(name) => void rename(v, name)} onCancel={() => setAsked(null)} />
            ) : (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="min-w-0 break-words text-ui font-semibold">{v.name || kind}</span>
                {isCurrent && <Badge tone="accent">{own.current}</Badge>}
                {v.errors && <Badge tone="warning">{own.errors}</Badge>}
              </div>
            )}
            <time dateTime={new Date(v.at).toISOString()} className="mt-0.5 block break-words text-detail tabular-nums text-muted-foreground">
              {[clock(v.at, lang), ago, v.name && kind, sizeText(v.bytes, lang)].filter(Boolean).join(' · ')}
            </time>
            {v.summary ? <Summary summary={v.summary} lang={lang} t={t} /> : v.kind !== 'copy' && <p className="mt-1 text-detail text-muted-foreground">{own.first}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {!isCurrent && (
              <>
                <Button variant="outline" size="sm" aria-label={fill(own.compareFor, { name: title })} disabled={!!busy} onClick={() => void compare(v)}><GitCompare aria-hidden />{own.compare}</Button>
                <Button variant="ghost" size="sm" aria-label={fill(own.restoreFor, { name: title })} aria-expanded={question === 'restore'} disabled={!!busy} onClick={() => setAsked({ id: v.id, what: 'restore' })}><RotateCcw aria-hidden /><span className="max-[24rem]:hidden">{own.restore}</span></Button>
              </>
            )}
            <Menu
              trigger={<IconButton label={fill(own.more, { name: title })} disabled={!!busy}><MoreHorizontal aria-hidden /></IconButton>}
              entries={[
                { id: 'name', label: v.name ? own.renameAgain : own.rename, icon: <Pencil aria-hidden />, onSelect: () => setAsked({ id: v.id, what: 'name' }) },
                ...(v.name ? [{ id: 'unname', label: own.unname, icon: <X aria-hidden />, onSelect: () => void rename(v, '') }] : []),
                { id: 'remove', label: own.remove, icon: <Trash2 aria-hidden />, danger: true, dividerBefore: true, onSelect: () => setAsked({ id: v.id, what: 'remove' }) },
              ]}
            />
          </div>
        </div>
        {question === 'restore' && restoreQuestion(v)}
        {question === 'remove' && (
          <div role="status" className="mt-2 flex flex-wrap items-center gap-1.5 rounded-control border border-destructive/40 bg-destructive/5 px-3 py-2">
            <span className="min-w-40 flex-1">{own.removeAsk}</span>
            <Button variant="destructive" size="sm" data-first disabled={!!busy} onClick={() => void remove(v)}>{own.removeYes}</Button>
            <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => setAsked(null)}>{t.cancel}</Button>
          </div>
        )}
      </li>
    );
  };

  const search = query.trim().toLocaleLowerCase(lang);
  const matches = (...words: string[]) => words.join(' ').toLocaleLowerCase(lang).includes(search);
  const noMatches = (
    <EmptyState className="min-h-44" title={own.noMatches} icon={<Search />}>
      <Button variant="outline" size="sm" onClick={() => { setNamed(false); setQuery(''); }}>{own.clear}</Button>
    </EmptyState>
  );

  const body = () => {
    if (!all) return failed ? null : <LoadingState className="h-40" label={own.loading} />;
    if (!all.git) return (
      <EmptyState className="min-h-60" icon={<GitBranch />} title={own.noGit} description={own.noGitHint}>
        <div className="flex gap-2">
          <Button variant="outline" asChild><a href="https://git-scm.com/downloads" target="_blank" rel="noreferrer"><ExternalLink aria-hidden />{own.getGit}</a></Button>
          <Button variant="primary" onClick={() => void load()}><RefreshCw aria-hidden />{own.retry}</Button>
        </div>
      </EmptyState>
    );
    if (!local) return (
      <GitTab report={report} dirty={dirty} list={all} lang={lang} t={t} now={now} busy={busy} draft={draft} setDraft={setDraft} picked={picked} setPicked={setPicked} matches={matches} noMatches={search ? noMatches : null}
        run={run} whenReady={whenReady} onFailed={setFailed} onNotice={setNotice} onChanged={load} onSave={onSave} shared={shared} setShared={setShared} onReload={onReload} onCompareSides={(side) => void compareSides(side)} onCommand={onCommand} onCompare={(v) => void compare(v)} onCompareChange={(change) => void compareChange(change)}
        asked={asked?.what === 'restore' ? asked.id : null} onAsk={(v) => setAsked({ id: v.id, what: 'restore' })} question={restoreQuestion} />
    );
    const rows = all.versions.filter((v) => (!named || v.name) && (!search || matches(
      versionTitle(v, lang, t), fill(own.kinds[v.kind], { from: v.from }), ...(v.summary ? summaryLines(v.summary, lang, t).flat() : []),
    )));
    const latest = all.versions[0];
    const pending = all.pending && latest && !named && !search ? all.pending : null;
    return (
      <>
        {all.versions.length === 0 && <EmptyState className="min-h-44" icon={<Files />} title={own.empty} description={all.auto ? own.emptyHint : own.emptyHintOff} />}
        {all.versions.length > 0 && !rows.length && noMatches}
        {pending && (
          <section aria-label={own.unsaved} className="mb-3">
            <ol>
              <li className="relative rounded-control border border-primary/30 bg-primary/5 py-3 pl-10 pr-2">
                <span aria-hidden className="absolute left-1.5 top-3 flex size-5 items-center justify-center rounded-full bg-raised text-link">
                  <Pencil className="size-3.5" />
                </span>
                <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                  <div className="min-w-36 flex-1 sm:min-w-48">
                    <span className="block break-words text-ui font-semibold">{own.unsaved}</span>
                    <time dateTime={new Date(latest.at).toISOString()} className="mt-0.5 block break-words text-detail tabular-nums text-muted-foreground">
                      {fill(own.sinceLast, { time: clock(latest.at, lang) })}
                    </time>
                    <Summary summary={pending} lang={lang} t={t} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button variant="outline" size="sm" aria-label={fill(own.compareFor, { name: versionTitle(latest, lang, t) })} disabled={!!busy} onClick={() => void compare(latest)}>
                      <GitCompare aria-hidden />{own.compare}
                    </Button>
                  </div>
                </div>
              </li>
            </ol>
          </section>
        )}
        <div role="group" aria-label={own.list}>
          {byDay(rows, now, lang, t).map(({ day, versions }) => (
            <section key={day} aria-label={day} className="mb-3">
              <h3 className={cn(SECTION_TITLE_CLASS, 'mb-1 flex items-center gap-2 text-muted-foreground')}>{day}<Badge>{versions.length}</Badge></h3>
              <ol>
                {versions.map(entry)}
              </ol>
            </section>
          ))}
        </div>
        {all.lost.length > 0 && (
          <details className="mt-2 rounded-card border border-border bg-background px-3 py-2">
            <summary className="cursor-pointer font-medium">{own.lostTitle}</summary>
            <p className="mt-1 text-detail text-muted-foreground">{own.lostHint}</p>
            <ul className="mt-2 divide-y divide-border">
              {all.lost.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 py-1.5">
                  <span className="min-w-40 flex-1"><span className="block break-words">{r.name}</span><span className="block select-text break-all text-detail text-muted-foreground">{r.path} · {own.lostLine(r.count)}</span></span>
                  <Button variant="outline" size="sm" aria-label={`${own.lostTake}: ${r.name}`} disabled={!!busy} onClick={() => void run('adopt', async () => { await api.adoptVersions(r.id); await load(); })}>{own.lostTake}</Button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </>
    );
  };

  const isVersion = compared?.version && 'kind' in compared.version;
  const nameOf = (file: string) => file.slice(file.lastIndexOf('/') + 1);
  const heading = !compared ? own.title : 'side' in compared
    ? fill(own.share.sidesCompared, { name: nameOf(compared.side.path) })
    : compared.change
    ? fill(own.changeTitle, { name: compared.change.path.slice(compared.change.path.lastIndexOf('/') + 1) })
    : 'kind' in compared.version
    ? fill(own.compareTitle, { name: versionTitle(compared.version, lang, t) })
    : fill(own.gitTitle, { name: compared.version.id.slice(0, 8) });
  const placeholder = local ? own.search : own.searchGit;
  return (
    <Modal label={own.open} onClose={onClose} onKey={onKey} closeOnBackdrop={!busy && naming === null && asked === null && draft.message === null && !draft.question && !shared.question && !shared.panel}>
      <div ref={root} tabIndex={-1} className={cn('flex h-[min(44rem,100%)] w-full flex-col overflow-hidden rounded-dialog border border-border bg-raised text-dense text-foreground shadow-float outline-none', compared ? 'max-w-5xl' : 'max-w-3xl')}>
        <header className="flex shrink-0 items-center gap-2.5 border-b border-border py-2.5 pl-3 pr-2">
          {compared ? (
            <IconButton label={own.back} disabled={!!busy} autoFocus onClick={() => { setAsked(null); setCompared(null); }}><ArrowLeft aria-hidden /></IconButton>
          ) : (
            <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-card bg-primary/10 text-link"><Waypoints className="size-4" /></span>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-ui font-semibold" title={heading}>{heading}</h2>
            <p className="truncate text-detail text-muted-foreground" title={path}>{compared && 'side' in compared ? compared.side.path : compared?.change?.path ?? report.fileName}</p>
          </div>
          {!compared && all?.git && <IconButton label={own.refresh} disabled={!!busy} onClick={() => void run('refresh', load)}><RefreshCw className={cn(busy === 'refresh' && 'animate-spin')} aria-hidden /></IconButton>}
          <IconButton label={own.settings} disabled={!!busy} onClick={onSettings}><Settings aria-hidden /></IconButton>
          <IconButton label={t.closeDialog} disabled={!!busy} onClick={onClose}><X aria-hidden /></IconButton>
        </header>

        {!compared && all?.git && naming === null && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            <SegmentedControl label={own.source} value={source} options={[
              { value: 'local', label: own.local, icon: <HardDrive aria-hidden /> },
              { value: 'git', label: own.git, icon: <GitBranch aria-hidden /> },
            ]} onValueChange={(next) => {
              if (busy || source === next) return;
              setAsked(null);
              setQuery('');
              setNotice('');
              setFailed('');
              setSource(next);
            }} />
            {(local ? !!all.versions.length : repository && repository.state !== 'new') && (
              <div className="relative min-w-36 flex-1">
                <Search aria-hidden className="pointer-events-none absolute left-2 top-1.5 size-4 text-muted-foreground" />
                <Input type="search" aria-label={placeholder} placeholder={placeholder} value={query} className="pl-7" disabled={!!busy} onChange={(e) => { setAsked(null); setQuery(e.target.value); }} />
              </div>
            )}
            {local && !!all.versions.length && <IconButton label={own.named} pressed={named} disabled={!!busy} onClick={() => { setAsked(null); setNamed(!named); }}><Bookmark aria-hidden className={cn(named && 'fill-current text-link')} /></IconButton>}
            {local && <Button variant="primary" size="sm" className="ml-auto" disabled={!!busy} onClick={() => { setAsked(null); setNaming(''); }}><Save aria-hidden />{own.save}</Button>}
          </div>
        )}
        {naming !== null && !compared && (
          <form className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-fill px-3 py-2" onSubmit={(e) => { e.preventDefault(); void saveNow(); }}>
            <Input autoFocus aria-label={own.nameLabel} placeholder={own.namePlaceholder} maxLength={80} value={naming} disabled={!!busy} onChange={(e) => setNaming(e.target.value)} className="min-w-48 flex-1" />
            <Button type="submit" variant="primary" size="sm" disabled={!!busy}>{busy === 'save' ? <Spinner /> : <Save aria-hidden />}{busy === 'save' ? own.saving : own.confirmSave}</Button>
            <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => setNaming(null)}>{t.cancel}</Button>
          </form>
        )}
        {failed && <InlineAlert className="mx-3 mt-3 shrink-0" title={failed} actions={!all && <Button variant="outline" size="sm" onClick={() => { setFailed(''); void load(); }}>{own.retry}</Button>} />}
        {notice && !failed && !compared && <p role="status" className="flex shrink-0 items-center gap-1 px-4 pt-3 text-success"><Check aria-hidden className="size-4" />{notice}</p>}

        {compared ? (
          compared.seen ? (
            <>
              <div className="max-h-[45%] shrink-0 overflow-y-auto border-b border-border px-4 py-3">
                {'side' in compared ? (
                  <>
                    {compared.seen.summary && <Summary summary={compared.seen.summary} lang={lang} t={t} />}
                    {compared.seen.hidden && <p className="mt-1">{own.changeSecret}</p>}
                    <p className="mt-1 text-detail text-muted-foreground">{!compared.seen.summary ? own.share.sidesDeleted : compared.seen.xml === compared.seen.current ? !compared.seen.hidden && own.share.sidesSame : own.share.sidesLegend}</p>
                  </>
                ) : compared.change ? (
                  <>
                    <Summary summary={compared.seen.summary!} lang={lang} t={t} />
                    {compared.seen.hidden && <p className="mt-1">{own.changeSecret}</p>}
                    <p className="mt-1 text-detail text-muted-foreground">{compared.seen.xml === compared.seen.current ? !compared.seen.hidden && own.changeSame : own.changeLegend}</p>
                  </>
                ) : compared.seen.xml === compared.seen.current ? <p>{own.compareSame}</p> : (
                  <>
                    <Summary summary={compared.seen.summary!} lang={lang} t={t} would />
                    <p className="mt-1 text-detail text-muted-foreground">{isVersion ? own.compareLegend : own.gitLegend}</p>
                    {asked?.what === 'restore' ? restoreQuestion(compared.version) : (
                      <Button className="mt-2" variant="outline" size="sm" disabled={!!busy} onClick={() => setAsked({ id: compared.version.id, what: 'restore' })}><RotateCcw aria-hidden />{own.restore}</Button>
                    )}
                  </>
                )}
              </div>
              {compared.seen.xml !== compared.seen.current && <Difference {...(!compared.version ? { from: compared.seen.xml, to: compared.seen.current } : { from: compared.seen.current, to: compared.seen.xml })} folded={own.folded} />}
            </>
          ) : <LoadingState label={own.comparing} />
        ) : (
          <div key={source} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {all?.git && local && <div className="mb-4 flex flex-wrap items-center gap-2 text-detail text-muted-foreground">
              <Badge tone={all.auto ? 'success' : 'neutral'}>{all.auto ? own.auto : own.off}</Badge>
              <p className="min-w-40 flex-1">{all.auto ? own.intro : own.introOff}</p>
            </div>}
            {body()}
          </div>
        )}

        {!compared && all?.git && local && (
          <footer className="flex shrink-0 items-center gap-2 border-t border-border bg-background px-4 py-2 text-detail text-muted-foreground">
            <HardDrive aria-hidden className="size-3.5 shrink-0" />
            <p className="flex-1">{own.private}</p>
            <span className="shrink-0">{own.lostLine(all.versions.length)}</span>
          </footer>
        )}
      </div>
    </Modal>
  );
}

function Summary({ summary, lang, t, would }: { summary: VersionSummary; lang: Lang; t: Messages; would?: boolean }) {
  return (
    <ul className="mt-1 space-y-0.5">
      {summaryLines(summary, lang, t, would).map(([what, words]) => (
        <li key={what} className="break-words">{what && <span className={cn('mr-1.5 font-medium', what === t.versions.added ? 'text-success' : what === t.versions.removed ? 'text-destructive' : 'text-link')}>{what}</span>}{words}</li>
      ))}
    </ul>
  );
}

function Difference({ from, to, folded }: { from: string; to: string; folded: Record<string, string> }) {
  const theme = useCodeTheme();
  const options = useCodeOptions();
  return <CodeDiff original={from} modified={to} language="xml" theme={theme} options={options} folded={folded} />;
}

function NameField({ label, placeholder, first, busy, save, cancel, onSave, onCancel }: { label: string; placeholder: string; first: string; busy: boolean; save: string; cancel: string; onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(first);
  return (
    <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); onSave(name); }}>
      <Input data-first aria-label={label} placeholder={placeholder} maxLength={80} value={name} disabled={busy} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1" />
      <IconButton type="submit" label={save} disabled={busy}><Check aria-hidden /></IconButton>
      <IconButton label={cancel} disabled={busy} onClick={onCancel}><X aria-hidden /></IconButton>
    </form>
  );
}

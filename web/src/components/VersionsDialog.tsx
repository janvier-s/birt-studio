// Timeline adapted from Oleafly (src/components/editor/VersioningModal.tsx and CheckpointsPanel.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ExternalLink, GitBranch, GitCompare, History, MoreHorizontal, Pencil, RefreshCw, RotateCcw, Save, Settings, Trash2, X } from 'lucide-react';
import { api, type ApiError } from '../api';
import type { Lang, Messages } from '../i18n';
import type { ReportSnapshot } from '../types';
import { cn } from '../lib/cn';
import { useCodeOptions } from '../lib/code-options';
import { fill } from '../lib/data-text';
import { useCodeTheme } from '../lib/look';
import { agoText, blobOf, byDay, clock, problemText, sizeText, summaryLines, VERSIONS_CHANGED, versionTitle, type SavedVersion, type VersionList, type VersionSummary } from '../lib/versions';
import { CodeDiff } from './CodeDiff';
import { Modal } from './Modal';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { EmptyState, LoadingState } from './ui/empty';
import { Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { Menu } from './ui/menu';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { Spinner } from './ui/spinner';

interface Props {
  report: Pick<ReportSnapshot, 'path' | 'fileName' | 'xml'>;
  lang: Lang;
  t: Messages;
  /** Applies what is typed and not in the BIRT yet. False when something could not be: nothing may be replaced then. */
  onReady: () => Promise<boolean>;
  /** Puts this text in the place of the BIRT on screen, as an edit that can be undone */
  onRestore: (xml: string) => Promise<void>;
  onSettings: () => void;
  onClose: () => void;
}

type Asked = { id: string; what: 'restore' | 'remove' | 'name' } | null;
type Compared = { version: SavedVersion; seen: { xml: string; current: string; summary: VersionSummary } | null };

export default function VersionsDialog({ report, lang, t, onReady, onRestore, onSettings, onClose }: Props) {
  const own = t.versions;
  const [all, setAll] = useState<VersionList | null>(null);
  const [now, setNow] = useState(Date.now());
  const [currentBlob, setCurrentBlob] = useState('');
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState('');
  const [asked, setAsked] = useState<Asked>(null);
  const [naming, setNaming] = useState<string | null>(null); // The name of the version to save, while it is typed
  const [compared, setCompared] = useState<Compared | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const { path } = report;

  const load = useCallback(async () => {
    try {
      setAll(await api.versions(path));
      setNow(Date.now());
    } catch (e) {
      setFailed(problemText(t, (e as ApiError).code));
    }
  }, [path, t]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    const again = () => void load();
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    addEventListener(VERSIONS_CHANGED, again);
    return () => {
      clearInterval(timer);
      removeEventListener(VERSIONS_CHANGED, again);
    };
  }, [load]);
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
    await api.saveVersion(naming ?? '');
    setNaming(null);
    await load();
  }));
  const restore = (v: SavedVersion) => run(`restore ${v.id}`, () => whenReady(async () => {
    const { xml } = await api.restoreVersion(v.id);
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
  async function compare(version: SavedVersion) {
    setAsked(null);
    setFailed('');
    setCompared({ version, seen: null });
    try {
      const seen = await api.compareVersion(path, version.id);
      setCompared((c) => (c?.version.id === version.id ? { version, seen } : c));
    } catch (e) {
      setCompared(null);
      setFailed(problemText(t, (e as ApiError).code));
    }
  }

  /** Escape leaves the smallest thing first: a question, a name, the comparison, and only then the window */
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !(asked || naming !== null || compared)) return false;
    e.preventDefault();
    e.stopPropagation();
    if (asked) setAsked(null);
    else if (naming !== null) setNaming(null);
    else setCompared(null);
    root.current?.focus();
    return true;
  };

  const restoreQuestion = (v: SavedVersion) => (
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
    return (
      <li key={v.id} data-version={v.id} aria-current={isCurrent || undefined} className="relative rounded-control py-2.5 pl-9 pr-2 hover:bg-fill">
        <span aria-hidden className={cn('absolute left-[7px] top-3 z-10 flex size-[18px] items-center justify-center rounded-full border-2 border-raised', v.errors ? 'bg-warning' : 'bg-success')}>
          <Check className="size-2.5 text-background" strokeWidth={4} />
        </span>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <div className="min-w-48 flex-1">
            {question === 'name' ? (
              <NameField label={own.nameLabel} placeholder={own.namePlaceholder} first={v.name} busy={!!busy} save={own.rename} cancel={t.cancel} onSave={(name) => void rename(v, name)} onCancel={() => setAsked(null)} />
            ) : (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="min-w-0 break-words font-medium text-foreground">{title}</span>
                {isCurrent && <Badge tone="accent">{own.current}</Badge>}
                {v.errors && <Badge tone="warning">{own.errors}</Badge>}
                <time dateTime={new Date(v.at).toISOString()} className="text-detail text-muted-foreground">{[v.name && clock(v.at, lang), ago].filter(Boolean).join(' · ')}</time>
              </div>
            )}
            <div className="mt-0.5 text-detail text-muted-foreground">
              {kind && <p>{kind}</p>}
              {v.summary ? <Summary summary={v.summary} lang={lang} t={t} /> : v.kind !== 'copy' && <p>{own.first}</p>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!isCurrent && (
              <>
                <Button variant="ghost" size="sm" aria-label={fill(own.compareFor, { name: title })} disabled={!!busy} onClick={() => void compare(v)}><GitCompare aria-hidden />{own.compare}</Button>
                <Button variant="ghost" size="sm" aria-label={fill(own.restoreFor, { name: title })} aria-expanded={question === 'restore'} disabled={!!busy} onClick={() => setAsked({ id: v.id, what: 'restore' })}><RotateCcw aria-hidden />{own.restore}</Button>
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

  const body = () => {
    if (!all) return failed ? null : <LoadingState className="h-40" label={own.loading} />;
    if (!all.git) return (
      <EmptyState className="min-h-60" icon={<History />} title={own.noGit} description={own.noGitHint}>
        <div className="flex gap-2">
          <Button variant="outline" asChild><a href="https://git-scm.com/downloads" target="_blank" rel="noreferrer"><ExternalLink aria-hidden />{own.getGit}</a></Button>
          <Button variant="primary" onClick={() => void load()}><RefreshCw aria-hidden />{own.retry}</Button>
        </div>
      </EmptyState>
    );
    return (
      <>
        {all.versions.length === 0 && <EmptyState className="min-h-44" icon={<History />} title={own.empty} description={all.auto ? own.emptyHint : own.emptyHintOff} />}
        <div role="group" aria-label={own.list}>
          {byDay(all.versions, now, lang, t).map(({ day, versions }) => (
            <section key={day} aria-label={day} className="mb-3">
              <h3 className={cn(SECTION_TITLE_CLASS, 'mb-1 pl-9 text-muted-foreground')}>{day}</h3>
              <ol className="relative">
                {versions.length > 1 && <span aria-hidden className="absolute bottom-6 left-[15px] top-6 w-0.5 rounded-full bg-success/30" />}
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

  const shown = compared && all?.versions.find((v) => v.id === compared.version.id);
  return (
    <Modal label={own.open} onClose={onClose} onKey={onKey} closeOnBackdrop={naming === null && asked === null}>
      <div ref={root} tabIndex={-1} className={cn('flex h-[min(44rem,100%)] w-full flex-col overflow-hidden rounded-dialog border border-border bg-raised text-dense text-foreground shadow-float outline-none', compared ? 'max-w-5xl' : 'max-w-3xl')}>
        <header className="flex shrink-0 items-center gap-2.5 border-b border-border py-2.5 pl-3 pr-2">
          {compared ? (
            <IconButton label={own.back} autoFocus onClick={() => { setAsked(null); setCompared(null); }}><ArrowLeft aria-hidden /></IconButton>
          ) : (
            <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-card bg-primary/10 text-link"><History className="size-4" /></span>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-ui font-semibold">{compared ? fill(own.compareTitle, { name: versionTitle(compared.version, lang, t) }) : own.title}</h2>
            <p className="truncate text-detail text-muted-foreground" title={path}>{report.fileName}</p>
          </div>
          {!compared && all?.git && naming === null && <Button variant="primary" size="sm" disabled={!!busy} onClick={() => setNaming('')}><Save aria-hidden />{own.save}</Button>}
          <IconButton label={own.settings} onClick={onSettings}><Settings aria-hidden /></IconButton>
          <IconButton label={t.closeDialog} onClick={onClose}><X aria-hidden /></IconButton>
        </header>

        {naming !== null && !compared && (
          <form className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-fill px-3 py-2" onSubmit={(e) => { e.preventDefault(); void saveNow(); }}>
            <Input autoFocus aria-label={own.nameLabel} placeholder={own.namePlaceholder} maxLength={80} value={naming} disabled={!!busy} onChange={(e) => setNaming(e.target.value)} className="min-w-48 flex-1" />
            <Button type="submit" variant="primary" size="sm" disabled={!!busy}>{busy === 'save' ? <Spinner /> : <Save aria-hidden />}{busy === 'save' ? own.saving : own.confirmSave}</Button>
            <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => setNaming(null)}>{t.cancel}</Button>
          </form>
        )}
        {failed && <InlineAlert className="mx-3 mt-3 shrink-0" title={failed} actions={!all && <Button variant="outline" size="sm" onClick={() => { setFailed(''); void load(); }}>{own.retry}</Button>} />}

        {compared ? (
          compared.seen ? (
            <>
              <div className="max-h-[45%] shrink-0 overflow-y-auto border-b border-border px-4 py-3">
                {compared.seen.xml === compared.seen.current ? <p>{own.compareSame}</p> : (
                  <>
                    <Summary summary={compared.seen.summary} lang={lang} t={t} would />
                    <p className="mt-1 text-detail text-muted-foreground">{own.compareLegend}</p>
                    {asked?.what === 'restore' ? restoreQuestion(shown ?? compared.version) : (
                      <Button className="mt-2" variant="outline" size="sm" disabled={!!busy} onClick={() => setAsked({ id: compared.version.id, what: 'restore' })}><RotateCcw aria-hidden />{own.restore}</Button>
                    )}
                  </>
                )}
              </div>
              <Difference from={compared.seen.current} to={compared.seen.xml} folded={own.folded} />
            </>
          ) : <LoadingState label={own.comparing} />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-3">
            {all?.git && <p className="mb-3 text-detail text-muted-foreground">{all.auto ? own.intro : own.introOff}</p>}
            {body()}
          </div>
        )}

        {!compared && all?.repository && (
          <footer className="flex shrink-0 items-start gap-2 border-t border-border px-4 py-2 text-detail text-muted-foreground">
            <GitBranch aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <p>{own.repository} {all.repository.branch ? fill(own.branch, { branch: all.repository.branch }) : own.noBranch}, {own.states[all.repository.state]}.</p>
          </footer>
        )}
      </div>
    </Modal>
  );
}

function Summary({ summary, lang, t, would }: { summary: VersionSummary; lang: Lang; t: Messages; would?: boolean }) {
  return (
    <ul>
      {summaryLines(summary, lang, t, would).map(([what, words]) => (
        <li key={what} className="break-words">{what && <span className="font-medium">{what}{lang === 'fr' ? '\u00a0' : ''}: </span>}{words}</li>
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

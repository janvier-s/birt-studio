import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, CornerLeftUp, FileText, Folder, FolderSearch, Plus } from 'lucide-react';
import { api, type WorkspaceEntry, type WorkspaceFolder } from '../api';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { EmptyState, LoadingState } from './ui/empty';
import { Field, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { withKeys } from './ui/menu';
import { Select } from './ui/select';
import { TreeRow } from './ui/tree-row';
import { onTreeArrows, SidebarFilter } from './visual/OutlineTree';
import { cn, FOCUS_RING } from '../lib/cn';
import { VERSIONS_CHANGED } from '../lib/versions';
import { IS_MAC } from '../lib/keys';
import { getSetting } from '../lib/settings';
import { useKeys } from '../lib/shortcuts';
import { crumbsOf, matchesName, rootOf, splitName } from '../lib/workspace-files';
import { counted, filesProblem, workspaceFilesText } from '../lib/workspace-files-text';

interface Props {
  /** The report folders of the settings */
  folders: readonly string[];
  /** Path of the open report: the list follows it */
  openPath: string;
  /** Not saved: the marks of Git are read again once it is */
  dirty: boolean;
  /** Does the open report have changes that are not in its file? */
  hasUnsaved: () => Promise<boolean>;
  /** Asks first when the open report has unsaved changes */
  onOpen: (path: string) => void;
  onNew: () => void;
  onSearch: (dir?: string) => void;
  /** The file of the open report has another name now */
  onOpenRenamed: (path: string) => void;
  /** The file of the open report is in the trash */
  onOpenTrashed: () => void;
}

const IS_WINDOWS = /^Win/.test(navigator.platform);
const lastName = (dir: string) => dir.split(/[\\/]/).filter(Boolean).pop() ?? dir;

/** The BIRT files of the user's folders, in the side bar */
export function ReportFilesSidebar({ folders, openPath, dirty, hasUnsaved, onOpen, onNew, onSearch, onOpenRenamed, onOpenTrashed }: Props) {
  const text = workspaceFilesText();
  const keys = useKeys();
  const [list, setList] = useState<WorkspaceFolder | null>(null);
  const [problem, setProblem] = useState('');
  const [filter, setFilter] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number; entry: WorkspaceEntry } | null>(null);
  const [renaming, setRenaming] = useState<{ entry: WorkspaceEntry; stem: string; ext: string; problem: string } | null>(null);
  const [trashing, setTrashing] = useState<WorkspaceEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = useRef(0);
  const shownDir = useRef<string | undefined>(undefined);
  shownDir.current = list?.dir;
  const foldersKey = JSON.stringify(folders);

  /** Without a folder: the one of the open report */
  const load = useCallback(async (dir?: string) => {
    const turn = ++asked.current;
    try {
      const next = await api.workspaceFiles(dir, JSON.parse(foldersKey));
      if (turn !== asked.current) return;
      setList(next);
      setProblem('');
    } catch (err) {
      if (turn === asked.current) setProblem(filesProblem(err));
    }
  }, [foldersKey]);

  useEffect(() => void load(), [load, openPath]);
  // Files change outside too: the list is read again when the user comes back
  useEffect(() => {
    const again = () => void load(shownDir.current);
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, [load]);

  const [marks, setMarks] = useState<Record<string, 'changed' | 'new'>>({});
  const [commits, setCommits] = useState(0);
  useEffect(() => {
    const again = () => setCommits((n) => n + 1);
    addEventListener(VERSIONS_CHANGED, again);
    return () => removeEventListener(VERSIONS_CHANGED, again);
  }, []);
  // Once the list is shown: it never waits for Git. An answer for another folder is dropped, and an error shows nothing
  useEffect(() => {
    if (!list) return;
    let active = true;
    api.gitMarks(openPath, list.dir, JSON.parse(foldersKey)).then((found) => found.marks, () => ({})).then((found) => active && setMarks(found));
    return () => { active = false; };
  }, [list, dirty, commits, openPath, foldersKey]);

  const enter = (dir: string) => {
    setFilter('');
    void load(dir);
  };

  /** Does it, then reads the folder again. True when it worked */
  async function act(action: () => Promise<unknown>, fail: (problem: string) => void = setProblem) {
    setBusy(true);
    try {
      await action();
      await load(shownDir.current);
      return true;
    } catch (err) {
      fail(filesProblem(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function rename() {
    if (!renaming || !renaming.stem.trim() || busy) return;
    const { entry, stem, ext } = renaming;
    const fail = (message: string) => setRenaming((now) => now && { ...now, problem: message });
    if (entry.open && (await hasUnsaved())) return fail(text.renameUnsaved);
    let next = '';
    if (!(await act(async () => { next = (await api.renameWorkspaceFile(entry.path, stem.trim() + ext, folders)).path; }, fail))) return;
    setRenaming(null);
    if (entry.open) onOpenRenamed(next);
  }

  async function trash() {
    if (!trashing || busy) return;
    const entry = trashing;
    const done = await act(() => api.trashWorkspaceFile(entry.path, folders));
    setTrashing(null);
    if (done && entry.open) onOpenTrashed();
  }

  const menuItems = (entry: WorkspaceEntry): ContextMenuItem[] => [
    { label: text.open, disabled: entry.open, onClick: () => onOpen(entry.path) },
    { label: text.duplicate, dividerBefore: true, onClick: () => void act(() => api.copyWorkspaceFile(entry.path, folders, getSetting('lang'))) },
    {
      label: `${text.rename}...`,
      onClick: () => {
        const [stem, ext] = splitName(entry.name);
        setRenaming({ entry, stem, ext, problem: '' });
      },
    },
    { label: text.reveal[IS_MAC ? 'mac' : IS_WINDOWS ? 'windows' : 'other'], onClick: () => void act(() => api.revealWorkspaceFile(entry.path, folders)) },
    { label: `${text.trash}...`, danger: true, dividerBefore: true, onClick: () => setTrashing(entry) },
  ];
  const openMenu = (e: React.MouseEvent | React.KeyboardEvent, entry: WorkspaceEntry) => {
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const mouse = 'clientX' in e && (e.clientX || e.clientY);
    setMenu({ x: mouse ? (e as React.MouseEvent).clientX : box.left + 24, y: mouse ? (e as React.MouseEvent).clientY : box.bottom, entry });
  };

  const root = list && rootOf(list.dir, list.roots);
  const crumbs = list && root ? crumbsOf(list.dir, root) : [];
  const entries = (list?.entries ?? []).filter((e) => matchesName(e.name, filter));
  const firstRow = !entries.some((e) => e.open);
  const row = (entry: WorkspaceEntry, i: number): ReactNode => (
    <TreeRow
      key={entry.path}
      depth={0}
      selected={!!entry.open}
      {...(firstRow && i === 0 && { tabIndex: 0 })}
      title={marks[entry.path] ? `${entry.path}\n${text.marks[marks[entry.path]]}` : entry.path}
      icon={entry.kind === 'dir' ? <Folder className="text-muted-foreground" /> : <FileText className="text-link" />}
      label={entry.name}
      meta={entry.kind === 'dir' && entry.reportCount ? <span aria-label={counted(text.reportCount, entry.reportCount)}>{entry.reportCount}</span>
        : marks[entry.path] ? <span role="img" aria-label={text.marks[marks[entry.path]]} data-mark={marks[entry.path]} className={cn('block size-2 rounded-full', marks[entry.path] === 'new' ? 'bg-success' : 'bg-warning')} /> : undefined}
      onClick={() => (entry.kind === 'dir' ? enter(entry.path) : !entry.open && onOpen(entry.path))}
      onContextMenu={(e) => (entry.kind === 'file' ? openMenu(e, entry) : e.preventDefault())}
      onKeyDown={(e) => {
        if (entry.kind === 'file' && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) openMenu(e, entry);
      }}
    />
  );

  return (
    <>
      <div className="flex shrink-0 items-center gap-1 px-2 pt-2">
        <IconButton label={text.parent} disabled={!list?.parentDir} onClick={() => list?.parentDir && enter(list.parentDir)}>
          <CornerLeftUp aria-hidden />
        </IconButton>
        {list && root && list.roots.length > 1 ? (
          <Select className="flex-1" aria-label={text.folder} title={root} value={root} onChange={(e) => enter(e.target.value)}>
            {list.roots.map((dir) => <option key={dir} value={dir} title={dir}>{lastName(dir)}</option>)}
          </Select>
        ) : <span className="flex-1" />}
        <Button variant="outline" size="sm" title={text.newBirtTip} onClick={onNew}>
          <Plus aria-hidden />
          {text.newBirt}
        </Button>
        <IconButton label={withKeys({ label: text.searchAll, shortcut: keys('searchAll') })} onClick={() => onSearch(list?.dir)}>
          <FolderSearch aria-hidden />
        </IconButton>
      </div>
      {crumbs.length > 0 && (
        <nav aria-label={text.path} title={list!.dir} className="flex shrink-0 flex-wrap items-center px-2 pt-1 text-detail text-muted-foreground">
          {crumbs.map((crumb, i) => (
            <span key={crumb.path} className="flex min-w-0 items-center">
              {i > 0 && <ChevronRight aria-hidden className="size-3 shrink-0" />}
              <button
                type="button"
                aria-current={i === crumbs.length - 1 ? 'location' : undefined}
                onClick={() => enter(crumb.path)}
                className={cn('min-w-0 cursor-pointer truncate rounded-control px-1 hover:bg-fill hover:text-foreground', i === crumbs.length - 1 && 'font-medium text-foreground', FOCUS_RING)}
              >
                {crumb.name}
              </button>
            </span>
          ))}
        </nav>
      )}
      <SidebarFilter value={filter} onChange={setFilter} placeholder={text.filter} />
      {problem && (
        <InlineAlert title={problem} className="mx-2 mb-2 shrink-0" actions={<Button variant="outline" size="sm" onClick={() => void load(shownDir.current)}>{text.retry}</Button>} />
      )}
      <div role="tree" aria-label={text.list} aria-busy={busy} onKeyDown={onTreeArrows} className="min-h-0 flex-1 space-y-px overflow-y-auto py-0.5">
        {entries.map(row)}
        {!list && !problem && <LoadingState label={text.loading} />}
        {list && !entries.length && <EmptyState compact icon={<FileText />} title={filter ? text.noMatch : text.empty} />}
      </div>

      {createPortal(
        <>
          {menu && <ContextMenu x={menu.x} y={menu.y} title={menu.entry.name} items={menuItems(menu.entry)} onClose={() => setMenu(null)} />}
          {renaming && (
            <Dialog
              title={text.renameTitle}
              closeLabel={text.close}
              closeOnBackdrop={false}
              onClose={() => setRenaming(null)}
              className="max-w-md"
              footer={
                <>
                  <Button variant="ghost" size="sm" onClick={() => setRenaming(null)}>{text.cancel}</Button>
                  <Button variant="primary" size="sm" disabled={busy || !renaming.stem.trim()} onClick={() => void rename()}>{text.rename}</Button>
                </>
              }
            >
              <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void rename(); }}>
                <Field label={text.renameField}>
                  {(id) => (
                    <span className="flex items-center gap-2">
                      <Input
                        id={id}
                        autoFocus
                        spellCheck={false}
                        aria-invalid={!!renaming.problem}
                        value={renaming.stem}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setRenaming({ ...renaming, stem: e.target.value, problem: '' })}
                      />
                      <span className="shrink-0 text-muted-foreground">{renaming.ext}</span>
                    </span>
                  )}
                </Field>
                {renaming.problem && <p role="alert" className="text-warning">{renaming.problem}</p>}
              </form>
            </Dialog>
          )}
          {trashing && (
            <Dialog
              title={text.trashTitle}
              closeLabel={text.close}
              onClose={() => setTrashing(null)}
              className="max-w-md"
              footer={
                <>
                  <Button variant="ghost" size="sm" autoFocus onClick={() => setTrashing(null)}>{text.cancel}</Button>
                  <Button variant="destructive" size="sm" disabled={busy} onClick={() => void trash()}>{text.trash}</Button>
                </>
              }
            >
              <p className="break-words">{text.trashText.replace('{name}', () => trashing.name)}</p>
              {trashing.open && <p role="alert" className="mt-2 font-medium text-warning">{text.trashOpen}</p>}
            </Dialog>
          )}
        </>,
        document.body,
      )}
    </>
  );
}

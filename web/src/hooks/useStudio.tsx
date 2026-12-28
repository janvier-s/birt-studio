import { FILE_CHANGED } from '../components/FileChangedBar';
import { hasXmlComments } from '../lib/xml-comments';
import { type NewPage } from '../components/NewPageDialog';
import { noteAxelorReport, useAxelorVisibility } from '../lib/axelor-mode';
import { withoutAxelor } from '../lib/no-axelor-text';
import { diagnosticsText, overflowIds } from '../lib/diagnostics-text';
import { useDiagnostics } from '../lib/use-diagnostics';
import { isAxelorReport } from '../lib/form-text';
import { undeclaredParameters } from '../lib/preview';
import { renderText } from '../lib/render-text';
import { explainProblem } from '../lib/render-problems';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { meanReport, REPORT_CHANGED } from '../lib/page-key';
import { api, NOT_RENAMED, type ApiError, type InUse, type WorkspaceMatch, type WorkspaceSearchFile } from '../api';
import { databasesOf } from '../lib/database';
import type { VersionChoice, VersionNeed } from '../api';
import { getMessages } from '../i18n';
import type {
  Approval,
  BindTableColumnPayload,
  CreateDataSetPayload,
  CreateDataSourcePayload,
  DesignFileEntry,
  ElementInspector,
  ManageTableGroupPayload,
  ReportSnapshot,
} from '../types';
import { filterFiles } from '../lib/canvas';
import { elementSpot, isOutdated, moveDrafts, settleDraft, trackElements, type CodeDraft, type CodeDrafts } from '../lib/code-drafts';
import { useKeys } from '../lib/shortcuts';
import { lineOfMatch } from '../lib/workspace-files';
import { type CodePanelHandle } from '../components/CodePanel';
import { findNodeInReport } from '../components/VisualBuilder';
import type { TableOpPayload } from '../lib/table-op';
import { type PreviewState } from '../components/PreviewPanel';
import { elementReference } from '../lib/element-ref';
import { type ChatRef } from '../lib/chat-refs';
import { elementOf, surfaceOf, type Note } from '../lib/annotations';
import { multiText } from '../lib/multi-annot-text';
import type { Selection } from '../lib/multi-select';
import { elementLabel, elementName } from '../lib/element-name';
import { fill, queryReason } from '../lib/data-text';
import { isEngineDown, openProblem } from '../lib/plain-error';
import { logEvent } from '../lib/log';
import { holdReport, NOTHING, type DocChange, type OpenDoc } from '../lib/open-report';
import { REPORT_EXT_RE, saveAsPathOf, withReportExtension } from '../lib/report-path';
import { type SettingsPlace } from '../components/settings/SettingsDialog';
import { elementRef, type UiRef } from '../lib/ui-refs';
import { RUN_EVENT, typeInTerminal } from '../lib/run-in-terminal';
import { finishTour, nextTour, pausedTour, toursSeen, type TourId } from '../lib/tours';
import { GIT_PLACING, problemText, VERSIONS_CHANGED } from '../lib/versions';
import { getSetting, reportFolders, resolveTheme, useSetting } from '../lib/settings';

import { usePanelLayout } from './usePanelLayout';

function getRecentFiles(): string[] {
  try {
    const raw = localStorage.getItem('birt-studio-recent');
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** The part of the open dialog a report was opened from */
type OpenedFrom = 'recent' | 'path' | 'list';

const RECENT_DATES_KEY = 'birt-studio-recent-dates';

function getRecentDates(): Record<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_DATES_KEY) ?? '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

export const folderOf = (path: string) => path.split('/').slice(0, -1).join('/');
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function watchDark(changed: () => void) {
  darkQuery.addEventListener('change', changed);
  return () => darkQuery.removeEventListener('change', changed);
}

export const CLOSE_REPORT = Symbol('close');
type AfterSave = string | typeof CLOSE_REPORT;
type SaveChoices = { diskRevision?: string; version?: VersionChoice; next?: AfterSave };

export const describeDrafts = (drafts: CodeDraft[]) => drafts.map((d) => `#${d.id} ${d.name}`).join(', ');

export function useStudio() {
  const keys = useKeys();
  const [lang, setLang] = useSetting('lang');
  const [eclipseTerms] = useSetting('eclipseTerms');
  const [paneLabels, setPaneLabels] = useSetting('paneLabels');
  const [barMenu, setBarMenu] = useState<{ x: number; y: number } | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(() => sessionStorage.getItem('birt-studio-terminal') === 'open');
  useEffect(() => {
    // It may have been turned off in the settings since
    if (!terminalOpen) return;
    let live = true;
    const close = () => { if (live) setTerminalOpen(false); };
    api.terminal().then(({ on }) => { if (!on) close(); }, close);
    return () => { live = false; };
  }, []);
  useEffect(() => sessionStorage.setItem('birt-studio-terminal', terminalOpen ? 'open' : ''), [terminalOpen]);
  const [themeSetting, setTheme] = useSetting('theme');
  const theme = resolveTheme(themeSetting, useSyncExternalStore(watchDark, () => darkQuery.matches));
  const [savedFolders] = useSetting('folders');
  const [settingsPlace, setSettingsPlace] = useState<SettingsPlace>({ page: 'general' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  // The control an answer of the AI is asked to show (`n`: asked again)
  const [pointed, setPointed] = useState<{ what: Pick<UiRef, 'target' | 'show'>; n: number } | null>(null);
  const pointAt = (what: Pick<UiRef, 'target' | 'show'>) => setPointed((before) => ({ what, n: (before?.n ?? 0) + 1 }));
  // The elements an answer of the AI names
  const chipName = (id: number) => {
    const node = report && findNodeInReport(report, id);
    return node ? node.name || node.displayLabel || node.text?.slice(0, 30) || elementName(t, node) : null;
  };
  const showElement = (id: number) => {
    if (!report) return;
    const isData = [report.dataSources, report.dataSets, report.cubes, report.parameters].some((list) => list.some((x) => x.id === id));
    handleSelect(id);
    pointAt(elementRef(id, isData));
  };
  // A sign-in asked for the terminal of BIRT Studio
  useEffect(() => {
    const show = () => {
      setSettingsOpen(false);
      setTerminalOpen(true);
    };
    addEventListener(RUN_EVENT, show);
    return () => removeEventListener(RUN_EVENT, show);
  }, []);
  const openSettings = (place: SettingsPlace) => {
    setSettingsPlace(place);
    setSettingsOpen(true);
  };
  const [doc, drawDoc] = useState<OpenDoc | null>(null);
  const [held] = useState(() => holdReport(drawDoc));
  const refreshSeq = useRef(0);
  const inspectorSeq = useRef(0);
  const changeDoc = useCallback((about: number | undefined, change: DocChange): boolean => {
    if (!held.change(about, change)) return false;
    // A daemon read started before a local edit must not undo the edit.
    if (change.snapshot) refreshSeq.current++;
    if ('inspector' in change) inspectorSeq.current++;
    return true;
  }, [held]);
  const openDoc = useCallback((snapshot: ReportSnapshot, selected: number | null) => {
    refreshSeq.current++;
    inspectorSeq.current++;
    held.open(snapshot, selected);
    if (selected != null) api.setSelection(selected);
  }, [held]);
  /** What the engine has open now: news of the same report, or another one */
  const showCurrent = useCallback((snapshot: ReportSnapshot) => {
    const now = held.doc;
    if (now?.snapshot.path === snapshot.path) changeDoc(now.visit, { snapshot });
    else openDoc(snapshot, now?.selectedId ?? null);
    setRenderVersion((v) => v + 1);
  }, [changeDoc, openDoc]);
  const report = doc?.snapshot ?? null;
  // The functions below are about the report they were drawn with
  const visit = doc?.visit;
  const isHere = () => held.doc?.visit === visit;
  const { selectedId, manySelected, inspector, renameAsk, deleteAsk, pasteMissing, newPage } = doc ?? NOTHING;
  const setRenameAsk = (ask: OpenDoc['renameAsk']) => changeDoc(visit, { renameAsk: ask });
  const setDeleteAsk = (ask: OpenDoc['deleteAsk']) => changeDoc(visit, { deleteAsk: ask });
  const setPasteMissing = (missing: OpenDoc['pasteMissing']) => changeDoc(visit, { pasteMissing: missing });
  const setNewPage = (page: OpenDoc['newPage']) => changeDoc(visit, { newPage: page });
  const axelor = useAxelorVisibility(report?.isAxelor);
  const allWords = getMessages(lang, eclipseTerms === 'on');
  const t = axelor.forWorkspaceUi ? allWords : withoutAxelor(allWords, lang);

  const [copied, setCopied] = useState<{ id: number; path: string; copyId: string } | null>(null);
  const [renderVersion, setRenderVersion] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string>(t.connecting);
  // Until a report is open: what the start is waiting for
  const [start, setStart] = useState<'loading' | 'down' | 'none'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saveInFlight = useRef(false);
  const [birtVersion, setBirtVersion] = useState('4.26');
  const [format, setFormat] = useSetting('previewFormat');
  const [autoSetting, setAutoSetting] = useSetting('autoRender');
  const autoRender = autoSetting === 'on';
  const setAutoRender = useCallback((on: boolean) => setAutoSetting(on ? 'on' : 'off'), [setAutoSetting]);
  const [renderAsked, setRenderAsked] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [codeDirty, drawCodeDirty] = useState(false);
  const codeDirtyRef = useRef(false);
  const setCodeDirty = useCallback((dirty: boolean) => {
    codeDirtyRef.current = dirty;
    drawCodeDirty(dirty);
  }, []);
  const [codeDrafts, setCodeDrafts] = useState<CodeDrafts>([]);
  // A save lasts several requests: it reads the drafts as they are now, not as they were when it started
  const draftsRef = useRef(codeDrafts);
  const changeDrafts = useCallback((change: (drafts: CodeDrafts) => CodeDrafts) => {
    draftsRef.current = change(draftsRef.current);
    setCodeDrafts(draftsRef.current);
  }, []);
  const codePanelRef = useRef<CodePanelHandle>(null);
  const { mainRef, sidebarSlot, setSidebarSlot, narrowWindow, sidebarShown, showSidebar, visible, panelWeights, togglePanel, applyPreset, startPanelResize } = usePanelLayout(() => setStatusMsg(t.narrowPanels));

  const [pickerOpen, setPickerOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  useEffect(() => noteAxelorReport(report?.isAxelor), [report?.path, report?.isAxelor, axelor.mode]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const diagnostics = useDiagnostics(report?.path, report?.xml, axelor.forCurrentReport);
  const tooWide = useMemo(() => ({ ids: overflowIds(diagnostics.result?.findings), label: diagnosticsText(lang).tooWide }), [diagnostics.result, lang]);
  const [completedTours, setCompletedTours] = useState(() => toursSeen().done);
  const [reward, setReward] = useState<ReturnType<typeof finishTour> | null>(null);
  const dismissReward = useCallback(() => setReward(null), []);
  const [tour, setTour] = useState<TourId | null>(null);
  // The offer to resume was answered: the Help menu reads the paused tour again
  const [, refreshTours] = useReducer((n: number) => n + 1, 0);
  const upNext = nextTour(completedTours, tour ? null : pausedTour(), axelor.forWorkspaceUi);
  useEffect(() => { if (tour) dismissReward(); }, [tour, dismissReward]);
  // Above 0 when a tour is taken up again
  const [tourFrom, setTourFrom] = useState(0);
  const [tourAfterOpen, setTourAfterOpen] = useState<{ id: TourId; fromPath: string | null } | null>(null);
  /** The window that makes a new BIRT, with the template to start on */
  const [newBirt, setNewBirt] = useState<{ template?: string } | null>(null);
  /** The window that searches all the BIRT files, with the folder it was opened from */
  const [searchFrom, setSearchFrom] = useState<{ dir?: string } | null>(null);
  const matchAsked = useRef<{ name: string; match: WorkspaceMatch; query: string } | null>(null);
  const searchAll = (dir = report ? folderOf(report.path) : undefined) => setSearchFrom({ dir });
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const [saveAsFolder, setSaveAsFolder] = useState('');
  const [saveAsBrowse, setSaveAsBrowse] = useState(false);
  const saveAsPath = saveAsPathOf(saveAsFolder, saveAsName);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingOpen, setPendingOpen] = useState<AfterSave | null>(null);
  /** Another tab opened this report: ours is not the open one any more */
  const [takenOver, setTakenOver] = useState<string | null>(null);
  const opening = useRef(false);
  // A save that would erase another file, or what another program wrote. `next` is the action after saving.
  const [versionAsk, setVersionAsk] = useState<SaveChoices & { need: VersionNeed; path?: string } | null>(null);
  const [overwrite, setOverwrite] = useState<SaveChoices & { code: 'FILE_CHANGED' | 'FILE_EXISTS'; path?: string } | null>(null);
  const [defaultWorkspaceDir, setDefaultWorkspaceDir] = useState('');
  const [workspaceDir, setWorkspaceDir] = useState('');
  const [files, setFiles] = useState<DesignFileEntry[]>([]);
  const [scannedDir, setScannedDir] = useState('');
  const [fileFilter, setFileFilter] = useState('');
  const [recentFiles, setRecentFiles] = useState<string[]>(getRecentFiles);
  const [recentDates, setRecentDates] = useState<Record<string, number>>(getRecentDates);
  /** Why the last report clicked did not open, shown next to it */
  const [openError, setOpenError] = useState<{ path: string; at: OpenedFrom; text: string; detail: string } | null>(null);
  const [folderError, setFolderError] = useState('');

  const previewParameters = useMemo(
    () => (!report ? [] : isAxelorReport(report) ? [...report.parameters, ...undeclaredParameters(report.xml, report.parameters, renderText().notDeclared)] : report.parameters),
    [report],
  );
  const databases = useMemo(() => (report ? databasesOf(report) : []), [report]);
  // Without what an undo or another program took away
  const selectedIds = useMemo(() => {
    if (selectedId == null) return [];
    const left = report ? manySelected.filter((id) => id === selectedId || findNodeInReport(report, id)) : [];
    return left.includes(selectedId) ? left : [selectedId];
  }, [manySelected, selectedId, report]);
  const deletable = useMemo(
    () => selectedIds.filter((id) => {
      const node = report && findNodeInReport(report, id);
      return node && !['Cell', 'Row', 'Column', 'SimpleMasterPage'].includes(node.type);
    }),
    [selectedIds, report],
  );
  const isDirty = Boolean(report?.needsSave || codeDirty || codeDrafts.length > 0);

  useEffect(() => {
    if (report) changeDrafts((drafts) => trackElements(drafts, report.path, report.xml));
  }, [report, changeDrafts]);

  useEffect(() => {
    if (!tourAfterOpen || pickerOpen || newBirt || pendingOpen) return;
    if (report && report.path !== tourAfterOpen.fromPath) {
      if (tourAfterOpen.id === 'pdf') {
        if (format !== 'PDF') setFormat('PDF');
        if (!visible.preview) togglePanel('preview');
        setRenderAsked(true);
      }
      setTour(tourAfterOpen.id);
      setTourAfterOpen(null);
    } else if (openError) {
      setTourAfterOpen(null);
    }
  }, [tourAfterOpen, report, pickerOpen, newBirt, pendingOpen, openError, format, visible.preview]);

  const lostDrafts = useMemo(
    () => codeDrafts.filter((d) => report && (d.report !== report.path || elementSpot(report.xml, d.id) === null)),
    [codeDrafts, report],
  );

  const recordRecent = useCallback((filePath: string) => {
    setRecentFiles((prev) => {
      const next = [filePath, ...prev.filter((p) => p !== filePath)].slice(0, 8);
      localStorage.setItem('birt-studio-recent', JSON.stringify(next));
      return next;
    });
    setRecentDates((prev) => {
      const next = { ...prev, [filePath]: Date.now() };
      localStorage.setItem(RECENT_DATES_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const loadInspector = useCallback(async (id: number | null) => {
    const mine = ++inspectorSeq.current;
    const about = held.doc?.visit;
    const element = id == null ? null : await api.getElement(id).catch(() => null);
    // An answer can arrive after another element was selected: it must not show under that one
    if (mine === inspectorSeq.current && held.doc?.selectedId === id) changeDoc(about, { inspector: element });
  }, [changeDoc]);

  const select = useCallback((id: number) => {
    changeDoc(held.doc?.visit, { selectedId: id, manySelected: [] });
    api.setSelection(id);
    void loadInspector(id);
  }, [changeDoc, loadInspector]);
  const handleSelect = useCallback((id: number) => {
    if (held.doc?.visit === visit) select(id);
  }, [select, visit]);

  const scanSeq = useRef(0);
  const scanDirectory = useCallback(async (rawDir: string) => {
    const dir = rawDir.trim().replace(/^['"]|['"]$/g, '');
    if (!dir) return;
    const mine = ++scanSeq.current;
    setFolderError('');
    setWorkspaceDir(dir);
    setFileFilter('');
    try {
      const res = await api.listFiles(dir);
      if (mine !== scanSeq.current) return;
      setFiles(res.files);
      setScannedDir(dir);
    } catch (e: any) {
      if (mine !== scanSeq.current) return;
      setFiles([]);
      setScannedDir('');
      setFolderError(isEngineDown(String(e?.message)) ? t.engineDown : t.pickerBadFolder);
    }
  }, [t]);

  const openPath = useCallback(
    async (path: string, at: OpenedFrom = 'path', discardXml?: string, expectedPath = held.doc?.snapshot.path ?? null) => {
      setErrorMsg(null);
      setOpenError(null);
      setStatusMsg(`${t.opening} ${path.split('/').pop()}...`);
      connectSeq.current++;
      refreshSeq.current++;
      checkSeq.current++;
      opening.current = true;
      try {
        const snap = await api.openReport(path, expectedPath, discardXml);
        setTakenOver(null);
        const initialId = snap.body[0]?.id ?? snap.id;
        openDoc(snap, initialId);
        changeDrafts(() => []);
        setRenderVersion((v) => v + 1);
        await loadInspector(initialId);
        setStatusMsg('');
        recordRecent(snap.path);
        logEvent('info', t.journal.opened.replace('{name}', snap.fileName));
        setPickerOpen(false);
      } catch (e: any) {
        setStatusMsg('');
        if (e.code === 'UNSAVED' || e.code === 'REPORT_CHANGED') {
          const latest = await api.getReport().catch(() => null);
          if (latest) {
            if (held.doc && held.doc.snapshot.path !== latest.path) {
              setTakenOver(latest.path);
            } else {
              showCurrent(latest);
              await loadInspector(held.doc!.selectedId);
              setPendingOpen(path);
            }
            return;
          }
        }
        const message = String(e?.message || '');
        setStart(isEngineDown(message) ? 'down' : 'none');
        setOpenError({ path, at, text: openProblem(message, t), detail: message });
      } finally {
        opening.current = false;
      }
    },
    [changeDrafts, openDoc, showCurrent, loadInspector, recordRecent, t],
  );

  const openTour = (id: TourId, from = 0) => {
    setTourFrom(from);
    setTour(id);
  };

  const openDemoForTour = useCallback(
    async (id: TourId) => {
      const fromPath = report?.path ?? null;
      setTourAfterOpen({ id, fromPath });
      setTour(null);
      try {
        const { path } = await api.openDemoTemplate();
        if (path === fromPath) {
          setTourAfterOpen(null);
          if (id === 'pdf') {
            if (format !== 'PDF') setFormat('PDF');
            if (!visible.preview) togglePanel('preview');
            setRenderAsked(true);
          }
          setTour(id);
          return;
        }
        if (isDirty) setPendingOpen(path);
        else await openPath(path);
      } catch (e: any) {
        setTourAfterOpen(null);
        setErrorMsg(String(e?.message || e));
      }
    },
    [openPath, report?.path, isDirty, format, visible.preview],
  );

  // Opening another report drops the unsaved changes of the current one: ask first
  const requestOpen = useCallback(
    async (path: string, at: OpenedFrom = 'path') => {
      // The daemon checks for concurrent edits under the same lock as the switch.
      if (isDirty) setPendingOpen(path);
      else await openPath(path, at);
    },
    [isDirty, openPath],
  );

  // One input for both cases: a report path opens it, anything else is scanned as a folder
  const submitPickerPath = useCallback(
    async (rawPath: string) => {
      const path = rawPath.trim().replace(/^['"]|['"]$/g, '');
      if (REPORT_EXT_RE.test(path)) await requestOpen(path);
      else await scanDirectory(path);
    },
    [requestOpen, scanDirectory],
  );

  const shownFiles = filterFiles(files, fileFilter);
  const shownRecent = filterFiles(recentFiles.map((path) => ({ path, name: path.split('/').pop()!, relPath: path })), fileFilter).map((f) => f.path);

  // Reloads the selection after the whole report changed; an element that is gone leaves the report selected
  const reselect = useCallback(
    async (snap: ReportSnapshot) => {
      const now = held.doc;
      if (now?.snapshot !== snap || now.selectedId == null) return;
      if (now.selectedId !== snap.id && elementSpot(snap.xml, now.selectedId) === null) select(snap.id);
      else await loadInspector(now.selectedId);
    },
    [select, loadInspector],
  );

  meanReport(report?.path);

  const refreshFromDaemon = useCallback(async () => {
    const mine = ++refreshSeq.current;
    try {
      const snap = await api.getReport();
      if (mine !== refreshSeq.current) return;
      showCurrent(snap);
      await reselect(snap);
    } catch {
      // ignore
    }
  }, [reselect, showCurrent]);

  const connectSeq = useRef(0);
  const connect = useCallback(async () => {
      const mine = ++connectSeq.current;
      setStart('loading');
      setErrorMsg(null);
      setStatusMsg(t.connecting);
      let answered = false;
      try {
        const h = await api.health();
        if (mine !== connectSeq.current) return;
        answered = true;
        if (h.birtVersion) setBirtVersion(h.birtVersion);
        if (h.defaultDir) {
          setDefaultWorkspaceDir(h.defaultDir);
          setWorkspaceDir(reportFolders(getSetting('folders'), h.defaultDir)[0]);
        }
        if (h.openPath) {
          const snap = await api.getReport();
          if (mine !== connectSeq.current) return;
          showCurrent(snap);
          select(snap.body[0]?.id ?? snap.id);
          recordRecent(snap.path);
          setStatusMsg('');
        } else if (h.explicitlyClosed) {
          setStatusMsg('');
          setStart('none');
        } else {
          const last = getRecentFiles()[0];
          if (last && getSetting('startup') === 'last') await openPath(last);
          else {
            setStatusMsg('');
            setStart('none');
            if (getSetting('startup') === 'dialog') {
              setPickerOpen(true);
              await scanDirectory(reportFolders(getSetting('folders'), h.defaultDir)[0] ?? '');
            }
          }
        }
      } catch (e: any) {
        if (mine !== connectSeq.current) return;
        setStatusMsg('');
        setStart(!answered || isEngineDown(String(e?.message)) ? 'down' : 'none');
      }
  }, [select, showCurrent, openPath, recordRecent, scanDirectory, t.connecting]);

  useEffect(() => {
    void connect();
    return () => {
      connectSeq.current++;
      inspectorSeq.current++;
      refreshSeq.current++;
      scanSeq.current++;
      checkSeq.current++;
    };
  }, []);

  const closing = useRef(false);
  const clearReport = useCallback(() => {
    refreshSeq.current++;
    inspectorSeq.current++;
    held.close();
    setPreview(null);
    setRenderAsked(false);
    setScriptAsked(null);
    setAiInsert(null);
    setVersionAsk(null);
    setOverwrite(null);
    setSaveAsOpen(false);
    setCodeDirty(false);
    changeDrafts(() => []);
    setTakenOver(null);
    setPendingOpen(null);
    setVersionsOpen(false);
    setTour(null);
    setOpenError(null);
    setErrorMsg(null);
    setStatusMsg('');
    setStart('none');
  }, [held, changeDrafts]);

  async function closeReport(discard = false) {
    if (!report || closing.current) return;
    closing.current = true;
    try {
      await api.closeReport(report.path, discard ? report.xml : undefined);
      clearReport();
    } catch (e: any) {
      if (e.code === 'UNSAVED') {
        await refreshFromDaemon();
        if (!discard) setPendingOpen(CLOSE_REPORT);
        else setErrorMsg(e.message);
      } else setErrorMsg(e.message);
    } finally {
      closing.current = false;
    }
  }

  /** Its file is in the trash, and the user agreed to lose the rest: also what another tab changed since */
  async function closeTrashed() {
    closing.current = true;
    try {
      const now = await api.getReport();
      await api.closeReport(now.path, now.xml);
      clearReport();
    } catch (e: any) {
      setErrorMsg(e.message);
    } finally {
      closing.current = false;
    }
  }

  async function afterSave(next: AfterSave) {
    if (next === CLOSE_REPORT) await closeReport();
    else await openPath(next);
  }

  async function showOther() {
    setTakenOver(null);
    changeDrafts(() => []);
    await refreshFromDaemon();
  }
  async function backToMine() {
    const mine = held.doc?.snapshot.path;
    if (!mine) return;
    const other = await api.getReport().catch(() => null);
    if (!other?.needsSave) return openPath(mine, 'path', undefined, other?.path ?? null);
    // The question about unsaved changes is then about the other report, on screen
    await showOther();
    setPendingOpen(mine);
  }

  /** Is the report of this tab still the open one? */
  const checkSeq = useRef(0);
  const checkOpen = useCallback(async () => {
    const about = held.doc?.visit;
    if (opening.current || !about) return;
    const mine = ++checkSeq.current;
    const now = await api.getReport().catch(() => null);
    if (mine !== checkSeq.current || about !== held.doc?.visit) return;
    if (now && !opening.current && now.path !== held.doc.snapshot.path) setTakenOver(now.path);
  }, []);
  useEffect(() => {
    const check = () => void checkOpen();
    addEventListener(REPORT_CHANGED, check);
    return () => removeEventListener(REPORT_CHANGED, check);
  }, [checkOpen]);

  const [outsideAsks, setOutsideAsks] = useState<Approval[]>([]);
  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('report-updated', () => {
      refreshFromDaemon();
    });
    es.addEventListener('report-closed', () => {
      if (!held.doc || closing.current || opening.current) return;
      if (codeDirtyRef.current || draftsRef.current.length > 0) setErrorMsg(t.closedElsewhere);
      else clearReport();
    });
    es.addEventListener('report-opened', () => void checkOpen());
    es.addEventListener('file-changed', (e) => dispatchEvent(new CustomEvent(FILE_CHANGED, { detail: JSON.parse(e.data) })));
    es.addEventListener('versions', (e) => {
      const { report: about, problem } = JSON.parse(e.data);
      dispatchEvent(new Event(VERSIONS_CHANGED));
      if (!problem || about !== held.doc?.snapshot.path) return;
      const text = fill(t.versions.autoFailed, { reason: problemText(t, problem) });
      logEvent('warning', text);
      setStatusMsg(text);
    });
    es.addEventListener('git-placing', (e) => dispatchEvent(new CustomEvent(GIT_PLACING, { detail: JSON.parse(e.data) })));
    // Questions about an agent outside the chat panel
    es.addEventListener('approval', (e) => setOutsideAsks((all) => [...all, JSON.parse(e.data)]));
    es.addEventListener('approval-done', (e) => setOutsideAsks((all) => all.filter((a) => a.id !== JSON.parse(e.data).id)));
    // The bridge restarted: its questions are gone
    es.addEventListener('error', () => setOutsideAsks([]));
    return () => es.close();
  }, [refreshFromDaemon, clearReport, t]);

  async function openPicker() {
    setOpenError(null);
    setPickerOpen(true);
    await scanDirectory(scannedDir || (reportFolders(savedFolders, defaultWorkspaceDir)[0] ?? ''));
  }

  /** The report reads parameters by name, and so does the program that runs it: the user decides. True when it is such a question, also when its report is gone. */
  function askRename(e: ApiError, name: string, run: () => Promise<void>, dropped?: () => void): boolean {
    if (e.code === 'RENAME_USES' || e.code === 'RENAME_LEFT') {
      const shown = setRenameAsk({ detail: e.detail as unknown as InUse, name, left: e.code === 'RENAME_LEFT', uses: e.detail as unknown as { count: number; byName?: boolean }, run, dropped });
      if (!shown) dropped?.();
      return true;
    }
    if (e.code !== 'PARAM_NAME' && e.code !== 'PARAM_LEFT') return false;
    if (!setRenameAsk({ detail: e.detail as unknown as InUse, name, left: e.code === 'PARAM_LEFT', run, dropped })) dropped?.();
    return true;
  }

  const notRenamed = () => Object.assign(new Error(NOT_RENAMED), { code: NOT_RENAMED });

  /** After an edit: the report it gave, and a new preview. What is selected next, and who shows a refusal, is for each edit to say. */
  function showReport(next: ReportSnapshot, render = true) {
    if (changeDoc(visit, { snapshot: next })) {
      if (render) setRenderVersion((v) => v + 1);
    } else if (held.doc?.snapshot.path === next.path) void refreshFromDaemon(); // the same report, opened again since
  }

  async function handleRenameElement(id: number, name: string, agreed?: boolean): Promise<void> {
    let res;
    try {
      setErrorMsg(null);
      res = await api.renameElement(id, name, agreed);
    } catch (e: any) {
      if (askRename(e, name, () => handleRenameElement(id, name, true))) return;
      setErrorMsg(e.message);
      throw e;
    }
    showReport(res.report, !!agreed);
    if (held.doc?.selectedId === id) changeDoc(visit, { inspector: res.element });
  }

  async function handleSetProperty(id: number, name: string, value: unknown, clear = false, agreed?: boolean): Promise<void> {
    let res;
    try {
      res = await api.setProperty(id, name, value, clear, agreed);
    } catch (e) {
      if (!askRename(e as ApiError, String(value ?? ''), () => handleSetProperty(id, name, value, clear, true))) throw e;
      // The field that asked shows again the name the element still has. Once the user agreed, it already does.
      if (agreed) return;
      throw notRenamed();
    }
    await showEdit(id, res);
  }

  async function showEdit(id: number, res: { report: ReportSnapshot; element: ElementInspector }) {
    showReport(res.report);
    if (held.doc?.selectedId === id) changeDoc(visit, { inspector: res.element });
    else if (held.doc) await loadInspector(held.doc.selectedId);
  }

  async function handleMutateStructure(
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
    agreed?: boolean,
  ): Promise<void> {
    if (!isHere()) return; // the caller read the element first
    let res;
    try {
      res = await api.mutateStructure(id, name, action, opts, agreed);
    } catch (e) {
      // The form that asked stays open until the user agrees and the change is made
      const agrees = await new Promise<boolean>((answer, refuse) => {
        if (!askRename(e as ApiError, String(opts.item?.name ?? ''), async () => answer(true), () => answer(false))) refuse(e);
      });
      if (!agrees) throw notRenamed();
      return handleMutateStructure(id, name, action, opts, true);
    }
    await showEdit(id, res);
  }

  async function handleAddElement(
    type: string,
    opts?: { parentId?: number; slotName?: string; text?: string; pageId?: number },
  ) {
    if (!report) return;
    let parentId = opts?.parentId ?? report.id;
    if (opts?.parentId == null) {
      if (type === 'Row') {
        if (inspector && ['Grid', 'Table', 'Row'].includes(inspector.type)) {
          parentId = inspector.id;
        } else {
          setErrorMsg(t.insertRowWhere);
          return;
        }
      } else if (inspector && ['ReportDesign', 'Cell', 'SimpleMasterPage', 'List', 'ListGroup'].includes(inspector.type)) {
        parentId = inspector.id;
      }
    }
    // BIRT prints a page number only in the header or the footer of the page
    const page = type === 'AutoText' ? (report.masterPages.find((p) => p.id === opts?.pageId) ?? report.masterPages[0]) : undefined;
    const toFooter = !!page && parentId !== page.id && !findNodeInReport({ ...report, body: [] }, parentId);
    try {
      setErrorMsg(null);
      const res = await api.addElement({
        parentId: toFooter ? page.id : parentId,
        type,
        ...(toFooter ? { slotName: 'pageFooter' } : opts?.slotName ? { slotName: opts.slotName } : {}),
        ...(opts?.text ? { text: opts.text } : type === 'Label' ? { text: t.newLabelText } : {}),
      });
      showReport(res.report);
      handleSelect(res.newId);
      if (toFooter) setStatusMsg(t.pageNumberInFooter);
      // The caller opens a form on it
      return isHere() ? res.newId : undefined;
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }

  async function handleMoveElement(
    id: number,
    target: { targetParentId: number; targetSlotName?: string; position?: number },
  ) {
    try {
      setErrorMsg(null);
      const res = await api.moveElement(id, target);
      showReport(res.report);
      handleSelect(id);
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }

  async function handleDuplicateElement(id: number) {
    try {
      setErrorMsg(null);
      const res = await api.duplicateElement(id);
      showReport(res.report);
      handleSelect(res.newId);
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }

  async function handleCopyElement(id: number) {
    if (!report) return;
    try {
      const { copyId } = await api.copyElement(id);
      setCopied({ id, path: report.path, copyId });
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }

  /** Pasted from the copy the engine keeps: the element itself is gone */
  async function handleCutElement(id: number) {
    if (!report) return;
    try {
      const { copyId } = await api.copyElement(id);
      setCopied({ id, path: '', copyId });
    } catch (e: any) {
      return setErrorMsg(e.message);
    }
    if (isHere()) await handleDeleteElement(id);
  }

  async function handleNewPage(page: NewPage) {
    const res = await api.addMasterPage(page);
    showReport(res.report);
    handleSelect(page.from ?? res.newId);
  }

  async function handlePasteElement(targetParentId: number, targetSlotName?: string) {
    if (!copied) return;
    try {
      setErrorMsg(null);
      const target = { targetParentId, targetSlotName };
      const res = copied.path === report?.path ? await api.pasteElement(copied.id, target) : await api.pasteCopied(copied.copyId, target);
      showReport(res.report);
      handleSelect(res.newId);
    } catch (e: any) {
      if (e.code === 'PASTE_MISSING') setPasteMissing(e.detail);
      else if (e.code === 'COPY_GONE') {
        setCopied(null);
        setErrorMsg(t.safety.copyGone);
      } else setErrorMsg(e.message);
    }
  }

  async function handleTableOp(id: number, op: TableOpPayload) {
    try {
      setErrorMsg(null);
      const res = await api.tableOp(id, op);
      showReport(res.report);
      handleSelect(res.focusId);
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }

  async function handleCreateDataSource(payload: CreateDataSourcePayload) {
    setErrorMsg(null);
    const res = await api.createDataSource(payload);
    showReport(res.report);
    const createdId =
      res.id ?? res.newId ?? res.report.dataSources.find((d) => d.name === payload.name)?.id;
    if (createdId != null) {
      handleSelect(createdId);
    }
  }

  async function handleCreateDataSet(payload: CreateDataSetPayload) {
    setErrorMsg(null);
    const res = await api.createDataSet(payload);
    if (res.columnsError) setErrorMsg(fill(t.data.columnsUnread, { reason: explainProblem(queryReason(res.columnsError), t.renderCauses) }));
    showReport(res.report);
    const createdId =
      res.id ?? res.newId ?? res.report.dataSets.find((d) => d.name === payload.name)?.id;
    if (createdId != null) {
      handleSelect(createdId);
    }
  }

  /** A parameter was created, or a query received its values */
  function handleDataChanged(res: { report: ReportSnapshot; columnsError?: string }, select?: number) {
    setErrorMsg(res.columnsError ? fill(t.data.columnsUnread, { reason: explainProblem(queryReason(res.columnsError), t.renderCauses) }) : null);
    showReport(res.report);
    if (select !== undefined) handleSelect(select);
  }

  /** A window that saves by itself gives the report it got back */
  function handleReportEdited(next: ReportSnapshot) {
    showReport(next);
    void loadInspector(held.doc?.selectedId ?? null);
  }

  async function handleBindTableColumn(tableId: number, payload: BindTableColumnPayload) {
    try {
      setErrorMsg(null);
      const res = await api.bindTableColumn(tableId, payload);
      showReport(res.report);
      if (typeof res.dataItemId === 'number') {
        handleSelect(res.dataItemId);
      } else {
        await loadInspector(held.doc?.selectedId ?? null);
      }
    } catch (e: any) {
      setErrorMsg(e.message);
      throw e;
    }
  }

  const groupMessage = (e: ApiError) => (e.code === 'GROUP_USED' ? t.groupUsed.replace('{list}', () => e.detail ?? '') : e.message);

  async function handleManageTableGroup(tableId: number, payload: ManageTableGroupPayload) {
    try {
      setErrorMsg(null);
      const res = await api.manageTableGroup(tableId, payload);
      showReport(res.report);
      await loadInspector(held.doc?.selectedId ?? null);
    } catch (e: any) {
      e.message = groupMessage(e);
      setErrorMsg(e.message);
      throw e;
    }
  }

  async function handleDeleteElement(id: number, agreed = false) {
    if (!report) return;
    try {
      setErrorMsg(null);
      const res = await api.deleteElement(id, agreed);
      showReport(res.report);
      handleSelect(report.id);
    } catch (e: any) {
      if (e.code === 'IN_USE') setDeleteAsk({ detail: e.detail, ids: [id] });
      else setErrorMsg(groupMessage(e));
    }
  }

  /** Several elements, in one undo step */
  async function handleDeleteMany(ids: number[], agreed = false) {
    if (!report || !ids.length) return;
    try {
      setErrorMsg(null);
      const res = await api.deleteBatch(ids, agreed);
      showReport(res.report);
      handleSelect(report.id);
    } catch (e: any) {
      if (e.code === 'IN_USE') setDeleteAsk({ detail: e.detail, ids });
      else setErrorMsg(groupMessage(e));
    }
  }

  /** The caller shows a refusal */
  async function handleSetPropertyBatch(edits: { id: number; name: string; value: unknown }[]) {
    const res = await api.setPropertyBatch(edits);
    if (!res.applied) throw new Error(multiText().select.nothingFits);
    showReport(res.report);
    await loadInspector(held.doc?.selectedId ?? null);
  }

  function handleSelectMany({ main, ids }: Selection) {
    if (main !== held.doc?.selectedId) handleSelect(main);
    changeDoc(visit, { manySelected: ids });
  }

  async function applyDraft(draft: CodeDraft) {
    try {
      const { id, name, text, base, report: path } = draft;
      const res = await api.setProperty(id, name, { value: text, was: base, report: path });
      changeDrafts((drafts) => settleDraft(drafts, draft));
      await showEdit(id, res);
    } catch (e) {
      // Changed by another client: show what the report has now
      if ((e as ApiError).code) await refreshFromDaemon();
      throw e;
    }
  }

  /** Applies the drafts that overwrite nothing unseen, and returns the others. */
  async function applyDrafts(): Promise<CodeDraft[]> {
    const left: CodeDraft[] = [];
    for (const draft of draftsRef.current) {
      const snap = await api.getReport();
      const element = draft.report === snap.path && elementSpot(snap.xml, draft.id) !== null ? await api.getElement(draft.id) : null;
      const saved = [...(element?.scripts ?? []), ...(element?.properties ?? [])].find((p) => p.name === draft.name)?.value;
      if (!element || isOutdated(draft, element.type, String(saved ?? ''))) left.push(draft);
      else await applyDraft(draft);
    }
    return left;
  }

  const [typedComments, setTypedComments] = useState({ path: '', count: 0 });

  async function handleApplyXml(xml: string, onSnapshot?: (xml: string) => void) {
    const before = report?.xml ?? '';
    const snap = await api.applyXml(xml, report?.path);
    if (hasXmlComments(xml)) setTypedComments((was) => ({ path: snap.path, count: was.path === snap.path ? was.count + 1 : 1 }));
    onSnapshot?.(snap.xml);
    await showReplaced(snap, before);
  }

  /** The whole text of the report was replaced */
  async function showReplaced(snap: ReportSnapshot, before: string) {
    changeDrafts((drafts) => trackElements(drafts, snap.path, snap.xml, before));
    showReport(snap);
    await reselect(snap);
  }

  /** Before a version is saved or restored: what is typed belongs to the BIRT of now */
  async function applyTyped(): Promise<boolean> {
    if (codePanelRef.current && !(await codePanelRef.current.flushPending())) {
      if (!visible.code) togglePanel('code');
      return false;
    }
    return (await applyDrafts()).length === 0;
  }

  async function restoreVersion(xml: string) {
    await handleApplyXml(xml);
    if (!isHere()) return;
    void api.tellRestored().catch(() => {});
    setStatusMsg(t.versions.restored);
    logEvent('info', t.versions.restored);
  }

  /** Takes back what one answer of the AI changed. The server refuses when anything else changed since. */
  async function revertTurn(turnId: string) {
    const before = report?.xml ?? '';
    if (!(await applyTyped()) || !isHere()) throw Object.assign(new Error(t.versions.notReady), { code: 'NOT_READY' });
    const snap = await api.revertTurn(turnId);
    await showReplaced(snap, before);
  }

  async function handleUndo() {
    if (!report?.canUndo) return;
    try {
      setErrorMsg(null);
      const snap = await api.undo();
      showReport(snap);
      // What it says may be undone
      setStatusMsg('');
      await reselect(snap);
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }

  async function handleRedo() {
    if (!report?.canRedo) return;
    try {
      setErrorMsg(null);
      const snap = await api.redo();
      showReport(snap);
      await reselect(snap);
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }

  // Waits here until the chat panel, opened if needed, has put it in its message box
  const [aiInsert, setAiInsert] = useState<{ id: number; refs: ChatRef[]; request?: string } | null>(null);

  const [renameAsked, setRenameAsked] = useState<number | null>(null);
  const [revealAsked, setRevealAsked] = useState(0);
  const [scriptAsked, setScriptAsked] = useState<number | null>(null);
  const [xmlLineAsked, setXmlLineAsked] = useState<number | null>(null);
  const [scriptPlace, setScriptPlace] = useState<{ name: string; line: number } | null>(null);

  function askAi(...refs: ChatRef[]) {
    if (!visible.ai) togglePanel('ai');
    setAiInsert({ id: Date.now(), refs });
  }

  /** One click: the chat opens and the AI starts on the errors of the preview */
  function askFix(refs: ChatRef[], request: string) {
    if (!visible.ai) togglePanel('ai');
    setAiInsert({ id: Date.now(), refs, request });
  }

  function openScript(id: number, place: { name: string; line: number } | null = null) {
    handleSelect(id);
    setScriptPlace(place);
    setScriptAsked(id);
    if (!visible.code) togglePanel('code');
  }

  /** Shows a result of the search in all the files, in the open report */
  function showMatch(match: WorkspaceMatch, query: string) {
    if (!report) return;
    const id = match.elementId !== undefined && elementSpot(report.xml, match.elementId) !== null ? match.elementId : null;
    if (id !== null) handleSelect(id);
    // The canvas does not show a query or a script
    const inCode = visible.code || id === null || !visible.visual || match.kind === 'sql' || match.kind === 'scripts';
    if (!inCode) return;
    if (!visible.code) togglePanel('code');
    setXmlLineAsked(lineOfMatch(report.xml, match, query));
  }
  function pickMatch(file: WorkspaceSearchFile, match: WorkspaceMatch, query: string) {
    setSearchFrom(null);
    if (report && (file.open || file.path === report.path)) return showMatch(match, query);
    matchAsked.current = { name: file.name, match, query };
    void requestOpen(file.path);
  }
  // The report of the chosen result is open
  useEffect(() => {
    const asked = matchAsked.current;
    matchAsked.current = null;
    if (asked && asked.name === report?.fileName) showMatch(asked.match, asked.query);
  }, [visit]);

  async function cleanAxelorLogins() {
    try {
      const { report: snap } = await api.cleanAxelorLogins();
      showReport(snap);
      await reselect(snap);
    } catch (e) {
      setErrorMsg((e as Error).message);
    }
  }

  function elementRefOf(id: number): ChatRef | null {
    const reference = report && elementReference(report, id);
    if (!reference) return null;
    const node = findNodeInReport(report, id);
    return { kind: 'element', label: node ? elementLabel(t, node) : `#${id}`, text: reference };
  }

  function handleSendReference(...ids: number[]) {
    const refs = ids.flatMap((id) => elementRefOf(id) ?? []);
    if (refs.length) askAi(...refs);
  }

  const nameOfElement = (id: number) => {
    if (!report) return null;
    if (id === report.id) return t.reportRoot;
    const node = findNodeInReport(report, id);
    return node && elementName(t, node);
  };

  /** Opens the panel where the note is. The panel then shows its exact place. */
  function showNote(note: Note) {
    const surface = surfaceOf(note);
    const id = elementOf(note);
    const panel = surface === 'pdf' || surface === 'html' ? 'preview' : surface === 'code' ? 'code' : 'visual';
    if (panel === 'preview') setFormat(surface === 'pdf' ? 'PDF' : 'HTML');
    // A note on the XML goes to its line, one on the PDF to its zone
    if (id != null && surface !== 'pdf' && !(note.surface === 'code' && note.codeKind === 'xml')) handleSelect(id);
    if (!visible[panel]) togglePanel(panel);
  }

  async function handleSave(
    typedPath?: string,
    { diskRevision, version, next }: SaveChoices = {},
  ): Promise<boolean> {
    // Enter and shortcuts can repeat before React disables the controls.
    if (!report || saveInFlight.current) return false;
    saveInFlight.current = true;
    const targetPath = typedPath && withReportExtension(typedPath);
    setOverwrite(null);
    setVersionAsk(null);
    setSaveError(null);
    setSaving(true);
    setErrorMsg(null);
    try {
      if (codePanelRef.current) {
        const ok = await codePanelRef.current.flushPending();
        if (!ok) {
          // The reason is written there
          if (!visible.code) togglePanel('code');
          return false;
        }
      }
      const left = await applyDrafts();
      // Another report was opened since: it is not the one to save
      if (!isHere()) return false;
      const res = await api.save(targetPath, diskRevision, version);
      if (report) changeDrafts((drafts) => moveDrafts(drafts, report.path, res.path));
      const now = await api.getReport();
      // Another window can open its report just after the save
      const snap = now.path === res.path ? now : { ...(held.doc?.snapshot ?? report), path: res.path, fileName: res.path.split('/').pop()!, needsSave: false };
      // The preview belongs to one file: under its new name it is rendered again
      showReport(snap, res.path !== report.path);
      recordRecent(res.path);
      setSaveAsOpen(false);
      setStatusMsg(`${t.saved} ${snap.fileName}`);
      logEvent('info', t.journal.saved.replace('{name}', snap.fileName));
      if (left.length > 0) {
        // Show what changed, for the choice. The texts without an element have their own message.
        await refreshFromDaemon();
        const toChoose = left.filter((d) => d.report === snap.path && elementSpot(snap.xml, d.id) !== null);
        if (toChoose.length > 0) setErrorMsg(t.draftsNotSaved.replace('{list}', describeDrafts(toChoose)));
      }
      return left.length === 0 && held.doc?.snapshot.path === res.path;
    } catch (e: any) {
      if (e.code === 'FILE_CHANGED' || e.code === 'FILE_EXISTS') setOverwrite({ code: e.code, path: targetPath, diskRevision: e.detail, version, next });
      else if (e.code === 'VERSION') setVersionAsk({ need: e.detail, path: targetPath, diskRevision, next });
      else if (e.code === 'LIBRARY_MISSING') (targetPath ? setSaveError : setErrorMsg)(t.saveLibraryMissing.replace('{detail}', () => e.detail ?? ''));
      else if (targetPath) setSaveError(t.saveBadFolder.replace('{dir}', () => folderOf(targetPath) || targetPath));
      else setErrorMsg(e.message);
      return false;
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  function openSaveAs() {
    if (!report) return;
    setSaveAsName(report.fileName);
    setSaveAsFolder(folderOf(report.path));
    setSaveAsBrowse(false);
    setSaveError(null);
    setSaveAsOpen(true);
  }

  /** What is typed in the code belongs to the report that is checked */
  async function openCheck() {
    if (drawerOpen) return setDrawerOpen(false);
    if (await applyTyped().catch(() => false)) setDrawerOpen(true);
  }

  function askRender() {
    if (!visible.preview) togglePanel('preview');
    setRenderAsked(true);
  }

  // Off by default: the button then leads to the setting that explains it
  async function toggleTerminal() {
    if (terminalOpen) return setTerminalOpen(false);
    const { on } = await api.terminal();
    if (on) setTerminalOpen(true);
    else openSettings({ page: 'general', find: t.terminal.title });
  }

  /** A command of the AI: typed in a new terminal, and the user presses Enter */
  async function typeCommand(command: string) {
    const { on } = await api.terminal();
    if (on) typeInTerminal(command);
    else openSettings({ page: 'general', find: t.terminal.title });
  }

  return {
    keys, lang, setLang, paneLabels, setPaneLabels, barMenu, setBarMenu, terminalOpen, setTerminalOpen,
    setTheme, theme, savedFolders, settingsPlace, setSettingsPlace, settingsOpen, setSettingsOpen, pointed,
    setPointed, pointAt, chipName, showElement, openSettings, report, axelor, t, selectedId, visit, copied,
    renameAsk, setRenameAsk, deleteAsk, setDeleteAsk, pasteMissing, setPasteMissing, inspector, renderVersion,
    statusMsg, start, errorMsg, setErrorMsg, saving, birtVersion, format, setFormat, autoRender,
    setAutoRender, renderAsked, setRenderAsked, preview, setPreview, codeDirty, setCodeDirty, codeDrafts,
    changeDrafts, codePanelRef, mainRef, sidebarSlot, setSidebarSlot, narrowWindow, sidebarShown, showSidebar,
    visible, panelWeights, togglePanel, applyPreset, startPanelResize, pickerOpen, setPickerOpen,
    versionsOpen, setVersionsOpen, drawerOpen, setDrawerOpen, diagnostics, tooWide, completedTours,
    setCompletedTours, reward, setReward, dismissReward, tour, setTour, refreshTours, upNext, tourFrom,
    setTourFrom, tourAfterOpen, setTourAfterOpen, newBirt, setNewBirt, searchFrom, setSearchFrom, searchAll,
    saveAsOpen, setSaveAsOpen, saveAsName, setSaveAsName, saveAsFolder, setSaveAsFolder, saveAsBrowse,
    setSaveAsBrowse, saveAsPath, saveError, pendingOpen, setPendingOpen, newPage, setNewPage, takenOver,
    recentFiles, versionAsk, setVersionAsk, overwrite, setOverwrite, defaultWorkspaceDir, workspaceDir,
    setWorkspaceDir, files, fileFilter, setFileFilter, recentDates, openError, setOpenError, folderError,
    previewParameters, databases, selectedIds, deletable, isDirty, lostDrafts, handleSelect, openPath,
    openTour, openDemoForTour, requestOpen, submitPickerPath, shownFiles, shownRecent, connect,
    closeReport, closeTrashed, afterSave, showOther, backToMine, outsideAsks, setOutsideAsks, openPicker,
    handleRenameElement, handleSetProperty, handleMutateStructure, handleAddElement, handleMoveElement,
    handleDuplicateElement, handleCopyElement, handleCutElement, handleNewPage, handlePasteElement,
    handleTableOp, handleCreateDataSource, handleCreateDataSet, handleDataChanged, handleReportEdited,
    handleBindTableColumn, handleManageTableGroup, handleDeleteElement, handleDeleteMany,
    handleSetPropertyBatch, handleSelectMany, applyDraft, typedComments, handleApplyXml, applyTyped,
    restoreVersion, revertTurn, handleUndo, handleRedo, aiInsert, setAiInsert, renameAsked, setRenameAsked,
    revealAsked, setRevealAsked, scriptAsked, setScriptAsked, xmlLineAsked, setXmlLineAsked, scriptPlace,
    askAi, askFix, openScript, pickMatch, cleanAxelorLogins, elementRefOf, handleSendReference, nameOfElement,
    showNote, handleSave, openSaveAs, openCheck, askRender, toggleTerminal, typeCommand,
  } as const;
}

export type Studio = ReturnType<typeof useStudio>;

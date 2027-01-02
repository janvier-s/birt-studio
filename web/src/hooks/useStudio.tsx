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
import { api, editMark, editsAnswered, NOT_RENAMED, waitEdits, type ApiError, type InUse, type WorkspaceMatch, type WorkspaceSearchFile } from '../api';
import { databasesOf } from '../lib/database';
import { answerClosing, typedElsewhere } from '../lib/app-close';
import type { VersionChoice } from '../api';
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
  UpdateDataSetPayload,
} from '../types';
import { filterFiles } from '../lib/canvas';
import { elementSpot, findDraft, isOutdated, moveDrafts, settleDraft, trackElements, type CodeDraft, type CodeDrafts } from '../lib/code-drafts';
import { useKeys } from '../lib/shortcuts';
import { lineOfMatch } from '../lib/workspace-files';
import { type CodePanelHandle } from '../components/CodePanel';
import { findNodeInReport } from '../components/VisualBuilder';
import type { TableOpPayload } from '../lib/table-op';
import { type PreviewState } from '../components/PreviewPanel';
import { elementReference } from '../lib/element-ref';
import { afterItem, isPictureFile, type PicturePlace } from '../lib/picture-place';
import { readFile } from '../components/ImagePicker';
import { type ChatRef } from '../lib/chat-refs';
import { elementOf, surfaceOf, type Note } from '../lib/annotations';
import { multiText } from '../lib/multi-annot-text';
import type { Selection } from '../lib/multi-select';
import { elementLabel, elementName } from '../lib/element-name';
import { fill, queryReason } from '../lib/data-text';
import { comfortText } from '../lib/data-comfort-text';
import { isEngineDown, openProblem } from '../lib/plain-error';
import { logEvent } from '../lib/log';
import { trackFeature } from '../lib/usage';
import { dirty, holdSession, NOTHING, onlyHere, START, typed, type Doc, type Next, type SessionEvent, type SetAside, type View } from '../lib/report-session';
import { REPORT_EXT_RE, saveAsPathOf, withReportExtension } from '../lib/report-path';
import { type SettingsPlace } from '../components/settings/SettingsDialog';
import { elementRef, type UiRef } from '../lib/ui-refs';
import { RUN_EVENT, typeInTerminal } from '../lib/run-in-terminal';
import { finishTour, nextTour, pausedTour, toursSeen, type TourId } from '../lib/tours';
import { GIT_PLACING, problemText, VERSIONS_CHANGED } from '../lib/versions';
import { loadReportFolders } from '../lib/report-folders';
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


const NO_DRAFTS: CodeDrafts = [];
const NO_ASIDE: SetAside[] = [];
const LOOK_AGAIN_MS = 5000;
const ANSWER_MS = 30_000;
/** A window does not wait for ever for an open or a close. The engine may still do it: the next look says so */
const inTime = <T,>(work: Promise<T>, late: string) => Promise.race([work, new Promise<never>((_, refuse) => setTimeout(() => refuse(new Error(late)), ANSWER_MS))]);
/** Null without an answer */
const engineNow = () => inTime(readNow(), '').catch(() => null);
async function readNow() {
  const health = await api.health();
  return { snapshot: health.openPath ? await api.getReport() : null, closed: !!health.explicitlyClosed };
}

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
  const [session, drawSession] = useState(START);
  const [held] = useState(() => holdSession(drawSession));
  const { doc } = session;
  const report = doc?.snapshot ?? null;
  // The functions below are about the report they were drawn with
  const visit = doc?.visit;
  const isHere = () => held.state.doc?.visit === visit && held.state.doc?.owner === 'here';
  const inspectorSeq = useRef(0);
  /** False when that report is not the one on screen any more: nothing is changed */
  const changeView = useCallback((about: number | undefined, change: Partial<View>): boolean => {
    if (!held.send({ type: 'view', visit: about, change })) return false;
    if ('inspector' in change) inspectorSeq.current++;
    return true;
  }, [held]);
  const { selectedId, manySelected, inspector, renameAsk, deleteAsk, pasteMissing, newPage, saveAs, scriptAsked, xmlLineAsked } = doc ?? NOTHING;
  const setRenameAsk = (ask: View['renameAsk']) => changeView(visit, { renameAsk: ask });
  const setDeleteAsk = (ask: View['deleteAsk']) => changeView(visit, { deleteAsk: ask });
  const setPasteMissing = (missing: View['pasteMissing']) => changeView(visit, { pasteMissing: missing });
  const setNewPage = (page: View['newPage']) => changeView(visit, { newPage: page });
  const setScriptAsked = (id: number | null) => changeView(visit, { scriptAsked: id });
  const setXmlLineAsked = (line: number | null) => changeView(visit, { xmlLineAsked: line });
  /** As it is now: it may have been closed since */
  const changeSaveAs = (change: Partial<NonNullable<View['saveAs']>> | null) => {
    const open = held.state.doc?.saveAs;
    if (open) changeView(visit, { saveAs: change && { ...open, ...change } });
  };
  const axelor = useAxelorVisibility(report?.isAxelor);
  const allWords = getMessages(lang, eclipseTerms === 'on');
  const t = axelor.forWorkspaceUi ? allWords : withoutAxelor(allWords, lang);

  const [copied, setCopied] = useState<{ id: number; path: string; copyId: string } | null>(null);
  const [renderVersion, setRenderVersion] = useState(0);
  const [statusMsg, setStatusMsgText] = useState<string>(t.connecting);
  // Counts every message, even the same text again, so an auto-hidden status bar wakes up
  const [statusSeq, setStatusSeq] = useState(0);
  const setStatusMsg = useCallback((text: string) => {
    setStatusMsgText(text);
    setStatusSeq((n) => n + 1);
  }, []);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [birtVersion, setBirtVersion] = useState('4.26');
  const [format, setFormat] = useSetting('previewFormat');
  const [autoSetting, setAutoSetting] = useSetting('autoRender');
  const autoRender = autoSetting === 'on';
  const setAutoRender = useCallback((on: boolean) => setAutoSetting(on ? 'on' : 'off'), [setAutoSetting]);
  const [renderAsked, setRenderAsked] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const codeDirty = !!doc && (doc.xmlTyped || doc.aside.length > 0);
  const codeDrafts = doc?.drafts ?? NO_DRAFTS;
  /** Typed in the code editor, or `moved`: applied, set aside or renamed, so nothing new to lose */
  const changeTyped = (change: Partial<Pick<Doc, 'drafts' | 'xmlTyped' | 'aside'>>, type: 'typed' | 'moved' = 'typed') => void held.send({ type, visit, change });
  const changeDrafts = (change: (drafts: CodeDrafts) => CodeDrafts, type?: 'typed' | 'moved') => {
    // As they are now: a save lasts several requests
    if (held.state.doc?.visit === visit) changeTyped({ drafts: change(held.state.doc?.drafts ?? []) }, type);
  };
  const codePanelRef = useRef<CodePanelHandle>(null);
  const { mainRef, sidebarSlot, setSidebarSlot, narrowWindow, sidebarShown, showSidebar, visible, panelWeights, togglePanel, applyPreset, startPanelResize } = usePanelLayout(() => setStatusMsg(t.narrowPanels));

  const [pickerOpen, setPickerOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  useEffect(() => noteAxelorReport(report?.isAxelor), [report?.path, report?.isAxelor, axelor.mode]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => { if (terminalOpen) trackFeature('panel.terminal'); }, [terminalOpen]);
  useEffect(() => { if (versionsOpen) trackFeature('tool.versions'); }, [versionsOpen]);
  useEffect(() => { if (drawerOpen) trackFeature('tool.diagnostics'); }, [drawerOpen]);
  useEffect(() => { if (settingsOpen) trackFeature('tool.settings'); }, [settingsOpen]);
  const diagnostics = useDiagnostics(report?.path, report?.xml, axelor.forCurrentReport);
  const tooWide = useMemo(() => ({ ids: overflowIds(diagnostics.result?.findings), label: diagnosticsText(lang).tooWide }), [diagnostics.result, lang]);
  const [completedTours, setCompletedTours] = useState(() => toursSeen().done);
  const [reward, setReward] = useState<ReturnType<typeof finishTour> | null>(null);
  const dismissReward = useCallback(() => setReward(null), []);
  const [tour, setTour] = useState<TourId | null>(null);
  useEffect(() => { if (tour) trackFeature('tool.tour'); }, [tour]);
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
  const saveAsPath = saveAs ? saveAsPathOf(saveAs.folder, saveAs.name) : '';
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
  const isDirty = !!doc && dirty(doc);
  /** What the question before leaving is about. It stays on screen while its answer is saved */
  const { ask, task } = session;
  const saving = task?.kind === 'save';
  const leaving: { next: Next; from: string; other?: boolean } | null = ask?.kind === 'leave' ? { next: ask.next, from: report?.fileName ?? '' }
    : ask?.kind === 'other' ? { next: { open: report!.path }, from: ask.path.split('/').pop()!, other: true }
    : task?.kind === 'save' && task.next ? { next: task.next, from: report?.fileName ?? '' } : null;

  useEffect(() => {
    if (report && codeDrafts.length) changeDrafts((drafts) => trackElements(drafts, report.path, report.xml), 'moved');
  }, [report]);

  useEffect(() => {
    if (!tourAfterOpen || pickerOpen || newBirt || session.ask) return;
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
  }, [tourAfterOpen, report, pickerOpen, newBirt, session.ask, openError, format, visible.preview]);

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
    const about = held.state.doc?.visit;
    const element = id == null ? null : await api.getElement(id).catch(() => null);
    // An answer can arrive after another element was selected: it must not show under that one
    if (mine === inspectorSeq.current && held.state.doc?.selectedId === id) changeView(about, { inspector: element });
  }, [changeView]);

  const select = useCallback((id: number) => {
    const switching = id !== held.state.doc?.selectedId;
    changeView(held.state.doc?.visit, { selectedId: id, manySelected: [], ...(switching && { inspector: null }) });
    api.setSelection(id);
    void loadInspector(id);
  }, [changeView, loadInspector]);
  const handleSelect = useCallback((id: number) => {
    if (held.state.doc?.visit === visit) select(id);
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

  /** Opens or closes: at once, or after a question when something would be lost. `agreed`: the button already said what is lost */
  async function leave(next: Next, { at, agreed, about = held.state.doc?.visit }: { at?: OpenedFrom; agreed?: boolean; about?: number } = {}) {
    if (held.send({ type: 'leave', next, agreed, visit: about }) && held.state.task) await leaveNow({ at });
  }

  /** Asks the engine what the task says. Refused: something changed since, so the engine is read, and the rules decide */
  async function leaveNow({ at = 'path', again = true }: { at?: OpenedFrom; again?: boolean } = {}) {
    const { task, doc: before } = held.state;
    const { id, next, expected = null, xml, keep, save } = task!;
    const name = next!.open?.split('/').pop() ?? '';
    setErrorMsg(null);
    setOpenError(null);
    if (name) setStatusMsg(`${t.opening} ${name}...`);
    try {
      // A property typed just before the click is an edit too: do not switch if it has not settled
      if (!(await editsAnswered())) {
        setStatusMsg('');
        tell({ type: 'failed', id });
        setErrorMsg(t.editStillPending);
        return;
      }
      if (save) await api.save(undefined, undefined, undefined, expected!);
      if (next!.open !== undefined) {
        const snapshot = await inTime(api.openReport(next!.open, expected, xml), t.engineDown);
        tell({ type: 'opened', id, snapshot });
        if (held.state.doc?.owner === 'here') {
          recordRecent(snapshot.path);
          logEvent('info', t.journal.opened.replace('{name}', snapshot.fileName));
          setPickerOpen(false);
        }
      } else {
        if (expected) await inTime(api.closeReport(expected, xml), t.engineDown);
        tell({ type: 'closed', id });
      }
      setStatusMsg('');
      showNow(before);
    } catch (e: any) {
      setStatusMsg('');
      const found = ['UNSAVED', 'REPORT_CHANGED'].includes(e.code) && (await engineNow());
      if (!found) {
        const message = String(e?.message || '');
        tell({ type: 'failed', id, down: isEngineDown(message) });
        if (next!.open !== undefined && !save) setOpenError({ path: next!.open, at, text: openProblem(message, t), detail: message });
        else setErrorMsg(message);
        return;
      }
      tell({ type: 'refused', id, ...found });
      showNow(before);
      // Nothing to ask about: the same request, once more
      const now = held.state;
      if (again && !keep && !now.ask && !now.task && (next!.close || now.doc?.snapshot.path !== next!.open) && held.send({ type: 'leave', next: next!, visit: now.doc?.visit }) && held.state.task) await leaveNow({ at, again: false });
    }
  }

  /** After the engine answered: draws what is new since `before`. `always`: also when the XML is the same */
  function showNow(before: Doc | null, always = false) {
    const { doc: now } = held.state;
    if (!now) return before ? emptied() : undefined;
    const other = now.visit !== before?.visit;
    if (!other && !always && now.snapshot.xml === before.snapshot.xml) return;
    setRenderVersion((v) => v + 1);
    if (other) select(now.snapshot.body[0]?.id ?? now.snapshot.id);
    else void reselect(now.snapshot);
  }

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
        await leave({ open: path });
      } catch (e: any) {
        setTourAfterOpen(null);
        setErrorMsg(String(e?.message || e));
      }
    },
    [report?.path, format, visible.preview],
  );

  const requestOpen = (path: string, at?: OpenedFrom) => leave({ open: path }, { at });

  // One input for both cases: a report path opens it, anything else is scanned as a folder
  const submitPickerPath = useCallback(
    async (rawPath: string) => {
      const path = rawPath.trim().replace(/^['"]|['"]$/g, '');
      if (REPORT_EXT_RE.test(path)) await requestOpen(path);
      else await scanDirectory(path);
    },
    [scanDirectory],
  );

  const shownFiles = filterFiles(files, fileFilter);
  const shownRecent = filterFiles(recentFiles.map((path) => ({ path, name: path.split('/').pop()!, relPath: path })), fileFilter).map((f) => f.path);

  // Reloads the selection after the whole report changed; an element that is gone leaves the report selected
  const reselect = useCallback(
    async (snap: ReportSnapshot) => {
      const now = held.state.doc;
      if (now?.snapshot !== snap || now.selectedId == null) return;
      if (now.selectedId !== snap.id && elementSpot(snap.xml, now.selectedId) === null) select(snap.id);
      else await loadInspector(now.selectedId);
    },
    [select, loadInspector],
  );

  meanReport(report?.path, report?.revision);

  /** Every event goes through here: when the server said something, the engine is asked again */
  const tell = useCallback((event: SessionEvent): boolean => {
    const changed = held.send(event);
    void look();
    return changed;
  }, [held]);

  const looking = useRef<Promise<void> | null>(null);
  const retry = useRef<{ timer?: ReturnType<typeof setTimeout>; wait: number }>({ wait: LOOK_AGAIN_MS });
  /** What the engine has open now, once no task runs. One read at a time */
  function look(): Promise<void> {
    const { stale, follow, task, doc: before } = held.state;
    if (looking.current || !stale || task || (!before && !follow)) return looking.current ?? Promise.resolve();
    looking.current = readEngine().finally(() => {
      looking.current = null;
      void look();
    });
    return looking.current;
  }
  async function readEngine() {
    const { rev, follow, doc: before } = held.state;
    held.send({ type: 'look' });
    const found = await engineNow();
    clearTimeout(retry.current.timer);
    if (!found) {
      // No answer is not "nothing open"
      held.send({ type: 'unread', follow });
      retry.current = { timer: setTimeout(() => tell({ type: 'event' }), retry.current.wait), wait: Math.min(retry.current.wait * 2, 60_000) };
      return;
    }
    retry.current.wait = LOOK_AGAIN_MS;
    held.send({ type: 'seen', rev, follow, ...found });
    // After an edit of the AI, also what is not in the XML: an image, a connection
    if (held.state.doc?.snapshot === found.snapshot || !held.state.doc) showNow(before, follow);
  }

  const connect = useCallback(async () => {
    if (!held.send({ type: 'connect' })) return;
    const { id } = held.state.task!;
    // The user did not wait, and opened a report
    const late = () => held.state.task?.id !== id;
    setErrorMsg(null);
    setStatusMsg(t.connecting);
    let answered = false;
    const folders = loadReportFolders();
    folders.catch(() => {});
    try {
      const h = await inTime(api.health(), t.engineDown);
      answered = true;
      if (h.birtVersion) setBirtVersion(h.birtVersion);
      // Before the list of the files asks for them. Without an answer, the ones this browser knows are shown
      await inTime(folders, t.engineDown).catch(() => {});
      if (h.defaultDir) {
        setDefaultWorkspaceDir(h.defaultDir);
        setWorkspaceDir(reportFolders(getSetting('folders'), h.defaultDir)[0]);
      }
      if (late()) return;
      const last = getRecentFiles()[0];
      if (h.openPath) {
        const snap = await inTime(api.getReport(), t.engineDown);
        if (late()) return;
        tell({ type: 'opened', id, snapshot: snap });
        showNow(null);
        recordRecent(snap.path);
        setStatusMsg('');
      } else if (!h.explicitlyClosed && last && getSetting('startup') === 'last') {
        // Another window may open its report meanwhile: it is then shown as it is
        held.send({ type: 'leave', next: { open: last } });
        await leaveNow({ again: false });
      } else {
        tell({ type: 'closed', id });
        setStatusMsg('');
        if (!h.explicitlyClosed && getSetting('startup') === 'dialog') {
          setPickerOpen(true);
          await scanDirectory(reportFolders(getSetting('folders'), h.defaultDir)[0] ?? '');
        }
      }
    } catch (e: any) {
      if (late()) return;
      setStatusMsg('');
      tell({ type: 'failed', id, down: !answered || isEngineDown(String(e?.message)) });
    }
  }, [recordRecent, scanDirectory, t.connecting]);

  useEffect(() => {
    void connect();
    return () => {
      inspectorSeq.current++;
      scanSeq.current++;
      clearTimeout(retry.current.timer);
    };
  }, []);

  /** Nothing is open any more */
  function emptied() {
    setPreview(null);
    setRenderAsked(false);
    setAiInsert(null);
    setVersionsOpen(false);
    setTour(null);
    setOpenError(null);
    setErrorMsg(null);
    setStatusMsg('');
  }

  const closeReport = () => leave({ close: true });

  /** Its file is in the trash, and the user agreed to lose the rest: also what another tab changed since */
  async function closeTrashed() {
    const seq = held.state.doc?.typedSeq;
    const now = await api.getReport().catch(() => null);
    if (now) tell({ type: 'edited', visit, snapshot: now });
    await leave({ close: true }, { agreed: true, about: visit });
    if (isHere() && held.state.doc?.typedSeq === seq && held.state.ask?.kind === 'leave' && held.send({ type: 'discard' })) await leaveNow();
  }

  /** The answers to the question before leaving, and to "another report is open" */
  const answer = (choice: 'cancel' | 'discard' | 'saveOther' | 'back') => {
    if (held.send({ type: choice }) && held.state.task) void leaveNow();
  };
  async function showOther() {
    const { doc: before } = held.state;
    if (!held.send({ type: 'show' })) return;
    const { id } = held.state.task!;
    const found = await engineNow();
    tell(!found ? { type: 'failed', id } : found.snapshot ? { type: 'opened', id, snapshot: found.snapshot } : { type: 'closed', id });
    showNow(before);
  }
  /** Everything typed here, for the clipboard, with the edits that no engine has */
  function copyTyped() {
    if (!doc) return;
    const xml = doc.xmlTyped ? [codePanelRef.current?.typedXml() ?? ''] : [];
    void navigator.clipboard.writeText([...(onlyHere(doc) ? [doc.snapshot.xml] : []), ...xml, ...doc.aside.map((a) => a.text), ...doc.drafts.map((d) => d.text)].join('\n\n'));
  }

  useEffect(() => {
    const check = () => tell({ type: 'event' });
    addEventListener(REPORT_CHANGED, check);
    return () => removeEventListener(REPORT_CHANGED, check);
  }, [tell]);

  const [outsideAsks, setOutsideAsks] = useState<Approval[]>([]);
  useEffect(() => {
    const es = new EventSource('/api/events');
    let reconcile = false;
    // Reconnecting after a drop may have missed an open, close or edit event
    es.addEventListener('connected', () => {
      if (reconcile) tell({ type: 'event' });
      reconcile = true;
    });
    // Hints only: the engine says what it has
    es.addEventListener('report-updated', () => tell({ type: 'event', follow: true }));
    es.addEventListener('report-closed', () => tell({ type: 'event' }));
    es.addEventListener('report-opened', () => tell({ type: 'event' }));
    es.addEventListener('file-changed', (e) => dispatchEvent(new CustomEvent(FILE_CHANGED, { detail: JSON.parse(e.data) })));
    es.addEventListener('versions', (e) => {
      const { report: about, problem } = JSON.parse(e.data);
      dispatchEvent(new Event(VERSIONS_CHANGED));
      if (!problem || about !== held.state.doc?.snapshot.path) return;
      const text = fill(t.versions.autoFailed, { reason: problemText(t, problem) });
      logEvent('warning', text);
      setStatusMsg(text);
    });
    es.addEventListener('git-placing', (e) => dispatchEvent(new CustomEvent(GIT_PLACING, { detail: JSON.parse(e.data) })));
    // Questions about an agent outside the chat panel
    es.addEventListener('approval', (e) => setOutsideAsks((all) => [...all, JSON.parse(e.data)]));
    es.addEventListener('approval-done', (e) => setOutsideAsks((all) => all.filter((a) => a.id !== JSON.parse(e.data).id)));
    // The bridge restarted: its questions are gone
    es.addEventListener('error', () => {
      reconcile = true;
      setOutsideAsks([]);
    });
    return () => es.close();
  }, [tell, t]);

  async function openPicker() {
    setOpenError(null);
    setPickerOpen(true);
    await scanDirectory(scannedDir || (reportFolders(savedFolders, defaultWorkspaceDir)[0] ?? ''));
  }

  /** The report reads parameters by name, and so does the program that runs it: the user decides. True when it is such a question, also when its report is gone. */
  function askRename(e: ApiError, name: string, run: () => Promise<void>, dropped?: () => void): boolean {
    // Not a question: whoever shows the refusal takes its message
    if (e.code === 'NAME_TAKEN') e.message = comfortText().taken;
    if (e.code === 'NAME_INVALID') e.message = comfortText().invalidName;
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
    tell({ type: 'edited', visit, snapshot: next });
    if (render && held.state.doc?.snapshot === next) setRenderVersion((v) => v + 1);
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
    if (held.state.doc?.selectedId === id) changeView(visit, { inspector: res.element });
  }

  async function handleSetProperty(id: number, name: string, value: unknown, clear = false, agreed?: boolean): Promise<void> {
    let res;
    try {
      res = await api.setProperty(id, name, value, clear, agreed);
    } catch (e) {
      if ((e as ApiError).code === 'CHANGED' || (e as ApiError).code === 'OTHER_REPORT') {
        tell({ type: 'event' });
        throw e;
      }
      if (!askRename(e as ApiError, String(value ?? ''), () => handleSetProperty(id, name, value, clear, true))) throw e;
      // The field that asked shows again the name the element still has. Once the user agreed, it already does.
      if (agreed) return;
      throw notRenamed();
    }
    await showEdit(id, res);
  }

  async function showEdit(id: number, res: { report: ReportSnapshot; element: ElementInspector }) {
    showReport(res.report);
    if (held.state.doc?.selectedId === id) changeView(visit, { inspector: res.element });
    else if (held.state.doc) await loadInspector(held.state.doc.selectedId);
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

  /** Pictures pasted or dropped: each one is an undo step. The first may go into an image that is there, the others follow it. */
  async function handlePictures(files: File[], place: PicturePlace) {
    if (!report) return;
    const refused: string[] = [];
    let at = place;
    try {
      setErrorMsg(null);
      for (const file of files) {
        if (!isPictureFile(file)) {
          refused.push(file.name);
          continue;
        }
        const picture = { name: file.name, data: await readFile(file) };
        if (!isHere()) return;
        try {
          if ('replace' in at) {
            const id = at.replace;
            const res = await api.mutateStructure(id, 'images', 'add', { item: picture });
            await showEdit(id, res);
            if (!isHere()) return;
            handleSelect(id);
            setStatusMsg(t.imageReplaced);
            at = afterItem(res.report, id);
          } else {
            const res = await api.addElement({ type: 'Image', ...at, picture });
            showReport(res.report);
            if (!isHere()) return;
            handleSelect(res.newId);
            if (at.position != null) at = { ...at, position: at.position + 1 };
          }
        } catch (e: any) {
          if (e.code !== 'IMAGE_TYPE') throw e;
          refused.push(file.name);
        }
      }
      if (refused.length) setErrorMsg(fill(t.imagesRefused, { detail: refused.join(', ') }));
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

  /** The latest copy is the one that is pasted: a picture copied before leaves the clipboard of the computer */
  function markCopied(id: number) {
    const node = report && findNodeInReport(report, id);
    if (node) navigator.clipboard?.writeText(`${elementName(t, node)} #${id}`).catch(() => {});
  }

  async function handleCopyElement(id: number) {
    if (!report) return;
    markCopied(id);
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
    markCopied(id);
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

  async function handleUpdateDataSet(id: number, payload: UpdateDataSetPayload) {
    setErrorMsg(null);
    const res = await api.updateDataSet(id, payload);
    if (res.columnsError) setErrorMsg(fill(t.data.columnsUnread, { reason: explainProblem(queryReason(res.columnsError), t.renderCauses) }));
    showReport(res.report);
    handleSelect(id);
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
    void loadInspector(held.state.doc?.selectedId ?? null);
  }

  async function handleBindTableColumn(tableId: number, payload: BindTableColumnPayload) {
    try {
      setErrorMsg(null);
      const res = await api.bindTableColumn(tableId, payload);
      showReport(res.report);
      if (typeof res.dataItemId === 'number') {
        handleSelect(res.dataItemId);
      } else {
        await loadInspector(held.state.doc?.selectedId ?? null);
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
      await loadInspector(held.state.doc?.selectedId ?? null);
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
    await loadInspector(held.state.doc?.selectedId ?? null);
  }

  function handleSelectMany({ main, ids }: Selection) {
    if (main !== held.state.doc?.selectedId) handleSelect(main);
    changeView(visit, { manySelected: ids });
  }

  async function applyDraft(draft: CodeDraft) {
    try {
      const { id, name, text, base, report: path } = draft;
      const res = await api.setProperty(id, name, { value: text, was: base, report: path });
      changeDrafts((drafts) => settleDraft(drafts, draft), 'moved');
      await showEdit(id, res);
    } catch (e) {
      // Changed by another client: show what the report has now
      if ((e as ApiError).code) {
        tell({ type: 'event' });
        await look();
      }
      throw e;
    }
  }

  /** Applies the drafts that overwrite nothing unseen, and returns the others. */
  async function applyDrafts(): Promise<CodeDraft[]> {
    const left: CodeDraft[] = [];
    for (const draft of held.state.doc?.drafts ?? []) {
      const snap = await api.getReport();
      const element = draft.report === snap.path && elementSpot(snap.xml, draft.id) !== null ? await api.getElement(draft.id) : null;
      const saved = [...(element?.scripts ?? []), ...(element?.properties ?? [])].find((p) => p.name === draft.name)?.value;
      if (!isHere()) return left;
      const live = findDraft(held.state.doc?.drafts ?? [], draft);
      // Discarded while validating: do not submit and do not keep as unresolved
      if (!live) continue;
      // Edited or rebased while validating: skip stale text and leave the newer draft pending
      if (live.text !== draft.text || live.base !== draft.base || live.replaced !== draft.replaced) {
        left.push(live);
        continue;
      }
      if (!element || isOutdated(draft, element.type, String(saved ?? ''))) left.push(draft);
      else await applyDraft(draft);
    }
    return left;
  }

  const [typedComments, setTypedComments] = useState({ path: '', count: 0 });

  /** The XML replaces the whole report. What another tab changed in it is shown first, and the typed text is set aside */
  async function applyTypedXml(xml: string, onSnapshot?: (xml: string, revision: string) => void, baseRevision?: string) {
    if (!report || !isHere()) throw new Error(t.xmlReplaced);
    const before = held.state.doc?.snapshot.xml ?? report.xml;
    let snap: ReportSnapshot;
    try {
      // Use the revision drawn with this editor (or just acknowledged by its own previous apply), even when a newer one already reached the session.
      snap = await api.applyXml(xml, report.path, baseRevision ?? report.revision);
    } catch (e: any) {
      if (e.code !== 'XML_CHANGED') throw e;
      tell({ type: 'event' });
      throw new Error(t.xmlReplaced);
    }
    if (hasXmlComments(xml)) setTypedComments((was) => ({ path: snap.path, count: was.path === snap.path ? was.count + 1 : 1 }));
    onSnapshot?.(snap.xml, snap.revision);
    await showReplaced(snap, before);
  }

  /** The whole text of the report was replaced */
  async function showReplaced(snap: ReportSnapshot, before: string) {
    changeDrafts((drafts) => trackElements(drafts, snap.path, snap.xml, before), 'moved');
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
    await applyTypedXml(xml);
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
    return { kind: 'element', label: node ? elementLabel(t, node) : id === report!.id ? t.reportRoot : `#${id}`, text: reference };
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

  const handleSave = (typedPath?: string) => save({ target: typedPath && withReportExtension(typedPath) });
  /** The desktop window wants to close: `answer` tells it */
  const [quitting, setQuitting] = useState<{ name: string; formula: boolean; answer: (yes: boolean) => void } | null>(null);
  async function mayQuit(): Promise<boolean> {
    // A name or a label still being typed is applied when its field is left
    if (!typedElsewhere() && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await new Promise((resolve) => setTimeout(resolve));
    await editsAnswered();
    // The engine may have edits that this page was not told about. Without an answer, the page only knows its own
    const engine = await Promise.race([api.getReport().catch(() => null), new Promise<null>((resolve) => setTimeout(resolve, 3000, null))]);
    const { doc: open } = held.state;
    const mine = !!open && dirty(open);
    const formula = typedElsewhere();
    if (!mine && !engine?.needsSave && !formula) return true;
    const name = (mine ? open.snapshot.fileName : engine?.fileName) ?? open?.snapshot.fileName ?? '';
    return new Promise((answer) => setQuitting({ name, formula, answer }));
  }
  function answerQuit(yes: boolean) {
    quitting?.answer(yes);
    // A slow save can answer a question that was cancelled meanwhile
    setQuitting((now) => (now === quitting ? null : now));
  }
  const quitRef = useRef(mayQuit);
  quitRef.current = mayQuit;
  useEffect(() => answerClosing(() => quitRef.current()), []);

  /** Yes to a question that a save answers. The next one keeps what was chosen, also where to go after */
  const answerSave = (version?: VersionChoice) => save({ answer: true, version });

  /** True when everything typed is in the file */
  async function save(choice: { answer?: boolean; target?: string; version?: VersionChoice }): Promise<boolean> {
    // Enter and shortcuts can repeat before React disables the controls.
    if (!report || !isHere() || !held.send({ type: 'save', ...choice })) return false;
    const { id, target, disk, version, next } = held.state.task!;
    changeSaveAs({ error: undefined });
    setErrorMsg(null);
    try {
      // Commit a focused inspector or toolbar field before flushing code and saving
      const beforeBlur = editMark();
      const active = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
      const inField = !!active && typeof active.blur === 'function'
        && (typeof active.matches === 'function'
          ? active.matches('input, textarea, select, [contenteditable="true"]') && !active.closest?.('.monaco-editor, [role="dialog"]')
          : active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable);
      if (inField) {
        active.blur();
        await new Promise((resolve) => setTimeout(resolve));
      }
      const edits = await waitEdits(5000, beforeBlur);
      if (!edits.settled) {
        if (target) changeSaveAs({ error: t.editStillPending });
        else setErrorMsg(t.editStillPending);
        return false;
      }
      if (edits.failed) {
        if (!held.state.doc?.renameAsk) {
          const text = edits.error || t.typedNotSaved;
          if (target) changeSaveAs({ error: text });
          else setErrorMsg(text);
        }
        return false;
      }
      if (codePanelRef.current) {
        const ok = await codePanelRef.current.flushPending();
        if (!ok) {
          // The reason is written there, but not that nothing was saved
          if (!visible.code) togglePanel('code');
          if (target) changeSaveAs({ error: t.typedNotSaved });
          else setErrorMsg(t.typedNotSaved);
          return false;
        }
      }
      const left = await applyDrafts();
      // Another report was opened since: it is not the one to save
      if (!isHere()) return false;
      const res = await api.save(target, disk, version);
      changeDrafts((drafts) => moveDrafts(drafts, report.path, res.path), 'moved');
      tell({ type: 'saved', id, path: res.path, revision: res.revision });
      // The preview belongs to one file: under its new name it is rendered again
      if (res.path !== report.path) setRenderVersion((v) => v + 1);
      const snap = held.state.doc!.snapshot;
      recordRecent(res.path);
      changeSaveAs(null);
      setStatusMsg(snap.needsSave ? t.unsavedChanges : `${t.saved} ${snap.fileName}`);
      logEvent('info', t.journal.saved.replace('{name}', snap.fileName));
      if (left.length > 0) {
        // Show what changed, for the choice. The texts without an element have their own message.
        await look();
        const toChoose = left.filter((d) => d.report === snap.path && elementSpot(snap.xml, d.id) !== null);
        if (toChoose.length > 0) setErrorMsg(t.draftsNotSaved.replace('{list}', describeDrafts(toChoose)));
      }
      const all = left.length === 0 && isHere() && !dirty(held.state.doc!);
      if (all && next) await leave(next);
      return all;
    } catch (e: any) {
      if (e.code === 'FILE_CHANGED' || e.code === 'FILE_EXISTS') tell({ type: 'conflict', id, ask: { kind: 'overwrite', code: e.code, disk: e.detail } });
      else if (e.code === 'VERSION') tell({ type: 'conflict', id, ask: { kind: 'version', need: e.detail } });
      else {
        const text = e.code === 'LIBRARY_MISSING' ? t.saveLibraryMissing.replace('{detail}', () => e.detail ?? '')
          : target ? t.saveBadFolder.replace('{dir}', () => folderOf(target) || target) : e.message;
        if (target) changeSaveAs({ error: text });
        else setErrorMsg(text);
      }
      return false;
    } finally {
      tell({ type: 'failed', id }); // unless it was saved, or asks something
    }
  }

  function openSaveAs() {
    if (!report) return;
    changeView(visit, { saveAs: { name: report.fileName, folder: folderOf(report.path), browse: false } });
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
    statusMsg, statusSeq, engine: session.engine, errorMsg, setErrorMsg, saving, birtVersion, format, setFormat, autoRender,
    setAutoRender, renderAsked, setRenderAsked, preview, setPreview, codeDirty, aside: doc?.aside ?? NO_ASIDE, codeDrafts,
    changeDrafts, changeTyped, codePanelRef, mainRef, sidebarSlot, setSidebarSlot, narrowWindow, sidebarShown, showSidebar,
    visible, panelWeights, togglePanel, applyPreset, startPanelResize, pickerOpen, setPickerOpen,
    versionsOpen, setVersionsOpen, drawerOpen, setDrawerOpen, diagnostics, tooWide, completedTours,
    setCompletedTours, reward, setReward, dismissReward, tour, setTour, refreshTours, upNext, tourFrom,
    setTourFrom, tourAfterOpen, setTourAfterOpen, newBirt, setNewBirt, searchFrom, setSearchFrom, searchAll,
    saveAs, changeSaveAs, saveAsPath, newPage, setNewPage, owner: doc?.owner ?? 'here',
    hasTyped: !!doc && typed(doc), lostInEngine: !!doc && onlyHere(doc), copyTyped,
    recentFiles, ask, defaultWorkspaceDir, workspaceDir,
    setWorkspaceDir, files, fileFilter, setFileFilter, recentDates, openError, setOpenError, folderError,
    previewParameters, databases, selectedIds, deletable, isDirty, lostDrafts, handleSelect,
    openTour, openDemoForTour, requestOpen, submitPickerPath, shownFiles, shownRecent, connect,
    quitting, answerQuit, closeReport, closeTrashed, leave, answer, leaving, showOther, outsideAsks, setOutsideAsks, openPicker,
    handleRenameElement, handleSetProperty, handleMutateStructure, handleAddElement, handlePictures, handleMoveElement,
    handleDuplicateElement, handleCopyElement, handleCutElement, handleNewPage, handlePasteElement,
    handleTableOp, handleCreateDataSource, handleCreateDataSet, handleUpdateDataSet, handleDataChanged, handleReportEdited,
    handleBindTableColumn, handleManageTableGroup, handleDeleteElement, handleDeleteMany,
    handleSetPropertyBatch, handleSelectMany, applyDraft, typedComments, applyTypedXml, applyTyped,
    restoreVersion, revertTurn, handleUndo, handleRedo, aiInsert, setAiInsert, renameAsked, setRenameAsked,
    revealAsked, setRevealAsked, scriptAsked, setScriptAsked, xmlLineAsked, setXmlLineAsked, scriptPlace,
    askAi, askFix, openScript, pickMatch, cleanAxelorLogins, elementRefOf, handleSendReference, nameOfElement,
    showNote, handleSave, answerSave, openSaveAs, openCheck, askRender, toggleTerminal, typeCommand,
  } as const;
}

export type Studio = ReturnType<typeof useStudio>;

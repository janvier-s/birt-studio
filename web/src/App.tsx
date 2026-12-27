import { ProblemText } from './components/ProblemText';
import { FILE_CHANGED, FileChangedBar } from './components/FileChangedBar';
import { XmlCommentsBar } from './components/XmlCommentsBar';
import { hasXmlComments } from './lib/xml-comments';
import { NewPageDialog, type NewPage } from './components/NewPageDialog';
import { extraText } from './lib/extra-text';
import { previewExtrasText } from './lib/preview-extras-text';
import { AxelorLogins } from './components/AxelorLogins';
import { CheckButton, DiagnosticsDrawer } from './components/DiagnosticsDrawer';
import { TooWide } from './components/visual/WidthWarning';
import { noteAxelorReport, useAxelorVisibility } from './lib/axelor-mode';
import { withoutAxelor } from './lib/no-axelor-text';
import { diagnosticsText, overflowIds } from './lib/diagnostics-text';
import { useDiagnostics } from './lib/use-diagnostics';
import { isAxelorReport } from './lib/form-text';
import { undeclaredParameters } from './lib/preview';
import { renderText } from './lib/render-text';
import { explainProblem } from './lib/render-problems';
import { createElement, Fragment, useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, lazy, Suspense } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  GraduationCap,
  Download,
  FileText,
  Sheet,
  Accessibility,
  Presentation,
  FilePlus2,
  FolderOpen,
  FolderSearch,
  Waypoints,
  Info,
  Keyboard,
  LayoutGrid,
  LayoutPanelLeft,
  ListTree,
  LayoutTemplate,
  Moon,
  MoreHorizontal,
  Redo2,
  RefreshCw,
  Save,
  SaveAll,
  Settings,
  ShieldCheck,
  Sparkles,
  SquareTerminal,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { DocumentPdf, FileCodeCorner } from './components/ui/extra-icons';
import { meanReport, REPORT_CHANGED } from './lib/page-key';
import { api, type ApiError, type InUse, type PasteMissing, type WorkspaceMatch, type WorkspaceSearchFile } from './api';
import { databasesOf, isJdbc } from './lib/database';
import type { VersionChoice, VersionNeed } from './api';
import { getMessages, type Lang } from './i18n';
import type {
  Approval,
  BindTableColumnPayload,
  CreateDataSetPayload,
  CreateDataSourcePayload,
  DesignFileEntry,
  ElementInspector,
  ManageTableGroupPayload,
  ReportSnapshot,
} from './types';
import { NARROW } from './lib/app-zoom';
import { filterFiles, translationKey } from './lib/canvas';
import { discardDraft, elementSpot, isOutdated, moveDrafts, settleDraft, trackElements, type CodeDraft, type CodeDrafts } from './lib/code-drafts';
import { ExpressionBuilder } from './components/ExpressionBuilder';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Dialog } from './components/ui/dialog';
import { Field, Input } from './components/ui/field';
import { IconButton } from './components/ui/icon-button';
import { Menu, withKeys, type MenuEntry } from './components/ui/menu';
import { actionFor, PAGE_ACTION, useKeys } from './lib/shortcuts';
import { SECTION_TITLE_CLASS } from './components/ui/section-title';
import { Tooltip } from './components/ui/tooltip';
import { cn, FOCUS_RING } from './lib/cn';
import { GlobalSearchDialog } from './components/GlobalSearchDialog';
import { ReportFilesSidebar } from './components/ReportFilesSidebar';
import { lineOfMatch } from './lib/workspace-files';
import { workspaceFilesText } from './lib/workspace-files-text';
import { startDrag } from './lib/drag';
import { CodePanel, type CodePanelHandle } from './components/CodePanel';
import { ReportRow } from './components/ReportRow';
import { canMove, VisualBuilder, type TableOpPayload, findNodeInReport } from './components/VisualBuilder';
import { PreviewPanel, type OutputFormat, type PreviewState } from './components/PreviewPanel';
import { elementReference } from './lib/element-ref';
import { codeRef, previewRef, type ChatRef } from './lib/chat-refs';
import { ApprovalCard } from './components/ApprovalCard';
import { AiChatPanel } from './components/AiChatPanel';
import { ReportNotes } from './components/ReportNotes';
import { elementOf, surfaceOf, type Note } from './lib/annotations';
import { multiText } from './lib/multi-annot-text';
import type { Selection } from './lib/multi-select';
import { ContextMenu } from './components/ContextMenu';
import { elementLabel, elementName } from './lib/element-name';
import { fill, queryReason } from './lib/data-text';
import { changeWithRipple } from './lib/theme-ripple';
import { fitPanels, NARROW_PANELS, PANEL_KEYS, readPanels, shownPanels, togglePanel as toggled, writePanels, type PanelKey, type Panels } from './lib/panels';
import { isEngineDown, openProblem } from './lib/plain-error';
import { EmptyState } from './components/ui/empty';
import { Splash } from './components/Splash';
import { InlineAlert } from './components/ui/inline-alert';
import { undoName } from './lib/undo-name';
import { logEvent } from './lib/log';
import { FolderPicker, folderText } from './components/FolderPicker';
import { REPORT_EXT_RE, saveAsPathOf, withReportExtension } from './lib/report-path';
import { Spinner } from './components/ui/spinner';
import { TrustDialog } from './components/TrustDialog';
import { SettingsDialog, type SettingsPlace } from './components/settings/SettingsDialog';
import { NewBirtDialog } from './components/Templates';
import { Spotlight, StepCount, TOUR_ICONS, TourGuide, TourOffer } from './components/TourGuide';
import { UiActions } from './components/UiChip';
import { elementRef, UI_REFS, type UiRef } from './lib/ui-refs';
import { RUN_EVENT } from './lib/run-in-terminal';
import { BirtieIcon } from './components/BirtieIcon';
import { TopicCount, TourProgress, TourReward } from './components/TourReward';
import { finishTour, nextTour, pausedTour, toursSeen, TOUR_TOPICS, type TourId } from './lib/tours';
import { problemText, VERSIONS_CHANGED } from './lib/versions';
import { getSetting, reportFolders, resolveTheme, useSetting } from './lib/settings';


/** Under this window width, the sidebar stays closed until asked for, then lies over the panels */
const isNarrow = () => window.innerWidth < NARROW;
/** A panel is at least this wide, or this share of an equal split in a crowded window: there is always room to drag */
const PANEL_MIN_PX = 240;
const PANEL_MIN_SHARE = 0.8;
/** The panel sets of the layout menu */
const PRESETS: PanelKey[][] = [['code', 'visual'], ['visual', 'preview'], ['code', 'preview'], ['code', 'preview', 'ai'], ['code', 'visual', 'preview', 'ai']];

const DEFAULT_WEIGHTS: Record<PanelKey, number> = {
  code: 0.95,
  visual: 1.55,
  preview: 1.1,
  ai: 0.85,
};

const PANELS_KEY = 'birt-studio-panels-v1';
const SIDEBAR_KEY = 'birt-studio-sidebar-open';

function panelsAtStart(): PanelKey[] {
  const start = getSetting('startLayout');
  return start === 'last' ? readPanels(localStorage.getItem(PANELS_KEY)) : (start.split('+') as PanelKey[]);
}

function getInitialWeights(): Record<PanelKey, number> {
  try {
    const raw = localStorage.getItem('birt-studio-panel-weights');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const saved = Object.entries(parsed).filter(([, w]) => typeof w === 'number' && w > 0 && Number.isFinite(w));
        return { ...DEFAULT_WEIGHTS, ...Object.fromEntries(saved) };
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_WEIGHTS;
}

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

const folderOf = (path: string) => path.split('/').slice(0, -1).join('/');
/** The end of a folder path says more than its start */
const shortFolder = (dir: string) => (dir.split('/').length > 4 ? `…/${dir.split('/').slice(-3).join('/')}` : dir);

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function watchDark(changed: () => void) {
  darkQuery.addEventListener('change', changed);
  return () => darkQuery.removeEventListener('change', changed);
}

const TerminalPanel = lazy(() => import('./components/TerminalPanel'));
const VersionsDialog = lazy(() => import('./components/VersionsDialog'));

const CLOSE_REPORT = Symbol('close');
type AfterSave = string | typeof CLOSE_REPORT;

export default function App() {
  const keys = useKeys();
  const [lang, setLang] = useSetting('lang');
  const [eclipseTerms] = useSetting('eclipseTerms');
  const [paneLabels, setPaneLabels] = useSetting('paneLabels');
  const [barMenu, setBarMenu] = useState<{ x: number; y: number } | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(() => sessionStorage.getItem('birt-studio-terminal') === 'open');
  useEffect(() => {
    // It may have been turned off in the settings since
    if (terminalOpen) api.terminal().then(({ on }) => on || setTerminalOpen(false), () => setTerminalOpen(false));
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
  const [report, setReport] = useState<ReportSnapshot | null>(null);
  const axelor = useAxelorVisibility(report?.isAxelor);
  const allWords = getMessages(lang, eclipseTerms === 'on');
  const t = axelor.forWorkspaceUi ? allWords : withoutAxelor(allWords, lang);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  // An answer can arrive after another element was selected: it must not show under that one
  const selectedRef = useRef<number | null>(null);
  // With Cmd+click: the element above and others. A plain selection leaves only itself.
  const [manySelected, setManySelected] = useState<number[]>([]);
  const markSelected = useCallback((id: number) => {
    selectedRef.current = id;
    setSelectedId(id);
    setManySelected([]);
    api.setSelection(id);
  }, []);
  /** Counts the reports opened: each gets its own code editor, so that Cmd+Z never brings back the XML of another one */
  const [opened, setOpened] = useState(0);
  const [copied, setCopied] = useState<{ id: number; path: string; copyId: string } | null>(null);
  // Questions before a change that breaks something else, and copies that do not fit
  const [renameAsk, setRenameAsk] = useState<{ detail: InUse; name: string; left: boolean; uses?: { count: number; byName?: boolean }; run: () => Promise<void> } | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<{ detail: InUse; ids: number[] } | null>(null);
  const [pasteMissing, setPasteMissing] = useState<PasteMissing | null>(null);
  const [inspector, setInspector] = useState<ElementInspector | null>(null);
  const [renderVersion, setRenderVersion] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string>(t.connecting);
  // Until a report is open: what the start is waiting for
  const [start, setStart] = useState<'loading' | 'down' | 'none'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [birtVersion, setBirtVersion] = useState('4.26');
  const [format, setFormat] = useSetting('previewFormat');
  const [autoSetting, setAutoSetting] = useSetting('autoRender');
  const autoRender = autoSetting === 'on';
  const setAutoRender = useCallback((on: boolean) => setAutoSetting(on ? 'on' : 'off'), [setAutoSetting]);
  const [renderAsked, setRenderAsked] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [codeDirty, setCodeDirty] = useState(false);
  const [codeDrafts, setCodeDrafts] = useState<CodeDrafts>([]);
  // A save lasts several requests: it reads the drafts as they are now, not as they were when it started
  const draftsRef = useRef(codeDrafts);
  const changeDrafts = useCallback((change: (drafts: CodeDrafts) => CodeDrafts) => {
    draftsRef.current = change(draftsRef.current);
    setCodeDrafts(draftsRef.current);
  }, []);
  const codePanelRef = useRef<CodePanelHandle>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [sidebarSlot, setSidebarSlot] = useState<HTMLElement | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const start = getSetting('startSidebar');
    return start === 'last' ? localStorage.getItem(SIDEBAR_KEY) !== 'off' : start === 'open';
  });
  useEffect(() => localStorage.setItem(SIDEBAR_KEY, sidebarOpen ? 'on' : 'off'), [sidebarOpen]);
  const [openedWhenNarrow, setOpenedWhenNarrow] = useState(false);
  const [narrowWindow, setNarrowWindow] = useState(isNarrow);
  useEffect(() => {
    // Also sent when the zoom of the app changes
    const update = () => setNarrowWindow(isNarrow());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const sidebarShown = narrowWindow ? openedWhenNarrow : sidebarOpen;
  const showSidebar = (open: boolean) => (narrowWindow ? setOpenedWhenNarrow : setSidebarOpen)(open);

  const [panels, setPanels] = useState<Panels>(() => fitPanels({ open: panelsAtStart(), aside: [] }, narrowWindow));
  useEffect(() => setPanels((prev) => fitPanels(prev, narrowWindow)), [narrowWindow]);
  useEffect(() => localStorage.setItem(PANELS_KEY, writePanels(panels.open)), [panels]);
  const shownKeys = shownPanels(panels, narrowWindow);
  const visible = Object.fromEntries(PANEL_KEYS.map((k) => [k, shownKeys.includes(k)])) as Record<PanelKey, boolean>;
  const [panelWeights, setPanelWeights] = useState<Record<PanelKey, number>>(getInitialWeights);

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
  const [newPage, setNewPage] = useState<{ like?: number; from?: number } | null>(null);
  const [takenOver, setTakenOver] = useState<string | null>(null);
  const opening = useRef(false);
  // A save that would erase another file, or what another program wrote. `next` is the action after saving.
  const [versionAsk, setVersionAsk] = useState<{ need: VersionNeed; path?: string; force: boolean; next?: AfterSave } | null>(null);
  const [overwrite, setOverwrite] = useState<{ code: 'FILE_CHANGED' | 'FILE_EXISTS'; path?: string; next?: AfterSave } | null>(null);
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
    if (id == null) {
      setInspector(null);
      return;
    }
    try {
      const el = await api.getElement(id);
      if (selectedRef.current === id) setInspector(el);
    } catch {
      if (selectedRef.current === id) setInspector(null);
    }
  }, []);

  const handleSelect = useCallback(
    (id: number) => {
      markSelected(id);
      loadInspector(id);
    },
    [markSelected, loadInspector],
  );

  const scanDirectory = useCallback(async (rawDir: string) => {
    const dir = rawDir.trim().replace(/^['"]|['"]$/g, '');
    if (!dir) return;
    setFolderError('');
    setWorkspaceDir(dir);
    setFileFilter('');
    try {
      const res = await api.listFiles(dir);
      setFiles(res.files);
      setScannedDir(dir);
    } catch (e: any) {
      setFiles([]);
      setScannedDir('');
      setFolderError(isEngineDown(String(e?.message)) ? t.engineDown : t.pickerBadFolder);
    }
  }, [t]);

  const openPath = useCallback(
    async (path: string, at: OpenedFrom = 'path') => {
      setErrorMsg(null);
      setOpenError(null);
      setStatusMsg(`${t.opening} ${path.split('/').pop()}...`);
      opening.current = true;
      try {
        const snap = await api.openReport(path);
        pathRef.current = snap.path;
        setTakenOver(null);
        setReport(snap);
        setOpened((n) => n + 1);
        changeDrafts(() => []);
        setRenderVersion((v) => v + 1);
        const initialId = snap.body[0]?.id ?? snap.id;
        // Another report may use the same ids
        markSelected(initialId);
        await loadInspector(initialId);
        setStatusMsg('');
        recordRecent(snap.path);
        logEvent('info', t.journal.opened.replace('{name}', snap.fileName));
        setPickerOpen(false);
      } catch (e: any) {
        const message = String(e?.message || '');
        setStatusMsg('');
        setStart(isEngineDown(message) ? 'down' : 'none');
        setOpenError({ path, at, text: openProblem(message, t), detail: message });
      } finally {
        opening.current = false;
      }
    },
    [changeDrafts, markSelected, loadInspector, recordRecent, t],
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
        const unsaved = isDirty || (await api.getReport().catch(() => null))?.needsSave;
        if (unsaved) setPendingOpen(path);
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
      // Another tab may have changed the open report since this one read it
      const unsaved = isDirty || (await api.getReport().catch(() => null))?.needsSave;
      if (unsaved) setPendingOpen(path);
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
      const id = selectedRef.current;
      if (id == null) return;
      if (id !== snap.id && elementSpot(snap.xml, id) === null) handleSelect(snap.id);
      else await loadInspector(id);
    },
    [handleSelect, loadInspector],
  );

  const pathRef = useRef<string | undefined>(undefined);
  pathRef.current = report?.path;
  meanReport(report?.path);

  const refreshFromDaemon = useCallback(async () => {
    try {
      const snap = await api.getReport();
      // Another client opened another report
      if (pathRef.current !== snap.path) {
        setOpened((n) => n + 1);
        if (selectedRef.current != null) markSelected(selectedRef.current);
      }
      setReport(snap);
      setRenderVersion((v) => v + 1);
      await reselect(snap);
    } catch {
      // ignore
    }
  }, [reselect, markSelected]);

  const connect = useCallback(async () => {
      setStart('loading');
      setErrorMsg(null);
      setStatusMsg(t.connecting);
      let answered = false;
      try {
        const h = await api.health();
        answered = true;
        if (h.birtVersion) setBirtVersion(h.birtVersion);
        if (h.defaultDir) {
          setDefaultWorkspaceDir(h.defaultDir);
          setWorkspaceDir(reportFolders(getSetting('folders'), h.defaultDir)[0]);
        }
        if (h.openPath) {
          const snap = await api.getReport();
          setReport(snap);
          setRenderVersion((v) => v + 1);
          const initialId = snap.body[0]?.id ?? snap.id;
          handleSelect(initialId);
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
        setStatusMsg('');
        setStart(!answered || isEngineDown(String(e?.message)) ? 'down' : 'none');
      }
  }, [handleSelect, openPath, recordRecent, scanDirectory, t.connecting]);

  useEffect(() => void connect(), []);

  const closing = useRef(false);
  const clearReport = useCallback(() => {
    pathRef.current = undefined;
    selectedRef.current = null;
    setSelectedId(null);
    setManySelected([]);
    setInspector(null);
    setReport(null);
    setPreview(null);
    setRenderAsked(false);
    setScriptAsked(null);
    setAiInsert(null);
    setRenameAsk(null);
    setDeleteAsk(null);
    setPasteMissing(null);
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
  }, [changeDrafts]);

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
    const mine = pathRef.current;
    if (!mine) return;
    if (!(await api.getReport().catch(() => null))?.needsSave) return openPath(mine);
    // The question about unsaved changes is then about the other report, on screen
    await showOther();
    setPendingOpen(mine);
  }

  /** Is the report of this tab still the open one? */
  const checkOpen = useCallback(async () => {
    if (opening.current || !pathRef.current) return;
    const now = await api.getReport().catch(() => null);
    if (now && !opening.current && now.path !== pathRef.current) setTakenOver(now.path);
  }, []);
  useEffect(() => {
    const check = () => void checkOpen();
    addEventListener(REPORT_CHANGED, check);
    return () => removeEventListener(REPORT_CHANGED, check);
  }, [checkOpen]);

  const localDraft = useRef(false);
  localDraft.current = codeDirty || codeDrafts.length > 0;
  const [outsideAsks, setOutsideAsks] = useState<Approval[]>([]);
  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('report-updated', () => {
      refreshFromDaemon();
    });
    es.addEventListener('report-closed', () => {
      if (!pathRef.current || closing.current || opening.current) return;
      if (localDraft.current) setErrorMsg(t.closedElsewhere);
      else clearReport();
    });
    es.addEventListener('report-opened', () => void checkOpen());
    es.addEventListener('file-changed', (e) => dispatchEvent(new CustomEvent(FILE_CHANGED, { detail: JSON.parse(e.data) })));
    es.addEventListener('versions', (e) => {
      const { report: about, problem } = JSON.parse(e.data);
      dispatchEvent(new Event(VERSIONS_CHANGED));
      if (!problem || about !== pathRef.current) return;
      const text = fill(t.versions.autoFailed, { reason: problemText(t, problem) });
      logEvent('warning', text);
      setStatusMsg(text);
    });
    // Questions about an agent outside the chat panel
    es.addEventListener('approval', (e) => setOutsideAsks((all) => [...all, JSON.parse(e.data)]));
    es.addEventListener('approval-done', (e) => setOutsideAsks((all) => all.filter((a) => a.id !== JSON.parse(e.data).id)));
    // The bridge restarted: its questions are gone
    es.addEventListener('error', () => setOutsideAsks([]));
    return () => es.close();
  }, [refreshFromDaemon, clearReport, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inEditable =
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        (document.activeElement as HTMLElement)?.isContentEditable;

      if (e.defaultPrevented) return;
      const action = actionFor(e, 'visual');
      if (action === 'remove' && !inEditable && selectedIds.length > 1) {
        if (deletable.length) {
          e.preventDefault();
          void handleDeleteMany(deletable);
        }
        return;
      }
      if (action === 'remove' && !inEditable && selectedId && report && selectedId !== report.id) {
        if (inspector?.id === selectedId && !['Cell', 'Row', 'Column', 'SimpleMasterPage'].includes(inspector.type)) {
          e.preventDefault();
          handleDeleteElement(selectedId);
        }
        return;
      }

      // The code editor, the chat and the dialogs give Cmd+Enter their own meaning
      if (action === 'render') {
        if (!document.querySelector('[role="dialog"]')) {
          e.preventDefault();
          askRender();
        }
        return;
      }
      if (action === 'searchAll') {
        e.preventDefault();
        if (!document.querySelector('[role="dialog"]')) searchAll();
      } else if (action === 'save') {
        e.preventDefault();
        handleSave();
      } else if (action === 'undo') {
        if (inEditable) return;
        e.preventDefault();
        handleUndo();
      } else if (action === 'redo') {
        if (inEditable) return;
        e.preventDefault();
        handleRedo();
      } else if (action === 'duplicate' && !inEditable && selectedId && report && selectedId !== report.id) {
        e.preventDefault();
        handleDuplicateElement(selectedId);
      } else if (action === 'copy' && !inEditable && !window.getSelection()?.toString() && selectedId && report && selectedId !== report.id) {
        e.preventDefault();
        void handleCopyElement(selectedId);
      } else if (action === 'cut' && !inEditable && !window.getSelection()?.toString() && selectedId && report && selectedId !== report.id && inspector?.id === selectedId && !['Cell', 'Row', 'Column', 'SimpleMasterPage'].includes(inspector.type)) {
        e.preventDefault();
        void handleCutElement(selectedId);
      } else if (action === 'paste' && !inEditable && copied && report) {
        e.preventDefault();
        handlePasteElement(selectedId ?? report.id);
      }
    };
    const onPageAction = (e: Event) => {
      const { detail } = e as CustomEvent;
      if (detail === 'save') void handleSave();
      else if (detail === 'searchAll') searchAll();
      else askRender();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener(PAGE_ACTION, onPageAction);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(PAGE_ACTION, onPageAction);
    };
  });

  async function openPicker() {
    setOpenError(null);
    setPickerOpen(true);
    await scanDirectory(scannedDir || (reportFolders(savedFolders, defaultWorkspaceDir)[0] ?? ''));
  }

  /** The report reads parameters by name, and so does the program that runs it: the user decides. True when the question is on screen. */
  function askRename(e: ApiError, name: string, run: () => Promise<void>): boolean {
    if (e.code === 'RENAME_USES' || e.code === 'RENAME_LEFT') {
      setRenameAsk({ detail: e.detail as unknown as InUse, name, left: e.code === 'RENAME_LEFT', uses: e.detail as unknown as { count: number; byName?: boolean }, run });
      return true;
    }
    if (e.code !== 'PARAM_NAME' && e.code !== 'PARAM_LEFT') return false;
    setRenameAsk({ detail: e.detail as unknown as InUse, name, left: e.code === 'PARAM_LEFT', run });
    return true;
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
    setReport(res.report);
    if (selectedRef.current === id) setInspector(res.element);
    if (agreed) setRenderVersion((v) => v + 1);
  }

  async function handleSetProperty(id: number, name: string, value: unknown, clear = false, agreed?: boolean): Promise<void> {
    let res;
    try {
      res = await api.setProperty(id, name, value, clear, agreed);
    } catch (e) {
      if (!askRename(e as ApiError, String(value ?? ''), () => handleSetProperty(id, name, value, clear, true))) throw e;
      // Drawn anew, the field shows the name the parameter still has
      setInspector(null);
      await loadInspector(selectedRef.current);
      return;
    }
    await showEdit(id, res);
  }

  async function showEdit(id: number, res: { report: ReportSnapshot; element: ElementInspector }) {
    setReport(res.report);
    if (selectedRef.current === id) setInspector(res.element);
    else await loadInspector(selectedRef.current);
    setRenderVersion((v) => v + 1);
  }

  async function handleMutateStructure(
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
    agreed?: boolean,
  ): Promise<void> {
    let res;
    try {
      res = await api.mutateStructure(id, name, action, opts, agreed);
    } catch (e) {
      if (!askRename(e as ApiError, String(opts.item?.name ?? ''), () => handleMutateStructure(id, name, action, opts, true))) throw e;
      return;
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
      const res = await api.addElement({
        parentId: toFooter ? page.id : parentId,
        type,
        ...(toFooter ? { slotName: 'pageFooter' } : opts?.slotName ? { slotName: opts.slotName } : {}),
        ...(opts?.text ? { text: opts.text } : type === 'Label' ? { text: t.newLabelText } : {}),
      });
      setReport(res.report);
      setRenderVersion((v) => v + 1);
      handleSelect(res.newId);
      if (toFooter) setStatusMsg(t.pageNumberInFooter);
      return res.newId;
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
      setReport(res.report);
      setRenderVersion((v) => v + 1);
      handleSelect(id);
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }

  async function handleDuplicateElement(id: number) {
    try {
      setErrorMsg(null);
      const res = await api.duplicateElement(id);
      setReport(res.report);
      setRenderVersion((v) => v + 1);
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
    await handleDeleteElement(id);
  }

  async function handleNewPage(page: NewPage) {
    const res = await api.addMasterPage(page);
    setReport(res.report);
    setRenderVersion((v) => v + 1);
    handleSelect(page.from ?? res.newId);
  }

  async function handlePasteElement(targetParentId: number, targetSlotName?: string) {
    if (!copied) return;
    try {
      setErrorMsg(null);
      const target = { targetParentId, targetSlotName };
      const res = copied.path === report?.path ? await api.pasteElement(copied.id, target) : await api.pasteCopied(copied.copyId, target);
      setReport(res.report);
      setRenderVersion((v) => v + 1);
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
      setReport(res.report);
      setRenderVersion((v) => v + 1);
      handleSelect(res.focusId);
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }

  async function handleCreateDataSource(payload: CreateDataSourcePayload) {
    setErrorMsg(null);
    const res = await api.createDataSource(payload);
    setReport(res.report);
    setRenderVersion((v) => v + 1);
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
    setReport(res.report);
    setRenderVersion((v) => v + 1);
    const createdId =
      res.id ?? res.newId ?? res.report.dataSets.find((d) => d.name === payload.name)?.id;
    if (createdId != null) {
      handleSelect(createdId);
    }
  }

  /** A parameter was created, or a query received its values */
  function handleDataChanged(res: { report: ReportSnapshot; columnsError?: string }, select?: number) {
    setErrorMsg(res.columnsError ? fill(t.data.columnsUnread, { reason: explainProblem(queryReason(res.columnsError), t.renderCauses) }) : null);
    setReport(res.report);
    setRenderVersion((v) => v + 1);
    if (select !== undefined) handleSelect(select);
  }

  /** A window that saves by itself gives the report it got back */
  function handleReportEdited(next: ReportSnapshot) {
    setReport(next);
    setRenderVersion((v) => v + 1);
    void loadInspector(selectedRef.current);
  }

  async function handleBindTableColumn(tableId: number, payload: BindTableColumnPayload) {
    try {
      setErrorMsg(null);
      const res = await api.bindTableColumn(tableId, payload);
      setReport(res.report);
      setRenderVersion((v) => v + 1);
      if (typeof res.dataItemId === 'number') {
        handleSelect(res.dataItemId);
      } else {
        await loadInspector(selectedRef.current);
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
      setReport(res.report);
      setRenderVersion((v) => v + 1);
      await loadInspector(selectedRef.current);
    } catch (e: any) {
      e.message = groupMessage(e);
      setErrorMsg(e.message);
      throw e;
    }
  }

  async function handleDeleteElement(id: number, agreed = false) {
    if (!report) return;
    try {
      const res = await api.deleteElement(id, agreed);
      setReport(res.report);
      setRenderVersion((v) => v + 1);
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
      setReport(res.report);
      setRenderVersion((v) => v + 1);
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
    setReport(res.report);
    setRenderVersion((v) => v + 1);
    await loadInspector(selectedRef.current);
  }

  function handleSelectMany({ main, ids }: Selection) {
    if (main !== selectedRef.current) handleSelect(main);
    setManySelected(ids);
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
    setReport(snap);
    setRenderVersion((v) => v + 1);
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
    void api.tellRestored().catch(() => {});
    setStatusMsg(t.versions.restored);
    logEvent('info', t.versions.restored);
  }

  /** Takes back what one answer of the AI changed. The server refuses when anything else changed since. */
  async function revertTurn(turnId: string) {
    const before = report?.xml ?? '';
    if (!(await applyTyped())) throw Object.assign(new Error(t.versions.notReady), { code: 'NOT_READY' });
    const snap = await api.revertTurn(turnId);
    await showReplaced(snap, before);
  }

  async function handleUndo() {
    if (!report?.canUndo) return;
    const snap = await api.undo();
    setReport(snap);
    // What it says may be undone
    setStatusMsg('');
    setRenderVersion((v) => v + 1);
    await reselect(snap);
  }

  async function handleRedo() {
    if (!report?.canRedo) return;
    const snap = await api.redo();
    setReport(snap);
    setRenderVersion((v) => v + 1);
    await reselect(snap);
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
  }, [opened]);

  async function cleanAxelorLogins() {
    try {
      const { report: snap } = await api.cleanAxelorLogins();
      setReport(snap);
      setRenderVersion((v) => v + 1);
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
    { force = false, version, next }: { force?: boolean; version?: VersionChoice; next?: AfterSave } = {},
  ): Promise<boolean> {
    if (!report) return false;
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
      const res = await api.save(targetPath, force, version);
      if (report) changeDrafts((drafts) => moveDrafts(drafts, report.path, res.path));
      const snap = await api.getReport();
      setReport(snap);
      // The preview belongs to one file: under its new name it is rendered again
      if (res.path !== report.path) setRenderVersion((v) => v + 1);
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
      return left.length === 0;
    } catch (e: any) {
      if (e.code === 'FILE_CHANGED' || e.code === 'FILE_EXISTS') setOverwrite({ code: e.code, path: targetPath, next });
      else if (e.code === 'VERSION') setVersionAsk({ need: e.detail, path: targetPath, force, next });
      else if (e.code === 'LIBRARY_MISSING') (targetPath ? setSaveError : setErrorMsg)(t.saveLibraryMissing.replace('{detail}', () => e.detail ?? ''));
      else if (targetPath) setSaveError(t.saveBadFolder.replace('{dir}', () => folderOf(targetPath) || targetPath));
      else setErrorMsg(e.message);
      return false;
    } finally {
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

  function togglePanel(key: PanelKey) {
    setPanels((prev) => toggled(prev, key, narrowWindow));
    if (narrowWindow && !visible[key] && shownKeys.length >= NARROW_PANELS) setStatusMsg(t.narrowPanels);
  }

  function applyPreset(keys: PanelKey[]) {
    setPanels({ open: keys, aside: [] });
  }

  function startPanelResize(leftKey: PanelKey, rightKey: PanelKey, e: React.PointerEvent<HTMLElement>) {
    const main = mainRef.current;
    if (!main) return;
    const active = (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k]);
    // Start from the widths on screen: a minimum width may hold a panel away from its weight
    const widths = Object.fromEntries(
      active.map((k) => [k, main.querySelector(`:scope > [data-panel="${k}"]`)!.getBoundingClientRect().width]),
    );
    const totalPx = active.reduce((acc, k) => acc + widths[k], 0);
    const totalWeight = active.reduce((acc, k) => acc + panelWeights[k], 0);
    const min = Math.min(PANEL_MIN_PX, (main.clientWidth * PANEL_MIN_SHARE) / active.length);
    const pair = widths[leftKey] + widths[rightKey];

    startDrag(e, (dx) => {
      const left = Math.max(min, Math.min(pair - min, widths[leftKey] + dx));
      const px: Record<string, number> = { ...widths, [leftKey]: left, [rightKey]: pair - left };
      setPanelWeights((prev) => {
        const next = { ...prev };
        for (const k of active) next[k] = (px[k] / totalPx) * totalWeight;
        localStorage.setItem('birt-studio-panel-weights', JSON.stringify(next));
        return next;
      });
    });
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

  const panelItems = [
    { key: 'code' as PanelKey, label: t.panelCode, icon: FileCodeCorner },
    { key: 'visual' as PanelKey, label: t.panelVisual, icon: LayoutTemplate },
    { key: 'preview' as PanelKey, label: t.panelPreview, icon: DocumentPdf },
    { key: 'ai' as PanelKey, label: t.panelAi, icon: Sparkles },
  ];
  const undone = undoName(report?.undoLabel, t.undoNames);
  const undoLabel = undone ? `${t.undo}: ${undone}` : t.undo;
  const redone = undoName(report?.redoLabel, t.undoNames);
  const redoLabel = redone ? `${t.redo}: ${redone}` : t.redo;
  const downloadLabel = `${t.download} ${format}`;
  const officeEntries: MenuEntry[] = [
    { id: 'docx', label: `${t.download} ${extraText().export.word}`, icon: <FileText aria-hidden />, disabled: !preview?.exportAs, onSelect: () => preview?.exportAs?.('DOCX') },
    { id: 'xlsx', label: `${t.download} ${extraText().export.excel}`, icon: <Sheet aria-hidden />, disabled: !preview?.exportAs, onSelect: () => preview?.exportAs?.('XLSX') },
    { id: 'pptx', label: `${t.download} ${previewExtrasText().export.pptx}`, icon: <Presentation aria-hidden />, disabled: !preview?.exportAs, onSelect: () => preview?.exportAs?.('PPTX') },
    { id: 'pdfua', label: `${t.download} ${previewExtrasText().export.accessible}`, icon: <Accessibility aria-hidden />, disabled: !preview?.exportAs, onSelect: () => preview?.exportAs?.('PDFUA') },
  ];
  const layoutEntries: MenuEntry[] = [
    ...PRESETS.filter((keys) => !narrowWindow || keys.length <= NARROW_PANELS).map((keys, i) => ({
      id: keys.join('+'),
      group: i === 0 ? t.layoutPanels : undefined,
      label: keys.map((k) => panelItems.find((p) => p.key === k)!.label).join(' + '),
      checked: panelItems.every((p) => visible[p.key] === keys.includes(p.key)),
      onSelect: () => applyPreset(keys),
    })),
    { id: 'settings', label: t.settings.openPanels, icon: <Settings aria-hidden />, dividerBefore: true, onSelect: () => openSettings({ page: 'look', tab: 'panels' }) },
  ];
  // The icons that a narrow window moves into a menu
  const narrowEntries: MenuEntry[] = [
    { id: 'newBirt', label: t.templates.newBirt, icon: <FilePlus2 aria-hidden />, onSelect: () => setNewBirt({}) },
    { id: 'searchAll', label: workspaceFilesText().searchAll, icon: <FolderSearch aria-hidden />, onSelect: () => searchAll() },
    { id: 'saveAs', label: t.saveAs, icon: <SaveAll aria-hidden />, disabled: !report || saving, onSelect: openSaveAs },
    { id: 'versions', label: t.versions.open, icon: <Waypoints aria-hidden />, disabled: !report, onSelect: () => setVersionsOpen(true) },
    { id: 'check', label: diagnosticsText(lang).check, icon: <ShieldCheck aria-hidden />, disabled: !report, onSelect: openCheck },
    { id: 'download', label: downloadLabel, icon: <Download aria-hidden />, disabled: !preview?.download, onSelect: () => preview?.download?.() },
    ...officeEntries,
    { id: 'tours', label: t.tour.tours, icon: <BirtieIcon />, dividerBefore: true, onSelect: () => openSettings({ page: 'tours' }) },
  ];
  // One icon of the panel switcher: an open panel has a short underline on the pill's edge
  const trackItem = (on: boolean) =>
    cn(
      'relative size-7 rounded-sm hover:bg-transparent aria-pressed:bg-transparent',
      paneLabels === 'on' && 'not-under-1280:w-auto not-under-1280:gap-1.5 not-under-1280:px-2',
      on ? "text-foreground after:absolute after:-bottom-1 after:left-1/2 after:h-[3px] after:w-6 after:-translate-x-1/2 after:rounded-t-[3px] after:bg-primary after:content-['']" : 'text-muted-foreground hover:text-foreground',
    );
  const trackName = (name: string) => paneLabels === 'on' && <span className="text-dense font-medium under-1280:hidden">{name}</span>;
  const separator = <span aria-hidden className="mx-1 h-[18px] w-px shrink-0 bg-border under-960:hidden" />;

  // Under Visual when it is open, else in the footer of Code, else along the window
  const renderState = preview?.busy ? (
    <span className="shrink-0">{t.rendering}</span>
  ) : preview?.error ? (
    <span className="flex shrink-0 items-center gap-1.5">
      <AlertTriangle aria-hidden className={cn('size-[13px]', preview.rendered ? 'text-warning' : 'text-destructive')} />
      {t.renderFailed}
    </span>
  ) : preview?.rendered ? (
    <span className="flex shrink-0 items-center gap-1.5">
      <CircleCheck aria-hidden className="size-[13px] text-success" />
      {t.renderNoError}
    </span>
  ) : null;
  const statusText = <span role="status" className="min-w-0 truncate select-text">{statusMsg}</span>;
  const version = report && <span className="shrink-0 whitespace-nowrap font-mono">BIRT {birtVersion}</span>;
  const statusBar = (
    <footer aria-label={t.statusBar} className="flex h-[26px] shrink-0 items-center gap-4 overflow-hidden whitespace-nowrap border-t border-border bg-background px-3.5 text-[12px] text-muted-foreground">
      {renderState}
      {statusText}
      <span className="flex-1" />
      {version}
    </footer>
  );
  // A narrow code panel only has room for what went wrong
  const codeStatus = !visible.visual && (
    <>
      {preview?.rendered && !preview.busy && !preview.error ? <span className="hidden @xl:contents">{renderState}</span> : renderState}
      {statusText}
    </>
  );

  // Off by default: the button then leads to the setting that explains it
  async function toggleTerminal() {
    if (terminalOpen) return setTerminalOpen(false);
    const { on } = await api.terminal();
    if (on) setTerminalOpen(true);
    else openSettings({ page: 'general', find: t.terminal.title });
  }

  // Keep the other editors mounted so the tour preserves drafts and panel sizes.
  const focusProperties = tour === 'properties' && !!report;
  const activePanels: PanelKey[] = focusProperties ? ['visual'] : (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k]);
  // Shares of the width add up to 1 whatever is open: a lone panel fills it
  const totalWeight = activePanels.reduce((acc, k) => acc + panelWeights[k], 0);
  // Visual stays mounted when closed: it owns the sidebar, which is in every layout
  // Code stays as long as its XML is not applied: closing it loses nothing
  const mountedPanels = (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k] || k === 'visual' || (k === 'code' && codeDirty));
  const closedClass = (key: PanelKey) => (key === 'visual' ? 'contents' : 'hidden');

  return (
    <ExpressionBuilder report={report?.path ?? ''} axelor={axelor.forCurrentReport} t={t}>
    <div className="flex flex-col h-full w-full bg-background text-foreground select-none">
      <header className="grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-border bg-background pl-4 pr-3 under-960:gap-2 under-960:px-2">
        <div className="flex min-w-0 items-center gap-1">
          <span className="flex shrink-0 items-center gap-2 text-ui font-semibold whitespace-nowrap">
            <img src="/favicon.svg" alt="" className="size-5" />
            <span className="under-1100:sr-only">{t.appTitle}</span>
          </span>
          <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <Tooltip label={report?.path || t.openReport} side="bottom">
            <button type="button" onClick={openPicker} className={cn('flex h-7 min-w-0 cursor-pointer items-center gap-2 rounded-control px-1.5 text-ui text-muted-foreground hover:bg-fill hover:text-foreground', FOCUS_RING)}>
              <span className="truncate">{report ? report.fileName.replace(REPORT_EXT_RE, '') : t.openReport}</span>
            </button>
          </Tooltip>
          {report && (
            <IconButton label={t.closeReport} side="bottom" className="size-6 [&_svg]:size-3.5" disabled={saving}
              onClick={() => isDirty ? setPendingOpen(CLOSE_REPORT) : void closeReport()}>
              <X aria-hidden />
            </IconButton>
          )}
          <span aria-hidden className="mx-1 h-[18px] w-px shrink-0 bg-border under-960:mx-0" />
          <div data-tour="open" className="flex shrink-0 items-center gap-0.5">
            <IconButton label={t.modalOpenTitle} side="bottom" onClick={openPicker}>
              <FolderOpen aria-hidden />
            </IconButton>
            <IconButton label={t.templates.newBirtTip} side="bottom" className="under-960:hidden" onClick={() => setNewBirt({})}>
              <FilePlus2 aria-hidden />
            </IconButton>
            <IconButton label={withKeys({ label: workspaceFilesText().searchAll, shortcut: keys('searchAll') })} side="bottom" className="under-960:hidden" onClick={() => searchAll()}>
              <FolderSearch aria-hidden />
            </IconButton>
            <IconButton
              label={saving ? t.saving : `${withKeys({ label: t.save, shortcut: keys('save') })}${isDirty ? ` · ${t.unsavedChanges}` : ''}`}
              side="bottom"
              disabled={!report || saving}
              className="relative"
              onClick={() => handleSave()}
            >
              <Save aria-hidden />
              {isDirty && <span aria-hidden className="absolute right-0.5 top-0.5 size-2 rounded-full bg-orange-500 ring-2 ring-background" />}
            </IconButton>
            <div className="flex items-center gap-0.5 under-960:hidden">
              <IconButton label={t.saveAs} side="bottom" disabled={!report || saving} onClick={openSaveAs}>
                <SaveAll aria-hidden />
              </IconButton>
              <Menu
                entries={[
                  { id: 'download', label: downloadLabel, icon: <Download aria-hidden />, disabled: !preview?.download, onSelect: () => preview?.download?.() },
                  ...officeEntries.map((entry, i) => (i ? entry : { ...entry, dividerBefore: true, group: extraText().export.hint })),
                ]}
                trigger={
                  <IconButton label={extraText().export.menu} side="bottom" data-tour="export" disabled={!preview?.exportAs}>
                    <Download aria-hidden />
                  </IconButton>
                }
              />
              <IconButton label={t.versions.open} side="bottom" disabled={!report} onClick={() => setVersionsOpen(true)}>
                <Waypoints aria-hidden />
              </IconButton>
            </div>
            <div className="not-under-960:hidden">
              <Menu
                entries={narrowEntries}
                trigger={
                  <IconButton label={t.moreActions} side="bottom">
                    <MoreHorizontal aria-hidden />
                  </IconButton>
                }
              />
            </div>
          </div>
        </div>

        {/* Adapted from Oleafly (src/components/ui/toggle-track.tsx and tab-indicator.tsx, commit a02c591), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio. */}
        <nav
          aria-label={t.panelsBar}
          onContextMenu={(e) => {
            e.preventDefault();
            setBarMenu({ x: e.clientX, y: e.clientY });
          }}
          className="flex h-9 shrink-0 items-stretch gap-0.5 rounded-lg border-4 border-transparent bg-fill">
          <IconButton label={t.sidebarOutline} side="bottom" pressed={sidebarShown} className={trackItem(sidebarShown)} onClick={() => showSidebar(!sidebarShown)}>
            <ListTree aria-hidden />
            {trackName(t.sidebarOutline)}
          </IconButton>
          <span aria-hidden className="mx-0.5 my-1.5 w-px shrink-0 bg-muted-foreground/25" />
          {panelItems.map(({ key, label, icon: Icon }) => (
            <IconButton key={key} label={label} side="bottom" pressed={activePanels.includes(key)} className={trackItem(activePanels.includes(key))} onClick={() => togglePanel(key)}>
              <Icon aria-hidden />
              {trackName(label)}
            </IconButton>
          ))}
          <span aria-hidden className="mx-0.5 my-1.5 w-px shrink-0 bg-muted-foreground/25" />
          <IconButton label={t.terminal.open} side="bottom" pressed={terminalOpen} className={trackItem(terminalOpen)} onClick={() => void toggleTerminal()}>
            <SquareTerminal aria-hidden />
            {trackName(t.terminal.open)}
          </IconButton>
          <span aria-hidden className="mx-0.5 my-1.5 w-px shrink-0 bg-muted-foreground/25" />
          <Menu
            entries={layoutEntries}
            trigger={
              <IconButton label={t.layoutMenu} side="bottom" className={trackItem(false)}>
                <LayoutGrid aria-hidden />
              </IconButton>
            }
          />
        </nav>

        <div className="flex min-w-0 items-center justify-end gap-0.5">
          <CheckButton result={diagnostics.result} open={drawerOpen && !!report} disabled={!report} onClick={() => void openCheck()} lang={lang} />
          <div data-tour="render" className="flex shrink-0">
            <Button variant="primary" size="sm" className="rounded-r-none disabled:bg-primary disabled:text-primary-foreground under-1100:px-2" aria-label={t.render} title={withKeys({ label: t.render, shortcut: keys('render') })} aria-busy={preview?.busy} disabled={!report || preview?.busy} onClick={askRender}>
              {preview?.busy ? <Spinner /> : <RefreshCw aria-hidden />}
              <span className="under-1100:hidden">{t.render}</span>
            </Button>
            <Menu
              entries={[
                { id: 'pdf', label: 'PDF', checked: format === 'PDF', onSelect: () => setFormat('PDF') },
                { id: 'html', label: 'HTML', checked: format === 'HTML', onSelect: () => setFormat('HTML') },
                { id: 'auto', label: t.autoRender, checked: autoRender, dividerBefore: true, onSelect: () => setAutoRender(!autoRender) },
                { id: 'settings', label: t.settings.openPreview, icon: <Settings aria-hidden />, dividerBefore: true, onSelect: () => openSettings({ page: 'look', tab: 'preview' }) },
              ]}
              trigger={
                <Button variant="primary" size="sm" className="rounded-l-none border-l border-primary-foreground/25 px-1" aria-label={t.renderOptions}>
                  <ChevronDown aria-hidden />
                </Button>
              }
            />
          </div>
          <span aria-hidden className="mx-1 h-[18px] w-px shrink-0 bg-border" />
          <div className="flex shrink-0 items-center gap-0.5">
            <IconButton label={undoLabel} side="bottom" disabled={!report?.canUndo} onClick={handleUndo}>
              <Undo2 aria-hidden />
            </IconButton>
            <IconButton label={redoLabel} side="bottom" disabled={!report?.canRedo} onClick={handleRedo}>
              <Redo2 aria-hidden />
            </IconButton>
            {separator}
          </div>
          <Tooltip label={t.switchLanguage} side="bottom">
            <Button variant="ghost" size="sm" className="shrink-0 px-1.5 font-semibold" aria-label={t.switchLanguage} onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')}>
              {lang.toUpperCase()}
            </Button>
          </Tooltip>
          <IconButton label={theme === 'dark' ? t.lightMode : t.darkMode} side="bottom" onClick={(e) => changeWithRipple(e, () => setTheme(theme === 'dark' ? 'light' : 'dark'))}>
            {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
          </IconButton>
          <Menu
            entries={[
              ...(upNext ? [{
                id: 'next',
                group: <TourProgress done={completedTours} axelor={axelor.forWorkspaceUi} t={t} />,
                label: fill(upNext.resume ? t.tour.resumeOne : t.tour.nextOne, { name: t.tour.list[upNext.tour].title }),
                icon: createElement(TOUR_ICONS[upNext.tour], { 'aria-hidden': true }),
                status: <StepCount id={upNext.tour} t={t} />,
                onSelect: () => openTour(upNext.tour, upNext.step),
              }] : []),
              // Each topic opens the full list at its place
              ...TOUR_TOPICS.map((topic, i) => ({
                id: topic.id,
                dividerBefore: i === 0 && upNext !== null,
                group: i === 0 && !upNext ? <TourProgress done={completedTours} axelor={axelor.forWorkspaceUi} t={t} /> : undefined,
                label: t.tour.topics[topic.id],
                icon: createElement(TOUR_ICONS[topic.tours[0]], { 'aria-hidden': true }),
                status: <TopicCount topic={topic} done={completedTours} axelor={axelor.forWorkspaceUi} t={t} />,
                onSelect: () => openSettings({ page: 'tours', find: t.tour.topics[topic.id] }),
              })),
              { id: 'shortcuts', label: t.tour.shortcuts, icon: <Keyboard aria-hidden />, dividerBefore: true, onSelect: () => openSettings({ page: 'shortcuts' }) },
              { id: 'about', label: t.tour.about, icon: <Info aria-hidden />, onSelect: () => openSettings({ page: 'about' }) },
            ]}
            trigger={
              <IconButton label={t.tour.help} side="bottom" data-tour="help" className="under-820:hidden">
                <GraduationCap aria-hidden />
              </IconButton>
            }
          />
          <IconButton label={t.settings.title} side="bottom" onClick={() => setSettingsOpen(true)}>
            <Settings aria-hidden />
          </IconButton>
        </div>
      </header>

      {errorMsg && (
        <div role="alert" className="flex shrink-0 items-center gap-2 border-b border-border bg-destructive/10 px-3 py-1 text-dense text-destructive">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 select-text break-words"><ProblemText key={errorMsg} message={errorMsg} t={t} /></span>
          <IconButton label={t.closeDialog} onClick={() => setErrorMsg(null)}>
            <X aria-hidden />
          </IconButton>
        </div>
      )}

      {report && <FileChangedBar key={`file ${report.path}`} path={report.path} name={report.fileName} dirty={isDirty} onReload={() => void openPath(report.path)} />}
      {report && <XmlCommentsBar key={`comments ${report.path}`} inFile={!!report.hadXmlComments} typed={typedComments.path === report.path ? typedComments.count : 0} />}
      {report && axelor.mode !== 'off' && <AxelorLogins key={report.path} report={report} onClean={cleanAxelorLogins} t={t} />}

      {report && openError && !pickerOpen && (
        <InlineAlert
          title={openError.text}
          className="m-2 shrink-0"
          actions={<Button variant="outline" size="sm" onClick={() => setOpenError(null)}>{t.closeDialog}</Button>}
        >
          {openError.path}
        </InlineAlert>
      )}

      {lostDrafts.length > 0 && (
        <div role="alert" className="flex shrink-0 items-center gap-2 border-b border-border bg-warning/10 px-3 py-1 text-dense text-warning">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{t.draftLost.replace('{list}', describeDrafts(lostDrafts))}</span>
          <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(lostDrafts.map((d) => d.text).join('\n\n'))}>
            {t.draftCopy}
          </Button>
          <Button variant="outline" size="sm" onClick={() => changeDrafts((drafts) => lostDrafts.reduce(discardDraft, drafts))}>
            {t.draftDrop}
          </Button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
      <div ref={setSidebarSlot} className="flex min-h-0 shrink-0 select-text" />
      <ReportNotes report={report?.path} xml={report?.xml} nameOf={nameOfElement} referenceOf={(id) => report && elementReference(report, id)} onGo={showNote} onSend={(refs) => askAi(...refs)} t={t}>
      <main ref={mainRef} className="flex-1 min-h-0 min-w-0 flex select-text overflow-hidden">
        {!report && (
          <div className="flex min-w-0 flex-1 items-center justify-center bg-desk">
            {start === 'loading' && <Splash label={statusMsg || t.connecting} />}
            {start === 'down' && (
              <EmptyState alert icon={<AlertTriangle />} title={t.engineDown} description={t.engineDownHint}>
                <Button variant="primary" onClick={() => void connect()}>
                  <RefreshCw aria-hidden />
                  {t.retry}
                </Button>
              </EmptyState>
            )}
            {start === 'none' && (
              <EmptyState alert={!!openError} icon={<FolderOpen />} title={openError?.text ?? t.noReportOpen} description={openError?.path ?? t.noReportOpenHint}>
                <Button variant="primary" onClick={openPicker}>
                  <FolderOpen aria-hidden />
                  {t.openAReport}
                </Button>
                <Button variant="outline" onClick={() => setNewBirt({})}>
                  <FilePlus2 aria-hidden />
                  {t.templates.newBirt}
                </Button>
              </EmptyState>
            )}
          </div>
        )}
        {report && mountedPanels.map((key) => {
          const idx = activePanels.indexOf(key);
          const shown = idx >= 0;
          return (
          <Fragment key={key}>
            <div
              data-panel={key}
              // Narrow windows share the width instead of pushing the last panel off screen
              style={shown ? { flex: `${panelWeights[key] / totalWeight} 1 0%`, minWidth: `min(${PANEL_MIN_PX}px, ${(PANEL_MIN_SHARE * 100) / activePanels.length}%)` } : undefined}
              className={shown ? 'flex min-h-0 flex-col overflow-hidden' : closedClass(key)}
            >
              <div className={shown ? 'min-h-0 flex-1' : 'contents'}>
              {key === 'code' &&
                (report ? (
                  <CodePanel
                    onSettings={() => openSettings({ page: 'look', tab: 'code' })}
                    key={opened}
                    ref={codePanelRef}
                    nameOf={(id) => {
                      const node = findNodeInReport(report, id);
                      return node && elementName(t, node);
                    }}
                    report={report.path}
                    xml={report.xml}
                    databases={report.dataSources.filter(isJdbc)}
                    selectedId={selectedId}
                    inspector={inspector}
                    scriptAsked={scriptAsked}
                    scriptPlace={scriptPlace}
                    onScriptShown={() => setScriptAsked(null)}
                    xmlLineAsked={xmlLineAsked}
                    onXmlLineShown={() => setXmlLineAsked(null)}
                    theme={theme}
                    t={t}
                    onApplyXml={handleApplyXml}
                    drafts={codeDrafts}
                    onDraftsChange={changeDrafts}
                    onApplyDraft={applyDraft}
                    onDirtyChange={setCodeDirty}
                    onReplaced={() => !visible.code && togglePanel('code')}
                    status={codeStatus}
                    // An element just typed is not in the report until its XML is applied
                    onSelect={(id) => elementSpot(report.xml, id) !== null && handleSelect(id)}
                    version={!visible.visual && version}
                    onAskAi={(selection) => askAi(codeRef(selection))}
                    element={{
                      isFixed: (id) => {
                        const node = findNodeInReport(report, id);
                        return node ? !canMove(node) : null;
                      },
                      show: (id) => {
                        handleSelect(id);
                        if (!visible.preview) togglePanel('preview');
                        setRevealAsked((n) => n + 1);
                      },
                      rename: (id) => {
                        handleSelect(id);
                        setRenameAsked(id);
                      },
                      duplicate: (id) => void handleDuplicateElement(id),
                      remove: (id) => void handleDeleteElement(id),
                    }}
                  />
                ) : null)}

              {key === 'visual' &&
                (report ? (
                  <TooWide.Provider value={tooWide}>
                  <VisualBuilder
                    appDark={theme === 'dark'}
                    onSettings={(tab) => openSettings({ page: 'look', tab })}
                    shown={shown}
                    focusProperties={focusProperties}
                    showOutline={sidebarShown && !focusProperties}
                    setShowOutline={showSidebar}
                    narrowWindow={narrowWindow}
                    sidebarSlot={sidebarSlot}
                    files={
                      <ReportFilesSidebar
                        folders={savedFolders}
                        openPath={report.path}
                        hasUnsaved={async () => isDirty || !!(await api.getReport().catch(() => null))?.needsSave}
                        onOpen={(path) => void requestOpen(path)}
                        onNew={() => setNewBirt({})}
                        onSearch={searchAll}
                        onOpenRenamed={(path) => void openPath(path)}
                        onOpenTrashed={() => void closeTrashed()}
                      />
                    }
                    report={report}
                    selectedId={selectedId}
                    selectedIds={selectedIds}
                    onSelectMany={handleSelectMany}
                    onSetPropertyBatch={handleSetPropertyBatch}
                    onDeleteMany={(ids) => void handleDeleteMany(ids)}
                    deletable={deletable}
                    inspector={inspector}
                    clipboardId={copied?.id ?? null}
                    renderVersion={renderVersion}
                    t={t}
                    onSelect={handleSelect}
                    onRenameElement={handleRenameElement}
                    onSetProperty={handleSetProperty}
                    onMutateStructure={handleMutateStructure}
                    onAddElement={handleAddElement}
                    onReportEdited={handleReportEdited}
                    onDeleteElement={(id) => handleDeleteElement(id)}
                    onMoveElement={handleMoveElement}
                    onDuplicateElement={handleDuplicateElement}
                    onCopyElement={handleCopyElement}
                    onCutElement={(id) => void handleCutElement(id)}
                    onNewPage={(like, from) => setNewPage({ like, from })}
                    onSendReference={handleSendReference}
                    renameAsked={renameAsked}
                    onRenameTaken={() => setRenameAsked(null)}
                    onPasteElement={handlePasteElement}
                    onTableOp={handleTableOp}
                    onCreateDataSource={handleCreateDataSource}
                    onCreateDataSet={handleCreateDataSet}
                    onDataChanged={handleDataChanged}
                    onOpenScript={(id) => openScript(id)}
                    onBindTableColumn={handleBindTableColumn}
                    onManageTableGroup={handleManageTableGroup}
                  />
                  </TooWide.Provider>
                ) : null)}

              {key === 'preview' && (
                <PreviewPanel
                  appDark={theme === 'dark'}
                  onSettings={() => openSettings({ page: 'look', tab: 'preview' })}
                  format={format}
                  onFormatChange={setFormat}
                  autoRender={autoRender}
                  onAutoRenderChange={setAutoRender}
                  renderAsked={renderAsked}
                  onRenderTaken={() => setRenderAsked(false)}
                  onState={setPreview}
                  renderVersion={renderVersion}
                  reportPath={report?.path}
                  reportName={report?.fileName}
                  parameters={previewParameters}
                  dataSets={report?.dataSets || []}
                  databases={databases}
                  nameOf={nameOfElement}
                  selectedId={selectedId}
                  onSelect={handleSelect}
                  onSendReference={handleSendReference}
                  revealAsked={revealAsked}
                  referenceOf={(id) => report && elementReference(report, id)}
                  onFix={askFix}
                  onOpenScript={openScript}
                  onFonts={() => openSettings({ page: 'fonts' })}
                  onAskText={(text, id) => askAi(previewRef(text, id === null || !report ? null : elementReference(report, id)))}
                  textOf={(id) => {
                    const node = report && findNodeInReport(report, id);
                    if (!node || (node.type !== 'Label' && node.type !== 'Text') || translationKey(node) != null || !node.text) return null;
                    // HTML is edited where its tags are seen
                    return node.type === 'Text' && /[<&]/.test(node.text) ? null : node.text;
                  }}
                  onEditText={(id, text) => handleSetProperty(id, findNodeInReport(report!, id)?.type === 'Label' ? 'text' : 'content', text)}
                  t={t}
                />
              )}

              {key === 'ai' && <UiActions.Provider value={{ t, point: (id) => pointAt(UI_REFS[id]), startTour: setTour, elementName: chipName, elementType: (id) => (report && findNodeInReport(report, id)?.type) || '', showElement }}><AiChatPanel onSettings={(tab = 'assistant') => openSettings({ page: 'ai', tab })} reportName={report?.fileName ?? ''} reportPath={report?.path ?? ''} reportXml={report?.xml ?? ''} onRevertTurn={revertTurn} selection={selectedId == null || selectedId === report?.id ? null : elementRefOf(selectedId)} axelor={axelor.forCurrentReport} lang={lang} t={t} insert={aiInsert} onInserted={() => setAiInsert(null)} /></UiActions.Provider>}
              </div>
              {key === 'visual' && shown && statusBar}
            </div>

            {shown && idx < activePanels.length - 1 && (
              <div
                onPointerDown={(e) => startPanelResize(key, activePanels[idx + 1], e)}
                className="relative z-10 w-px shrink-0 touch-none cursor-col-resize bg-border transition-colors after:absolute after:inset-y-0 after:-inset-x-[3px] after:content-[''] hover:bg-primary"
              />
            )}
          </Fragment>
          );
        })}
      </main>
      </ReportNotes>
      </div>

      {pointed && <Spotlight key={pointed.n} what={pointed.what} onDone={() => setPointed(null)} t={t} />}
      {terminalOpen && (
        <Suspense fallback={null}>
          <TerminalPanel onClose={() => setTerminalOpen(false)} onSettings={() => openSettings({ page: 'look', tab: 'terminal' })} t={t} />
        </Suspense>
      )}
      {!focusProperties && !visible.visual && !visible.code && statusBar}

      {barMenu && (
        <ContextMenu
          {...barMenu}
          items={[
            { label: t.settings.showNames, checked: paneLabels === 'on', onClick: () => setPaneLabels(paneLabels === 'on' ? 'off' : 'on') },
            { label: t.settings.openPanels, icon: <Settings aria-hidden />, dividerBefore: true, onClick: () => openSettings({ page: 'look', tab: 'panels' }) },
          ]}
          onClose={() => setBarMenu(null)}
        />
      )}

      {drawerOpen && report && (
        <DiagnosticsDrawer
          key={`check:${report.path}`}
          state={diagnostics}
          onClose={() => setDrawerOpen(false)}
          onSelect={showElement}
          nameOf={chipName}
          referenceOf={(id) => elementReference(report, id)}
          onFix={(refs, request) => {
            setDrawerOpen(false);
            askFix(refs, request);
          }}
          lang={lang}
          t={t}
        />
      )}
      {versionsOpen && report && (
        <Suspense fallback={null}>
          <VersionsDialog
            key={report.path}
            report={report}
            lang={lang}
            t={t}
            onReady={applyTyped}
            onRestore={restoreVersion}
            onSettings={() => {
              setVersionsOpen(false);
              openSettings({ page: 'versions' });
            }}
            onClose={() => setVersionsOpen(false)}
          />
        </Suspense>
      )}
      {settingsOpen && (
        <SettingsDialog
          place={settingsPlace}
          onPlace={setSettingsPlace}
          onClose={() => setSettingsOpen(false)}
          defaultDir={defaultWorkspaceDir}
          birtVersion={birtVersion}
          reportName={report?.fileName}
          onNewBirt={(template) => {
            setSettingsOpen(false);
            setNewBirt({ template });
          }}
          axelorTour={axelor.forWorkspaceUi}
          onTour={(id, from) => {
            setSettingsOpen(false);
            openTour(id, from);
          }}
          t={t}
        />
      )}

      <TrustDialog t={t} />

      {reward && <TourReward result={reward} axelor={axelor.forWorkspaceUi} t={t} onDismiss={dismissReward} onStart={setTour} />}
      {tour ? (
        <TourGuide
          key={tour}
          tour={tour}
          from={tourFrom}
          onFinish={(id) => {
            const result = finishTour(id, axelor.forWorkspaceUi);
            setCompletedTours(result.done);
            setReward(result);
          }}
          hasReport={report !== null}
          hasPdf={Boolean(preview?.hasPdf)}
          pdfBusy={Boolean(preview?.busy)}
          onClose={() => {
            setTour(null);
            setTourFrom(0);
          }}
          onRenderPdf={() => {
            if (format !== 'PDF') setFormat('PDF');
            askRender();
          }}
          onOpenDemo={() => void openDemoForTour(tour)}
          onOpenReport={() => {
            setTourAfterOpen({ id: tour, fromPath: report?.path ?? null });
            setTour(null);
            void openPicker();
          }}
          t={t}
        />
      ) : (
        (report || start !== 'loading') && !tourAfterOpen && !pickerOpen && !newBirt && !settingsOpen && <TourOffer onStart={openTour} onAnswer={refreshTours} still={visible.ai} axelor={axelor.forWorkspaceUi} t={t} />
      )}

      {searchFrom && <GlobalSearchDialog folders={savedFolders} dir={searchFrom.dir} onClose={() => setSearchFrom(null)} onPick={pickMatch} />}

      {newBirt && (
        <NewBirtDialog
          template={newBirt.template}
          folders={[...new Set([...reportFolders(savedFolders, defaultWorkspaceDir), ...recentFiles.map(folderOf)])]}
          onClose={() => {
            setNewBirt(null);
            setTourAfterOpen(null);
          }}
          onCreated={(path) => {
            setNewBirt(null);
            void requestOpen(path);
          }}
          t={t}
        />
      )}

      {pickerOpen && (
        <Dialog
          title={t.modalOpenTitle}
          closeLabel={t.closeDialog}
          onClose={() => {
            setPickerOpen(false);
            setTourAfterOpen(null);
          }}
          className="max-w-xl"
        >
          <div className="flex flex-col gap-4">
            <Button variant="outline" size="sm" className="self-start" onClick={() => { setPickerOpen(false); setNewBirt({}); }}>
              <FilePlus2 aria-hidden />
              {t.templates.newBirtTip}
            </Button>
            {shownRecent.length > 0 && (
              <section className="flex flex-col gap-1.5">
                <h3 className={cn(SECTION_TITLE_CLASS, 'text-muted-foreground')}>{t.recentFiles}</h3>
                <div className="max-h-44 overflow-y-auto rounded-card border border-border p-1">
                  {shownRecent.map((path) => (
                    <ReportRow
                      key={path}
                      name={path.split('/').pop()!}
                      folder={shortFolder(folderOf(path))}
                      path={path}
                      time={recentDates[path]}
                      lang={lang}
                      error={openError?.path === path && openError.at === 'recent' ? openError.text : undefined}
                      detail={openError?.detail}
                      onOpen={() => requestOpen(path, 'recent')}
                    />
                  ))}
                </div>
              </section>
            )}

            <section className="flex flex-col gap-1.5">
              <h3 className={cn(SECTION_TITLE_CLASS, 'text-muted-foreground')}>{t.pickerFolder}</h3>
              <div className="flex gap-2">
                <Input
                  type="text"
                  list="report-folders"
                  aria-label={t.pickerFolderPlaceholder}
                  value={workspaceDir}
                  onChange={(e) => setWorkspaceDir(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submitPickerPath(workspaceDir);
                    }
                  }}
                  placeholder={t.pickerFolderPlaceholder}
                  className="flex-1"
                />
                <datalist id="report-folders">
                  {[...new Set([...reportFolders(savedFolders, defaultWorkspaceDir), ...recentFiles.map(folderOf)])].map((dir) => (
                    <option key={dir} value={dir} />
                  ))}
                </datalist>
                <Button variant="outline" size="sm" disabled={!workspaceDir.trim()} onClick={() => submitPickerPath(workspaceDir)}>
                  <FolderOpen aria-hidden />
                  {REPORT_EXT_RE.test(workspaceDir.trim()) ? t.open : t.scan}
                </Button>
              </div>
              {folderError && <p role="alert" className="text-detail text-destructive">{folderError}</p>}
              {openError?.at === 'path' && <p role="alert" title={openError.detail} className="text-detail text-destructive">{openError.text}</p>}
            </section>

            <section className="flex flex-col gap-1.5">
              <h3 className={cn(SECTION_TITLE_CLASS, 'flex items-center gap-1.5 text-muted-foreground')}>
                {t.pickerReports}
                {files.length > 0 && <Badge>{shownFiles.length}</Badge>}
              </h3>
              <Input
                type="search"
                aria-label={t.pickerFilterPlaceholder}
                value={fileFilter}
                onChange={(e) => setFileFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && shownFiles.length === 1) requestOpen(shownFiles[0].path, 'list');
                }}
                placeholder={t.pickerFilterPlaceholder}
              />
              <div className="max-h-60 overflow-y-auto rounded-card border border-border p-1">
                {shownFiles.map((f) => (
                  <ReportRow
                    key={f.path}
                    name={f.name}
                    folder={folderOf(f.relPath)}
                    path={f.path}
                    time={f.modified}
                    lang={lang}
                    error={openError?.path === f.path && openError.at === 'list' ? openError.text : undefined}
                    detail={openError?.detail}
                    onOpen={() => requestOpen(f.path, 'list')}
                  />
                ))}
                {shownFiles.length === 0 && (
                  <EmptyState compact icon={<FolderOpen />} title={files.length > 0 ? t.pickerNoMatch : t.noFilesFound} />
                )}
              </div>
            </section>
          </div>
        </Dialog>
      )}

      {/* Unsaved changes, before opening another report */}
      {takenOver && report && !pendingOpen && (
        <Dialog
          title={t.takenOver.title}
          closeLabel={t.closeDialog}
          onClose={showOther}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="outline" size="sm" onClick={() => void backToMine()}>
                {t.takenOver.back.replace('{name}', report.fileName)}
              </Button>
              <Button
                variant="primary"
                size="sm"
                autoFocus
                onClick={showOther}
              >
                {t.takenOver.show.replace('{name}', takenOver.split('/').pop() ?? '')}
              </Button>
            </>
          }
        >
          <p>{t.takenOver.text.replace('{other}', takenOver.split('/').pop() ?? '').replace('{mine}', report.fileName)}</p>
        </Dialog>
      )}
      {pendingOpen && report && (
        <Dialog
          title={t.unsavedChanges}
          closeLabel={t.closeDialog}
          onClose={() => setPendingOpen(null)}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setPendingOpen(null)}>
                {t.cancel}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive"
                onClick={() => {
                  setPendingOpen(null);
                  if (pendingOpen === CLOSE_REPORT) void closeReport(true);
                  else void openPath(pendingOpen);
                }}
              >
                {t.discardAndOpen}
              </Button>
              <Button
                variant="primary"
                size="sm"
                autoFocus
                disabled={saving}
                onClick={async () => {
                  const next = pendingOpen;
                  const ok = await handleSave(undefined, { next });
                  setPendingOpen(null);
                  if (ok) await afterSave(next);
                }}
              >
                {saving ? t.saving : pendingOpen === CLOSE_REPORT ? t.saveAndCloseReport : t.saveAndOpen}
              </Button>
            </>
          }
        >
          <p>{pendingOpen === CLOSE_REPORT ? t.unsavedClosePrompt.replace('{current}', report.fileName) : t.unsavedOpenPrompt.replace('{current}', report.fileName).replace('{next}', pendingOpen.split('/').pop() || pendingOpen)}</p>
        </Dialog>
      )}

      {/* A save that would erase a file: the "save as" window comes back after "cancel" */}
      {renameAsk && (
        <Dialog
          title={renameAsk.uses ? t.styling.renameTitle : t.safety.renameTitle}
          closeLabel={t.closeDialog}
          onClose={() => setRenameAsk(null)}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus onClick={() => setRenameAsk(null)}>{renameAsk.left ? t.closeDialog : t.cancel}</Button>
              {!renameAsk.left && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setRenameAsk(null);
                    renameAsk.run().catch((e) => setErrorMsg(e.message));
                  }}
                >
                  {t.safety.rename}
                </Button>
              )}
            </>
          }
        >
          {renameAsk.left ? (
            <p>{fill(t.safety.renameLeft, { name: renameAsk.detail.name })}</p>
          ) : renameAsk.uses ? (
            <>
              <p>{fill(t.styling.renameTo, { old: renameAsk.detail.name, name: renameAsk.name })} {renameAsk.uses.count > 0 && t.styling.renameUses(renameAsk.uses.count)}</p>
              {renameAsk.uses.byName && <p className="mt-2 text-warning">{t.styling.renameByName}</p>}
            </>
          ) : (
            <>
              <p>{fill(t.safety.renameText, { old: renameAsk.detail.name, name: renameAsk.name, n: String(renameAsk.detail.ids.length) })}</p>
              <p className="mt-2 text-warning">{t.safety.renameWarning}</p>
            </>
          )}
        </Dialog>
      )}

      {deleteAsk && report && (
        <Dialog
          title={fill(t.safety.deleteTitle, { name: deleteAsk.detail.name })}
          closeLabel={t.closeDialog}
          onClose={() => setDeleteAsk(null)}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus onClick={() => setDeleteAsk(null)}>{t.cancel}</Button>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive"
                onClick={() => {
                  setDeleteAsk(null);
                  if (deleteAsk.ids.length > 1) void handleDeleteMany(deleteAsk.ids, true);
                  else void handleDeleteElement(deleteAsk.ids[0], true);
                }}
              >
                {t.safety.deleteAnyway}
              </Button>
            </>
          }
        >
          <p>{t.safety.deleteText}</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            {deleteAsk.detail.ids.slice(0, 12).map((id) => {
              const node = findNodeInReport(report, id);
              return <li key={id}>{id === report.id ? t.reportRoot : node ? elementName(t, node) : `#${id}`}</li>;
            })}
            {deleteAsk.detail.ids.length > 12 && <li>{fill(t.safety.andMore, { n: String(deleteAsk.detail.ids.length - 12) })}</li>}
          </ul>
        </Dialog>
      )}

      {newPage && report && (
        <NewPageDialog
          pages={report.masterPages}
          like={newPage.like}
          from={((node) => node && { id: node.id, label: elementName(t, node) })(newPage.from != null ? findNodeInReport(report, newPage.from) : null) || undefined}
          onCreate={handleNewPage}
          onClose={() => setNewPage(null)}
          t={t}
        />
      )}

      {pasteMissing && (
        <Dialog
          title={t.safety.notPastedTitle}
          closeLabel={t.closeDialog}
          onClose={() => setPasteMissing(null)}
          className="max-w-md"
          footer={<Button variant="ghost" size="sm" autoFocus onClick={() => setPasteMissing(null)}>{t.closeDialog}</Button>}
        >
          <p>{t.safety.notPastedText}</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            {Object.entries(pasteMissing).map(([kind, names]) => (
              <li key={kind}>{fill(t.safety.missingLine, { kind: t.safety.missing[kind as keyof PasteMissing], names: names.join(', ') })}</li>
            ))}
          </ul>
          <p className="mt-2">{t.safety.notPastedHint}</p>
        </Dialog>
      )}

      {overwrite && report && (
        <Dialog
          title={overwrite.code === 'FILE_CHANGED' ? t.fileChangedTitle : t.fileExistsTitle}
          closeLabel={t.closeDialog}
          onClose={() => setOverwrite(null)}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus onClick={() => setOverwrite(null)}>
                {t.cancel}
              </Button>
              {overwrite.code === 'FILE_CHANGED' && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive"
                  onClick={() => {
                    setOverwrite(null);
                    setSaveAsOpen(false);
                    openPath(report.path);
                  }}
                >
                  {t.reloadFromDisk}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="text-destructive"
                disabled={saving}
                onClick={async () => {
                  const { path, next } = overwrite;
                  if ((await handleSave(path, { force: true })) && next) await afterSave(next);
                }}
              >
                {overwrite.code === 'FILE_CHANGED' ? t.overwrite : t.replace}
              </Button>
            </>
          }
        >
          <p className="break-words">
            {(overwrite.code === 'FILE_CHANGED' ? t.fileChangedPrompt : t.fileExistsPrompt).replace(
              '{name}',
              () => (overwrite.path ?? report.path).split('/').pop()!,
            )}
          </p>
          {overwrite.code === 'FILE_CHANGED' && <p className="mt-2 text-muted-foreground">{t.reloadLosesChanges}</p>}
        </Dialog>
      )}

      {/* The report needs a later BIRT than the one its file was made for */}
      {versionAsk && report && (
        <Dialog
          title={t.versionTitle}
          closeLabel={t.closeDialog}
          onClose={() => setVersionAsk(null)}
          closeOnBackdrop={false}
          className="max-w-md"
          footer={
            <>
              <Button variant="ghost" size="sm" autoFocus onClick={() => setVersionAsk(null)}>
                {t.cancel}
              </Button>
              {(versionAsk.need.keepable ? (['keep', 'raise'] as const) : (['raise'] as const)).map((version) => (
                <Button
                  key={version}
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={async () => {
                    const { path, force, next } = versionAsk;
                    if ((await handleSave(path, { force, version, next })) && next) await afterSave(next);
                  }}
                >
                  {(version === 'keep' ? t.versionKeep : t.versionRaise).replace(
                    '{version}',
                    version === 'keep' ? versionAsk.need.from : versionAsk.need.to,
                  )}
                </Button>
              ))}
            </>
          }
        >
          <p className="break-words">
            {(versionAsk.need.features.length > 0 ? t.versionFeatures : t.versionTooOld)
              .replace('{list}', () => versionAsk.need.features.join(', '))
              .replace('{from}', versionAsk.need.from || '?')}
          </p>
          <p className="mt-2 text-muted-foreground">
            {t.versionRaiseEffect.replace('{version}', versionAsk.need.to).replace('{birt}', versionAsk.need.birt)}
            {versionAsk.need.keepable && ` ${t.versionKeepEffect.replace('{version}', versionAsk.need.from)}`}
          </p>
        </Dialog>
      )}

      {saveAsOpen && !overwrite && !versionAsk && (
        <Dialog
          title={t.saveAsTitle}
          closeLabel={t.closeDialog}
          onClose={() => setSaveAsOpen(false)}
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setSaveAsOpen(false)}>
                {t.cancel}
              </Button>
              <Button variant="primary" size="sm" disabled={!saveAsPath || saving} onClick={() => handleSave(saveAsPath)}>
                {saving ? t.saving : t.save}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <Field label={t.saveAsName}>
              {(id) => <Input id={id} autoFocus value={saveAsName} onChange={(e) => setSaveAsName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && saveAsPath) handleSave(saveAsPath); }} />}
            </Field>
            <Field label={t.saveAsFolder}>
              {(id) => (
                <>
                  <div className="flex gap-2">
                    <Input id={id} className="flex-1" list="save-folders" value={saveAsFolder} onChange={(e) => setSaveAsFolder(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && saveAsPath) handleSave(saveAsPath); }} />
                    <Button variant="outline" size="sm" aria-expanded={saveAsBrowse} onClick={() => setSaveAsBrowse(!saveAsBrowse)}>
                      <FolderOpen aria-hidden />
                      {folderText(lang).browse}
                    </Button>
                  </div>
                  <datalist id="save-folders">
                    {[...new Set([...reportFolders(savedFolders, defaultWorkspaceDir), ...recentFiles.map(folderOf)])].map((dir) => (
                      <option key={dir} value={dir} />
                    ))}
                  </datalist>
                  {saveAsBrowse && <FolderPicker dir={saveAsFolder} onPick={setSaveAsFolder} lang={lang} />}
                </>
              )}
            </Field>
          </div>
          {saveError && <InlineAlert className="mt-2" title={saveError} />}
        </Dialog>
      )}
      {outsideAsks[0] && (
        <div className="fixed bottom-10 right-4 z-[70] w-96 max-w-[calc(100*var(--vw)-2rem)] space-y-1 rounded-card border border-border bg-background p-2 shadow-lg">
          <div className="px-1 text-detail text-muted-foreground">{t.aiAskExternal}</div>
          <ApprovalCard
            key={outsideAsks[0].id}
            approval={outsideAsks[0]}
            t={t}
            onAnswer={(decision) => {
              const { id } = outsideAsks[0];
              api.chatApprove(id, decision).catch(() => {}).finally(() => setOutsideAsks((all) => all.filter((a) => a.id !== id)));
            }}
          />
        </div>
      )}
    </div>
    </ExpressionBuilder>
  );
}

const describeDrafts = (drafts: CodeDraft[]) => drafts.map((d) => `#${d.id} ${d.name}`).join(', ');

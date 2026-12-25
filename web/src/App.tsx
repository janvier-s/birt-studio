import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Download,
  FileChartColumn,
  FileCode,
  FileText,
  FolderOpen,
  LayoutGrid,
  LayoutPanelLeft,
  PanelLeft,
  LayoutPanelTop,
  Moon,
  MoreHorizontal,
  Redo2,
  RefreshCw,
  Save,
  SaveAll,
  Sparkles,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { api, type ApiError } from './api';
import { getMessages, type Lang } from './i18n';
import type {
  BindTableColumnPayload,
  CreateDataSetPayload,
  CreateDataSourcePayload,
  DesignFileEntry,
  ElementInspector,
  ManageTableGroupPayload,
  ReportSnapshot,
} from './types';
import { filterFiles } from './lib/canvas';
import { discardDraft, elementSpot, isOutdated, moveDrafts, settleDraft, trackElements, type CodeDraft, type CodeDrafts } from './lib/code-drafts';
import { ExpressionBuilder } from './components/ExpressionBuilder';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Dialog } from './components/ui/dialog';
import { Input } from './components/ui/field';
import { IconButton } from './components/ui/icon-button';
import { Menu, type MenuEntry } from './components/ui/menu';
import { SECTION_TITLE_CLASS } from './components/ui/section-title';
import { Tooltip } from './components/ui/tooltip';
import { cn, FOCUS_RING } from './lib/cn';
import { startDrag } from './lib/drag';
import { CodePanel, type CodePanelHandle } from './components/CodePanel';
import { VisualBuilder, type TableOpPayload, findNodeInReport } from './components/VisualBuilder';
import { PreviewPanel, type OutputFormat, type PreviewState } from './components/PreviewPanel';
import { elementReference } from './lib/element-ref';
import { AiChatPanel } from './components/AiChatPanel';
import { aiSelection } from './lib/ai-context';

const DEFAULT_DIR = '/Users/Janvier/Work/50-59-tools/54-eclipse';
const AXELOR_REPORTS_DIR =
  '/Users/Janvier/Work/80-89-reference/81-third-party-repos/81.03-axelor-open-suite/modules/axelor-open-suite/axelor-account/src/main/resources/reports';
const DEFAULT_REPORT =
  '/Users/Janvier/Work/50-59-tools/54-eclipse/BIRT Sample Reports/Website Templates/ClassicModelsTopSellingProducts.rptdesign';
const REPORT_EXT_RE = /\.(rptdesign|rpttemplate|rptlibrary)$/i;

const FORMAT_KEY = 'birt-studio-preview-format';
const AUTO_RENDER_KEY = 'birt-studio-auto-render';

type PanelKey = 'code' | 'visual' | 'preview' | 'ai';

/** Under this window width, the sidebar stays closed until asked for, then lies over the panels */
const NARROW_WINDOW = '(max-width: 1099px)';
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

function getInitialPanels(): Record<PanelKey, boolean> {
  try {
    const raw = localStorage.getItem('birt-studio-panels-v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Object.values(parsed).some(Boolean)) {
        return {
          code: Boolean(parsed.code),
          visual: Boolean(parsed.visual),
          preview: Boolean(parsed.preview),
          ai: Boolean(parsed.ai),
        };
      }
    }
  } catch {
    // ignore
  }
  return { code: true, visual: true, preview: false, ai: false };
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

function getInitialLang(): Lang {
  const saved = localStorage.getItem('birt-studio-lang');
  if (saved === 'fr' || saved === 'en') return saved;
  return navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

function getInitialTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem('birt-studio-theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const t = getMessages(lang);

  const [report, setReport] = useState<ReportSnapshot | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // An answer can arrive after another element was selected: it must not show under that one
  const selectedRef = useRef<number | null>(null);
  // The element taken out of the AI chat, until another one is selected
  const [aiDropped, setAiDropped] = useState<number | null>(null);
  const aiDroppedRef = useRef<number | null>(null);
  const markSelected = useCallback((id: number) => {
    selectedRef.current = id;
    setSelectedId(id);
    const ai = aiSelection(id, aiDroppedRef.current);
    aiDroppedRef.current = ai.dropped;
    setAiDropped(ai.dropped);
    api.setSelection(ai.sent);
  }, []);
  /** Takes the selected element out of the AI chat; it stays selected on the canvas */
  const dropFromAi = () => {
    aiDroppedRef.current = selectedRef.current;
    setAiDropped(selectedRef.current);
    api.setSelection(null);
  };
  /** Counts the reports opened: each gets its own code editor, so that Cmd+Z never brings back the XML of another one */
  const [opened, setOpened] = useState(0);
  const [clipboardId, setClipboardId] = useState<number | null>(null);
  const [inspector, setInspector] = useState<ElementInspector | null>(null);
  const [renderVersion, setRenderVersion] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string>(t.connecting);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [birtVersion, setBirtVersion] = useState('4.26');
  const [format, setFormat] = useState<OutputFormat>(() => (localStorage.getItem(FORMAT_KEY) === 'HTML' ? 'HTML' : 'PDF'));
  const [autoRender, setAutoRender] = useState(() => localStorage.getItem(AUTO_RENDER_KEY) !== 'off');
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
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openedWhenNarrow, setOpenedWhenNarrow] = useState(false);
  const [narrowWindow, setNarrowWindow] = useState(() => window.matchMedia(NARROW_WINDOW).matches);
  useEffect(() => {
    const query = window.matchMedia(NARROW_WINDOW);
    const update = () => setNarrowWindow(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const sidebarShown = narrowWindow ? openedWhenNarrow : sidebarOpen;
  const showSidebar = (open: boolean) => (narrowWindow ? setOpenedWhenNarrow : setSidebarOpen)(open);

  const [visible, setVisible] = useState<Record<PanelKey, boolean>>(getInitialPanels);
  const [panelWeights, setPanelWeights] = useState<Record<PanelKey, number>>(getInitialWeights);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsPath, setSaveAsPath] = useState('');
  const [pendingOpen, setPendingOpen] = useState<string | null>(null);
  const [defaultWorkspaceDir, setDefaultWorkspaceDir] = useState(DEFAULT_DIR);
  const [workspaceDir, setWorkspaceDir] = useState(DEFAULT_DIR);
  const [files, setFiles] = useState<DesignFileEntry[]>([]);
  const [scannedDir, setScannedDir] = useState('');
  const [fileFilter, setFileFilter] = useState('');
  const [recentFiles, setRecentFiles] = useState<string[]>(getRecentFiles);

  const isDirty = Boolean(report?.needsSave || codeDirty || codeDrafts.length > 0);

  useEffect(() => {
    if (report) changeDrafts((drafts) => trackElements(drafts, report.path, report.xml));
  }, [report, changeDrafts]);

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
  }, []);

  useEffect(() => {
    localStorage.setItem(FORMAT_KEY, format);
    localStorage.setItem(AUTO_RENDER_KEY, autoRender ? 'on' : 'off');
  }, [format, autoRender]);

  // Apply light/dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('birt-studio-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('birt-studio-lang', lang);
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
    setErrorMsg(null);
    setWorkspaceDir(dir);
    setFileFilter('');
    try {
      const res = await api.listFiles(dir);
      setFiles(res.files);
      setScannedDir(dir);
    } catch (e: any) {
      setFiles([]);
      setScannedDir('');
      setErrorMsg(e.message || 'Failed to scan directory');
    }
  }, []);

  const openPath = useCallback(
    async (path: string) => {
      setErrorMsg(null);
      setStatusMsg(`${t.opening} ${path.split('/').pop()}...`);
      try {
        const snap = await api.openReport(path);
        setReport(snap);
        setOpened((n) => n + 1);
        changeDrafts(() => []);
        setRenderVersion((v) => v + 1);
        const initialId = snap.body[0]?.id ?? snap.id;
        // Another report may use the same ids
        aiDroppedRef.current = null;
        setClipboardId(null);
        markSelected(initialId);
        await loadInspector(initialId);
        setStatusMsg('');
        recordRecent(snap.path);
        setPickerOpen(false);
      } catch (e: any) {
        setErrorMsg(String(e?.message || 'Failed to open report'));
      }
    },
    [changeDrafts, markSelected, loadInspector, recordRecent, t.opening],
  );

  // Opening another report drops the unsaved changes of the current one: ask first
  const requestOpen = useCallback(
    async (path: string) => {
      if (isDirty) setPendingOpen(path);
      else await openPath(path);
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

  const refreshFromDaemon = useCallback(async () => {
    try {
      const snap = await api.getReport();
      // Another client opened another report
      if (pathRef.current !== snap.path) {
        setOpened((n) => n + 1);
        aiDroppedRef.current = null;
        setClipboardId(null);
        if (selectedRef.current != null) markSelected(selectedRef.current);
      }
      setReport(snap);
      setRenderVersion((v) => v + 1);
      await reselect(snap);
    } catch {
      // ignore
    }
  }, [reselect, markSelected]);

  useEffect(() => {
    (async () => {
      try {
        const h = await api.health();
        if (h.birtVersion) setBirtVersion(h.birtVersion);
        if (h.defaultDir) {
          setDefaultWorkspaceDir(h.defaultDir);
          setWorkspaceDir(h.defaultDir);
        }
        if (h.openPath) {
          const snap = await api.getReport();
          setReport(snap);
          setRenderVersion((v) => v + 1);
          const initialId = snap.body[0]?.id ?? snap.id;
          handleSelect(initialId);
          recordRecent(snap.path);
          setStatusMsg('');
        } else {
          await openPath(DEFAULT_REPORT);
        }
      } catch (e: any) {
        setErrorMsg(e.message || 'Cannot reach BIRT Studio backend');
      }
    })();
  }, []);

  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('report-updated', () => {
      refreshFromDaemon();
    });
    return () => es.close();
  }, [refreshFromDaemon]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inEditable =
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        (document.activeElement as HTMLElement)?.isContentEditable;

      if ((e.key === 'Backspace' || e.key === 'Delete') && !inEditable && selectedId && report && selectedId !== report.id) {
        if (inspector?.id === selectedId && !['Cell', 'Row', 'Column', 'SimpleMasterPage'].includes(inspector.type)) {
          e.preventDefault();
          handleDeleteElement(selectedId);
        }
        return;
      }

      if (!(e.metaKey || e.ctrlKey)) return;
      // The code editor, the chat and the dialogs give Cmd+Enter their own meaning
      if (e.key === 'Enter') {
        if (!e.defaultPrevented && !document.querySelector('[role="dialog"]')) {
          e.preventDefault();
          askRender();
        }
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        handleSave();
      } else if (k === 'z' && !e.shiftKey) {
        if (inEditable) return;
        e.preventDefault();
        handleUndo();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        if (inEditable) return;
        e.preventDefault();
        handleRedo();
      } else if (k === 'd' && !inEditable && selectedId && report && selectedId !== report.id) {
        e.preventDefault();
        handleDuplicateElement(selectedId);
      } else if (k === 'c' && !inEditable && !window.getSelection()?.toString() && selectedId && report && selectedId !== report.id) {
        e.preventDefault();
        setClipboardId(selectedId);
      } else if (k === 'v' && !inEditable && clipboardId != null && report) {
        e.preventDefault();
        handlePasteElement(selectedId ?? report.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function openPicker() {
    setPickerOpen(true);
    await scanDirectory(scannedDir || defaultWorkspaceDir);
  }

  async function handleRenameElement(id: number, name: string) {
    let res;
    try {
      setErrorMsg(null);
      res = await api.renameElement(id, name);
    } catch (e: any) {
      setErrorMsg(e.message);
      throw e;
    }
    setReport(res.report);
    if (selectedRef.current === id) setInspector(res.element);
  }

  async function handleSetProperty(id: number, name: string, value: unknown, clear = false) {
    await showEdit(id, await api.setProperty(id, name, value, clear));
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
  ) {
    await showEdit(id, await api.mutateStructure(id, name, action, opts));
  }

  async function handleAddElement(
    type: string,
    opts?: { parentId?: number; slotName?: string; text?: string },
  ) {
    if (!report) return;
    let parentId = opts?.parentId ?? report.id;
    if (opts?.parentId == null) {
      if (type === 'Row') {
        if (inspector && ['Grid', 'Table', 'Row'].includes(inspector.type)) {
          parentId = inspector.id;
        } else {
          setErrorMsg('Select a Grid, Table, or Row to insert a Row.');
          return;
        }
      } else if (inspector && ['ReportDesign', 'Cell', 'SimpleMasterPage'].includes(inspector.type)) {
        parentId = inspector.id;
      }
    }
    try {
      const res = await api.addElement({
        parentId,
        type,
        ...(opts?.slotName ? { slotName: opts.slotName } : {}),
        ...(opts?.text ? { text: opts.text } : {}),
      });
      setReport(res.report);
      setRenderVersion((v) => v + 1);
      handleSelect(res.newId);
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

  async function handlePasteElement(targetParentId: number, targetSlotName?: string) {
    if (clipboardId == null) return;
    try {
      setErrorMsg(null);
      const res = await api.pasteElement(clipboardId, { targetParentId, targetSlotName });
      setReport(res.report);
      setRenderVersion((v) => v + 1);
      handleSelect(res.newId);
    } catch (e: any) {
      setErrorMsg(e.message);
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
    setReport(res.report);
    setRenderVersion((v) => v + 1);
    const createdId =
      res.id ?? res.newId ?? res.report.dataSets.find((d) => d.name === payload.name)?.id;
    if (createdId != null) {
      handleSelect(createdId);
    }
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

  async function handleManageTableGroup(tableId: number, payload: ManageTableGroupPayload) {
    try {
      setErrorMsg(null);
      const res = await api.manageTableGroup(tableId, payload);
      setReport(res.report);
      setRenderVersion((v) => v + 1);
      await loadInspector(selectedRef.current);
    } catch (e: any) {
      setErrorMsg(e.message);
      throw e;
    }
  }

  async function handleDeleteElement(id: number) {
    if (!report) return;
    try {
      const res = await api.deleteElement(id);
      setReport(res.report);
      setRenderVersion((v) => v + 1);
      handleSelect(report.id);
    } catch (e: any) {
      setErrorMsg(e.message);
    }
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

  async function handleApplyXml(xml: string, onSnapshot?: (xml: string) => void) {
    const before = report?.xml ?? '';
    const snap = await api.applyXml(xml, report?.path);
    onSnapshot?.(snap.xml);
    changeDrafts((drafts) => trackElements(drafts, snap.path, snap.xml, before));
    setReport(snap);
    setRenderVersion((v) => v + 1);
    await reselect(snap);
  }

  async function handleUndo() {
    if (!report?.canUndo) return;
    const snap = await api.undo();
    setReport(snap);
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

  async function handleCopyReference(id: number) {
    const reference = report && elementReference(report, id);
    if (!reference) return;
    try {
      await navigator.clipboard.writeText(reference);
      setStatusMsg(`${t.referenceCopied} ${reference}`);
    } catch {
      // Clipboard refused by the browser: show it so that it can be copied by hand
      window.prompt(t.copyReference, reference);
    }
  }

  // Waits here until the chat panel, opened if needed, has put it in its message box
  const [aiInsert, setAiInsert] = useState<{ id: number; text: string } | null>(null);

  function handleSendReference(id: number) {
    const reference = report && elementReference(report, id);
    if (!reference) return;
    if (!visible.ai) togglePanel('ai');
    setAiInsert({ id: Date.now(), text: reference });
  }

  async function handleSave(targetPath?: string): Promise<boolean> {
    if (!report) return false;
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
      const res = await api.save(targetPath);
      if (report) changeDrafts((drafts) => moveDrafts(drafts, report.path, res.path));
      const snap = await api.getReport();
      setReport(snap);
      recordRecent(res.path);
      setSaveAsOpen(false);
      setStatusMsg(`${t.saved} ${snap.fileName}`);
      if (left.length > 0) {
        // Show what changed, for the choice. The texts without an element have their own message.
        await refreshFromDaemon();
        const toChoose = left.filter((d) => d.report === snap.path && elementSpot(snap.xml, d.id) !== null);
        if (toChoose.length > 0) setErrorMsg(t.draftsNotSaved.replace('{list}', describeDrafts(toChoose)));
      }
      return left.length === 0;
    } catch (e: any) {
      setErrorMsg(e.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  function openSaveAs() {
    if (!report) return;
    setSaveAsPath(report.path);
    setSaveAsOpen(true);
  }

  function togglePanel(key: PanelKey) {
    setVisible((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) return prev;
      localStorage.setItem('birt-studio-panels-v1', JSON.stringify(next));
      return next;
    });
  }

  function applyPreset(keys: PanelKey[]) {
    const next = { code: keys.includes('code'), visual: keys.includes('visual'), preview: keys.includes('preview'), ai: keys.includes('ai') };
    localStorage.setItem('birt-studio-panels-v1', JSON.stringify(next));
    setVisible(next);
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

  function askRender() {
    if (!visible.preview) togglePanel('preview');
    setRenderAsked(true);
  }

  const panels = [
    { key: 'code' as PanelKey, label: t.panelCode, icon: FileCode },
    { key: 'visual' as PanelKey, label: t.panelVisual, icon: LayoutPanelTop },
    { key: 'preview' as PanelKey, label: t.panelPreview, icon: FileText },
    { key: 'ai' as PanelKey, label: t.panelAi, icon: Sparkles },
  ];
  const otherLang = () => setLang((l) => (l === 'en' ? 'fr' : 'en'));
  const undoLabel = report?.undoLabel ? `${t.undo}: ${report.undoLabel}` : t.undo;
  const redoLabel = report?.redoLabel ? `${t.redo}: ${report.redoLabel}` : t.redo;
  const downloadLabel = `${t.download} ${format}`;
  const layoutEntries: MenuEntry[] = [
    ...PRESETS.map((keys, i) => ({
      id: keys.join('+'),
      group: i === 0 ? t.layoutPanels : undefined,
      label: keys.map((k) => panels.find((p) => p.key === k)!.label).join(' + '),
      checked: panels.every((p) => visible[p.key] === keys.includes(p.key)),
      onSelect: () => applyPreset(keys),
    })),
    { id: 'sidebar', label: t.layoutSidebar, checked: sidebarShown, dividerBefore: true, onSelect: () => showSidebar(!sidebarShown) },
  ];
  // The icons that a narrow window moves into a menu
  const narrowEntries: MenuEntry[] = [
    { id: 'saveAs', label: t.saveAs, icon: <SaveAll aria-hidden />, disabled: !report || saving, onSelect: openSaveAs },
    { id: 'download', label: downloadLabel, icon: <Download aria-hidden />, disabled: !preview?.download, onSelect: () => preview?.download?.() },
  ];
  // One icon of the panel switcher: an open panel has a short underline on the pill's edge
  const trackItem = (on: boolean) =>
    cn(
      'relative size-7 rounded-sm hover:bg-transparent aria-pressed:bg-transparent',
      on ? "text-foreground after:absolute after:-bottom-1 after:left-1/2 after:h-[3px] after:w-6 after:-translate-x-1/2 after:rounded-t-[3px] after:bg-primary after:content-['']" : 'text-muted-foreground hover:text-foreground',
    );
  const separator = <span aria-hidden className="mx-1 h-[18px] w-px shrink-0 bg-border max-[960px]:hidden" />;

  // Under Visual when it is open, else in the footer of Code, else along the window
  const renderState = preview?.error ? (
    <span className="flex shrink-0 items-center gap-1.5">
      <AlertTriangle aria-hidden className="size-[13px] text-warning" />
      {t.renderFailed}
    </span>
  ) : preview?.busy ? (
    <span className="shrink-0">{t.rendering}</span>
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

  const activePanels = (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k]);
  // Shares of the width add up to 1 whatever is open: a lone panel fills it
  const totalWeight = activePanels.reduce((acc, k) => acc + panelWeights[k], 0);
  // Visual stays mounted when closed: it owns the sidebar, which is in every layout
  // Code stays as long as its XML is not applied: closing it loses nothing
  const mountedPanels = (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k] || k === 'visual' || (k === 'code' && codeDirty));
  const closedClass = (key: PanelKey) => (key === 'code' ? 'hidden' : 'contents');

  return (
    <ExpressionBuilder report={report?.path ?? ''} t={t}>
    <div className="flex flex-col h-screen w-screen bg-background text-foreground select-none">
      <header className="grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-border bg-background pl-4 pr-3 max-[960px]:gap-2 max-[960px]:px-2">
        <div className="flex min-w-0 items-center gap-1">
          <span className="flex shrink-0 items-center gap-2 text-ui font-semibold whitespace-nowrap">
            <FileChartColumn aria-hidden className="size-[18px] text-primary" />
            <span className="max-[1100px]:sr-only">{t.appTitle}</span>
          </span>
          <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <Tooltip label={report?.path || t.openReport} side="bottom">
            <button type="button" onClick={openPicker} className={cn('flex h-7 min-w-0 cursor-pointer items-center gap-2 rounded-control px-1.5 text-ui text-muted-foreground hover:bg-fill hover:text-foreground', FOCUS_RING)}>
              {isDirty && <span role="img" aria-label={t.unsavedChanges} className="size-2 shrink-0 rounded-full bg-warning" />}
              <span className="truncate">{report ? report.fileName.replace(REPORT_EXT_RE, '') : t.openReport}</span>
            </button>
          </Tooltip>
          <span aria-hidden className="mx-1 h-[18px] w-px shrink-0 bg-border max-[960px]:mx-0" />
          <div className="flex shrink-0 items-center gap-0.5">
            <IconButton label={t.modalOpenTitle} side="bottom" onClick={openPicker}>
              <FolderOpen aria-hidden />
            </IconButton>
            <IconButton
              label={saving ? t.saving : isDirty ? `${t.save} (Cmd+S) · ${t.unsavedChanges}` : `${t.save} (Cmd+S)`}
              side="bottom"
              disabled={!report || saving}
              onClick={() => handleSave()}
            >
              <Save aria-hidden />
            </IconButton>
            <div className="flex items-center gap-0.5 max-[960px]:hidden">
              <IconButton label={t.saveAs} side="bottom" disabled={!report || saving} onClick={openSaveAs}>
                <SaveAll aria-hidden />
              </IconButton>
              <IconButton label={downloadLabel} side="bottom" disabled={!preview?.download} onClick={() => preview?.download?.()}>
                <Download aria-hidden />
              </IconButton>
            </div>
            <div className="min-[961px]:hidden">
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
        <nav aria-label={t.panelsBar} className="flex h-9 shrink-0 items-stretch gap-0.5 rounded-lg border-4 border-transparent bg-fill">
          <IconButton label={t.layoutSidebar} side="bottom" pressed={sidebarShown} className={trackItem(sidebarShown)} onClick={() => showSidebar(!sidebarShown)}>
            <PanelLeft aria-hidden />
          </IconButton>
          {panels.map(({ key, label, icon: Icon }) => (
            <IconButton key={key} label={label} side="bottom" pressed={visible[key]} className={trackItem(visible[key])} onClick={() => togglePanel(key)}>
              <Icon aria-hidden />
            </IconButton>
          ))}
          <span aria-hidden className="mx-0.5 my-1.5 w-px shrink-0 bg-border" />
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
          <div className="flex shrink-0">
            <Button variant="primary" size="sm" className="rounded-r-none max-[1100px]:px-2" aria-label={t.render} title={`${t.render} (Cmd+Enter)`} disabled={preview?.busy} onClick={askRender}>
              <RefreshCw aria-hidden className={preview?.busy ? 'animate-spin' : ''} />
              <span className="max-[1100px]:hidden">{t.render}</span>
            </Button>
            <Menu
              entries={[
                { id: 'pdf', label: 'PDF', checked: format === 'PDF', onSelect: () => setFormat('PDF') },
                { id: 'html', label: 'HTML', checked: format === 'HTML', onSelect: () => setFormat('HTML') },
                { id: 'auto', label: t.autoRender, checked: autoRender, dividerBefore: true, onSelect: () => setAutoRender((v) => !v) },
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
            <Button variant="ghost" size="sm" className="shrink-0 px-1.5 font-semibold" aria-label={t.switchLanguage} onClick={otherLang}>
              {lang.toUpperCase()}
            </Button>
          </Tooltip>
          <IconButton label={theme === 'dark' ? t.lightMode : t.darkMode} side="bottom" onClick={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}>
            {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />}
          </IconButton>
        </div>
      </header>

      {errorMsg && (
        <div role="alert" className="flex shrink-0 items-center gap-2 border-b border-border bg-destructive/10 px-3 py-1 text-dense text-destructive">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 select-text break-words">{errorMsg}</span>
          <IconButton label={t.closeDialog} onClick={() => setErrorMsg(null)}>
            <X aria-hidden />
          </IconButton>
        </div>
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
      <main ref={mainRef} className="flex-1 min-h-0 min-w-0 flex select-text overflow-hidden">
        {mountedPanels.map((key) => {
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
                    key={opened}
                    ref={codePanelRef}
                    nameOf={(id) => {
                      const node = findNodeInReport(report, id);
                      return node?.displayLabel || node?.name;
                    }}
                    report={report.path}
                    xml={report.xml}
                    selectedId={selectedId}
                    inspector={inspector}
                    theme={theme}
                    t={t}
                    onApplyXml={handleApplyXml}
                    drafts={codeDrafts}
                    onDraftsChange={changeDrafts}
                    onApplyDraft={applyDraft}
                    onDirtyChange={setCodeDirty}
                    status={codeStatus}
                    // An element just typed is not in the report until its XML is applied
                    onSelect={(id) => elementSpot(report.xml, id) !== null && handleSelect(id)}
                    version={!visible.visual && version}
                  />
                ) : (
                  <EmptyState text={t.openXmlPrompt} />
                ))}

              {key === 'visual' &&
                (report ? (
                  <VisualBuilder
                    shown={shown}
                    showOutline={sidebarShown}
                    setShowOutline={showSidebar}
                    narrowWindow={narrowWindow}
                    sidebarSlot={sidebarSlot}
                    report={report}
                    selectedId={selectedId}
                    inspector={inspector}
                    clipboardId={clipboardId}
                    renderVersion={renderVersion}
                    t={t}
                    onSelect={handleSelect}
                    onRenameElement={handleRenameElement}
                    onSetProperty={handleSetProperty}
                    onMutateStructure={handleMutateStructure}
                    onAddElement={handleAddElement}
                    onDeleteElement={handleDeleteElement}
                    onMoveElement={handleMoveElement}
                    onDuplicateElement={handleDuplicateElement}
                    onCopyElement={setClipboardId}
                    onCopyReference={handleCopyReference}
                    onSendReference={handleSendReference}
                    onPasteElement={handlePasteElement}
                    onTableOp={handleTableOp}
                    onCreateDataSource={handleCreateDataSource}
                    onCreateDataSet={handleCreateDataSet}
                    onBindTableColumn={handleBindTableColumn}
                    onManageTableGroup={handleManageTableGroup}
                  />
                ) : (
                  shown && <EmptyState text={t.loadingVisual} />
                ))}

              {key === 'preview' && (
                <PreviewPanel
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
                  parameters={report?.parameters || []}
                  selectedId={selectedId}
                  onSelect={handleSelect}
                  onCopyReference={handleCopyReference}
                  onSendReference={handleSendReference}
                  t={t}
                />
              )}

              {key === 'ai' && <AiChatPanel whole={selectedId != null && aiDropped === selectedId} onWhole={selectedId != null && report && selectedId !== report.id ? dropFromAi : undefined} inspector={inspector} lang={lang} t={t} insert={aiInsert} onInserted={() => setAiInsert(null)} />}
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
      </div>

      {!visible.visual && !visible.code && statusBar}

      {pickerOpen && (
        <Dialog title={t.modalOpenTitle} closeLabel={t.closeDialog} onClose={() => setPickerOpen(false)} className="max-w-xl">
          <div className="flex flex-col gap-4">
            {recentFiles.length > 0 && (
              <section className="flex flex-col gap-1.5">
                <h3 className={cn(SECTION_TITLE_CLASS, 'text-muted-foreground')}>{t.recentFiles}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {recentFiles.map((rp) => (
                    <Button key={rp} variant="outline" size="sm" className="max-w-[240px] rounded-full" title={rp} onClick={() => requestOpen(rp)}>
                      <FileText aria-hidden />
                      <span className="truncate">{rp.split('/').pop()}</span>
                    </Button>
                  ))}
                </div>
              </section>
            )}

            <section className="flex flex-col gap-1.5">
              <h3 className={cn(SECTION_TITLE_CLASS, 'text-muted-foreground')}>{t.pickerStep1}</h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: t.folderEclipseWorkspace, dir: defaultWorkspaceDir },
                  { label: t.folderAxelorInvoices, dir: AXELOR_REPORTS_DIR },
                ].map((qf) => (
                  <Button
                    key={qf.dir}
                    variant={scannedDir === qf.dir ? 'primary' : 'secondary'}
                    size="sm"
                    className="rounded-full"
                    aria-pressed={scannedDir === qf.dir}
                    title={qf.dir}
                    onClick={() => scanDirectory(qf.dir)}
                  >
                    <FolderOpen aria-hidden />
                    {qf.label}
                  </Button>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  type="text"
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
                  className="flex-1 font-mono"
                />
                <Button variant="primary" size="sm" disabled={!workspaceDir.trim()} onClick={() => submitPickerPath(workspaceDir)}>
                  {REPORT_EXT_RE.test(workspaceDir.trim()) ? t.open : t.scan}
                </Button>
              </div>
              {errorMsg && <div className="rounded-control bg-destructive/10 px-2 py-1 text-detail text-destructive">{errorMsg}</div>}
            </section>

            <section className="flex flex-col gap-1.5">
              <h3 className={cn(SECTION_TITLE_CLASS, 'flex items-center gap-1.5 text-muted-foreground')}>
                {t.pickerStep2}
                {files.length > 0 && <Badge>{shownFiles.length}</Badge>}
              </h3>
              <Input
                type="search"
                aria-label={t.pickerFilterPlaceholder}
                value={fileFilter}
                onChange={(e) => setFileFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && shownFiles.length === 1) requestOpen(shownFiles[0].path);
                }}
                placeholder={t.pickerFilterPlaceholder}
              />
              {scannedDir && files.length > 0 && (
                <div title={scannedDir} className="text-detail text-muted-foreground">
                  {(fileFilter.trim() ? t.pickerCountFiltered : t.pickerCount)
                    .replace('{shown}', String(shownFiles.length))
                    .replace('{n}', String(files.length))
                    .replace('{dir}', scannedDir.split('/').filter(Boolean).slice(-1)[0] || scannedDir)}
                </div>
              )}
              <div className="max-h-60 overflow-y-auto rounded-card border border-border p-1">
                {shownFiles.map((f) => (
                  <button
                    type="button"
                    key={f.path}
                    onClick={() => requestOpen(f.path)}
                    className={cn('flex w-full cursor-pointer items-center gap-2 rounded-control px-2 py-1 text-left hover:bg-selected', FOCUS_RING, 'focus-visible:-outline-offset-2')}
                  >
                    <FileText aria-hidden className="size-4 shrink-0 text-primary" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-dense font-medium">{f.name}</span>
                      <span className="truncate font-mono text-detail text-muted-foreground">{f.relPath}</span>
                    </span>
                  </button>
                ))}
                {shownFiles.length === 0 && (
                  <div className="p-4 text-center text-dense text-muted-foreground">{files.length > 0 ? t.pickerNoMatch : t.noFilesFound}</div>
                )}
              </div>
            </section>
          </div>
        </Dialog>
      )}

      {/* Unsaved changes, before opening another report */}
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
                  openPath(pendingOpen);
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
                  const ok = await handleSave();
                  setPendingOpen(null);
                  if (ok) await openPath(next);
                }}
              >
                {saving ? t.saving : t.saveAndOpen}
              </Button>
            </>
          }
        >
          <p>{t.unsavedOpenPrompt.replace('{current}', report.fileName).replace('{next}', pendingOpen.split('/').pop() || pendingOpen)}</p>
        </Dialog>
      )}

      {saveAsOpen && (
        <Dialog
          title={t.saveAsTitle}
          closeLabel={t.closeDialog}
          onClose={() => setSaveAsOpen(false)}
          footer={
            <>
              <Button variant="ghost" size="sm" onClick={() => setSaveAsOpen(false)}>
                {t.cancel}
              </Button>
              <Button variant="primary" size="sm" disabled={!saveAsPath.trim() || saving} onClick={() => handleSave(saveAsPath.trim())}>
                {saving ? t.saving : t.save}
              </Button>
            </>
          }
        >
          <Input
            type="text"
            autoFocus
            aria-label={t.saveAsPlaceholder}
            value={saveAsPath}
            onChange={(e) => setSaveAsPath(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && saveAsPath.trim()) handleSave(saveAsPath.trim());
            }}
            placeholder={t.saveAsPlaceholder}
            className="font-mono"
          />
        </Dialog>
      )}
    </div>
    </ExpressionBuilder>
  );
}

const describeDrafts = (drafts: CodeDraft[]) => drafts.map((d) => `#${d.id} ${d.name}`).join(', ');

function EmptyState({ text }: { text: string }) {
  return <div className="flex items-center justify-center h-full text-dense text-muted-foreground">{text}</div>;
}

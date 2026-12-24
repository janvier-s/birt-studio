import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Code2,
  Eye,
  FilePlus2,
  FolderOpen,
  Languages,
  LayoutPanelLeft,
  Moon,
  Redo2,
  Save,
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
import { Modal } from './components/Modal';
import { CodePanel, type CodePanelHandle } from './components/CodePanel';
import { VisualBuilder, type TableOpPayload } from './components/VisualBuilder';
import { PreviewPanel } from './components/PreviewPanel';
import { elementReference } from './lib/element-ref';
import { AiChatPanel } from './components/AiChatPanel';

const DEFAULT_DIR = '/Users/Janvier/Work/50-59-tools/54-eclipse';
const AXELOR_REPORTS_DIR =
  '/Users/Janvier/Work/80-89-reference/81-third-party-repos/81.03-axelor-open-suite/modules/axelor-open-suite/axelor-account/src/main/resources/reports';
const DEFAULT_REPORT =
  '/Users/Janvier/Work/50-59-tools/54-eclipse/BIRT Sample Reports/Website Templates/ClassicModelsTopSellingProducts.rptdesign';
const REPORT_EXT_RE = /\.(rptdesign|rpttemplate|rptlibrary)$/i;

type PanelKey = 'code' | 'visual' | 'preview' | 'ai';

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
        return { ...DEFAULT_WEIGHTS, ...parsed };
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
  const [clipboardId, setClipboardId] = useState<number | null>(null);
  const [inspector, setInspector] = useState<ElementInspector | null>(null);
  const [renderVersion, setRenderVersion] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string>(t.connecting);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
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
      setInspector(el);
    } catch {
      setInspector(null);
    }
  }, []);

  const handleSelect = useCallback(
    (id: number) => {
      setSelectedId(id);
      api.setSelection(id);
      loadInspector(id);
    },
    [loadInspector],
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
        changeDrafts(() => []);
        setRenderVersion((v) => v + 1);
        const initialId = snap.body[0]?.id ?? snap.id;
        setSelectedId(initialId);
        api.setSelection(initialId);
        await loadInspector(initialId);
        setStatusMsg(`BIRT 4.26 · ${snap.fileName}`);
        recordRecent(snap.path);
        setPickerOpen(false);
      } catch (e: any) {
        setErrorMsg(String(e?.message || 'Failed to open report'));
      }
    },
    [changeDrafts, loadInspector, recordRecent, t.opening],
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

  const refreshFromDaemon = useCallback(async () => {
    try {
      const snap = await api.getReport();
      setReport(snap);
      setRenderVersion((v) => v + 1);
      if (selectedId != null) {
        await loadInspector(selectedId);
      }
    } catch {
      // ignore
    }
  }, [selectedId, loadInspector]);

  useEffect(() => {
    (async () => {
      try {
        const h = await api.health();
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
          setStatusMsg(`BIRT ${h.birtVersion} · ${snap.fileName}`);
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
        if (inspector && !['Cell', 'Row', 'Column', 'SimpleMasterPage'].includes(inspector.type)) {
          e.preventDefault();
          handleDeleteElement(selectedId);
        }
        return;
      }

      if (!(e.metaKey || e.ctrlKey)) return;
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
    const res = await api.renameElement(id, name);
    setReport(res.report);
    if (selectedId === id) setInspector(res.element);
  }

  async function handleSetProperty(id: number, name: string, value: unknown, clear = false) {
    await showEdit(id, await api.setProperty(id, name, value, clear));
  }

  async function showEdit(id: number, res: { report: ReportSnapshot; element: ElementInspector }) {
    setReport(res.report);
    if (selectedId === id) {
      setInspector(res.element);
    } else if (selectedId != null) {
      await loadInspector(selectedId);
    }
    setRenderVersion((v) => v + 1);
  }

  async function handleMutateStructure(
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) {
    const res = await api.mutateStructure(id, name, action, opts);
    setReport(res.report);
    if (selectedId === id) {
      setInspector(res.element);
    } else if (selectedId != null) {
      await loadInspector(selectedId);
    }
    setRenderVersion((v) => v + 1);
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
      } else if (selectedId != null) {
        await loadInspector(selectedId);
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
      if (selectedId != null) {
        await loadInspector(selectedId);
      }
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

  async function handleApplyXml(xml: string) {
    const before = report?.xml ?? '';
    const snap = await api.applyXml(xml);
    changeDrafts((drafts) => trackElements(drafts, snap.path, snap.xml, before));
    setReport(snap);
    setRenderVersion((v) => v + 1);
    if (selectedId != null) await loadInspector(selectedId);
  }

  async function handleUndo() {
    if (!report?.canUndo) return;
    const snap = await api.undo();
    setReport(snap);
    setRenderVersion((v) => v + 1);
    if (selectedId != null) await loadInspector(selectedId);
  }

  async function handleRedo() {
    if (!report?.canRedo) return;
    const snap = await api.redo();
    setReport(snap);
    setRenderVersion((v) => v + 1);
    if (selectedId != null) await loadInspector(selectedId);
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
          setSaving(false);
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

  function startPanelResize(leftKey: PanelKey, rightKey: PanelKey, e: React.MouseEvent) {
    e.preventDefault();
    const container = mainRef.current;
    if (!container) return;
    const startX = e.clientX;
    const totalPx = container.getBoundingClientRect().width;
    const active = (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k]);
    const totalWeight = active.reduce((acc, k) => acc + panelWeights[k], 0);
    const startLeft = panelWeights[leftKey];
    const startRight = panelWeights[rightKey];
    const pairSum = startLeft + startRight;

    const onMove = (ev: MouseEvent) => {
      const deltaWeight = ((ev.clientX - startX) / Math.max(300, totalPx)) * totalWeight;
      const minW = Math.max(0.35, totalWeight * 0.14);
      const nextLeft = Math.max(minW, Math.min(pairSum - minW, startLeft + deltaWeight));
      const nextRight = pairSum - nextLeft;
      setPanelWeights((prev) => {
        const next = { ...prev, [leftKey]: nextLeft, [rightKey]: nextRight };
        localStorage.setItem('birt-studio-panel-weights', JSON.stringify(next));
        return next;
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  const activePanels = (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k]);

  return (
    <ExpressionBuilder report={report?.path ?? ''} t={t}>
    <div className="flex flex-col h-screen w-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 select-none">
      {/* Top IDE Bar */}
      <header className="flex items-center justify-between px-3 h-11 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-sm tracking-tight bg-gradient-to-r from-blue-600 to-violet-600 dark:from-blue-400 dark:to-violet-400 bg-clip-text text-transparent shrink-0">
            {t.appTitle}
          </span>
          <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
          <button
            onClick={openPicker}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 max-w-[240px]"
            title={report?.path || t.openReport}
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate">{report?.fileName || t.openReport}</span>
          </button>

          <button
            onClick={() => handleSave()}
            disabled={!report || saving}
            className="flex items-center gap-1 px-2 py-1 text-xs rounded bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 text-white"
            title={isDirty ? `${t.save} (Cmd+S) · ${t.unsavedChanges}` : `${t.save} (Cmd+S)`}
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? t.saving : t.save}
            {isDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-300 ml-0.5" />}
          </button>

          <button
            onClick={openSaveAs}
            disabled={!report || saving}
            className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:text-slate-300 dark:disabled:text-slate-600"
            title={t.saveAs}
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-0.5 ml-1">
            <button
              onClick={handleUndo}
              disabled={!report?.canUndo}
              className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:text-slate-300 dark:disabled:text-slate-600"
              title={report?.undoLabel ? `${t.undo}: ${report.undoLabel}` : t.undo}
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleRedo}
              disabled={!report?.canRedo}
              className="p-1.5 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:text-slate-300 dark:disabled:text-slate-600"
              title={report?.redoLabel ? `${t.redo}: ${report.redoLabel}` : t.redo}
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4-Panel Switcher */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950/80 p-1 rounded-lg border border-slate-200 dark:border-slate-800">
          {[
            { key: 'code' as PanelKey, label: t.panelCode, icon: Code2 },
            { key: 'visual' as PanelKey, label: t.panelVisual, icon: LayoutPanelLeft },
            { key: 'preview' as PanelKey, label: t.panelPreview, icon: Eye },
            { key: 'ai' as PanelKey, label: t.panelAi, icon: Sparkles },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => togglePanel(key)}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition ${
                visible[key]
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Right Controls: Language (FR/EN) + Light/Dark Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px] hidden 2xl:block">
            {statusMsg}
          </span>

          <button
            onClick={() => setLang((l) => (l === 'en' ? 'fr' : 'en'))}
            className="flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
            title="Switch language (EN / FR)"
          >
            <Languages className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            {lang.toUpperCase()}
          </button>

          <button
            onClick={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
            className="p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
            title={theme === 'dark' ? t.lightMode : t.darkMode}
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-600" />}
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="flex items-center justify-between px-3 py-1.5 bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-200 text-xs border-b border-red-200 dark:border-red-800 shrink-0">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-red-500 hover:text-red-700 dark:hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Resizable 4-Panel Main Workspace */}
      {lostDrafts.length > 0 && (
        <div role="alert" className="flex items-center gap-2 px-3 py-1.5 text-xs bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-b border-amber-200 dark:border-amber-800 shrink-0">
          <span className="flex-1">{t.draftLost.replace('{list}', describeDrafts(lostDrafts))}</span>
          <button onClick={() => navigator.clipboard.writeText(lostDrafts.map((d) => d.text).join('\n\n'))} className="underline shrink-0">
            {t.draftCopy}
          </button>
          <button onClick={() => changeDrafts((drafts) => lostDrafts.reduce(discardDraft, drafts))} className="underline shrink-0">
            {t.draftDrop}
          </button>
        </div>
      )}

      <main ref={mainRef} className="flex-1 min-h-0 flex select-text overflow-hidden">
        {activePanels.map((key, idx) => (
          <Fragment key={key}>
            <div
              style={{ flex: `${panelWeights[key]} 1 0%` }}
              className="min-w-[240px] min-h-0 overflow-hidden"
            >
              {key === 'code' &&
                (report ? (
                  <CodePanel
                    ref={codePanelRef}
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
                  />
                ) : (
                  <EmptyState text={t.openXmlPrompt} />
                ))}

              {key === 'visual' &&
                (report ? (
                  <VisualBuilder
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
                  <EmptyState text={t.loadingVisual} />
                ))}

              {key === 'preview' && (
                <PreviewPanel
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

              {key === 'ai' && <AiChatPanel inspector={inspector} lang={lang} t={t} insert={aiInsert} onInserted={() => setAiInsert(null)} />}
            </div>

            {idx < activePanels.length - 1 && (
              <div
                onMouseDown={(e) => startPanelResize(key, activePanels[idx + 1], e)}
                className="w-1 bg-slate-200 dark:bg-slate-800 hover:bg-blue-500/70 cursor-col-resize shrink-0 transition"
              />
            )}
          </Fragment>
        ))}
      </main>

      {/* File Picker Modal */}
      {pickerOpen && (
        <Modal label={t.modalOpenTitle} onClose={() => setPickerOpen(false)}>
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-semibold">{t.modalOpenTitle}</span>
              <button onClick={() => setPickerOpen(false)} className="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {recentFiles.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <Clock className="w-3 h-3" />
                    {t.recentFiles}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentFiles.map((rp) => (
                      <button
                        key={rp}
                        onClick={() => requestOpen(rp)}
                        title={rp}
                        className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-blue-500/60 text-slate-700 dark:text-slate-300 truncate max-w-[240px]"
                      >
                        {rp.split('/').pop()}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">{t.pickerStep1}</div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { label: t.folderEclipseWorkspace, dir: defaultWorkspaceDir },
                    { label: t.folderAxelorInvoices, dir: AXELOR_REPORTS_DIR },
                  ].map((qf) => (
                    <button
                      key={qf.dir}
                      type="button"
                      onClick={() => scanDirectory(qf.dir)}
                      title={qf.dir}
                      className={`px-2 py-0.5 text-[11px] rounded-full border transition ${
                        scannedDir === qf.dir
                          ? 'bg-blue-600/15 dark:bg-blue-600/25 border-blue-500/60 text-blue-800 dark:text-blue-200 font-medium'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-500/60'
                      }`}
                    >
                      {qf.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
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
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200"
                  />
                  <button
                    disabled={!workspaceDir.trim()}
                    onClick={() => submitPickerPath(workspaceDir)}
                    className="px-3 py-1.5 text-xs rounded bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 text-white"
                  >
                    {REPORT_EXT_RE.test(workspaceDir.trim()) ? t.open : t.scan}
                  </button>
                </div>
                {errorMsg && (
                  <div className="text-[11px] px-2.5 py-1 rounded bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300">
                    {errorMsg}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">{t.pickerStep2}</div>
                <input
                  type="search"
                  value={fileFilter}
                  onChange={(e) => setFileFilter(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && shownFiles.length === 1) requestOpen(shownFiles[0].path);
                  }}
                  placeholder={t.pickerFilterPlaceholder}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200"
                />
                {scannedDir && files.length > 0 && (
                  <div
                    title={scannedDir}
                    className="text-[11px] px-2.5 py-1 rounded bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-900 text-sky-800 dark:text-sky-200"
                  >
                    {(fileFilter.trim() ? t.pickerCountFiltered : t.pickerCount)
                      .replace('{shown}', String(shownFiles.length))
                      .replace('{n}', String(files.length))
                      .replace('{dir}', scannedDir.split('/').filter(Boolean).slice(-1)[0] || scannedDir)}
                  </div>
                )}
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded">
                  {shownFiles.map((f) => (
                    <button
                      key={f.path}
                      onClick={() => requestOpen(f.path)}
                      className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800/80 flex flex-col"
                    >
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100">{f.name}</span>
                      <span className="text-[10px] font-mono text-slate-500 truncate">{f.relPath}</span>
                    </button>
                  ))}
                  {shownFiles.length === 0 && (
                    <div className="p-4 text-xs text-slate-500 text-center">
                      {files.length > 0 ? t.pickerNoMatch : t.noFilesFound}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Unsaved changes, before opening another report */}
      {pendingOpen && report && (
        <Modal label={t.unsavedChanges} onClose={() => setPendingOpen(null)} closeOnBackdrop={false} className="z-[60]">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-md p-4 space-y-3">
            <div className="text-sm font-semibold">{t.unsavedChanges}</div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t.unsavedOpenPrompt
                .replace('{current}', report.fileName)
                .replace('{next}', pendingOpen.split('/').pop() || pendingOpen)}
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPendingOpen(null)}
                className="px-3 py-1.5 text-xs rounded text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t.cancel}
              </button>
              <button
                onClick={() => {
                  setPendingOpen(null);
                  openPath(pendingOpen);
                }}
                className="px-3 py-1.5 text-xs rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50"
              >
                {t.discardAndOpen}
              </button>
              <button
                autoFocus
                disabled={saving}
                onClick={async () => {
                  const next = pendingOpen;
                  const ok = await handleSave();
                  setPendingOpen(null);
                  if (ok) await openPath(next);
                }}
                className="px-3 py-1.5 text-xs rounded bg-blue-600 hover:bg-blue-500 text-white"
              >
                {saving ? t.saving : t.saveAndOpen}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Save As Modal */}
      {saveAsOpen && (
        <Modal label={t.saveAsTitle} onClose={() => setSaveAsOpen(false)}>
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-semibold">{t.saveAsTitle}</span>
              <button onClick={() => setSaveAsOpen(false)} className="text-slate-400 hover:text-slate-900 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <input
                type="text"
                autoFocus
                value={saveAsPath}
                onChange={(e) => setSaveAsPath(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && saveAsPath.trim()) handleSave(saveAsPath.trim());
                }}
                placeholder={t.saveAsPlaceholder}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200"
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setSaveAsOpen(false)}
                  className="px-3 py-1.5 text-xs rounded text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t.cancel}
                </button>
                <button
                  disabled={!saveAsPath.trim() || saving}
                  onClick={() => handleSave(saveAsPath.trim())}
                  className="px-3 py-1.5 text-xs rounded bg-blue-600 hover:bg-blue-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 text-white"
                >
                  {saving ? t.saving : t.save}
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
    </ExpressionBuilder>
  );
}

const describeDrafts = (drafts: CodeDraft[]) => drafts.map((d) => `#${d.id} ${d.name}`).join(', ');

function EmptyState({ text }: { text: string }) {
  return <div className="flex items-center justify-center h-full text-xs text-slate-500">{text}</div>;
}

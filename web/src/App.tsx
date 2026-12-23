import { useCallback, useEffect, useState } from 'react';
import {
  Code2,
  Eye,
  FolderOpen,
  LayoutPanelLeft,
  Redo2,
  Save,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { api } from './api';
import type { DesignFileEntry, ElementInspector, ReportSnapshot } from './types';
import { CodePanel } from './components/CodePanel';
import { VisualBuilder } from './components/VisualBuilder';
import { PreviewPanel } from './components/PreviewPanel';
import { AiChatPanel } from './components/AiChatPanel';

const DEFAULT_DIR = '/Users/Janvier/Work/50-59-tools/54-eclipse';
const DEFAULT_REPORT =
  '/Users/Janvier/Work/50-59-tools/54-eclipse/BIRT Sample Reports/Website Templates/ClassicModelsTopSellingProducts.rptdesign';

type PanelKey = 'code' | 'visual' | 'preview' | 'ai';

export default function App() {
  const [report, setReport] = useState<ReportSnapshot | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [inspector, setInspector] = useState<ElementInspector | null>(null);
  const [renderVersion, setRenderVersion] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string>('Connecting to BIRT daemon...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Panel visibility & widths (percentages)
  const [visible, setVisible] = useState<Record<PanelKey, boolean>>({
    code: true,
    visual: true,
    preview: true,
    ai: true,
  });

  // File picker modal
  const [pickerOpen, setPickerOpen] = useState(false);
  const [workspaceDir, setWorkspaceDir] = useState(DEFAULT_DIR);
  const [files, setFiles] = useState<DesignFileEntry[]>([]);
  const [customPath, setCustomPath] = useState('');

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

  const openPath = useCallback(
    async (path: string) => {
      setErrorMsg(null);
      setStatusMsg(`Opening ${path.split('/').pop()}...`);
      try {
        const snap = await api.openReport(path);
        setReport(snap);
        setRenderVersion((v) => v + 1);
        const initialId = snap.body[0]?.id ?? snap.id;
        setSelectedId(initialId);
        api.setSelection(initialId);
        await loadInspector(initialId);
        setStatusMsg(`BIRT 4.26 · ${snap.fileName}`);
        setPickerOpen(false);
      } catch (e: any) {
        setErrorMsg(e.message || 'Failed to open report');
      }
    },
    [loadInspector],
  );

  const refreshFromDaemon = useCallback(async () => {
    try {
      const snap = await api.getReport();
      setReport(snap);
      setRenderVersion((v) => v + 1);
      if (selectedId != null) {
        await loadInspector(selectedId);
      }
    } catch {
      // Ignore if no report open yet
    }
  }, [selectedId, loadInspector]);

  // Initial load: check daemon health, load open report or default sample
  useEffect(() => {
    (async () => {
      try {
        const h = await api.health();
        if (h.openPath) {
          const snap = await api.getReport();
          setReport(snap);
          setRenderVersion((v) => v + 1);
          const initialId = snap.body[0]?.id ?? snap.id;
          handleSelect(initialId);
          setStatusMsg(`BIRT ${h.birtVersion} · ${snap.fileName}`);
        } else {
          await openPath(DEFAULT_REPORT);
        }
      } catch (e: any) {
        setErrorMsg(e.message || 'Cannot reach BIRT Studio backend');
      }
    })();
  }, []);

  // Live SSE sync for MCP edits (AI Chat -> all 4 panels refresh automatically)
  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('report-updated', () => {
      refreshFromDaemon();
    });
    return () => es.close();
  }, [refreshFromDaemon]);

  // Keyboard shortcuts: Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Cmd/Ctrl+S
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      } else if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
        e.preventDefault();
        handleUndo();
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function openPicker() {
    setPickerOpen(true);
    try {
      const res = await api.listFiles(workspaceDir);
      setFiles(res.files);
    } catch (e: any) {
      setErrorMsg(e.message);
    }
  }

  async function handleSetProperty(id: number, name: string, value: unknown, clear = false) {
    const res = await api.setProperty(id, name, value, clear);
    setReport(res.report);
    setInspector(res.element);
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
    setInspector(res.element);
    setRenderVersion((v) => v + 1);
  }

  async function handleAddElement(type: string) {
    if (!report) return;
    const isContainer = inspector && ['ReportDesign', 'Cell', 'Grid', 'Table', 'SimpleMasterPage'].includes(inspector.type);
    const parentId = isContainer ? inspector.id : report.id;
    try {
      const res = await api.addElement({ parentId, type });
      setReport(res.report);
      setRenderVersion((v) => v + 1);
      handleSelect(res.newId);
    } catch (e: any) {
      setErrorMsg(e.message);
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

  async function handleApplyXml(xml: string) {
    const snap = await api.applyXml(xml);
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

  async function handleSave() {
    if (!report) return;
    setSaving(true);
    try {
      await api.save();
      setStatusMsg(`Saved ${report.fileName}`);
    } catch (e: any) {
      setErrorMsg(e.message);
    } finally {
      setSaving(false);
    }
  }

  function togglePanel(key: PanelKey) {
    setVisible((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) return prev; // Keep at least 1 panel open
      return next;
    });
  }

  const activePanels = (['code', 'visual', 'preview', 'ai'] as PanelKey[]).filter((k) => visible[k]);

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-950 text-slate-100 select-none">
      {/* Top IDE Bar */}
      <header className="flex items-center justify-between px-3 h-11 border-b border-slate-800 bg-slate-900 shrink-0 gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-bold text-sm tracking-tight bg-gradient-to-r from-blue-400 to-violet-400 bg-clip-text text-transparent shrink-0">
            BIRT Studio
          </span>
          <div className="h-4 w-px bg-slate-700" />
          <button
            onClick={openPicker}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200 max-w-[260px]"
            title={report?.path || 'Open .rptdesign'}
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{report?.fileName || 'Open report...'}</span>
          </button>

          <button
            onClick={handleSave}
            disabled={!report || saving}
            className="flex items-center gap-1 px-2 py-1 text-xs rounded bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white"
            title="Save to disk (Cmd+S)"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving' : 'Save'}
          </button>

          <div className="flex items-center gap-0.5 ml-1">
            <button
              onClick={handleUndo}
              disabled={!report?.canUndo}
              className="p-1.5 rounded text-slate-300 hover:bg-slate-800 disabled:text-slate-600"
              title={report?.undoLabel ? `Undo: ${report.undoLabel}` : 'Undo'}
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleRedo}
              disabled={!report?.canRedo}
              className="p-1.5 rounded text-slate-300 hover:bg-slate-800 disabled:text-slate-600"
              title={report?.redoLabel ? `Redo: ${report.redoLabel}` : 'Redo'}
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4-Panel Switcher */}
        <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-lg border border-slate-800">
          {[
            { key: 'code' as PanelKey, label: 'Code', icon: Code2 },
            { key: 'visual' as PanelKey, label: 'Visual + ROM', icon: LayoutPanelLeft },
            { key: 'preview' as PanelKey, label: 'Preview', icon: Eye },
            { key: 'ai' as PanelKey, label: 'AI Chat', icon: Sparkles },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => togglePanel(key)}
              className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition ${
                visible[key]
                  ? 'bg-slate-800 text-white font-medium shadow-sm'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="text-[11px] text-slate-400 truncate max-w-[200px] hidden xl:block">
          {statusMsg}
        </div>
      </header>

      {errorMsg && (
        <div className="flex items-center justify-between px-3 py-1.5 bg-red-950 text-red-200 text-xs border-b border-red-800 shrink-0">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-red-300 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-Panel Main Grid */}
      <main
        className="flex-1 min-h-0 grid select-text"
        style={{
          gridTemplateColumns: activePanels
            .map((k) => {
              if (k === 'visual') return 'minmax(380px, 1.45fr)';
              if (k === 'preview') return 'minmax(300px, 1.15fr)';
              if (k === 'code') return 'minmax(280px, 1fr)';
              return 'minmax(260px, 0.85fr)';
            })
            .join(' '),
        }}
      >
        {visible.code && (
          <div className="min-w-0 min-h-0 overflow-hidden">
            {report ? (
              <CodePanel
                xml={report.xml}
                selectedId={selectedId}
                inspector={inspector}
                onApplyXml={handleApplyXml}
                onUpdateProperty={(id, name, val) => handleSetProperty(id, name, val, false)}
              />
            ) : (
              <EmptyState text="Open a .rptdesign file to edit XML" />
            )}
          </div>
        )}

        {visible.visual && (
          <div className="min-w-0 min-h-0 overflow-hidden">
            {report ? (
              <VisualBuilder
                report={report}
                selectedId={selectedId}
                inspector={inspector}
                onSelect={handleSelect}
                onSetProperty={handleSetProperty}
                onMutateStructure={handleMutateStructure}
                onAddElement={handleAddElement}
                onDeleteElement={handleDeleteElement}
              />
            ) : (
              <EmptyState text="Loading Visual Builder..." />
            )}
          </div>
        )}

        {visible.preview && (
          <div className="min-w-0 min-h-0 overflow-hidden">
            <PreviewPanel renderVersion={renderVersion} parameters={report?.parameters || []} />
          </div>
        )}

        {visible.ai && (
          <div className="min-w-0 min-h-0 overflow-hidden">
            <AiChatPanel inspector={inspector} />
          </div>
        )}
      </main>

      {/* File Picker Modal */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-full max-w-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <span className="text-sm font-semibold">Open BIRT Report (.rptdesign / .rpttemplate)</span>
              <button onClick={() => setPickerOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={workspaceDir}
                  onChange={(e) => setWorkspaceDir(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-slate-950 border border-slate-700 rounded text-slate-200"
                />
                <button
                  onClick={async () => {
                    const res = await api.listFiles(workspaceDir);
                    setFiles(res.files);
                  }}
                  className="px-3 py-1.5 text-xs rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  Scan
                </button>
              </div>

              <div className="max-h-60 overflow-y-auto divide-y divide-slate-800 border border-slate-800 rounded">
                {files.map((f) => (
                  <button
                    key={f.path}
                    onClick={() => openPath(f.path)}
                    className="w-full text-left px-3 py-2 hover:bg-slate-800/80 flex flex-col"
                  >
                    <span className="text-xs font-medium text-slate-100">{f.name}</span>
                    <span className="text-[10px] font-mono text-slate-500 truncate">{f.relPath}</span>
                  </button>
                ))}
                {files.length === 0 && (
                  <div className="p-4 text-xs text-slate-500 text-center">No .rptdesign files found in folder.</div>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={customPath}
                  onChange={(e) => setCustomPath(e.target.value)}
                  placeholder="Or paste an exact path to any .rptdesign file..."
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-slate-950 border border-slate-700 rounded text-slate-200"
                />
                <button
                  disabled={!customPath.trim()}
                  onClick={() => openPath(customPath.trim())}
                  className="px-3 py-1.5 text-xs rounded bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 text-white"
                >
                  Open
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="flex items-center justify-center h-full text-xs text-slate-500">{text}</div>;
}

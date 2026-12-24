import { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Database,
  FileText,
  FolderClosed,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Palette,
  Pencil,
  Rows3,
  Search,
  Sliders,
  Table2,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type { ElementInspector, ElementNode, ReportSnapshot } from '../types';
import type { Messages } from '../i18n';
import { RomInspector } from './RomInspector';

interface Props {
  report: ReportSnapshot;
  selectedId: number | null;
  inspector: ElementInspector | null;
  t: Messages;
  onSelect: (id: number) => void;
  onRenameElement: (id: number, name: string) => Promise<void>;
  onSetProperty: (id: number, name: string, value: unknown, clear?: boolean) => Promise<void>;
  onMutateStructure: (
    id: number,
    name: string,
    action: 'add' | 'update' | 'remove',
    opts: { index?: number; item?: Record<string, unknown> },
  ) => Promise<void>;
  onAddElement: (type: string) => Promise<void>;
  onDeleteElement: (id: number) => Promise<void>;
}

function birtToCss(s?: Record<string, string>): React.CSSProperties {
  if (!s) return {};
  const css: React.CSSProperties = {};
  if (s.backgroundColor) css.backgroundColor = s.backgroundColor;
  if (s.color) css.color = s.color;
  if (s.fontFamily) css.fontFamily = s.fontFamily;
  if (s.fontSize) css.fontSize = s.fontSize;
  if (s.fontWeight) css.fontWeight = s.fontWeight as any;
  if (s.fontStyle) css.fontStyle = s.fontStyle as any;
  if (s.textAlign) css.textAlign = s.textAlign as any;
  if (s.verticalAlign) css.verticalAlign = s.verticalAlign as any;
  if (s.paddingTop) css.paddingTop = s.paddingTop;
  if (s.paddingRight) css.paddingRight = s.paddingRight;
  if (s.paddingBottom) css.paddingBottom = s.paddingBottom;
  if (s.paddingLeft) css.paddingLeft = s.paddingLeft;
  if (s.borderTopStyle && s.borderTopStyle !== 'none')
    css.borderTop = `${s.borderTopWidth || '1px'} ${s.borderTopStyle} ${s.borderTopColor || '#94a3b8'}`;
  if (s.borderRightStyle && s.borderRightStyle !== 'none')
    css.borderRight = `${s.borderRightWidth || '1px'} ${s.borderRightStyle} ${s.borderRightColor || '#94a3b8'}`;
  if (s.borderBottomStyle && s.borderBottomStyle !== 'none')
    css.borderBottom = `${s.borderBottomWidth || '1px'} ${s.borderBottomStyle} ${s.borderBottomColor || '#94a3b8'}`;
  if (s.borderLeftStyle && s.borderLeftStyle !== 'none')
    css.borderLeft = `${s.borderLeftWidth || '1px'} ${s.borderLeftStyle} ${s.borderLeftColor || '#94a3b8'}`;
  return css;
}

function getNodeLabel(node: ElementNode): { custom: string | null; fallback: string } {
  const custom = node.displayLabel || node.name || node.comments || null;
  const fallback =
    (node.text ? `"${node.text.replace(/<[^>]+>/g, '').trim().slice(0, 28)}"` : '') ||
    (node.resultSetColumn ? `[${node.resultSetColumn}]` : '') ||
    node.extensionName ||
    (node.dataSet ? `[${node.dataSet}]` : '') ||
    '';
  return { custom, fallback };
}

function nodeMatchesFilter(node: ElementNode, q: string): boolean {
  if (!q) return true;
  const text = `${node.type} ${node.displayLabel || ''} ${node.name || ''} ${node.comments || ''} ${node.text || ''} ${node.resultSetColumn || ''} #${node.id}`.toLowerCase();
  if (text.includes(q)) return true;
  for (const s of node.slots || []) {
    if (s.children.some((c) => nodeMatchesFilter(c, q))) return true;
  }
  return false;
}

const TYPE_BADGE: Record<string, string> = {
  Grid: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300',
  Table: 'bg-blue-100 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300',
  Row: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  Cell: 'bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-400',
  Column: 'bg-slate-100 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400',
  Label: 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300',
  Text: 'bg-orange-100 text-orange-800 dark:bg-orange-950/80 dark:text-orange-300',
  TextData: 'bg-orange-100 text-orange-800 dark:bg-orange-950/80 dark:text-orange-300',
  Data: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300',
  Image: 'bg-pink-100 text-pink-700 dark:bg-pink-950/80 dark:text-pink-300',
  ExtendedItem: 'bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300',
};

export function VisualBuilder({
  report,
  selectedId,
  inspector,
  t,
  onSelect,
  onRenameElement,
  onSetProperty,
  onMutateStructure,
  onAddElement,
  onDeleteElement,
}: Props) {
  const [showOutline, setShowOutline] = useState(true);
  const [outlineWidth, setOutlineWidth] = useState(270);
  const [inspectorHeight, setInspectorHeight] = useState(300);
  const [outlineFilter, setOutlineFilter] = useState('');
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [expandSignal, setExpandSignal] = useState<{ mode: 'expand' | 'collapse'; seq: number } | null>(null);

  const resourceCount =
    report.dataSources.length +
    report.dataSets.length +
    report.parameters.length +
    report.styles.length +
    report.masterPages.length;

  function startRename(node: ElementNode) {
    setEditingId(node.id);
    setEditDraft(node.displayLabel || node.name || node.comments || '');
  }

  async function commitRename(id: number) {
    setEditingId(null);
    try {
      await onRenameElement(id, editDraft.trim());
    } catch {
      // ignore if cancelled or unchanged
    }
  }

  // F2 keyboard shortcut to rename currently selected element
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F2' || selectedId == null || editingId != null) return;
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      const found = findNodeInReport(report, selectedId);
      if (found) {
        e.preventDefault();
        startRename(found);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId, editingId, report]);

  const filterLower = outlineFilter.trim().toLowerCase();

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 min-w-0">
      {/* Palette Toolbar */}
      <div className="flex items-center justify-between px-2.5 h-9 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 shrink-0 gap-2 overflow-x-auto">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowOutline((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded ${
              showOutline
                ? 'bg-blue-600/15 dark:bg-slate-800 text-blue-700 dark:text-slate-100 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {t.outline}
          </button>
          <div className="h-4 w-px bg-slate-300 dark:bg-slate-800 mx-1" />
          {[
            { type: 'Label', icon: Type },
            { type: 'Text', icon: FileText },
            { type: 'Data', icon: Database },
            { type: 'Grid', icon: Grid2x2 },
            { type: 'Table', icon: Table2 },
            { type: 'Image', icon: ImageIcon },
          ].map(({ type, icon: Icon }) => (
            <button
              key={type}
              onClick={() => onAddElement(type)}
              className="flex items-center gap-1 px-2 py-1 text-[11px] rounded text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
            >
              <Icon className="w-3 h-3 text-blue-600 dark:text-blue-400" />+{type}
            </button>
          ))}
          {inspector && ['Grid', 'Table', 'Row'].includes(inspector.type) && (
            <button
              onClick={() => onAddElement('Row')}
              className="flex items-center gap-1 px-2 py-1 text-[11px] rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 shrink-0"
            >
              <Rows3 className="w-3 h-3" />+Row
            </button>
          )}
        </div>

        {selectedId && selectedId !== report.id && (
          <button
            onClick={() => onDeleteElement(selectedId)}
            className="flex items-center gap-1 px-2 py-0.5 text-[11px] rounded text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 shrink-0"
          >
            <Trash2 className="w-3 h-3" />
            {t.deleteSelected} #{selectedId}
          </button>
        )}
      </div>

      {/* Main Split: Prominent Body Outline + Visual Canvas */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showOutline && (
          <>
            <div
              style={{ width: outlineWidth }}
              className="shrink-0 flex flex-col bg-slate-50/70 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 min-h-0"
            >
              {/* Body Outline Header */}
              <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 space-y-1.5 shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {t.bodyOutline}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      onClick={() => setExpandSignal((s) => ({ mode: 'expand', seq: (s?.seq || 0) + 1 }))}
                      className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 rounded"
                      title={t.expandAll}
                    >
                      <ChevronsUpDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setExpandSignal((s) => ({ mode: 'collapse', seq: (s?.seq || 0) + 1 }))}
                      className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 rounded"
                      title={t.collapseAll}
                    >
                      <ChevronsDownUp className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={outlineFilter}
                    onChange={(e) => setOutlineFilter(e.target.value)}
                    placeholder={t.filterOutline}
                    className="w-full pl-6 pr-2 py-1 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="text-[10px] text-slate-400 dark:text-slate-500">{t.renameHint}</div>
              </div>

              {/* Scrollable Prominent Body Tree */}
              <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5 min-h-0">
                {report.body
                  .filter((n) => nodeMatchesFilter(n, filterLower))
                  .map((n) => (
                    <BodyTreeNode
                      key={n.id}
                      node={n}
                      selectedId={selectedId}
                      editingId={editingId}
                      editDraft={editDraft}
                      filter={filterLower}
                      expandSignal={expandSignal}
                      depth={0}
                      t={t}
                      onSelect={onSelect}
                      onStartRename={startRename}
                      onEditChange={setEditDraft}
                      onCommitRename={commitRename}
                      onCancelRename={() => setEditingId(null)}
                    />
                  ))}
              </div>

              {/* Collapsible Non-Body Resources Group */}
              <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/60 shrink-0 max-h-[42%] flex flex-col">
                <button
                  onClick={() => setResourcesOpen((v) => !v)}
                  className="flex items-center gap-1.5 w-full px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 shrink-0"
                >
                  {resourcesOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  <FolderClosed className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{t.reportResources}</span>
                  <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                    {resourceCount}
                  </span>
                </button>

                {resourcesOpen && (
                  <div className="overflow-y-auto px-2 pb-2 space-y-1.5 text-xs">
                    <button
                      onClick={() => onSelect(report.id)}
                      className={`w-full text-left px-2 py-1 rounded font-medium text-[11px] truncate ${
                        selectedId === report.id
                          ? 'bg-blue-600/20 text-blue-700 dark:text-blue-200'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      {t.reportRoot} (#{report.id})
                    </button>

                    <ResourceSubGroup
                      title={t.dataSources}
                      icon={<Database className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />}
                      nodes={report.dataSources}
                      selectedId={selectedId}
                      editingId={editingId}
                      editDraft={editDraft}
                      t={t}
                      onSelect={onSelect}
                      onStartRename={startRename}
                      onEditChange={setEditDraft}
                      onCommitRename={commitRename}
                      onCancelRename={() => setEditingId(null)}
                    />
                    <ResourceSubGroup
                      title={t.dataSets}
                      icon={<Database className="w-3 h-3 text-teal-600 dark:text-teal-400" />}
                      nodes={report.dataSets}
                      selectedId={selectedId}
                      editingId={editingId}
                      editDraft={editDraft}
                      t={t}
                      onSelect={onSelect}
                      onStartRename={startRename}
                      onEditChange={setEditDraft}
                      onCommitRename={commitRename}
                      onCancelRename={() => setEditingId(null)}
                    />
                    <ResourceSubGroup
                      title={t.parameters}
                      icon={<Sliders className="w-3 h-3 text-purple-600 dark:text-purple-400" />}
                      nodes={report.parameters}
                      selectedId={selectedId}
                      editingId={editingId}
                      editDraft={editDraft}
                      t={t}
                      onSelect={onSelect}
                      onStartRename={startRename}
                      onEditChange={setEditDraft}
                      onCommitRename={commitRename}
                      onCancelRename={() => setEditingId(null)}
                    />
                    <ResourceSubGroup
                      title={t.styles}
                      icon={<Palette className="w-3 h-3 text-pink-600 dark:text-pink-400" />}
                      nodes={report.styles}
                      selectedId={selectedId}
                      editingId={editingId}
                      editDraft={editDraft}
                      t={t}
                      onSelect={onSelect}
                      onStartRename={startRename}
                      onEditChange={setEditDraft}
                      onCommitRename={commitRename}
                      onCancelRename={() => setEditingId(null)}
                    />
                    <ResourceSubGroup
                      title={t.masterPages}
                      icon={<FileText className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                      nodes={report.masterPages}
                      selectedId={selectedId}
                      editingId={editingId}
                      editDraft={editDraft}
                      t={t}
                      onSelect={onSelect}
                      onStartRename={startRename}
                      onEditChange={setEditDraft}
                      onCommitRename={commitRename}
                      onCancelRename={() => setEditingId(null)}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Horizontal resize handle for Outline */}
            <div
              onMouseDown={(e) => {
                const startX = e.clientX;
                const startW = outlineWidth;
                const onMove = (ev: MouseEvent) => {
                  setOutlineWidth(Math.max(190, Math.min(460, startW + (ev.clientX - startX))));
                };
                const onUp = () => {
                  window.removeEventListener('mousemove', onMove);
                  window.removeEventListener('mouseup', onUp);
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
              }}
              className="w-1 bg-slate-200 dark:bg-slate-800 hover:bg-blue-500/70 cursor-col-resize shrink-0 transition"
            />
          </>
        )}

        {/* Interactive Visual Canvas */}
        <div
          className="flex-1 overflow-auto bg-slate-200/70 dark:bg-slate-900/70 p-4"
          onClick={() => onSelect(report.id)}
        >
          <div className="max-w-[780px] mx-auto bg-white text-slate-900 shadow-lg rounded border border-slate-300 p-6 min-h-[420px]">
            {report.masterPages[0] && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(report.masterPages[0].id);
                }}
                className={`mb-3 px-2 py-1 text-[10px] rounded border border-dashed flex items-center justify-between cursor-pointer ${
                  selectedId === report.masterPages[0].id
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-300 bg-slate-50 text-slate-500 hover:border-slate-400'
                }`}
              >
                <span>
                  {t.masterPage}: {report.masterPages[0].displayLabel || report.masterPages[0].name || 'Simple MasterPage'} (
                  {report.masterPages[0].pageType || 'us-letter'} · {report.masterPages[0].orientation || 'auto'})
                </span>
                <span>#{report.masterPages[0].id}</span>
              </div>
            )}

            <div className="space-y-3">
              {report.body.map((node) => (
                <CanvasNode key={node.id} node={node} selectedId={selectedId} t={t} onSelect={onSelect} />
              ))}
              {report.body.length === 0 && (
                <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-300 rounded">
                  {t.emptyBody}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Drag handle to resize ROM Inspector */}
      <div
        onMouseDown={(e) => {
          const startY = e.clientY;
          const startH = inspectorHeight;
          const onMove = (ev: MouseEvent) => {
            setInspectorHeight(Math.max(150, Math.min(560, startH + (startY - ev.clientY))));
          };
          const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
          };
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        }}
        className="h-1.5 bg-slate-200 dark:bg-slate-900 hover:bg-blue-500/70 cursor-row-resize shrink-0 transition"
      />

      <div style={{ height: inspectorHeight }} className="shrink-0 min-h-0">
        <RomInspector
          inspector={inspector}
          t={t}
          onSetProperty={onSetProperty}
          onMutateStructure={onMutateStructure}
        />
      </div>
    </div>
  );
}

function findNodeInList(nodes: ElementNode[], id: number): ElementNode | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    for (const s of n.slots || []) {
      const hit = findNodeInList(s.children, id);
      if (hit) return hit;
    }
  }
  return null;
}

function findNodeInReport(report: ReportSnapshot, id: number): ElementNode | null {
  return (
    findNodeInList(report.body, id) ||
    findNodeInList(report.masterPages, id) ||
    findNodeInList(report.dataSources, id) ||
    findNodeInList(report.dataSets, id) ||
    findNodeInList(report.parameters, id) ||
    findNodeInList(report.styles, id)
  );
}

function BodyTreeNode({
  node,
  slotLabel,
  selectedId,
  editingId,
  editDraft,
  filter,
  expandSignal,
  depth,
  t,
  onSelect,
  onStartRename,
  onEditChange,
  onCommitRename,
  onCancelRename,
}: {
  node: ElementNode;
  slotLabel?: string;
  selectedId: number | null;
  editingId: number | null;
  editDraft: string;
  filter: string;
  expandSignal: { mode: 'expand' | 'collapse'; seq: number } | null;
  depth: number;
  t: Messages;
  onSelect: (id: number) => void;
  onStartRename: (node: ElementNode) => void;
  onEditChange: (val: string) => void;
  onCommitRename: (id: number) => void;
  onCancelRename: () => void;
}) {
  const childEntries = (node.slots || []).flatMap((s) =>
    s.children
      .filter((c) => nodeMatchesFilter(c, filter))
      .map((child) => ({
        child,
        slotName: ['header', 'detail', 'footer', 'groups', 'pageHeader', 'pageFooter'].includes(s.name)
          ? s.name
          : undefined,
      })),
  );

  const [open, setOpen] = useState(depth < 3);

  useEffect(() => {
    if (!expandSignal) return;
    setOpen(expandSignal.mode === 'expand');
  }, [expandSignal]);

  const isSelected = selectedId === node.id;
  const isEditing = editingId === node.id;
  const { custom, fallback } = getNodeLabel(node);
  const badgeClass =
    TYPE_BADGE[node.type] || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';

  return (
    <div>
      <div
        onClick={() => onSelect(node.id)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onStartRename(node);
        }}
        className={`group flex items-center gap-1 px-1.5 py-1 rounded cursor-pointer text-[11px] transition ${
          isSelected
            ? 'bg-blue-600/15 dark:bg-blue-600/30 text-blue-900 dark:text-blue-100 ring-1 ring-blue-500/40'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
        }`}
      >
        {childEntries.length > 0 ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setOpen((v) => !v);
            }}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
          >
            {open || filter ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </button>
        ) : (
          <span className="w-3 shrink-0" />
        )}

        <span className={`px-1 py-0.2 text-[9px] font-semibold rounded shrink-0 ${badgeClass}`}>
          {slotLabel ? `${slotLabel}:${node.type}` : node.type}
        </span>

        {isEditing ? (
          <div
            className="flex items-center gap-1 flex-1 min-w-0"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              type="text"
              value={editDraft}
              onChange={(e) => onEditChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onCommitRename(node.id);
                if (e.key === 'Escape') onCancelRename();
              }}
              onBlur={() => onCommitRename(node.id)}
              className="flex-1 min-w-0 px-1 py-0.5 text-[11px] bg-white dark:bg-slate-900 border border-blue-500 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            <button
              onMouseDown={(e) => {
                e.preventDefault();
                onCommitRename(node.id);
              }}
              className="text-emerald-600 dark:text-emerald-400"
            >
              <Check className="w-3 h-3" />
            </button>
            <button
              onMouseDown={(e) => {
                e.preventDefault();
                onCancelRename();
              }}
              className="text-slate-400 hover:text-red-500"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <>
            <span
              className={`truncate flex-1 ${
                custom ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400 italic'
              }`}
              title={custom || fallback || `#${node.id}`}
            >
              {custom || fallback || t.unnamed}
            </span>

            <button
              onClick={(e) => {
                e.stopPropagation();
                onStartRename(node);
              }}
              className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0 transition"
              title={t.rename}
            >
              <Pencil className="w-2.5 h-2.5" />
            </button>
            <span className="text-[9px] text-slate-400 dark:text-slate-600 font-mono shrink-0">#{node.id}</span>
          </>
        )}
      </div>

      {(open || filter) && childEntries.length > 0 && (
        <div className="pl-3 border-l border-slate-200 dark:border-slate-800 ml-2 space-y-0.5 mt-0.5">
          {childEntries.map(({ child, slotName }) => (
            <BodyTreeNode
              key={child.id}
              node={child}
              slotLabel={slotName}
              selectedId={selectedId}
              editingId={editingId}
              editDraft={editDraft}
              filter={filter}
              expandSignal={expandSignal}
              depth={depth + 1}
              t={t}
              onSelect={onSelect}
              onStartRename={onStartRename}
              onEditChange={onEditChange}
              onCommitRename={onCommitRename}
              onCancelRename={onCancelRename}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ResourceSubGroup({
  title,
  icon,
  nodes,
  selectedId,
  editingId,
  editDraft,
  t,
  onSelect,
  onStartRename,
  onEditChange,
  onCommitRename,
  onCancelRename,
}: {
  title: string;
  icon: React.ReactNode;
  nodes: ElementNode[];
  selectedId: number | null;
  editingId: number | null;
  editDraft: string;
  t: Messages;
  onSelect: (id: number) => void;
  onStartRename: (node: ElementNode) => void;
  onEditChange: (val: string) => void;
  onCommitRename: (id: number) => void;
  onCancelRename: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 w-full text-left text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 py-0.5"
      >
        {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        {icon}
        <span>{title}</span>
        <span className="ml-auto text-[10px] text-slate-400 dark:text-slate-600">{nodes.length}</span>
      </button>
      {open && (
        <div className="pl-2 mt-0.5 space-y-0.5">
          {nodes.map((n) => (
            <BodyTreeNode
              key={n.id}
              node={n}
              selectedId={selectedId}
              editingId={editingId}
              editDraft={editDraft}
              filter=""
              expandSignal={null}
              depth={1}
              t={t}
              onSelect={onSelect}
              onStartRename={onStartRename}
              onEditChange={onEditChange}
              onCommitRename={onCommitRename}
              onCancelRename={onCancelRename}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CanvasNode({
  node,
  selectedId,
  t,
  onSelect,
}: {
  node: ElementNode;
  selectedId: number | null;
  t: Messages;
  onSelect: (id: number) => void;
}) {
  const isSelected = selectedId === node.id;
  const ring = isSelected
    ? 'ring-2 ring-blue-600 ring-offset-1 relative'
    : 'hover:ring-1 hover:ring-blue-400/70 relative';

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(node.id);
  };

  if (node.type === 'Grid' || node.type === 'Table') {
    const slots = node.slots || [];
    const rowSlots = slots.filter((s) => ['rows', 'header', 'detail', 'footer'].includes(s.name));
    const groupSlot = slots.find((s) => s.name === 'groups');
    const colSlot = slots.find((s) => s.name === 'column');
    const titleLabel = node.displayLabel || node.name;

    return (
      <div onClick={handleClick} className={`p-1.5 rounded border border-slate-300/80 bg-white ${ring}`}>
        <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1 select-none">
          <span className="font-mono font-semibold text-blue-700">
            {node.type}
            {titleLabel ? ` · ${titleLabel}` : ''} #{node.id} {node.dataSet ? `[${node.dataSet}]` : ''}
          </span>
          {colSlot && (
            <span className="text-slate-400">
              {colSlot.children.length} {t.cols}
            </span>
          )}
        </div>
        <table className="w-full border-collapse table-fixed" style={birtToCss(node.style)}>
          <tbody>
            {rowSlots.map((slot) =>
              slot.children.map((row) => (
                <tr
                  key={row.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(row.id);
                  }}
                  style={birtToCss(row.style)}
                  className={selectedId === row.id ? 'outline outline-2 outline-blue-500' : ''}
                >
                  {(row.slots?.[0]?.children || []).map((cell) => (
                    <td
                      key={cell.id}
                      colSpan={cell.colSpan || 1}
                      rowSpan={cell.rowSpan || 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(cell.id);
                      }}
                      style={{
                        border: '1px dashed #cbd5e1',
                        padding: '6px',
                        verticalAlign: 'top',
                        ...birtToCss(cell.style),
                      }}
                      className={`cursor-pointer ${
                        selectedId === cell.id ? 'outline outline-2 outline-blue-600' : 'hover:bg-blue-50/40'
                      }`}
                    >
                      <div className="text-[9px] text-slate-400 font-mono mb-0.5 select-none">
                        {slot.name !== 'rows' ? `${slot.name} · ` : ''}
                        {cell.displayLabel || `cell #${cell.id}`}
                      </div>
                      <div className="space-y-1">
                        {(cell.slots?.[0]?.children || []).map((child) => (
                          <CanvasNode key={child.id} node={child} selectedId={selectedId} t={t} onSelect={onSelect} />
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
              )),
            )}
            {groupSlot?.children.map((grp) =>
              (grp.slots || []).map((gs) =>
                gs.children.map((row) => (
                  <tr key={row.id} style={birtToCss(row.style)}>
                    {(row.slots?.[0]?.children || []).map((cell) => (
                      <td
                        key={cell.id}
                        colSpan={cell.colSpan || 1}
                        rowSpan={cell.rowSpan || 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(cell.id);
                        }}
                        style={{ border: '1px dashed #cbd5e1', padding: '6px', ...birtToCss(cell.style) }}
                        className={selectedId === cell.id ? 'outline outline-2 outline-blue-600' : ''}
                      >
                        <div className="text-[9px] text-amber-600 font-mono mb-0.5">
                          group:{gs.name} {cell.displayLabel ? `· ${cell.displayLabel}` : ''}
                        </div>
                        {(cell.slots?.[0]?.children || []).map((child) => (
                          <CanvasNode key={child.id} node={child} selectedId={selectedId} t={t} onSelect={onSelect} />
                        ))}
                      </td>
                    ))}
                  </tr>
                )),
              ),
            )}
          </tbody>
        </table>
      </div>
    );
  }

  if (node.type === 'Label') {
    return (
      <div
        onClick={handleClick}
        style={birtToCss(node.style)}
        className={`px-1 py-0.5 rounded cursor-pointer text-sm ${ring}`}
      >
        {node.text || <span className="italic text-slate-400">(empty label)</span>}
      </div>
    );
  }

  if (node.type === 'Text' || node.type === 'TextData') {
    const plain = (node.text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return (
      <div
        onClick={handleClick}
        style={birtToCss(node.style)}
        className={`px-1.5 py-1 rounded cursor-pointer text-xs border border-slate-200/80 bg-slate-50/40 ${ring}`}
      >
        {plain || <span className="italic text-slate-400">(text block)</span>}
      </div>
    );
  }

  if (node.type === 'Data') {
    return (
      <div
        onClick={handleClick}
        style={birtToCss(node.style)}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded cursor-pointer text-xs bg-emerald-50 border border-emerald-300 text-emerald-900 font-mono ${ring}`}
      >
        <Database className="w-3 h-3 text-emerald-600" />
        [{node.resultSetColumn || node.name || 'data'}]
      </div>
    );
  }

  if (node.type === 'Image') {
    return (
      <div
        onClick={handleClick}
        style={birtToCss(node.style)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded cursor-pointer text-xs bg-slate-100 border border-slate-300 text-slate-600 ${ring}`}
      >
        <ImageIcon className="w-4 h-4 text-slate-500" />
        <span className="truncate max-w-[200px]">{node.displayLabel || node.imageName || node.uri || 'Image'}</span>
      </div>
    );
  }

  if (node.type === 'ExtendedItem') {
    return (
      <div
        onClick={handleClick}
        style={birtToCss(node.style)}
        className={`flex items-center gap-2 px-3 py-4 rounded cursor-pointer text-xs bg-indigo-50 border border-indigo-200 text-indigo-800 ${ring}`}
      >
        <BarChart3 className="w-4 h-4 text-indigo-600" />
        <span className="font-semibold">{node.displayLabel || node.extensionName || 'ExtendedItem'}</span>
        <span className="text-[10px] text-indigo-500 font-mono">#{node.id}</span>
      </div>
    );
  }

  return (
    <div
      onClick={handleClick}
      className={`px-2 py-1 rounded border border-slate-200 text-xs text-slate-700 cursor-pointer ${ring}`}
    >
      {node.type} #{node.id} {node.displayLabel || node.name || ''}
    </div>
  );
}

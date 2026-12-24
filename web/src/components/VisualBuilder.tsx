import { Fragment, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns3,
  Copy,
  Database,
  EyeOff,
  FileText,
  FolderClosed,
  FolderTree,
  Grid2x2,
  Hash,
  Image as ImageIcon,
  Layers,
  Merge,
  Palette,
  Pencil,
  Rows3,
  Search,
  Sliders,
  Split,
  Table2,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type {
  BindTableColumnPayload,
  CreateDataSetPayload,
  CreateDataSourcePayload,
  DraggedColumnData,
  ElementInspector,
  ElementNode,
  ManageTableGroupPayload,
  ReportSnapshot,
} from '../types';
import type { Messages } from '../i18n';
import {
  columnPercents,
  expandColumns,
  lengthToPx,
  orderTableBands,
  pageSizePx,
  parseTextContent,
  resizeWidth,
  birtToCss,
  cellStartColumns,
} from '../lib/canvas';
import { RomInspector } from './RomInspector';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { DataExplorer } from './DataExplorer';
import { DataPreviewModal } from './DataPreviewModal';
import { TableDataWorkbench } from './TableDataWorkbench';

export type TableOpPayload = {
  op: 'insertRow' | 'deleteRow' | 'insertColumn' | 'deleteColumn' | 'mergeCells' | 'splitCell';
  slotName?: string;
  direction?: string;
  rowIndex?: number;
  colIndex?: number;
  cellId?: number;
};

interface Props {
  report: ReportSnapshot;
  selectedId: number | null;
  inspector: ElementInspector | null;
  clipboardId: number | null;
  renderVersion: number;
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
  onAddElement: (type: string, opts?: { parentId?: number; slotName?: string; text?: string }) => Promise<void>;
  onDeleteElement: (id: number) => Promise<void>;
  onMoveElement: (
    id: number,
    target: { targetParentId: number; targetSlotName?: string; position?: number },
  ) => Promise<void>;
  onDuplicateElement: (id: number) => Promise<void>;
  onCopyElement: (id: number) => void;
  onPasteElement: (targetParentId: number, targetSlotName?: string) => Promise<void>;
  onTableOp: (id: number, op: TableOpPayload) => Promise<void>;
  onCreateDataSource: (payload: CreateDataSourcePayload) => Promise<void>;
  onCreateDataSet: (payload: CreateDataSetPayload) => Promise<void>;
  onBindTableColumn: (tableId: number, payload: BindTableColumnPayload) => Promise<void>;
  onManageTableGroup: (tableId: number, payload: ManageTableGroupPayload) => Promise<void>;
  onCopyReference: (id: number) => void;
  onSendReference: (id: number) => void;
}

interface ParentContext {
  parentId: number;
  slotName: string;
  index: number;
  siblingCount: number;
}

interface DropIndicator {
  targetId: number;
  mode: 'before' | 'after' | 'inside';
  slotName?: string;
}

interface ColumnDropTarget {
  tableId: number;
  cellId?: number;
}

type ZoomMode = 'fit' | 0.75 | 1 | 1.25;
const ZOOM_MODES: ZoomMode[] = ['fit', 0.75, 1, 1.25];
const CANVAS_GUTTER = 32;

function getInitialZoom(): ZoomMode {
  const saved = localStorage.getItem('birt-studio-canvas-zoom');
  return ZOOM_MODES.find((z) => String(z) === saved) ?? 'fit';
}

function isColumnDrag(e: React.DragEvent): boolean {
  return Array.from(e.dataTransfer.types || []).includes('application/x-birt-column');
}

function parseDraggedColumn(e: React.DragEvent): DraggedColumnData | null {
  try {
    const raw = e.dataTransfer.getData('application/x-birt-column');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.columnName !== 'string') return null;
    return {
      dataSetName: String(parsed.dataSetName || ''),
      columnName: parsed.columnName,
      displayName: String(parsed.displayName || parsed.columnName),
      dataType: String(parsed.dataType || 'string'),
    };
  } catch {
    return null;
  }
}

function findEnclosingTable(
  nodes: ElementNode[],
  targetId: number,
  currentTable: ElementNode | null = null,
): ElementNode | null {
  for (const n of nodes) {
    const nextTable = n.type === 'Table' ? n : currentTable;
    if (n.id === targetId) return nextTable;
    for (const s of n.slots || []) {
      const hit = findEnclosingTable(s.children, targetId, nextTable);
      if (hit) return hit;
    }
  }
  return null;
}

const DRAGGABLE_TYPES = new Set([
  'Label',
  'Text',
  'TextData',
  'Data',
  'Image',
  'AutoText',
  'Grid',
  'Table',
  'ExtendedItem',
  'List',
]);

function getNodeLabel(node: ElementNode): { custom: string | null; fallback: string } {
  const custom = node.displayLabel || node.name || node.comments || null;
  const fallback =
    (node.text ? `"${node.text.replace(/<[^>]+>/g, '').trim().slice(0, 28)}"` : '') ||
    (node.resultSetColumn ? `[${node.resultSetColumn}]` : '') ||
    (node.autoTextType ? `[${node.autoTextType}]` : '') ||
    node.extensionName ||
    (node.dataSet ? `[${node.dataSet}]` : '') ||
    '';
  return { custom, fallback };
}

function nodeMatchesFilter(node: ElementNode, q: string): boolean {
  if (!q) return true;
  const text = `${node.type} ${node.displayLabel || ''} ${node.name || ''} ${node.comments || ''} ${node.text || ''} ${node.resultSetColumn || ''} ${node.autoTextType || ''} #${node.id}`.toLowerCase();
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
  AutoText: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/80 dark:text-cyan-300',
  ExtendedItem: 'bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300',
};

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

function findParentContextInList(
  nodes: ElementNode[],
  parentId: number,
  slotName: string,
  targetId: number,
): ParentContext | null {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.id === targetId) {
      return { parentId, slotName, index: i, siblingCount: nodes.length };
    }
    for (const s of n.slots || []) {
      const hit = findParentContextInList(s.children, n.id, s.name, targetId);
      if (hit) return hit;
    }
  }
  return null;
}

function findParentContext(report: ReportSnapshot, targetId: number): ParentContext | null {
  return (
    findParentContextInList(report.body, report.id, 'body', targetId) ||
    findParentContextInList(report.masterPages, report.id, 'pageSetup', targetId)
  );
}

function isDescendant(root: ElementNode | null, targetId: number): boolean {
  if (!root) return false;
  if (root.id === targetId) return true;
  for (const s of root.slots || []) {
    for (const c of s.children) {
      if (isDescendant(c, targetId)) return true;
    }
  }
  return false;
}

export function VisualBuilder({
  report,
  selectedId,
  inspector,
  clipboardId,
  renderVersion,
  t,
  onSelect,
  onRenameElement,
  onSetProperty,
  onMutateStructure,
  onAddElement,
  onDeleteElement,
  onMoveElement,
  onDuplicateElement,
  onCopyElement,
  onPasteElement,
  onTableOp,
  onCreateDataSource,
  onCreateDataSet,
  onBindTableColumn,
  onManageTableGroup,
  onCopyReference,
  onSendReference,
}: Props) {
  const [showOutline, setShowOutline] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'outline' | 'data'>('outline');
  const [outlineWidth, setOutlineWidth] = useState(270);
  const [inspectorHeight, setInspectorHeight] = useState(290);
  const [outlineFilter, setOutlineFilter] = useState('');
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [inlineEditId, setInlineEditId] = useState<number | null>(null);
  const [inlineDraft, setInlineDraft] = useState('');
  const [expandSignal, setExpandSignal] = useState<{ mode: 'expand' | 'collapse'; seq: number } | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null);
  const [columnDropTarget, setColumnDropTarget] = useState<ColumnDropTarget | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; node: ElementNode } | null>(null);
  const [previewDataSetId, setPreviewDataSetId] = useState<number | null>(null);
  const [workbenchTableId, setWorkbenchTableId] = useState<number | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // A selection made in the preview or the code comes into view in the outline and on the page
  useEffect(() => {
    if (selectedId == null) return;
    // After the closed branches of the outline have opened
    const frame = requestAnimationFrame(() => {
      for (const el of rootRef.current?.querySelectorAll(`[data-element-id="${selectedId}"]`) || []) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedId]);

  const [canvasWidth, setCanvasWidth] = useState(0);
  const [zoomMode, setZoomMode] = useState<ZoomMode>(getInitialZoom);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCanvasWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  function changeZoom(next: ZoomMode) {
    setZoomMode(next);
    localStorage.setItem('birt-studio-canvas-zoom', String(next));
  }

  useEffect(() => {
    const clearColDrop = () => setColumnDropTarget(null);
    window.addEventListener('dragend', clearColDrop);
    return () => window.removeEventListener('dragend', clearColDrop);
  }, []);

  const resourceCount =
    report.dataSources.length +
    report.dataSets.length +
    report.parameters.length +
    report.styles.length +
    report.masterPages.length;

  const selectedNode = selectedId != null ? findNodeInReport(report, selectedId) : null;
  const enclosingTable = selectedId != null ? findEnclosingTable(report.body, selectedId) : null;
  const previewDataSet =
    previewDataSetId != null ? report.dataSets.find((d) => d.id === previewDataSetId) || null : null;
  const workbenchTable =
    workbenchTableId != null ? findNodeInList(report.body, workbenchTableId) : null;

  async function handleDropColumn(tableId: number, col: DraggedColumnData, cellId?: number) {
    setColumnDropTarget(null);
    await onBindTableColumn(tableId, {
      columnName: col.columnName,
      displayName: col.displayName,
      dataType: col.dataType,
      ...(col.dataSetName ? { dataSetName: col.dataSetName } : {}),
      ...(cellId != null ? { targetCellId: cellId } : {}),
      createHeaderLabel: true,
    });
  }

  function startRename(node: ElementNode) {
    setEditingId(node.id);
    setEditDraft(node.displayLabel || node.name || node.comments || '');
  }

  async function commitRename(id: number) {
    setEditingId(null);
    try {
      await onRenameElement(id, editDraft.trim());
    } catch {
      // ignore
    }
  }

  function startInlineEdit(node: ElementNode) {
    if (node.type !== 'Label' && node.type !== 'Text') return;
    setInlineEditId(node.id);
    setInlineDraft(node.text || '');
  }

  async function commitInlineEdit(node: ElementNode) {
    const val = inlineDraft;
    setInlineEditId(null);
    if (val === (node.text || '')) return;
    const propName = node.type === 'Label' ? 'text' : 'content';
    await onSetProperty(node.id, propName, val, false);
  }

  function canDropOn(sourceId: number | null, targetId: number): boolean {
    if (sourceId == null || sourceId === targetId) return false;
    const srcNode = findNodeInReport(report, sourceId);
    if (!srcNode || !DRAGGABLE_TYPES.has(srcNode.type)) return false;
    if (isDescendant(srcNode, targetId)) return false;
    return true;
  }

  async function handleDropTarget(
    sourceId: number,
    targetParentId: number,
    targetSlotName: string | undefined,
    position?: number,
  ) {
    setDragId(null);
    setDropIndicator(null);
    if (!canDropOn(sourceId, targetParentId)) return;
    await onMoveElement(sourceId, { targetParentId, targetSlotName, position });
  }

  function openNodeContextMenu(e: React.MouseEvent, node: ElementNode) {
    e.preventDefault();
    e.stopPropagation();
    onSelect(node.id);
    setContextMenu({ x: e.clientX, y: e.clientY, node });
  }

  function buildContextMenuItems(node: ElementNode): ContextMenuItem[] {
    const items: ContextMenuItem[] = [];
    const parentCtx = findParentContext(report, node.id);
    const isContainer = node.type === 'Cell' || node.type === 'SimpleMasterPage';
    const isDraggable = DRAGGABLE_TYPES.has(node.type);

    items.push({
      label: t.rename,
      shortcut: 'F2',
      onClick: () => startRename(node),
    });
    items.push({ label: t.copyReference, onClick: () => onCopyReference(node.id) });
    items.push({ label: t.sendToAi, onClick: () => onSendReference(node.id) });

    if (isDraggable) {
      items.push({
        label: t.duplicate,
        shortcut: '⌘D',
        onClick: () => onDuplicateElement(node.id),
      });
      items.push({
        label: t.copy,
        shortcut: '⌘C',
        onClick: () => onCopyElement(node.id),
      });
    }

    if (clipboardId != null && (isContainer || isDraggable)) {
      items.push({
        label: `${t.paste} (#${clipboardId})`,
        shortcut: '⌘V',
        onClick: () => onPasteElement(node.id),
      });
    }

    if (parentCtx && isDraggable && parentCtx.siblingCount > 1) {
      items.push({
        label: t.moveUp,
        dividerBefore: true,
        disabled: parentCtx.index <= 0,
        onClick: () =>
          onMoveElement(node.id, {
            targetParentId: parentCtx.parentId,
            targetSlotName: parentCtx.slotName,
            position: parentCtx.index - 1,
          }),
      });
      items.push({
        label: t.moveDown,
        disabled: parentCtx.index >= parentCtx.siblingCount - 1,
        onClick: () =>
          onMoveElement(node.id, {
            targetParentId: parentCtx.parentId,
            targetSlotName: parentCtx.slotName,
            position: parentCtx.index + 2,
          }),
      });
    }

    if (node.type === 'Cell') {
      const canSplit = (node.colSpan || 1) > 1 || (node.rowSpan || 1) > 1;
      items.push(
        {
          label: t.mergeRight,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'mergeCells', cellId: node.id, direction: 'right' }),
        },
        {
          label: t.mergeDown,
          onClick: () => onTableOp(node.id, { op: 'mergeCells', cellId: node.id, direction: 'down' }),
        },
        {
          label: t.splitCell,
          disabled: !canSplit,
          onClick: () => onTableOp(node.id, { op: 'splitCell', cellId: node.id }),
        },
        {
          label: t.insertRowAbove,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'insertRow', direction: 'above' }),
        },
        {
          label: t.insertRowBelow,
          onClick: () => onTableOp(node.id, { op: 'insertRow', direction: 'below' }),
        },
        {
          label: t.insertColLeft,
          onClick: () => onTableOp(node.id, { op: 'insertColumn', direction: 'left' }),
        },
        {
          label: t.insertColRight,
          onClick: () => onTableOp(node.id, { op: 'insertColumn', direction: 'right' }),
        },
        {
          label: t.deleteRow,
          danger: true,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'deleteRow' }),
        },
        {
          label: t.deleteCol,
          danger: true,
          onClick: () => onTableOp(node.id, { op: 'deleteColumn' }),
        },
      );
    } else if (node.type === 'Row') {
      items.push(
        {
          label: t.insertRowAbove,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'insertRow', direction: 'above' }),
        },
        {
          label: t.insertRowBelow,
          onClick: () => onTableOp(node.id, { op: 'insertRow', direction: 'below' }),
        },
        {
          label: t.deleteRow,
          danger: true,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'deleteRow' }),
        },
      );
    } else if (node.type === 'Table') {
      items.push(
        {
          label: t.addHeaderRow,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'insertRow', slotName: 'header' }),
        },
        {
          label: t.addDetailRow,
          onClick: () => onTableOp(node.id, { op: 'insertRow', slotName: 'detail' }),
        },
        {
          label: t.addFooterRow,
          onClick: () => onTableOp(node.id, { op: 'insertRow', slotName: 'footer' }),
        },
        {
          label: t.insertColRight,
          onClick: () => onTableOp(node.id, { op: 'insertColumn', direction: 'right' }),
        },
      );
    } else if (node.type === 'Grid') {
      items.push(
        {
          label: t.insertRowBelow,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'insertRow', direction: 'below' }),
        },
        {
          label: t.insertColRight,
          onClick: () => onTableOp(node.id, { op: 'insertColumn', direction: 'right' }),
        },
      );
    } else if (node.type === 'Column') {
      items.push(
        {
          label: t.insertColLeft,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'insertColumn', direction: 'left' }),
        },
        {
          label: t.insertColRight,
          onClick: () => onTableOp(node.id, { op: 'insertColumn', direction: 'right' }),
        },
        {
          label: t.deleteCol,
          danger: true,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'deleteColumn' }),
        },
      );
    }

    const nodeEnclosingTable = findEnclosingTable(report.body, node.id);
    if (nodeEnclosingTable) {
      items.push({
        label: t.dataAndGroups,
        dividerBefore: true,
        onClick: () => setWorkbenchTableId(nodeEnclosingTable.id),
      });
    }

    if (node.id !== report.id && node.type !== 'Cell' && node.type !== 'Row' && node.type !== 'Column') {
      items.push({
        label: `${t.deleteSelected} #${node.id}`,
        shortcut: '⌫',
        danger: true,
        dividerBefore: true,
        onClick: () => onDeleteElement(node.id),
      });
    }

    return items;
  }

  // F2 keyboard shortcut to rename currently selected element
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F2' || selectedId == null || editingId != null || inlineEditId != null) return;
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      const found = findNodeInReport(report, selectedId);
      if (found) {
        e.preventDefault();
        startRename(found);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId, editingId, inlineEditId, report]);

  const filterLower = outlineFilter.trim().toLowerCase();
  const masterPage = report.masterPages[0];
  const masterHeaderSlot = masterPage?.slots?.find((s) => s.name === 'pageHeader');
  const masterFooterSlot = masterPage?.slots?.find((s) => s.name === 'pageFooter');

  const page = pageSizePx(
    masterPage?.pageType,
    masterPage?.orientation,
    masterPage?.style?.width,
    masterPage?.style?.height,
  );
  const zoom =
    zoomMode === 'fit'
      ? canvasWidth > 0
        ? Math.min(1, Math.max(0.4, (canvasWidth - CANVAS_GUTTER) / page.width))
        : 1
      : zoomMode;
  const pageMargin = (value?: string | null) => Math.max(16, lengthToPx(value) ?? 24);

  const isCellSelected = inspector?.type === 'Cell';
  const isTableSelected = inspector?.type === 'Table';
  const isGridOrRowSelected = inspector?.type === 'Grid' || inspector?.type === 'Row';
  const canSplitSelected =
    isCellSelected && ((selectedNode?.colSpan || 1) > 1 || (selectedNode?.rowSpan || 1) > 1);

  return (
    <div ref={rootRef} className="flex flex-col h-full bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 min-w-0">
      {/* Palette & Contextual Layout Toolbar */}
      <div className="flex items-center justify-between px-2.5 h-9 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 shrink-0 gap-2 overflow-x-auto">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowOutline((v) => !v)}
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded shrink-0 ${
              showOutline
                ? 'bg-blue-600/15 dark:bg-slate-800 text-blue-700 dark:text-slate-100 font-medium'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {t.outline}
          </button>
          <div className="h-4 w-px bg-slate-300 dark:bg-slate-800 mx-0.5 shrink-0" />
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
              className="flex items-center gap-1 px-1.5 py-1 text-[11px] rounded text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
            >
              <Icon className="w-3 h-3 text-blue-600 dark:text-blue-400" />+{type}
            </button>
          ))}
          <button
            onClick={() => onAddElement('AutoText', { text: 'page-number' })}
            className="flex items-center gap-1 px-1.5 py-1 text-[11px] rounded text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
            title="AutoText (page-number)"
          >
            <Hash className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
            {t.addPageNum}
          </button>

          {/* Contextual Table / Grid / Cell Operations */}
          {(enclosingTable || isTableSelected || isGridOrRowSelected || isCellSelected) && (
            <>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-800 mx-0.5 shrink-0" />
              {enclosingTable && (
                <button
                  onClick={() => setWorkbenchTableId(enclosingTable.id)}
                  className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded bg-teal-50 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/70 shrink-0"
                  title={t.workbenchTitle}
                >
                  <FolderTree className="w-3 h-3" />
                  {t.dataAndGroups}
                </button>
              )}
              {(isTableSelected || isGridOrRowSelected || isCellSelected) && (
                <>
              {isTableSelected ? (
                <>
                  <button
                    onClick={() => onTableOp(inspector!.id, { op: 'insertRow', slotName: 'header' })}
                    className="flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 shrink-0"
                  >
                    <Rows3 className="w-3 h-3" />
                    {t.addHeaderRow}
                  </button>
                  <button
                    onClick={() => onTableOp(inspector!.id, { op: 'insertRow', slotName: 'detail' })}
                    className="flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 shrink-0"
                  >
                    {t.addDetailRow}
                  </button>
                  <button
                    onClick={() => onTableOp(inspector!.id, { op: 'insertRow', slotName: 'footer' })}
                    className="flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 shrink-0"
                  >
                    {t.addFooterRow}
                  </button>
                </>
              ) : (
                <button
                  onClick={() => onTableOp(inspector!.id, { op: 'insertRow', direction: 'below' })}
                  className="flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 shrink-0"
                >
                  <Rows3 className="w-3 h-3" />
                  +Row
                </button>
              )}

              <button
                onClick={() => onTableOp(inspector!.id, { op: 'insertColumn', direction: 'right' })}
                className="flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 shrink-0"
              >
                <Columns3 className="w-3 h-3" />
                {t.addColumn}
              </button>

              {isCellSelected && (
                <>
                  <button
                    onClick={() =>
                      onTableOp(inspector!.id, { op: 'mergeCells', cellId: inspector!.id, direction: 'right' })
                    }
                    className="flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] rounded bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/70 shrink-0"
                    title={t.mergeRight}
                  >
                    <Merge className="w-3 h-3" />→
                  </button>
                  <button
                    onClick={() =>
                      onTableOp(inspector!.id, { op: 'mergeCells', cellId: inspector!.id, direction: 'down' })
                    }
                    className="flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] rounded bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/70 shrink-0"
                    title={t.mergeDown}
                  >
                    <Merge className="w-3 h-3" />↓
                  </button>
                  {canSplitSelected && (
                    <button
                      onClick={() => onTableOp(inspector!.id, { op: 'splitCell', cellId: inspector!.id })}
                      className="flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] rounded bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/70 shrink-0"
                      title={t.splitCell}
                    >
                      <Split className="w-3 h-3" />
                    </button>
                  )}
                </>
              )}
                </>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {selectedId && selectedNode && DRAGGABLE_TYPES.has(selectedNode.type) && (
            <button
              onClick={() => onDuplicateElement(selectedId)}
              className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
              title={`${t.duplicate} (Cmd+D)`}
            >
              <Copy className="w-3 h-3" />
            </button>
          )}
          {selectedId && selectedId !== report.id && (
            <button
              onClick={() => onDeleteElement(selectedId)}
              className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 shrink-0"
              title={`${t.deleteSelected} #${selectedId}`}
            >
              <Trash2 className="w-3 h-3" />
              #{selectedId}
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Prominent Body Outline + Interactive Visual Canvas */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showOutline && (
          <>
            <div
              style={{ width: outlineWidth }}
              className="shrink-0 flex flex-col bg-slate-50/70 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 min-h-0"
            >
              {/* Segmented Sidebar Tab: Outline | Data */}
              <div className="px-2 pt-2 pb-1.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shrink-0">
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    onClick={() => setSidebarTab('outline')}
                    className={`flex items-center justify-center gap-1.5 py-1 text-[11px] rounded-md transition ${
                      sidebarTab === 'outline'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Layers className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                    <span>{t.sidebarOutline}</span>
                  </button>
                  <button
                    onClick={() => setSidebarTab('data')}
                    className={`flex items-center justify-center gap-1.5 py-1 text-[11px] rounded-md transition ${
                      sidebarTab === 'data'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Database className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                    <span>{t.sidebarData}</span>
                    {report.dataSets.length > 0 && (
                      <span className="text-[9px] px-1 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300">
                        {report.dataSets.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {sidebarTab === 'data' ? (
                <DataExplorer
                  report={report}
                  selectedId={selectedId}
                  t={t}
                  onSelect={onSelect}
                  onPreviewDataSet={(ds) => setPreviewDataSetId(ds.id)}
                  onCreateDataSource={onCreateDataSource}
                  onCreateDataSet={onCreateDataSet}
                />
              ) : (
                <>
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
              <div
                className="flex-1 overflow-y-auto p-1.5 space-y-0.5 min-h-0"
                onDragOver={(e) => {
                  if (dragId != null && canDropOn(dragId, report.id)) {
                    e.preventDefault();
                  }
                }}
                onDrop={(e) => {
                  if (e.defaultPrevented || dragId == null) return;
                  e.preventDefault();
                  handleDropTarget(dragId, report.id, 'body');
                }}
              >
                {report.body
                  .filter((n) => nodeMatchesFilter(n, filterLower))
                  .map((n, idx) => (
                    <BodyTreeNode
                      key={n.id}
                      node={n}
                      parentId={report.id}
                      parentSlotName="body"
                      indexInParent={idx}
                      selectedId={selectedId}
                      editingId={editingId}
                      editDraft={editDraft}
                      filter={filterLower}
                      expandSignal={expandSignal}
                      dragId={dragId}
                      dropIndicator={dropIndicator}
                      depth={0}
                      t={t}
                      onSelect={onSelect}
                      onStartRename={startRename}
                      onEditChange={setEditDraft}
                      onCommitRename={commitRename}
                      onCancelRename={() => setEditingId(null)}
                      onDragStartNode={setDragId}
                      onDragEndNode={() => {
                        setDragId(null);
                        setDropIndicator(null);
                      }}
                      onSetDropIndicator={setDropIndicator}
                      canDropOn={canDropOn}
                      onDropMove={handleDropTarget}
                      onContextMenuNode={openNodeContextMenu}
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
                      onContextMenuNode={openNodeContextMenu}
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
                      onContextMenuNode={openNodeContextMenu}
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
                      onContextMenuNode={openNodeContextMenu}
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
                      onContextMenuNode={openNodeContextMenu}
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
                      onContextMenuNode={openNodeContextMenu}
                    />
                  </div>
                )}
              </div>
                </>
              )}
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
        <div className="relative flex-1 min-w-0">
          <div className="absolute bottom-3 right-4 z-20 flex rounded-md border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow text-[10px] overflow-hidden">
            {ZOOM_MODES.map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => changeZoom(z)}
                aria-pressed={zoomMode === z}
                title={t.canvasZoom}
                className={`px-1.5 py-1 ${
                  zoomMode === z
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {z === 'fit' ? `${t.canvasZoomFit}${zoomMode === 'fit' ? ` ${Math.round(zoom * 100)}%` : ''}` : `${z * 100}%`}
              </button>
            ))}
          </div>
        <div
          ref={canvasRef}
          data-testid="visual-canvas"
          className="absolute inset-0 overflow-auto [scrollbar-gutter:stable] bg-slate-200/70 dark:bg-slate-900/70 p-4"
          onClick={() => onSelect(report.id)}
        >
          <div
            style={{
              zoom,
              width: page.width,
              minHeight: page.height,
              paddingLeft: pageMargin(masterPage?.leftMargin),
              paddingRight: pageMargin(masterPage?.rightMargin),
            }}
            className="mx-auto bg-white text-slate-900 shadow-lg rounded border border-slate-300 py-6 flex flex-col"
          >
            {/* Master Page Header Region */}
            {masterPage && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(masterPage.id);
                }}
                onDragOver={(e) => {
                  if (dragId != null && canDropOn(dragId, masterPage.id)) {
                    e.preventDefault();
                    e.stopPropagation();
                    setDropIndicator({ targetId: masterPage.id, mode: 'inside', slotName: 'pageHeader' });
                  }
                }}
                onDrop={(e) => {
                  if (dragId == null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  handleDropTarget(dragId, masterPage.id, 'pageHeader');
                }}
                className={`mb-4 p-2 rounded border border-dashed transition ${
                  dropIndicator?.targetId === masterPage.id && dropIndicator.slotName === 'pageHeader'
                    ? 'border-blue-500 bg-blue-50/70'
                    : selectedId === masterPage.id
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1 select-none">
                  <span>
                    {t.masterPage} · <strong>{t.pageHeader}</strong> (
                    {masterPage.pageType || 'us-letter'} · {masterPage.orientation || 'auto'})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddElement('Label', { parentId: masterPage.id, slotName: 'pageHeader', text: 'Header' });
                      }}
                      className="px-1 py-0.2 rounded bg-white border border-slate-300 hover:border-blue-500 text-slate-600 hover:text-blue-700"
                    >
                      +Label
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddElement('AutoText', {
                          parentId: masterPage.id,
                          slotName: 'pageHeader',
                          text: 'page-number',
                        });
                      }}
                      className="px-1 py-0.2 rounded bg-white border border-slate-300 hover:border-cyan-500 text-slate-600 hover:text-cyan-700"
                    >
                      {t.addPageNum}
                    </button>
                    <span className="font-mono">#{masterPage.id}</span>
                  </div>
                </div>
                {(masterHeaderSlot?.children || []).length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {masterHeaderSlot!.children.map((child, idx) => (
                      <CanvasNode
                        key={child.id}
                        node={child}
                        parentId={masterPage.id}
                        parentSlotName="pageHeader"
                        indexInParent={idx}
                        enclosingTableId={null}
                        selectedId={selectedId}
                        inlineEditId={inlineEditId}
                        inlineDraft={inlineDraft}
                        dragId={dragId}
                        dropIndicator={dropIndicator}
                        columnDropTarget={columnDropTarget}
                        renderVersion={renderVersion}
                        zoom={zoom}
                        t={t}
                        onSelect={onSelect}
                        onStartInlineEdit={startInlineEdit}
                        onInlineChange={setInlineDraft}
                        onCommitInlineEdit={commitInlineEdit}
                        onCancelInlineEdit={() => setInlineEditId(null)}
                        onSetProperty={onSetProperty}
                        onDragStartNode={setDragId}
                        onDragEndNode={() => {
                          setDragId(null);
                          setDropIndicator(null);
                        }}
                        onSetDropIndicator={setDropIndicator}
                        onSetColumnDropTarget={setColumnDropTarget}
                        onDropColumn={handleDropColumn}
                        onOpenTableWorkbench={setWorkbenchTableId}
                        canDropOn={canDropOn}
                        onDropMove={handleDropTarget}
                        onContextMenuNode={openNodeContextMenu}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Report Body Canvas */}
            <div
              className="flex-1 space-y-3"
              onDragOver={(e) => {
                if (dragId != null && canDropOn(dragId, report.id)) {
                  e.preventDefault();
                }
              }}
              onDrop={(e) => {
                if (e.defaultPrevented || dragId == null) return;
                e.preventDefault();
                handleDropTarget(dragId, report.id, 'body');
              }}
            >
              {report.body.map((node, idx) => (
                <CanvasNode
                  key={node.id}
                  node={node}
                  parentId={report.id}
                  parentSlotName="body"
                  indexInParent={idx}
                  enclosingTableId={null}
                  selectedId={selectedId}
                  inlineEditId={inlineEditId}
                  inlineDraft={inlineDraft}
                  dragId={dragId}
                  dropIndicator={dropIndicator}
                  columnDropTarget={columnDropTarget}
                  renderVersion={renderVersion}
                  zoom={zoom}
                  t={t}
                  onSelect={onSelect}
                  onStartInlineEdit={startInlineEdit}
                  onInlineChange={setInlineDraft}
                  onCommitInlineEdit={commitInlineEdit}
                  onCancelInlineEdit={() => setInlineEditId(null)}
                  onSetProperty={onSetProperty}
                  onDragStartNode={setDragId}
                  onDragEndNode={() => {
                    setDragId(null);
                    setDropIndicator(null);
                  }}
                  onSetDropIndicator={setDropIndicator}
                  onSetColumnDropTarget={setColumnDropTarget}
                  onDropColumn={handleDropColumn}
                  onOpenTableWorkbench={setWorkbenchTableId}
                  canDropOn={canDropOn}
                  onDropMove={handleDropTarget}
                  onContextMenuNode={openNodeContextMenu}
                />
              ))}
              {report.body.length === 0 && (
                <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-300 rounded">
                  {t.emptyBody}
                </div>
              )}
            </div>

            {/* Master Page Footer Region */}
            {masterPage && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(masterPage.id);
                }}
                onDragOver={(e) => {
                  if (dragId != null && canDropOn(dragId, masterPage.id)) {
                    e.preventDefault();
                    e.stopPropagation();
                    setDropIndicator({ targetId: masterPage.id, mode: 'inside', slotName: 'pageFooter' });
                  }
                }}
                onDrop={(e) => {
                  if (dragId == null) return;
                  e.preventDefault();
                  e.stopPropagation();
                  handleDropTarget(dragId, masterPage.id, 'pageFooter');
                }}
                className={`mt-6 p-2 rounded border border-dashed transition ${
                  dropIndicator?.targetId === masterPage.id && dropIndicator.slotName === 'pageFooter'
                    ? 'border-blue-500 bg-blue-50/70'
                    : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1 select-none">
                  <span>
                    {t.masterPage} · <strong>{t.pageFooter}</strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddElement('Label', { parentId: masterPage.id, slotName: 'pageFooter', text: 'Footer' });
                      }}
                      className="px-1 py-0.2 rounded bg-white border border-slate-300 hover:border-blue-500 text-slate-600 hover:text-blue-700"
                    >
                      +Label
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddElement('AutoText', {
                          parentId: masterPage.id,
                          slotName: 'pageFooter',
                          text: 'page-number',
                        });
                      }}
                      className="px-1 py-0.2 rounded bg-white border border-slate-300 hover:border-cyan-500 text-slate-600 hover:text-cyan-700"
                    >
                      {t.addPageNum}
                    </button>
                  </div>
                </div>
                {(masterFooterSlot?.children || []).length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {masterFooterSlot!.children.map((child, idx) => (
                      <CanvasNode
                        key={child.id}
                        node={child}
                        parentId={masterPage.id}
                        parentSlotName="pageFooter"
                        indexInParent={idx}
                        enclosingTableId={null}
                        selectedId={selectedId}
                        inlineEditId={inlineEditId}
                        inlineDraft={inlineDraft}
                        dragId={dragId}
                        dropIndicator={dropIndicator}
                        columnDropTarget={columnDropTarget}
                        renderVersion={renderVersion}
                        zoom={zoom}
                        t={t}
                        onSelect={onSelect}
                        onStartInlineEdit={startInlineEdit}
                        onInlineChange={setInlineDraft}
                        onCommitInlineEdit={commitInlineEdit}
                        onCancelInlineEdit={() => setInlineEditId(null)}
                        onSetProperty={onSetProperty}
                        onDragStartNode={setDragId}
                        onDragEndNode={() => {
                          setDragId(null);
                          setDropIndicator(null);
                        }}
                        onSetDropIndicator={setDropIndicator}
                        onSetColumnDropTarget={setColumnDropTarget}
                        onDropColumn={handleDropColumn}
                        onOpenTableWorkbench={setWorkbenchTableId}
                        canDropOn={canDropOn}
                        onDropMove={handleDropTarget}
                        onContextMenuNode={openNodeContextMenu}
                      />
                    ))}
                  </div>
                )}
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
          onCopyReference={onCopyReference}
          onSendReference={onSendReference}
        />
      </div>

      {/* Right-click Context Menu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title={`${contextMenu.node.type} #${contextMenu.node.id}${contextMenu.node.displayLabel ? ` · ${contextMenu.node.displayLabel}` : ''}`}
          items={buildContextMenuItems(contextMenu.node)}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* Live & Offline Mock Data Preview Modal */}
      {previewDataSet && (
        <DataPreviewModal
          dataSet={previewDataSet}
          t={t}
          onClose={() => setPreviewDataSetId(null)}
        />
      )}

      {/* Table Data Workbench Modal */}
      {workbenchTable && (
        <TableDataWorkbench
          table={workbenchTable}
          report={report}
          t={t}
          onClose={() => setWorkbenchTableId(null)}
          onBindTableColumn={onBindTableColumn}
          onManageTableGroup={onManageTableGroup}
          onMutateStructure={onMutateStructure}
        />
      )}
    </div>
  );
}

function BodyTreeNode({
  node,
  parentId,
  parentSlotName,
  indexInParent,
  slotLabel,
  selectedId,
  editingId,
  editDraft,
  filter,
  expandSignal,
  dragId,
  dropIndicator,
  depth,
  t,
  onSelect,
  onStartRename,
  onEditChange,
  onCommitRename,
  onCancelRename,
  onDragStartNode,
  onDragEndNode,
  onSetDropIndicator,
  canDropOn,
  onDropMove,
  onContextMenuNode,
}: {
  node: ElementNode;
  parentId?: number;
  parentSlotName?: string;
  indexInParent?: number;
  slotLabel?: string;
  selectedId: number | null;
  editingId: number | null;
  editDraft: string;
  filter: string;
  expandSignal: { mode: 'expand' | 'collapse'; seq: number } | null;
  dragId: number | null;
  dropIndicator: DropIndicator | null;
  depth: number;
  t: Messages;
  onSelect: (id: number) => void;
  onStartRename: (node: ElementNode) => void;
  onEditChange: (val: string) => void;
  onCommitRename: (id: number) => void;
  onCancelRename: () => void;
  onDragStartNode?: (id: number) => void;
  onDragEndNode?: () => void;
  onSetDropIndicator?: (ind: DropIndicator | null) => void;
  canDropOn?: (srcId: number | null, tgtId: number) => boolean;
  onDropMove?: (srcId: number, parentId: number, slotName: string | undefined, pos?: number) => void;
  onContextMenuNode: (e: React.MouseEvent, node: ElementNode) => void;
}) {
  const childEntries = (node.slots || []).flatMap((s) =>
    s.children
      .filter((c) => nodeMatchesFilter(c, filter))
      .map((child, cIdx) => ({
        child,
        rawSlotName: s.name,
        indexInSlot: cIdx,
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

  useEffect(() => {
    if (selectedId != null && selectedId !== node.id && findNodeInList([node], selectedId)) setOpen(true);
  }, [selectedId]);

  const isSelected = selectedId === node.id;
  const isEditing = editingId === node.id;
  const isDraggable = DRAGGABLE_TYPES.has(node.type) && Boolean(onDragStartNode);
  const { custom, fallback } = getNodeLabel(node);
  const badgeClass =
    TYPE_BADGE[node.type] || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';

  const isDropBefore = dropIndicator?.targetId === node.id && dropIndicator.mode === 'before';
  const isDropAfter = dropIndicator?.targetId === node.id && dropIndicator.mode === 'after';
  const isDropInside = dropIndicator?.targetId === node.id && dropIndicator.mode === 'inside';

  return (
    <div>
      <div
        data-element-id={node.id}
        draggable={isDraggable && !isEditing}
        onDragStart={(e) => {
          if (!isDraggable) return;
          e.stopPropagation();
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(node.id));
          onDragStartNode?.(node.id);
        }}
        onDragEnd={() => onDragEndNode?.()}
        onDragOver={(e) => {
          if (dragId == null || !canDropOn || !onSetDropIndicator) return;
          if (node.type === 'Cell' && canDropOn(dragId, node.id)) {
            e.preventDefault();
            e.stopPropagation();
            onSetDropIndicator({ targetId: node.id, mode: 'inside', slotName: 'content' });
          } else if (
            DRAGGABLE_TYPES.has(node.type) &&
            parentId != null &&
            canDropOn(dragId, parentId) &&
            dragId !== node.id
          ) {
            e.preventDefault();
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const mode = e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
            onSetDropIndicator({ targetId: node.id, mode });
          }
        }}
        onDrop={(e) => {
          if (dragId == null || !onDropMove) return;
          if (node.type === 'Cell' && canDropOn?.(dragId, node.id)) {
            e.preventDefault();
            e.stopPropagation();
            onDropMove(dragId, node.id, 'content');
          } else if (
            DRAGGABLE_TYPES.has(node.type) &&
            parentId != null &&
            indexInParent != null &&
            canDropOn?.(dragId, parentId) &&
            dragId !== node.id
          ) {
            e.preventDefault();
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const pos = e.clientY - rect.top < rect.height / 2 ? indexInParent : indexInParent + 1;
            onDropMove(dragId, parentId, parentSlotName, pos);
          }
        }}
        onClick={() => onSelect(node.id)}
        onContextMenu={(e) => onContextMenuNode(e, node)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onStartRename(node);
        }}
        className={`group flex items-center gap-1 px-1.5 py-1 rounded cursor-pointer text-[11px] transition ${
          isDropBefore ? 'border-t-2 border-blue-500' : ''
        } ${isDropAfter ? 'border-b-2 border-blue-500' : ''} ${
          isDropInside
            ? 'bg-blue-500/20 ring-1 ring-blue-500'
            : isSelected
              ? 'bg-blue-600/15 dark:bg-blue-600/30 text-blue-900 dark:text-blue-100 ring-1 ring-blue-500/40'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
        } ${dragId === node.id ? 'opacity-40' : ''}`}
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
          <div className="flex items-center gap-1 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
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
          {childEntries.map(({ child, slotName, rawSlotName, indexInSlot }) => (
            <BodyTreeNode
              key={child.id}
              node={child}
              parentId={node.id}
              parentSlotName={rawSlotName}
              indexInParent={indexInSlot}
              slotLabel={slotName}
              selectedId={selectedId}
              editingId={editingId}
              editDraft={editDraft}
              filter={filter}
              expandSignal={expandSignal}
              dragId={dragId}
              dropIndicator={dropIndicator}
              depth={depth + 1}
              t={t}
              onSelect={onSelect}
              onStartRename={onStartRename}
              onEditChange={onEditChange}
              onCommitRename={onCommitRename}
              onCancelRename={onCancelRename}
              onDragStartNode={onDragStartNode}
              onDragEndNode={onDragEndNode}
              onSetDropIndicator={onSetDropIndicator}
              canDropOn={canDropOn}
              onDropMove={onDropMove}
              onContextMenuNode={onContextMenuNode}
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
  onContextMenuNode,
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
  onContextMenuNode: (e: React.MouseEvent, node: ElementNode) => void;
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
              dragId={null}
              dropIndicator={null}
              depth={1}
              t={t}
              onSelect={onSelect}
              onStartRename={onStartRename}
              onEditChange={onEditChange}
              onCommitRename={onCommitRename}
              onCancelRename={onCancelRename}
              onContextMenuNode={onContextMenuNode}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ImageCanvasBox({
  node,
  renderVersion,
  ring,
  onClick,
  onContextMenu,
}: {
  node: ElementNode;
  renderVersion: number;
  ring: string;
  onClick: (e: React.MouseEvent) => void;
  onContextMenu: (e: React.MouseEvent) => void;
}) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [node.id, node.imageName, node.uri, node.source, renderVersion]);

  const imgSrc =
    node.source === 'url' && node.uri?.startsWith('http')
      ? node.uri
      : node.hasPreviewImage
        ? `/api/image/${node.id}?v=${renderVersion}`
        : null;

  return (
    <div
      onClick={onClick}
      onContextMenu={onContextMenu}
      style={birtToCss(node.style)}
      className={`inline-flex items-center gap-1.5 rounded cursor-pointer text-xs ${
        imgSrc && !broken
          ? 'p-0.5 bg-transparent'
          : 'px-2.5 py-2 bg-slate-100 border border-slate-300 text-slate-600'
      } ${ring}`}
    >
      {imgSrc && !broken ? (
        <img
          src={imgSrc}
          alt={node.displayLabel || node.imageName || 'BIRT Image'}
          onError={() => setBroken(true)}
          className="max-w-full max-h-[260px] object-contain rounded"
        />
      ) : (
        <>
          <ImageIcon className="w-4 h-4 text-slate-500" />
          <span className="truncate max-w-[200px]">{node.displayLabel || node.imageName || node.uri || 'Image'}</span>
        </>
      )}
    </div>
  );
}

function CanvasNode({
  node,
  parentId,
  parentSlotName,
  indexInParent,
  enclosingTableId,
  selectedId,
  inlineEditId,
  inlineDraft,
  dragId,
  dropIndicator,
  columnDropTarget,
  renderVersion,
  zoom,
  t,
  onSelect,
  onStartInlineEdit,
  onInlineChange,
  onCommitInlineEdit,
  onCancelInlineEdit,
  onSetProperty,
  onDragStartNode,
  onDragEndNode,
  onSetDropIndicator,
  onSetColumnDropTarget,
  onDropColumn,
  onOpenTableWorkbench,
  canDropOn,
  onDropMove,
  onContextMenuNode,
}: {
  node: ElementNode;
  parentId: number;
  parentSlotName: string;
  indexInParent: number;
  enclosingTableId: number | null;
  selectedId: number | null;
  inlineEditId: number | null;
  inlineDraft: string;
  dragId: number | null;
  dropIndicator: DropIndicator | null;
  columnDropTarget: ColumnDropTarget | null;
  renderVersion: number;
  zoom: number;
  t: Messages;
  onSelect: (id: number) => void;
  onStartInlineEdit: (node: ElementNode) => void;
  onInlineChange: (val: string) => void;
  onCommitInlineEdit: (node: ElementNode) => void;
  onCancelInlineEdit: () => void;
  onSetProperty: (id: number, name: string, value: unknown, clear?: boolean) => Promise<void>;
  onDragStartNode: (id: number) => void;
  onDragEndNode: () => void;
  onSetDropIndicator: (ind: DropIndicator | null) => void;
  onSetColumnDropTarget: (target: ColumnDropTarget | null) => void;
  onDropColumn: (tableId: number, col: DraggedColumnData, cellId?: number) => Promise<void>;
  onOpenTableWorkbench: (tableId: number) => void;
  canDropOn: (srcId: number | null, tgtId: number) => boolean;
  onDropMove: (srcId: number, parentId: number, slotName: string | undefined, pos?: number) => void;
  onContextMenuNode: (e: React.MouseEvent, node: ElementNode) => void;
}) {
  const isSelected = selectedId === node.id;
  const isInlineEditing = inlineEditId === node.id;
  const isDraggable = DRAGGABLE_TYPES.has(node.type) && !isInlineEditing;
  const isDropBefore = dropIndicator?.targetId === node.id && dropIndicator.mode === 'before';
  const isDropAfter = dropIndicator?.targetId === node.id && dropIndicator.mode === 'after';

  const ring = `${
    isSelected ? 'ring-2 ring-inset ring-blue-600 relative' : 'hover:ring-1 hover:ring-inset hover:ring-blue-400/70 relative'
  } ${isDropBefore ? 'border-t-2 border-t-blue-600' : ''} ${isDropAfter ? 'border-b-2 border-b-blue-600' : ''} ${
    dragId === node.id || node.hidden ? 'opacity-40' : ''
  }`;

  // Conditionally hidden items (visibility rules) carry an amber marker, rule on hover
  const visibilityNote = node.hidden
    ? t.canvasAlwaysHidden
    : node.visibilitySummary
      ? `${t.canvasHiddenWhen}\n${node.visibilitySummary}`
      : '';
  const visibilityMark = visibilityNote ? (
    <EyeOff
      aria-label={visibilityNote}
      className="absolute top-0 right-0 w-2.5 h-2.5 p-px rounded-bl bg-amber-100 text-amber-700 pointer-events-none"
    />
  ) : null;
  const tip = (...lines: (string | null | undefined)[]) => [...lines, visibilityNote].filter(Boolean).join('\n\n');
  const boxStyle: React.CSSProperties = {
    ...birtToCss(node.style),
    maxWidth: '100%',
    ...(node.style?.display === 'inline' && node.type !== 'Grid' && node.type !== 'Table'
      ? { display: 'inline-block', verticalAlign: 'top', marginRight: 4 }
      : {}),
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect(node.id);
  };

  const handleContext = (e: React.MouseEvent) => {
    onContextMenuNode(e, node);
  };

  const dragProps = {
    'data-element-id': node.id,
    draggable: isDraggable,
    onDragStart: (e: React.DragEvent) => {
      if (!isDraggable) return;
      e.stopPropagation();
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(node.id));
      onDragStartNode(node.id);
    },
    onDragEnd: () => onDragEndNode(),
    onDragOver: (e: React.DragEvent) => {
      if (dragId == null || dragId === node.id || !canDropOn(dragId, parentId)) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      const mode = e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
      onSetDropIndicator({ targetId: node.id, mode });
    },
    onDrop: (e: React.DragEvent) => {
      if (dragId == null || dragId === node.id || !canDropOn(dragId, parentId)) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      const pos = e.clientY - rect.top < rect.height / 2 ? indexInParent : indexInParent + 1;
      onDropMove(dragId, parentId, parentSlotName, pos);
    },
  };

  if (node.type === 'Grid' || node.type === 'Table') {
    const slots = node.slots || [];
    const bands = orderTableBands(slots);
    // The slot is named `columns` in rom.def
    const columns = expandColumns(slots.find((s) => s.name === 'columns')?.children || []);
    const percents = columnPercents(columns.map((col) => col.width));
    const isNested = parentSlotName === 'content';
    const titleLabel = node.displayLabel || node.name;
    const activeTableId = node.type === 'Table' ? node.id : enclosingTableId;
    const isTableDirectColumnDrop =
      node.type === 'Table' &&
      columnDropTarget?.tableId === node.id &&
      columnDropTarget.cellId == null;

    function startColumnResize(col: ElementNode, e: React.MouseEvent) {
      e.preventDefault();
      e.stopPropagation();
      const td = (e.currentTarget as HTMLElement).closest('td');
      if (!td) return;
      const startX = e.clientX;
      const startW = td.getBoundingClientRect().width;
      const onUp = (ev: MouseEvent) => {
        window.removeEventListener('mouseup', onUp);
        const endW = Math.max(12, startW + (ev.clientX - startX));
        if (Math.abs(endW - startW) >= 3) {
          onSetProperty(col.id, 'width', resizeWidth(col.width, startW, endW, zoom), false);
        }
      };
      window.addEventListener('mouseup', onUp);
    }

    function startRowResize(row: ElementNode, e: React.MouseEvent) {
      e.preventDefault();
      e.stopPropagation();
      const tr = (e.currentTarget as HTMLElement).closest('tr');
      if (!tr) return;
      const startY = e.clientY;
      const startH = tr.getBoundingClientRect().height;
      const onUp = (ev: MouseEvent) => {
        window.removeEventListener('mouseup', onUp);
        const endH = Math.max(10, startH + (ev.clientY - startY));
        if (Math.abs(endH - startH) >= 3) {
          onSetProperty(row.id, 'height', `${Math.round(endH / zoom)}px`, false);
        }
      };
      window.addEventListener('mouseup', onUp);
    }

    const renderRow = (row: ElementNode, bandLabel: string | null, starts: number[]) => {
      const cells = row.slots?.[0]?.children || [];
      const isEmptyRow = cells.every((cell) => !cell.slots?.[0]?.children.length);
      return (
        <tr
          key={row.id}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(row.id);
          }}
          onContextMenu={(e) => onContextMenuNode(e, row)}
          style={birtToCss(row.style)}
          title={row.hidden ? t.canvasAlwaysHidden : undefined}
          className={`${selectedId === row.id ? 'outline outline-2 outline-blue-500' : ''} ${row.hidden ? 'opacity-40' : ''}`}
        >
          {cells.map((cell, cellIdx) => {
            const cellStartCol = starts[cellIdx];
            const span = Math.max(1, cell.colSpan || 1);
            // A column has no box of its own on the page: its cells show the selection
            const inSelectedColumn = columns.slice(cellStartCol, cellStartCol + span).some((c) => c.id === selectedId);
            // Only a border that follows the pointer gets a handle: the table's outer edge stays put,
            // and a merged cell's width is not the width of one column
            const colHandle = span === 1 && cellStartCol < columns.length - 1 ? columns[cellStartCol] : undefined;
            const conditionalCol = columns[cellStartCol]?.visibilitySummary;
            const cellTag = `${bandLabel ? `${bandLabel} · ` : ''}${cell.displayLabel || `cell #${cell.id}`}${
              span > 1 || (cell.rowSpan || 1) > 1 ? ` (${span}×${cell.rowSpan || 1})` : ''
            }`;
            const cellDropInside = dropIndicator?.targetId === cell.id && dropIndicator.mode === 'inside';
            const cellColumnDrop =
              activeTableId != null &&
              columnDropTarget?.tableId === activeTableId &&
              columnDropTarget.cellId === cell.id;

            return (
              <td
                key={cell.id}
                data-element-id={cell.id}
                colSpan={cell.colSpan || 1}
                rowSpan={cell.rowSpan || 1}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(cell.id);
                }}
                onContextMenu={(e) => onContextMenuNode(e, cell)}
                title={[
                  cellTag,
                  cell.hidden && t.canvasCellHidden,
                  cell.visibilitySummary && `${t.canvasHiddenWhen}\n${cell.visibilitySummary}`,
                  conditionalCol && `${t.canvasColumnHiddenWhen}\n${conditionalCol}`,
                ]
                  .filter(Boolean)
                  .join('\n\n')}
                onDragOver={(e) => {
                  if (activeTableId != null && isColumnDrag(e)) {
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'copy';
                    onSetColumnDropTarget({ tableId: activeTableId, cellId: cell.id });
                    return;
                  }
                  if (dragId != null && canDropOn(dragId, cell.id)) {
                    e.preventDefault();
                    e.stopPropagation();
                    onSetDropIndicator({ targetId: cell.id, mode: 'inside', slotName: 'content' });
                  }
                }}
                onDrop={(e) => {
                  if (activeTableId != null && isColumnDrag(e)) {
                    const col = parseDraggedColumn(e);
                    if (col) {
                      e.preventDefault();
                      e.stopPropagation();
                      onDropColumn(activeTableId, col, cell.id);
                      return;
                    }
                  }
                  if (dragId == null || !canDropOn(dragId, cell.id)) return;
                  e.preventDefault();
                  e.stopPropagation();
                  onDropMove(dragId, cell.id, 'content');
                }}
                style={{
                  border: '1px dashed #cbd5e1',
                  padding: '6px',
                  verticalAlign: 'top',
                  ...birtToCss(cell.style),
                  ...(conditionalCol ? { boxShadow: 'inset 0 2px 0 #fbbf24' } : {}),
                }}
                className={`relative max-w-0 overflow-hidden cursor-pointer transition-colors ${
                  cellColumnDrop
                    ? 'bg-emerald-100/80 outline outline-2 outline-emerald-500'
                    : cellDropInside
                      ? 'bg-blue-100/70 outline outline-2 outline-blue-500'
                      : selectedId === cell.id
                        ? 'outline outline-2 outline-blue-600'
                        : inSelectedColumn
                          ? 'outline outline-2 -outline-offset-2 outline-blue-500 bg-blue-100/60'
                        : 'hover:bg-blue-50/40'
                }`}
              >
                {selectedId === cell.id && !cellColumnDrop && (
                  <span className="absolute top-0 right-0 z-10 max-w-full truncate px-1 rounded-bl bg-blue-600 text-white text-[8px] font-mono font-normal pointer-events-none">
                    {cellTag}
                  </span>
                )}
                {cellColumnDrop && (
                  <span className="absolute top-0 right-0 z-10 max-w-full truncate px-1 rounded-bl bg-emerald-600 text-white text-[8px] font-sans font-semibold pointer-events-none">
                    {t.dropToBindColumn}
                  </span>
                )}
                {isEmptyRow && cellIdx === 0 && bandLabel && (
                  <span className="absolute inset-0 px-1 truncate text-[9px] leading-4 font-sans font-normal text-slate-400 pointer-events-none">
                    {bandLabel}
                  </span>
                )}
                {cell.hidden && (
                  <EyeOff
                    aria-label={t.canvasCellHidden}
                    className="absolute top-0 left-0 w-2.5 h-2.5 p-px rounded-br bg-amber-100 text-amber-700 pointer-events-none"
                  />
                )}
                <div className={`space-y-0.5 min-h-[14px] ${cell.hidden ? 'opacity-40' : ''}`}>
                  {(cell.slots?.[0]?.children || []).map((child, cIdx) => (
                    <CanvasNode
                      key={child.id}
                      node={child}
                      parentId={cell.id}
                      parentSlotName="content"
                      indexInParent={cIdx}
                      enclosingTableId={activeTableId}
                      selectedId={selectedId}
                      inlineEditId={inlineEditId}
                      inlineDraft={inlineDraft}
                      dragId={dragId}
                      dropIndicator={dropIndicator}
                      columnDropTarget={columnDropTarget}
                      renderVersion={renderVersion}
                      zoom={zoom}
                      t={t}
                      onSelect={onSelect}
                      onStartInlineEdit={onStartInlineEdit}
                      onInlineChange={onInlineChange}
                      onCommitInlineEdit={onCommitInlineEdit}
                      onCancelInlineEdit={onCancelInlineEdit}
                      onSetProperty={onSetProperty}
                      onDragStartNode={onDragStartNode}
                      onDragEndNode={onDragEndNode}
                      onSetDropIndicator={onSetDropIndicator}
                      onSetColumnDropTarget={onSetColumnDropTarget}
                      onDropColumn={onDropColumn}
                      onOpenTableWorkbench={onOpenTableWorkbench}
                      canDropOn={canDropOn}
                      onDropMove={onDropMove}
                      onContextMenuNode={onContextMenuNode}
                    />
                  ))}
                </div>

                {/* Column width resize handle */}
                {colHandle && (
                  <div
                    onMouseDown={(e) => startColumnResize(colHandle, e)}
                    title={`Resize column #${colHandle.id}${colHandle.width ? ` (${colHandle.width})` : ''}`}
                    className="absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize hover:bg-blue-500/50 transition"
                  />
                )}
                {/* Row height resize handle: the bottom of a cell spanning rows is not this row's border */}
                {(cell.rowSpan || 1) === 1 && (
                  <div
                    onMouseDown={(e) => startRowResize(row, e)}
                    title={`Resize row #${row.id}${row.height ? ` (${row.height})` : ''}`}
                    className={`absolute left-0 bottom-0 h-1 cursor-row-resize hover:bg-blue-500/50 transition ${colHandle ? 'right-1.5' : 'right-0'}`}
                  />
                )}
              </td>
            );
          })}
        </tr>
      );
    };

    return (
      <div
        {...dragProps}
        onDragOver={(e) => {
          if (node.type === 'Table' && isColumnDrag(e)) {
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'copy';
            onSetColumnDropTarget({ tableId: node.id });
            return;
          }
          dragProps.onDragOver(e);
        }}
        onDrop={(e) => {
          if (node.type === 'Table' && isColumnDrag(e)) {
            const col = parseDraggedColumn(e);
            if (col) {
              e.preventDefault();
              e.stopPropagation();
              onDropColumn(node.id, col, undefined);
              return;
            }
          }
          dragProps.onDrop(e);
        }}
        onClick={handleClick}
        onContextMenu={handleContext}
        title={tip(`${node.type}${titleLabel ? ` · ${titleLabel}` : ''} #${node.id}`, node.dataSet && `[${node.dataSet}]`)}
        className={`@container min-w-0 rounded border border-slate-300/80 bg-white ${isNested ? 'p-0.5' : 'p-1.5'} ${
          isTableDirectColumnDrop ? 'ring-2 ring-emerald-500 bg-emerald-50/30' : ring
        }`}
      >
        {visibilityMark}
        {/* Nested grids stay bare, like on paper; tables keep a one-line bar */}
        {(node.type === 'Table' || !isNested) && (
          <div className="flex items-center justify-between gap-2 text-[10px] leading-4 text-slate-500 mb-0.5 select-none font-normal">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-mono font-semibold text-blue-700 truncate">
                {node.type}
                {titleLabel ? ` · ${titleLabel}` : ''}
                <span className="hidden @xs:inline">
                  {' '}
                  #{node.id} {node.dataSet ? `[${node.dataSet}]` : ''}
                </span>
              </span>
              {node.type === 'Table' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(node.id);
                    onOpenTableWorkbench(node.id);
                  }}
                  title={t.workbenchTitle}
                  className="hidden @xs:inline-flex items-center gap-1 px-1.5 text-[10px] font-medium rounded-full bg-teal-50 text-teal-800 border border-teal-300 hover:bg-teal-100 shrink-0 transition"
                >
                  <FolderTree className="w-2.5 h-2.5 text-teal-600" />
                  {t.dataAndGroups}
                </button>
              )}
            </div>
            {columns.length > 0 && (
              <span className="hidden @xs:inline text-slate-400 shrink-0">
                {columns.length} {t.cols}
              </span>
            )}
          </div>
        )}
        <table className="w-full border-collapse table-fixed" style={boxStyle}>
          {columns.length > 0 && (
            <colgroup>
              {columns.map((col, i) => (
                <col
                  key={`${col.id}-${i}`}
                  style={{ width: percents ? `${percents[i]}%` : col.width || undefined }}
                />
              ))}
            </colgroup>
          )}
          <tbody>
            {bands.map((b, i) => (
              <Fragment key={`${b.band}-${i}`}>
                {((starts) => b.rows.map((row, r) => renderRow(row, b.band === 'rows' ? null : b.band, starts[r])))(
                  cellStartColumns(b.rows.map((row) => row.slots?.[0]?.children || [])),
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (node.type === 'Label') {
    return (
      <div
        {...dragProps}
        onClick={handleClick}
        onContextMenu={handleContext}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onStartInlineEdit(node);
        }}
        title={tip(node.text, t.dblClickEditHint)}
        style={boxStyle}
        className={`px-0.5 rounded cursor-pointer text-sm overflow-hidden break-words ${ring}`}
      >
        {visibilityMark}
        {isInlineEditing ? (
          <input
            autoFocus
            type="text"
            value={inlineDraft}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onInlineChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onCommitInlineEdit(node);
              if (e.key === 'Escape') onCancelInlineEdit();
            }}
            onBlur={() => onCommitInlineEdit(node)}
            style={birtToCss(node.style)}
            className="w-full px-1 py-0.5 bg-white text-slate-900 border border-blue-500 rounded focus:outline-none"
          />
        ) : (
          node.text || <span className="italic text-slate-400">{t.canvasEmptyLabel}</span>
        )}
      </div>
    );
  }

  if (node.type === 'Text' || node.type === 'TextData') {
    const segments =
      node.type === 'TextData'
        ? parseTextContent(node.text ? `<VALUE-OF>${node.text}</VALUE-OF>` : '', node.bindingHint)
        : parseTextContent(node.text || '', node.bindingHint);
    return (
      <div
        {...dragProps}
        onClick={handleClick}
        onContextMenu={handleContext}
        onDoubleClick={(e) => {
          if (node.type === 'Text') {
            e.stopPropagation();
            onStartInlineEdit(node);
          }
        }}
        title={tip(node.bindingHint, node.text, node.type === 'Text' ? t.dblClickEditHint : null)}
        style={boxStyle}
        className={`px-0.5 rounded cursor-pointer text-xs ${isInlineEditing ? '' : 'truncate'} ${ring}`}
      >
        {visibilityMark}
        {isInlineEditing ? (
          <textarea
            autoFocus
            rows={3}
            value={inlineDraft}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onInlineChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onCommitInlineEdit(node);
              if (e.key === 'Escape') onCancelInlineEdit();
            }}
            onBlur={() => onCommitInlineEdit(node)}
            className="w-full px-1.5 py-1 text-xs font-mono bg-white text-slate-900 border border-blue-500 rounded focus:outline-none"
          />
        ) : (
          segments.map((seg, i) =>
            seg.kind === 'text' ? (
              <span key={i}>{seg.value}</span>
            ) : (
              <span key={i} className="rounded-sm bg-violet-50 text-violet-900 shadow-[inset_0_0_0_1px_#ddd6fe] px-0.5">
                {seg.label}
              </span>
            ),
          )
        )}
        {!isInlineEditing && segments.length === 0 && (
          <span className="italic text-slate-400">{t.canvasEmptyText}</span>
        )}
      </div>
    );
  }

  if (node.type === 'Data') {
    return (
      <div
        {...dragProps}
        onClick={handleClick}
        onContextMenu={handleContext}
        title={tip(node.resultSetColumn || node.name)}
        style={boxStyle}
        className={`px-0.5 rounded cursor-pointer text-xs truncate ${ring}`}
      >
        {visibilityMark}
        <span className="rounded-sm bg-emerald-50 text-emerald-900 shadow-[inset_0_0_0_1px_#a7f3d0] px-0.5">
          {node.resultSetColumn || node.name || 'data'}
        </span>
      </div>
    );
  }

  if (node.type === 'AutoText') {
    return (
      <div
        {...dragProps}
        onClick={handleClick}
        onContextMenu={handleContext}
        style={birtToCss(node.style)}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded cursor-pointer text-xs bg-cyan-50 border border-cyan-300 text-cyan-900 font-mono ${ring}`}
      >
        <Hash className="w-3 h-3 text-cyan-600" />
        {node.autoTextType || 'page-number'}
      </div>
    );
  }

  if (node.type === 'Image') {
    return (
      <div {...dragProps} className="inline-block">
        <ImageCanvasBox
          node={node}
          renderVersion={renderVersion}
          ring={ring}
          onClick={handleClick}
          onContextMenu={handleContext}
        />
      </div>
    );
  }

  if (node.type === 'ExtendedItem') {
    return (
      <div
        {...dragProps}
        onClick={handleClick}
        onContextMenu={handleContext}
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
      {...dragProps}
      onClick={handleClick}
      onContextMenu={handleContext}
      className={`px-2 py-1 rounded border border-slate-200 text-xs text-slate-700 cursor-pointer ${ring}`}
    >
      {node.type} #{node.id} {node.displayLabel || node.name || ''}
    </div>
  );
}

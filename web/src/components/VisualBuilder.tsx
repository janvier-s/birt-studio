import { fill } from '../lib/data-text';
import { accentVariables } from '../lib/color';
import { getSetting, useSetting } from '../lib/settings';
import { api } from '../api';
import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { startDrag } from '../lib/drag';
import { createPortal } from 'react-dom';
import {
  AlignLeft,
  ArrowDownFromLine,
  ArrowRightFromLine,
  Braces,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns3,
  Contrast,
  Copy,
  Box,
  Database,
  EyeOff,
  FileUp,
  FileText,
  Folder,
  FolderTree,
  Grid3x3,
  Hash,
  Image as ImageIcon,
  LayoutList,
  List,
  ListTree,
  PanelBottom,
  PanelTop,
  Pencil,
  Palette,
  PieChart,
  Plus,
  Rows2,
  Rows3,
  Search,
  Server,
  SlidersHorizontal,
  Square,
  Table,
  TableCellsSplit,
  Tag,
  TextQuote,
  Trash2,
  X,
  Baseline,
  ArrowDown,
  ArrowUp,
  ArrowLeftFromLine,
  ArrowUpFromLine,
  ClipboardPaste,
  Sparkles,
  Paintbrush,
  PaintRoller,
  RemoveFormatting,
  TableCellsMerge,
  Settings,
  FilePlus2,
  Files,
  Scissors,
} from 'lucide-react';
import { extraText } from '../lib/extra-text';
import { CanvasSpelling } from './CanvasSpelling';
import { CanvasNotes } from './CanvasNotes';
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
  columnDrag, columnPercents,
  expandColumns,
  lengthToPx,
  pxToLength,
  listBands,
  orderTableBands,
  pageSizePx,
  parseTextContent,
  canMergeDown,
  birtToCss,
  cellStartColumns,
  cellPlace,
  commandCell,
  PAPER_THEME,
  shownText,
  translationKey,
} from '../lib/canvas';
import { imageDpi } from '../lib/image-dpi';
import {
  canMove,
  findEnclosingTable,
  findNodeInList,
  findNodeInReport,
  findParentContext,
  findParentContextInList,
  findPath,
  isDescendant,
  slotChildEntries,
  type ParentContext,
} from '../lib/report-tree';
// App.tsx imports these two from here; keep them reachable
export { canMove, findNodeInReport };
import { ImagePicker, notAPicture } from './ImagePicker';
import { RomInspector } from './RomInspector';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { DataExplorer } from './DataExplorer';
import { DataPreviewModal } from './DataPreviewModal';
import { TextBlockDialog } from './TextBlockDialog';
import { StyleDialog } from './StyleDialog';
import { CssImportDialog } from './CssImportDialog';
import { useExpressionBuilder } from './ExpressionBuilder';
import { TableDataWorkbench } from './TableDataWorkbench';
import { formatting, useFormat, ValueField } from './FormatTools';
import { useFonts } from '../lib/fonts';
import { clearChanges, pasteChanges } from '../lib/format';
import { Popover } from './ui/popover';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { Input } from './ui/field';
import { Menu, withKeys, type MenuEntry } from './ui/menu';
import { actionFor, useKeys } from '../lib/shortcuts';
import { EmptyState } from './ui/empty';
import { SectionStack } from './ui/section-stack';
import { readsDatabase } from '../lib/database';
import { keptParams } from '../lib/preview';
import { elementName, firstContent, typeName } from '../lib/element-name';
import { Toolbar, type ToolbarItem } from './ui/toolbar';
import { TreeRow } from './ui/tree-row';
import { ZoomBar } from './ui/zoom-bar';
import { cn } from '../lib/cn';

export type TableOpPayload = {
  op: 'insertRow' | 'deleteRow' | 'insertColumn' | 'deleteColumn' | 'mergeCells' | 'splitCell';
  slotName?: string;
  direction?: string;
  rowIndex?: number;
  colIndex?: number;
  cellId?: number;
};

const SIDEBAR_WIDTH_KEY = 'birt-studio-sidebar-width';
const PROPERTIES_HEIGHT_KEY = 'birt-studio-properties-height';

interface Props {
  /** The app is dark: the canvas page can follow */
  appDark: boolean;
  onSettings: (tab: 'visual' | 'panels') => void;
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
  onAddElement: (type: string, opts?: { parentId?: number; slotName?: string; text?: string; pageId?: number }) => Promise<number | void>;
  /** The styles were changed in their own window */
  onReportEdited: (report: ReportSnapshot) => void;
  onDeleteElement: (id: number) => Promise<void>;
  onMoveElement: (
    id: number,
    target: { targetParentId: number; targetSlotName?: string; position?: number },
  ) => Promise<void>;
  onDuplicateElement: (id: number) => Promise<void>;
  onCopyElement: (id: number) => void;
  onCutElement: (id: number) => void;
  /** `like`: the page to copy the size of. `from`: the element that starts the new pages. */
  onNewPage: (like?: number, from?: number) => void;
  onPasteElement: (targetParentId: number, targetSlotName?: string) => Promise<void>;
  onTableOp: (id: number, op: TableOpPayload) => Promise<void>;
  onCreateDataSource: (payload: CreateDataSourcePayload) => Promise<void>;
  onCreateDataSet: (payload: CreateDataSetPayload) => Promise<void>;
  onDataChanged: (res: { report: ReportSnapshot; columnsError?: string }, select?: number) => void;
  onOpenScript: (id: number) => void;
  onBindTableColumn: (tableId: number, payload: BindTableColumnPayload) => Promise<void>;
  onManageTableGroup: (tableId: number, payload: ManageTableGroupPayload) => Promise<void>;
  onSendReference: (id: number) => void;
  /** An element to rename in the structure, asked from another panel */
  renameAsked: number | null;
  onRenameTaken: () => void;
  /** False when the panel is closed: only the sidebar is shown, in its slot */
  shown: boolean;
  focusProperties: boolean;
  showOutline: boolean;
  setShowOutline: (open: boolean) => void;
  narrowWindow: boolean;
  sidebarSlot: HTMLElement | null;
}

interface DropIndicator {
  targetId: number;
  mode: 'before' | 'after' | 'inside';
  slotName?: string;
}

/** What the parts of a list on the canvas can do: insert an item, take a column */
const ListParts = createContext<{
  entries: (parentId: number, slotName: string) => MenuEntry[];
  dropColumn: (listId: number, col: DraggedColumnData, parentId: number, slotName: string) => void;
} | null>(null);

interface ColumnDropTarget {
  tableId: number;
  cellId?: number;
}

type ZoomMode = 'fit' | number;
const ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const CANVAS_GUTTER = 32;
/** Under these widths of the panel, Insert, then Table, then Format fold into one button each */
const FOLD_INSERT = 930;
const FOLD_TABLE = 780;
const FOLD_FORMAT = 720;
/** Under this one, the folded buttons lose their names */
const TINY_CANVAS = 460;

type SidebarSection = 'structure' | 'data' | 'resources';

const SECTIONS_KEY = 'birt-studio-sidebar-sections';

function getInitialSections(): SidebarSection[] {
  try {
    const saved = JSON.parse(localStorage.getItem(SECTIONS_KEY) ?? 'null');
    if (Array.isArray(saved)) return (['structure', 'data', 'resources'] as const).filter((id) => saved.includes(id));
  } catch {
    // Not ours: the usual section
  }
  return ['structure'];
}

function getInitialZoom(): ZoomMode {
  const saved = Number(localStorage.getItem('birt-studio-canvas-zoom'));
  return ZOOM_LEVELS.includes(saved) ? saved : 'fit';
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

function getNodeLabel(node: ElementNode): { custom: string | null; fallback: string } {
  const custom = node.displayLabel || node.name || node.comments || null;
  const fallback =
    shownText(node).slice(0, 40) ||
    (node.resultSetColumn ? `[${node.resultSetColumn}]` : '') ||
    (node.autoTextType ? `[${node.autoTextType}]` : '') ||
    '';
  return { custom, fallback };
}

function nodeMatchesFilter(node: ElementNode, q: string): boolean {
  if (!q) return true;
  const text = `${node.type} ${node.displayLabel || ''} ${node.name || ''} ${node.comments || ''} ${node.text || ''} ${node.bindingHint || ''} ${node.resultSetColumn || ''} ${node.autoTextType || ''} #${node.id}`.toLowerCase();
  if (text.includes(q)) return true;
  for (const s of node.slots || []) {
    if (s.children.some((c) => nodeMatchesFilter(c, q))) return true;
  }
  return false;
}

const TYPE_ICON: Record<string, [typeof Tag, string]> = {
  Grid: [Grid3x3, 'text-kind-layout'],
  Table: [Table, 'text-kind-layout'],
  Row: [Rows2, 'text-muted-foreground'],
  Cell: [Square, 'text-muted-foreground'],
  Column: [Columns3, 'text-muted-foreground'],
  Label: [Tag, 'text-kind-text'],
  Text: [AlignLeft, 'text-kind-text'],
  TextData: [AlignLeft, 'text-kind-text'],
  Data: [Braces, 'text-kind-data'],
  Image: [ImageIcon, 'text-kind-media'],
  AutoText: [Hash, 'text-kind-text'],
  ExtendedItem: [PieChart, 'text-kind-media'],
  Chart: [PieChart, 'text-kind-media'],
  Crosstab: [Table, 'text-kind-layout'],
  List: [List, 'text-kind-layout'],
  SimpleMasterPage: [FileText, 'text-muted-foreground'],
};

export function typeIcon(type: string) {
  const [Icon, tone] =
    TYPE_ICON[type] ||
    (type.includes('DataSource')
      ? [Server, 'text-kind-data']
      : type.includes('DataSet')
        ? [Database, 'text-kind-data']
        : type.includes('Parameter')
          ? [SlidersHorizontal, 'text-link']
          : type.includes('Style')
            ? [Palette, 'text-link']
            : [Square, 'text-muted-foreground']);
  return <Icon className={tone} />;
}

const kindOf = (t: Messages, node: ElementNode) => typeName(t, node.type, node.extensionName);

/** "group header" and the like, in the language of the interface */
const bandName = (t: Messages, band: string) => t.canvasBands[band] || band;

/** Up and down move between the rows of a tree */
function onTreeArrows(e: React.KeyboardEvent<HTMLElement>) {
  if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || (e.target as HTMLElement).tagName === 'INPUT') return;
  const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"]'));
  const next = rows[rows.indexOf(e.target as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1)];
  if (!next) return;
  e.preventDefault();
  next.focus();
}

export function VisualBuilder({
  appDark,
  onSettings,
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
  onReportEdited,
  onDeleteElement,
  onMoveElement,
  onDuplicateElement,
  onCopyElement,
  onCutElement,
  onNewPage,
  onPasteElement,
  onTableOp,
  onCreateDataSource,
  onCreateDataSet,
  onDataChanged,
  onOpenScript,
  onBindTableColumn,
  onManageTableGroup,
  onSendReference,
  renameAsked,
  onRenameTaken,
  shown,
  focusProperties,
  showOutline,
  setShowOutline,
  narrowWindow,
  sidebarSlot,
}: Props) {
  const keys = useKeys();
  const [accent] = useSetting('accent');
  const [darkSetting, setDark] = useSetting('visualDark');
  const dark = darkSetting === 'on' || (darkSetting === 'follow' && appDark);
  const toggleDark = () => setDark(dark ? 'off' : 'on');
  const [openSections, setOpenSections] = useState<SidebarSection[]>(getInitialSections);
  useEffect(() => localStorage.setItem(SECTIONS_KEY, JSON.stringify(openSections)), [openSections]);
  const [outlineWidth, setOutlineWidth] = useState(() => Number(localStorage.getItem(SIDEBAR_WIDTH_KEY)) || 270);
  const [inspectorHeight, setInspectorHeight] = useState(() => Number(localStorage.getItem(PROPERTIES_HEIGHT_KEY)) || 290);
  const [propertiesOpen, setPropertiesOpen] = useState(() => {
    const start = getSetting('startProperties');
    return start === 'last' ? localStorage.getItem('birt-studio-properties-open') !== 'off' : start === 'open';
  });
  const [outlineFilter, setOutlineFilter] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [inlineEditId, setInlineEditId] = useState<number | null>(null);
  const [textBlock, setTextBlock] = useState<ElementNode | null>(null);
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
  const pageRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const sidebarBoxRef = useRef<HTMLDivElement>(null);
  const [selectionTag, setSelectionTag] = useState<{ top: number; left: number } | null>(null);

  const reportRef = useRef(report);
  reportRef.current = report;

  // In a narrow window the sidebar lies over the page: Escape or a click elsewhere closes it
  useEffect(() => {
    if (!narrowWindow || !showOutline) return;
    const isOverlay = (el: Element) => el.closest('[role="menu"], [role="dialog"], [data-radix-popper-content-wrapper]') !== null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.querySelector('[role="menu"], [role="dialog"]') || (e.target as Element).matches?.('input, textarea, select')) return;
      setShowOutline(false);
    };
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element;
      // The button in the header closes it by itself
      if (sidebarBoxRef.current?.contains(el) || el.closest('header') || isOverlay(el)) return;
      setShowOutline(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [narrowWindow, showOutline, setShowOutline]);

  // A selection made in the preview or the code comes into view in the outline and on the page
  useEffect(() => {
    if (selectedId == null) return;
    // After the closed branches of the outline have opened
    const frame = requestAnimationFrame(() => {
      const found = [rootRef, sidebarRef].flatMap((ref) => [...(ref.current?.querySelectorAll(`[data-element-id="${selectedId}"]`) || [])]);
      // A group or a table part has no box of its own on the page: show the first thing it holds
      const inside = (node: ElementNode): Element | null => {
        for (const child of (node.slots || []).flatMap((s) => s.children)) {
          const el = pageRef.current?.querySelector(`[data-element-id="${child.id}"]`) ?? inside(child);
          if (el) return el;
        }
        return null;
      };
      const node = findNodeInReport(reportRef.current, selectedId);
      if (node && pageRef.current && !found.some((el) => pageRef.current!.contains(el))) {
        const el = inside(node);
        if (el) found.push(el);
      }
      for (const el of found) {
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
    report.cubes.length +
    report.parameters.length +
    report.styles.length +
    report.masterPages.length;

  const selectedNode = selectedId != null ? findNodeInReport(report, selectedId) : null;
  const enclosingTable = selectedId != null ? findEnclosingTable(report.body, selectedId) : null;
  const previewDataSet =
    previewDataSetId != null ? report.dataSets.find((d) => d.id === previewDataSetId) || null : null;
  const workbenchTable =
    workbenchTableId != null ? findNodeInList(report.body, workbenchTableId) : null;

  async function handleDropColumn(tableId: number, col: DraggedColumnData, cellId?: number, part?: { targetParentId: number; targetSlotName: string }) {
    setColumnDropTarget(null);
    await onBindTableColumn(tableId, {
      columnName: col.columnName,
      displayName: col.displayName,
      dataType: col.dataType,
      ...(col.dataSetName ? { dataSetName: col.dataSetName } : {}),
      ...(cellId != null ? { targetCellId: cellId } : {}),
      ...part,
      createHeaderLabel: !part,
    });
  }

  function startRename(node: ElementNode) {
    setEditingId(node.id);
    setEditDraft(node.displayLabel || node.name || node.comments || '');
  }

  useEffect(() => {
    if (renameAsked === null) return;
    const node = findNodeInReport(report, renameAsked);
    onRenameTaken();
    if (!node) return;
    setShowOutline(true);
    setOpenSections((prev) => (prev.includes('structure') ? prev : [...prev, 'structure']));
    startRename(node);
  }, [renameAsked]);

  async function commitRename(id: number) {
    setEditingId(null);
    try {
      await onRenameElement(id, editDraft.trim());
    } catch {
      // ignore
    }
  }

  const openExpression = useExpressionBuilder();
  /** The words of a dynamic text come from an expression */
  const editDynamicText = (id: number, value: string) =>
    openExpression({
      value,
      place: { elementId: id, property: 'valueExpr' },
      label: typeName(t, 'TextData'),
      onApply: (edit) => onSetProperty(id, 'valueExpr', edit),
    });
  async function insertElement(type: string, opts?: Parameters<typeof onAddElement>[1]) {
    const id = await onAddElement(type, opts);
    if (type === 'TextData' && typeof id === 'number') editDynamicText(id, '');
  }
  const [styleWindow, setStyleWindow] = useState<{ style: ElementNode | null; target: ElementNode | null } | null>(null);
  const [cssWindow, setCssWindow] = useState(false);

  function startInlineEdit(node: ElementNode) {
    const key = translationKey(node);
    if (key == null && node.type === 'TextData') return editDynamicText(node.id, node.text ?? '');
    if (key == null && node.type === 'Text') return setTextBlock(node);
    if (key == null && node.type !== 'Label') return;
    setInlineEditId(node.id);
    // The words come from a translation: its key is edited, not the code that reads it
    setInlineDraft(key ?? node.text ?? '');
  }

  async function changeKey(id: number, key: string, next: string) {
    const bindings = (await api.getElement(id)).properties.find((p) => p.name === 'paramBindings')?.value;
    const list = (Array.isArray(bindings) ? bindings : []) as { expression?: string }[];
    const index = list.findIndex(({ expression }) => /^\s*(["'])([\s\S]*)\1\s*$/.exec(expression || '')?.[2] === key);
    if (index < 0) throw new Error(t.canvasKeyGone);
    await onMutateStructure(id, 'paramBindings', 'update', { index, item: { ...list[index], expression: JSON.stringify(next) } });
  }

  async function commitInlineEdit(node: ElementNode) {
    const val = inlineDraft;
    setInlineEditId(null);
    const key = translationKey(node);
    if (key != null) {
      if (val.trim() && val.trim() !== key) await format.run(changeKey(node.id, key, val.trim()));
      return;
    }
    if (val === (node.text || '')) return;
    const propName = node.type === 'Label' ? 'text' : 'content';
    await format.run(onSetProperty(node.id, propName, val, false));
  }

  function canDropOn(sourceId: number | null, targetId: number): boolean {
    if (sourceId == null || sourceId === targetId) return false;
    const srcNode = findNodeInReport(report, sourceId);
    if (!srcNode || !canMove(srcNode)) return false;
    const target = findNodeInReport(report, targetId);
    if (target && (target.fixed || target.slots?.some((slot) => slot.name === 'crosstab'))) return false;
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
    const isDraggable = canMove(node);

    items.push({
      label: t.rename,
      icon: <Pencil aria-hidden />,
      shortcut: keys('rename'),
      onClick: () => startRename(node),
    });
    items.push({ label: t.sendToAi, icon: <Sparkles aria-hidden />, onClick: () => onSendReference(node.id) });

    if (isDraggable) {
      items.push({
        label: t.duplicate,
        icon: <Copy aria-hidden />,
        shortcut: keys('duplicate'),
        onClick: () => onDuplicateElement(node.id),
      });
      items.push({
        label: t.copy,
        icon: <Copy aria-hidden />,
        shortcut: keys('copy'),
        onClick: () => onCopyElement(node.id),
      });
      items.push({
        label: extraText().cut,
        icon: <Scissors aria-hidden />,
        shortcut: keys('cut'),
        onClick: () => onCutElement(node.id),
      });
    }

    if (report.styles.some((s) => s.id === node.id)) {
      items.push({ label: t.styling.editStyle, icon: <Palette aria-hidden />, dividerBefore: true, onClick: () => setStyleWindow({ style: node, target: null }) });
    }
    if (node.type === 'TextData' && translationKey(node) == null) {
      items.push({ label: t.styling.editDynamic, icon: <Braces aria-hidden />, onClick: () => editDynamicText(node.id, node.text ?? '') });
    }

    if (node.type === 'SimpleMasterPage') {
      items.push({ label: extraText().page.menu, icon: <FilePlus2 aria-hidden />, onClick: () => onNewPage(node.id) });
    } else if (isDraggable && report.body.some((b) => isDescendant(b, node.id))) {
      items.push({ label: extraText().page.fromHere, icon: <FilePlus2 aria-hidden />, onClick: () => onNewPage(masterPage?.id, node.id) });
    }

    if (clipboardId != null && (isContainer || isDraggable)) {
      items.push({
        label: `${t.paste} (#${clipboardId})`,
        icon: <ClipboardPaste aria-hidden />,
        shortcut: keys('paste'),
        onClick: () => onPasteElement(node.id),
      });
    }

    if (parentCtx && isDraggable && parentCtx.siblingCount > 1) {
      items.push({
        label: t.moveUp,
        icon: <ArrowUp aria-hidden />,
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
        icon: <ArrowDown aria-hidden />,
        disabled: parentCtx.index >= parentCtx.siblingCount - 1,
        onClick: () =>
          onMoveElement(node.id, {
            targetParentId: parentCtx.parentId,
            targetSlotName: parentCtx.slotName,
            position: parentCtx.index + 2,
          }),
      });
    }

    // An item often fills its cell, and the cell cannot be reached: it has the commands of the cell too
    const cell = commandCell([...report.body, ...report.masterPages], node);
    if (cell) {
      const canSplit = (cell.colSpan || 1) > 1 || (cell.rowSpan || 1) > 1;
      items.push(
        {
          label: t.mergeRight,
          icon: <TableCellsMerge aria-hidden />,
          dividerBefore: true,
          onClick: () => onTableOp(cell.id, { op: 'mergeCells', cellId: cell.id, direction: 'right' }),
        },
        {
          label: t.mergeDown,
          icon: <TableCellsMerge aria-hidden />,
          disabled: !canMergeDown([...report.body, ...report.masterPages], cell.id),
          onClick: () => onTableOp(cell.id, { op: 'mergeCells', cellId: cell.id, direction: 'down' }),
        },
        {
          label: t.splitCell,
          icon: <TableCellsSplit aria-hidden />,
          disabled: !canSplit,
          onClick: () => onTableOp(cell.id, { op: 'splitCell', cellId: cell.id }),
        },
        {
          label: t.insertRowAbove,
          icon: <ArrowUpFromLine aria-hidden />,
          dividerBefore: true,
          onClick: () => onTableOp(cell.id, { op: 'insertRow', direction: 'above' }),
        },
        {
          label: t.insertRowBelow,
          icon: <ArrowDownFromLine aria-hidden />,
          onClick: () => onTableOp(cell.id, { op: 'insertRow', direction: 'below' }),
        },
        {
          label: t.insertColLeft,
          icon: <ArrowLeftFromLine aria-hidden />,
          onClick: () => onTableOp(cell.id, { op: 'insertColumn', direction: 'left' }),
        },
        {
          label: t.insertColRight,
          icon: <ArrowRightFromLine aria-hidden />,
          onClick: () => onTableOp(cell.id, { op: 'insertColumn', direction: 'right' }),
        },
        {
          label: t.deleteRow,
          icon: <Trash2 aria-hidden />,
          danger: true,
          dividerBefore: true,
          onClick: () => onTableOp(cell.id, { op: 'deleteRow' }),
        },
        {
          label: t.deleteCol,
          icon: <Trash2 aria-hidden />,
          danger: true,
          onClick: () => onTableOp(cell.id, { op: 'deleteColumn' }),
        },
      );
    } else if (node.type === 'Row') {
      items.push(
        {
          label: t.insertRowAbove,
          icon: <ArrowUpFromLine aria-hidden />,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'insertRow', direction: 'above' }),
        },
        {
          label: t.insertRowBelow,
          icon: <ArrowDownFromLine aria-hidden />,
          onClick: () => onTableOp(node.id, { op: 'insertRow', direction: 'below' }),
        },
        {
          label: t.deleteRow,
          icon: <Trash2 aria-hidden />,
          danger: true,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'deleteRow' }),
        },
      );
    } else if (node.type === 'Table') {
      items.push(
        {
          label: t.addHeaderRow,
          icon: <PanelTop aria-hidden />,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'insertRow', slotName: 'header' }),
        },
        {
          label: t.addDetailRow,
          icon: <Rows3 aria-hidden />,
          onClick: () => onTableOp(node.id, { op: 'insertRow', slotName: 'detail' }),
        },
        {
          label: t.addFooterRow,
          icon: <PanelBottom aria-hidden />,
          onClick: () => onTableOp(node.id, { op: 'insertRow', slotName: 'footer' }),
        },
        {
          label: t.insertColRight,
          icon: <ArrowRightFromLine aria-hidden />,
          onClick: () => onTableOp(node.id, { op: 'insertColumn', direction: 'right' }),
        },
      );
    } else if (node.type === 'Grid') {
      items.push(
        {
          label: t.insertRowBelow,
          icon: <ArrowDownFromLine aria-hidden />,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'insertRow', direction: 'below' }),
        },
        {
          label: t.insertColRight,
          icon: <ArrowRightFromLine aria-hidden />,
          onClick: () => onTableOp(node.id, { op: 'insertColumn', direction: 'right' }),
        },
      );
    } else if (node.type === 'Column') {
      items.push(
        {
          label: t.insertColLeft,
          icon: <ArrowLeftFromLine aria-hidden />,
          dividerBefore: true,
          onClick: () => onTableOp(node.id, { op: 'insertColumn', direction: 'left' }),
        },
        {
          label: t.insertColRight,
          icon: <ArrowRightFromLine aria-hidden />,
          onClick: () => onTableOp(node.id, { op: 'insertColumn', direction: 'right' }),
        },
        {
          label: t.deleteCol,
          icon: <Trash2 aria-hidden />,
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
        icon: <FolderTree aria-hidden />,
        dividerBefore: true,
        onClick: () => setWorkbenchTableId(nodeEnclosingTable.id),
      });
    }

    if (node.id !== report.id && node.type !== 'Cell' && node.type !== 'Row' && node.type !== 'Column') {
      items.push({
        label: `${t.deleteSelected} #${node.id}`,
        icon: <Trash2 aria-hidden />,
        shortcut: 'Delete',
        danger: true,
        dividerBefore: true,
        onClick: () => onDeleteElement(node.id),
      });
    }

    return items;
  }

  // Keyboard shortcut to rename currently selected element
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || actionFor(e, 'visual') !== 'rename' || selectedId == null || editingId != null || inlineEditId != null) return;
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
  const shownBody = report.body.filter((n) => nodeMatchesFilter(n, filterLower));
  // The page model that holds the selection, and the same one until another is chosen
  const [pageModel, setPageModel] = useState<{ report: string; id: number } | null>(null);
  const chosenPage = selectedId == null ? undefined : report.masterPages.find((p) => isDescendant(p, selectedId));
  useEffect(() => {
    if (chosenPage) setPageModel({ report: report.path, id: chosenPage.id });
  }, [chosenPage?.id, report.path]);
  const masterPage =
    chosenPage ?? (report.masterPages.find((p) => pageModel?.report === report.path && p.id === pageModel.id) || report.masterPages[0]);
  const pageModelName = report.masterPages.length > 1 && masterPage ? ` · ${elementName(t, masterPage)}` : '';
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
        ? Math.min(1, Math.max(0.1, (canvasWidth - CANVAS_GUTTER) / page.width))
        : 1
      : zoomMode;
  const pageMargin = (value?: string | null) => Math.max(16, lengthToPx(value) ?? 24);

  // The name tag of the selection sits above it, outside the cells that would clip it
  useLayoutEffect(() => {
    const scroller = canvasRef.current;
    const sheet = pageRef.current;
    if (!scroller || !sheet) return;
    const place = () => {
      const el = selectedId != null ? sheet.querySelector(`[data-element-id="${selectedId}"]`) : null;
      if (!el) return setSelectionTag(null);
      const box = el.getBoundingClientRect();
      const view = scroller.getBoundingClientRect();
      const top = box.top - view.top + scroller.scrollTop;
      const left = box.right - view.left + scroller.scrollLeft;
      setSelectionTag((old) => (old && old.top === top && old.left === left ? old : { top, left }));
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(sheet);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [selectedId, report, zoom, inlineEditId]);

  function stepZoom(direction: -1 | 1) {
    const next =
      direction === 1
        ? ZOOM_LEVELS.find((z) => z > zoom + 0.01)
        : [...ZOOM_LEVELS].reverse().find((z) => z < zoom - 0.01);
    if (next !== undefined) changeZoom(next);
  }

  const toggleSection = (id: SidebarSection) => setOpenSections((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  function focusFilter() {
    if (!openSections.includes('structure') && !openSections.includes('data')) toggleSection('structure');
    requestAnimationFrame(() => sidebarRef.current?.querySelector('input')?.focus());
  }

  const path =
    selectedId == null || selectedId === report.id
      ? []
      : findPath(report.body, selectedId) ||
        findPath(report.masterPages, selectedId) ||
        (selectedNode ? [selectedNode] : []);

  const folded = (under: number) => canvasWidth > 0 && canvasWidth < under;
  const tinyCanvas = folded(TINY_CANVAS);
  const canDuplicate = !!(selectedId && selectedNode && canMove(selectedNode));
  const canDelete = !!selectedId && selectedId !== report.id;
  const deleteLabel = canDelete ? `${t.deleteSelected} #${selectedId}` : t.deleteSelected;
  const inserts = [
    { type: 'Label', icon: Tag },
    { type: 'Text', icon: AlignLeft },
    { type: 'TextData', icon: TextQuote },
    { type: 'Data', icon: Braces },
    { type: 'Grid', icon: Grid3x3 },
    { type: 'Table', icon: Table },
    { type: 'List', icon: LayoutList },
    { type: 'Image', icon: ImageIcon },
    { type: 'AutoText', icon: Hash, text: 'page-number' },
    { type: 'AutoText', icon: Files, text: 'total-page' },
  ].map(({ type, icon: Icon, text }) => ({
    id: text === 'total-page' ? 'TotalPages' : type,
    label: text === 'total-page' ? extraText().page.totalPages : text ? t.canvasPageNumber : typeName(t, type),
    icon: <Icon aria-hidden />,
    onSelect: () => void insertElement(type, text ? { text, pageId: masterPage?.id } : undefined),
  }));
  const listParts = {
    entries: (parentId: number, slotName: string) =>
      inserts.filter(({ id }) => id !== 'AutoText' && id !== 'TotalPages').map((item) => ({ ...item, onSelect: () => void insertElement(item.id, { parentId, slotName }) })),
    dropColumn: (listId: number, col: DraggedColumnData, parentId: number, slotName: string) =>
      void handleDropColumn(listId, col, undefined, { targetParentId: parentId, targetSlotName: slotName }),
  };

  // The canvas is drawn again when the fonts of the PDF are known
  useFonts();
  const format = useFormat({ inspector, xml: report.xml, t, onSetProperty });
  const resizeElement = (id: number, name: 'width' | 'height', value: string) => {
    // A drag measures pixels: written in the unit of the report, like its other sizes
    const pixels = value.endsWith('px') ? lengthToPx(value) : null;
    const stored = pixels == null ? value : pxToLength(pixels, report.units);
    return format.run(onSetProperty(id, name, stored));
  };
  const pickImage = (id: number, picture: { name: string; data: string }) =>
    format.run(
      onMutateStructure(id, 'images', 'add', { item: picture }).catch((e) => {
        throw e.code === 'IMAGE_TYPE' ? new Error(fill(notAPicture(t), { detail: picture.name })) : e;
      }),
    );
  // Both columns in one change: one undo step, or none if a width is refused
  const resizeColumns = (widths: { id: number; width: string }[]) =>
    format.run(api.setProperties(widths[0].id, widths.map(({ id, width }) => ({ id, name: 'width', value: width }))));
  const [copiedFormat, setCopiedFormat] = useState<Record<string, string> | null>(null);

  const ownKind = inspector && inspector.id === selectedId ? inspector.type : null;
  const allNodes = [...report.body, ...report.masterPages];
  // With an item inside a cell, the row, column and cell commands are those of that cell
  const cellAround = ownKind && ownKind !== 'Cell' ? commandCell(allNodes, { id: inspector!.id, type: ownKind }) : null;
  const kind = cellAround ? 'Cell' : ownKind;
  const tableTarget = cellAround ?? (ownKind ? selectedNode : null);
  const tableTargetId = cellAround?.id ?? inspector?.id ?? 0;
  const inTable = kind === 'Table' || kind === 'Grid' || kind === 'Row' || kind === 'Cell';
  const place = kind === 'Cell' ? cellPlace(allNodes, tableTargetId) : null;
  const rowId = kind === 'Row' ? tableTargetId : place?.rowId;
  const tableOp = (op: TableOpPayload) => void onTableOp(tableTargetId, op);
  type Op = [string, TableOpPayload, boolean?];
  const rowOps: Op[] =
    kind === 'Table'
      ? [
          [t.addHeaderRow, { op: 'insertRow', slotName: 'header' }],
          [t.addDetailRow, { op: 'insertRow', slotName: 'detail' }],
          [t.addFooterRow, { op: 'insertRow', slotName: 'footer' }],
        ]
      : kind === 'Grid'
        ? [[t.insertRowBelow, { op: 'insertRow', direction: 'below' }]]
        : [
            [t.insertRowAbove, { op: 'insertRow', direction: 'above' }],
            [t.insertRowBelow, { op: 'insertRow', direction: 'below' }],
            [t.deleteRow, { op: 'deleteRow' }, true],
          ];
  const columnOps: Op[] =
    kind === 'Cell'
      ? [
          [t.insertColLeft, { op: 'insertColumn', direction: 'left' }],
          [t.insertColRight, { op: 'insertColumn', direction: 'right' }],
          [t.deleteCol, { op: 'deleteColumn' }, true],
        ]
      : kind === 'Row' ? [] : [[t.insertColRight, { op: 'insertColumn', direction: 'right' }]];
  const cellOps: Op[] =
    kind === 'Cell'
      ? [
          [t.mergeRight, { op: 'mergeCells', cellId: tableTargetId, direction: 'right' }],
          [t.mergeDown, { op: 'mergeCells', cellId: tableTargetId, direction: 'down' }],
          ...((tableTarget?.colSpan || 1) > 1 || (tableTarget?.rowSpan || 1) > 1 ? [[t.splitCell, { op: 'splitCell', cellId: tableTargetId }] as Op] : []),
        ]
      : [];
  const noRowBelow = kind === 'Cell' && !canMergeDown(allNodes, tableTargetId);
  const opList = (ops: Op[], close: () => void) =>
    ops.map(([label, op, danger]) => (
      <Button key={label} variant="ghost" size="sm" disabled={label === t.mergeDown && noRowBelow} className={cn('justify-start', danger && 'text-destructive')} onClick={() => { tableOp(op); close(); }}>
        {label}
      </Button>
    ));
  const rowGroup = (close: () => void) => (
    <>
      {opList(rowOps, close)}
      {rowId != null && (
        <>
        <span aria-hidden className="px-2 pt-1 text-detail text-muted-foreground">{t.fmt.height}</span>
        <ValueField key={rowId} label={t.fmt.height} width="w-full" value={findNodeInReport(report, rowId)?.height ?? ''} onCommit={(v) => format.run(onSetProperty(rowId, 'height', v, v === ''))} />
        </>
      )}
    </>
  );
  const columnGroup = (close: () => void) => (
    <>
      {opList(columnOps, close)}
      {place?.columnId != null && (
        <>
        <span aria-hidden className="px-2 pt-1 text-detail text-muted-foreground">{t.fmt.columnWidth}</span>
        <ValueField key={place.columnId} label={t.fmt.columnWidth} width="w-full" value={findNodeInReport(report, place.columnId)?.width ?? ''} onCommit={(v) => format.run(onSetProperty(place.columnId!, 'width', v, v === ''))} />
        </>
      )}
    </>
  );
  const workbenchButton = enclosingTable && (
    <IconButton label={t.dataAndGroups} side="bottom" onClick={() => setWorkbenchTableId(enclosingTable.id)}>
      <FolderTree aria-hidden />
    </IconButton>
  );
  const tableButtons = (
    <>
      {workbenchButton}
      {inTable && rowOps.length > 0 && <Popover label={t.fmt.rows} icon={<Rows3 aria-hidden />}>{rowGroup}</Popover>}
      {inTable && columnOps.length > 0 && <Popover label={t.fmt.columns} icon={<Columns3 aria-hidden />}>{columnGroup}</Popover>}
      {cellOps.length > 0 && <Popover label={t.fmt.cells} icon={<TableCellsSplit aria-hidden />}>{(close) => opList(cellOps, close)}</Popover>}
    </>
  );
  const hasTableGroup = inTable || !!enclosingTable;

  // The key deletes neither cells, rows, columns nor the master page
  const deleteKey = canDelete && !!inspector && !['Cell', 'Row', 'Column', 'SimpleMasterPage'].includes(inspector.type);
  const actions: ToolbarItem[] = [
    { id: 'duplicate', label: t.duplicate, shortcut: keys('duplicate'), icon: <Copy aria-hidden />, disabled: !canDuplicate, onSelect: () => void onDuplicateElement(selectedId!) },
    { id: 'delete', label: deleteLabel, shortcut: deleteKey ? keys('remove') : undefined, icon: <Trash2 aria-hidden />, disabled: !canDelete, onSelect: () => void onDeleteElement(selectedId!) },
    { id: 'dark', label: t.visualDark, icon: <Contrast aria-hidden />, pressed: dark, dividerBefore: true, onSelect: toggleDark },
  ];
  const parentCtx = selectedNode ? findParentContext(report, selectedNode.id) : null;
  const movable = !!(parentCtx && canDuplicate && parentCtx.siblingCount > 1);
  const moveTo = (position: number) =>
    void onMoveElement(selectedId!, { targetParentId: parentCtx!.parentId, targetSlotName: parentCtx!.slotName, position });
  const canPaste = clipboardId != null && !!selectedNode && (canDuplicate || selectedNode.type === 'Cell' || selectedNode.type === 'SimpleMasterPage');
  const ownFormat = inspector && inspector.id === selectedId ? formatting(inspector) : null;
  const moreMenu: MenuEntry[] = [
    { id: 'rename', label: t.rename, icon: <Pencil aria-hidden />, shortcut: keys('rename'), disabled: !selectedNode, onSelect: () => selectedNode && startRename(selectedNode) },
    { id: 'copy', label: t.copy, icon: <Copy aria-hidden />, shortcut: keys('copy'), disabled: !canDuplicate, onSelect: () => onCopyElement(selectedId!) },
    { id: 'cut', label: extraText().cut, icon: <Scissors aria-hidden />, shortcut: keys('cut'), disabled: !canDuplicate, onSelect: () => onCutElement(selectedId!) },
    { id: 'paste', label: t.paste, icon: <ClipboardPaste aria-hidden />, shortcut: keys('paste'), disabled: !canPaste, onSelect: () => void onPasteElement(selectedId!) },
    { id: 'up', label: t.moveUp, icon: <ArrowUp aria-hidden />, disabled: !movable || parentCtx!.index <= 0, onSelect: () => moveTo(parentCtx!.index - 1) },
    { id: 'down', label: t.moveDown, icon: <ArrowDown aria-hidden />, disabled: !movable || parentCtx!.index >= parentCtx!.siblingCount - 1, onSelect: () => moveTo(parentCtx!.index + 2) },
    { id: 'ai', label: t.sendToAi, icon: <Sparkles aria-hidden />, disabled: !canDelete, onSelect: () => onSendReference(selectedId!) },
    { id: 'copyFormat', label: t.fmt.copy, icon: <Paintbrush aria-hidden />, dividerBefore: true, disabled: !ownFormat, onSelect: () => setCopiedFormat(ownFormat!.local) },
    { id: 'pasteFormat', label: t.fmt.paste, icon: <PaintRoller aria-hidden />, disabled: !ownFormat || !copiedFormat, onSelect: () => format.setMany(pasteChanges(copiedFormat!, ownFormat!)) },
    { id: 'clearFormat', label: t.fmt.clear, icon: <RemoveFormatting aria-hidden />, disabled: !ownFormat, onSelect: () => format.setMany(clearChanges(ownFormat!)) },
  ];
  const zoomMenu: MenuEntry[] = [
    { id: 'fit', label: t.fmt.zoomWidth, checked: zoomMode === 'fit', onSelect: () => changeZoom('fit') },
    ...ZOOM_LEVELS.map((level) => ({ id: String(level), label: `${level * 100} %`, checked: zoomMode === level, onSelect: () => changeZoom(level) })),
  ];

  const structureActions = [
    {
      id: 'expand',
      label: t.expandAll,
      icon: <ChevronsUpDown aria-hidden />,
      onSelect: () => setExpandSignal((s) => ({ mode: 'expand', seq: (s?.seq || 0) + 1 })),
    },
    {
      id: 'collapse',
      label: t.collapseAll,
      icon: <ChevronsDownUp aria-hidden />,
      onSelect: () => setExpandSignal((s) => ({ mode: 'collapse', seq: (s?.seq || 0) + 1 })),
    },
  ];
  const resourceRows = {
    selectedId,
    editingId,
    editDraft,
    t,
    onSelect,
    onStartRename: startRename,
    onEditChange: setEditDraft,
    onCommitRename: commitRename,
    onCancelRename: () => setEditingId(null),
    onContextMenuNode: openNodeContextMenu,
  };

  const sidebar = showOutline ? (
        <div ref={sidebarBoxRef} data-tour="sidebar" className={cn('flex min-h-0 bg-background text-foreground', narrowWindow && 'absolute inset-y-0 left-0 z-30 shadow-float')}>
          <div ref={sidebarRef} style={{ width: outlineWidth }} className="flex min-h-0 max-w-[calc(60*var(--vw))] shrink-0 flex-col">
            <div className="flex h-9 shrink-0 items-center gap-0.5 overflow-hidden border-b border-border px-2">
              {/* As wide as the other side: the choices stay in the middle */}
              <span className="flex-1" />
              {(
                [
                  ['structure', t.sidebarOutline, ListTree],
                  ['data', t.sidebarData, Database],
                  ['resources', t.reportResources, Folder],
                ] as const
              ).map(([id, label, Icon]) => (
                <IconButton
                  key={id}
                  label={label}
                  side="bottom"
                  pressed={openSections.includes(id)}
                  onClick={() => toggleSection(id)}
                  className={cn(
                    'relative aria-pressed:bg-transparent',
                    openSections.includes(id) && 'after:absolute after:inset-x-1 after:-bottom-1 after:h-[3px] after:rounded-full after:bg-primary',
                  )}
                >
                  <Icon aria-hidden />
                </IconButton>
              ))}
              <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />
              <IconButton label={t.filterOutline} side="bottom" onClick={focusFilter}>
                <Search aria-hidden />
              </IconButton>
              <span className="flex flex-1 justify-end">
                <IconButton label={t.settings.openSidebar} side="bottom" onClick={() => onSettings('panels')}>
                  <Settings aria-hidden />
                </IconButton>
              </span>
            </div>

            <SectionStack<SidebarSection>
              open={openSections}
              onToggle={toggleSection}
              dividerLabel={t.sidebarDivider}
              storageKey="birt-studio-sidebar-shares"
              sections={[
                {
                  id: 'structure',
                  title: t.sidebarOutline,
                  icon: <ListTree aria-hidden className="text-muted-foreground" />,
                  actions: structureActions.map((action) => (
                    <IconButton key={action.id} label={action.label} onClick={action.onSelect}>
                      {action.icon}
                    </IconButton>
                  )),
                  body: (
                    <>
                <SidebarFilter value={outlineFilter} onChange={setOutlineFilter} placeholder={t.filterOutline} title={withKeys({ label: t.renameHint, shortcut: keys('rename') })} />
                {t.canvasBands.body && <h3 className="px-3 py-1 text-detail font-semibold text-muted-foreground">{t.canvasBands.body}</h3>}
                <div
                  role="tree"
                  aria-label={t.canvasBands.body || t.sidebarOutline}
                  onKeyDown={onTreeArrows}
                  className="min-h-0 flex-1 space-y-px overflow-y-auto py-0.5"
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
                  {shownBody.map((n, idx) => (
                      <BodyTreeNode
                        key={n.id}
                        {...resourceRows}
                        node={n}
                        parentId={report.id}
                        parentSlotName="body"
                        indexInParent={idx}
                        tabbable={idx === 0 && !path.length}
                        filter={filterLower}
                        expandSignal={expandSignal}
                        dragId={dragId}
                        dropIndicator={dropIndicator}
                        depth={0}
                        onDragStartNode={setDragId}
                        onDragEndNode={() => {
                          setDragId(null);
                          setDropIndicator(null);
                        }}
                        onSetDropIndicator={setDropIndicator}
                        canDropOn={canDropOn}
                        onDropMove={handleDropTarget}
                      />
                    ))}
                  {shownBody.length === 0 && filterLower && (
                    <EmptyState compact icon={<Search />} title={t.filterNoMatch}>
                      <Button variant="outline" size="sm" onClick={() => setOutlineFilter('')}>{t.filterClear}</Button>
                    </EmptyState>
                  )}
                </div>
                    </>
                  ),
                },
                {
                  id: 'data',
                  title: t.sidebarData,
                  icon: <Database aria-hidden className="text-muted-foreground" />,
                  count: report.dataSources.length + report.dataSets.length + report.cubes.length + report.parameters.length,
                  body: (
              <DataExplorer
                report={report}
                selectedId={selectedId}
                t={t}
                onSelect={onSelect}
                onOpenScript={onOpenScript}
                onPreviewDataSet={(ds) => setPreviewDataSetId(ds.id)}
                onCreateDataSource={onCreateDataSource}
                onCreateDataSet={onCreateDataSet}
                onDataChanged={onDataChanged}
              />
                  ),
                },
                {
                  id: 'resources',
                  title: t.canvasResources,
                  icon: <Folder aria-hidden className="text-muted-foreground" />,
                  count: resourceCount,
                  body: (
              <div role="tree" aria-label={t.reportResources} onKeyDown={onTreeArrows} className="min-h-0 flex-1 overflow-y-auto py-0.5">
                <TreeRow
                  depth={0}
                  tabIndex={0}
                  selected={selectedId === report.id}
                  icon={<FileText className="text-muted-foreground" />}
                  label={t.reportRoot}
                  meta={`#${report.id}`}
                  onClick={() => onSelect(report.id)}
                />
                <ResourceSubGroup {...resourceRows} title={t.dataSources} icon={<Server className="text-kind-data" />} nodes={report.dataSources} />
                <ResourceSubGroup {...resourceRows} title={t.dataSets} icon={<Database className="text-kind-data" />} nodes={report.dataSets} />
                {report.cubes.length > 0 && <ResourceSubGroup {...resourceRows} title={t.safety.cubes} icon={<Box className="text-kind-data" />} nodes={report.cubes} />}
                <ResourceSubGroup {...resourceRows} title={t.parameters} icon={<SlidersHorizontal className="text-link" />} nodes={report.parameters} />
                <div data-tour="resources-styles">
                  <ResourceSubGroup {...resourceRows} title={t.styles} icon={<Palette className="text-link" />} nodes={report.styles} actions={
                      <>
                        <IconButton label={t.styling.newStyle} onClick={() => setStyleWindow({ style: null, target: null })}><Plus aria-hidden /></IconButton>
                        <IconButton label={t.styling.importCss} onClick={() => setCssWindow(true)}><FileUp aria-hidden /></IconButton>
                      </>
                    } />
                </div>
                <ResourceSubGroup {...resourceRows} title={t.masterPages} icon={<FileText className="text-muted-foreground" />} nodes={report.masterPages} />
              </div>
                  ),
                },
              ]}
            />
          </div>

          {/* Width of the sidebar */}
          <div
            onPointerDown={(e) => {
              const startW = sidebarRef.current!.offsetWidth;
              startDrag(e, (dx) => {
                const next = Math.max(190, Math.min(460, startW + dx));
                localStorage.setItem(SIDEBAR_WIDTH_KEY, String(next));
                setOutlineWidth(next);
              });
            }}
            className="relative z-10 w-px shrink-0 touch-none cursor-col-resize bg-border transition-colors after:absolute after:inset-y-0 after:-inset-x-[3px] after:content-[''] hover:bg-primary"
          />
        </div>
  ) : null;

  return (
    <ListParts.Provider value={listParts}>
    <div ref={rootRef} className={shown ? 'flex h-full min-w-0 border-r border-border bg-background text-foreground' : 'contents'}>
      {sidebarSlot && createPortal(sidebar, sidebarSlot)}

      <div className={shown ? 'flex min-h-0 min-w-0 flex-1 flex-col' : 'hidden'}>
        <Toolbar
          label={t.canvasToolbar}
          moreLabel={t.canvasMore}
          start={
            <div className="flex shrink-0 items-center gap-0.5">
              <div data-tour="visual-insert" className="flex shrink-0 items-center gap-0.5">
              {folded(FOLD_INSERT) ? (
                <Menu
                  align="start"
                  entries={inserts}
                  trigger={
                    tinyCanvas ? (
                      <IconButton label={t.canvasInsert}>
                        <Plus aria-hidden />
                      </IconButton>
                    ) : (
                      <Button variant="ghost" size="sm">
                        <Plus aria-hidden />
                        {t.canvasInsert}
                      </Button>
                    )
                  }
                />
              ) : (
                inserts.map((item) => (
                  <IconButton key={item.id} label={t.canvasInsertOne.replace('{name}', item.label)} side="bottom" onClick={item.onSelect}>
                    {item.icon}
                  </IconButton>
                ))
              )}
              </div>
              {format.available && (
                <>
                  <span aria-hidden className="mx-1 h-4 w-px bg-border" />
                  <div data-tour="visual-format" className="flex shrink-0 items-center gap-0.5">
                  {folded(FOLD_FORMAT) ? (
                    <Popover label={t.fmt.group} icon={<Baseline aria-hidden />} text={tinyCanvas ? undefined : t.fmt.group}>
                      {() => <div className="flex flex-wrap items-center gap-1">{format.controls()}</div>}
                    </Popover>
                  ) : (
                    format.controls()
                  )}
                  </div>
                </>
              )}
              {hasTableGroup && (
                <>
                  <span aria-hidden className="mx-1 h-4 w-px bg-border" />
                  <div data-tour="visual-table" className="flex shrink-0 items-center gap-0.5">
                  {folded(FOLD_TABLE) ? (
                    <Popover label={t.fmt.table} icon={<Table aria-hidden />} text={tinyCanvas ? undefined : t.fmt.table}>
                      {(close) => (
                        <>
                          {enclosingTable && (
                            <Button variant="ghost" size="sm" className="justify-start" onClick={() => { setWorkbenchTableId(enclosingTable.id); close(); }}>
                              <FolderTree aria-hidden />
                              {t.dataAndGroups}
                            </Button>
                          )}
                          {inTable && rowGroup(close)}
                          {inTable && columnGroup(close)}
                          {opList(cellOps, close)}
                        </>
                      )}
                    </Popover>
                  ) : (
                    tableButtons
                  )}
                  </div>
                </>
              )}
            </div>
          }
          items={actions}
          menu={[...moreMenu, { id: 'settings', label: t.settings.openVisual, icon: <Settings aria-hidden />, dividerBefore: moreMenu.length > 0, onSelect: () => onSettings('visual') }]}
        />

        <nav aria-label={t.canvasBreadcrumb} className="flex h-7 shrink-0 items-center gap-0.5 overflow-hidden whitespace-nowrap border-b border-border px-2 text-dense text-muted-foreground">
          {[null, ...path].map((node, i) => {
            const last = i === path.length;
            // The report itself is named only when nothing under it is selected
            if (!node && path.length) return null;
            const targetId = node ? node.id : report.id;
            const label = !node ? t.reportRoot : elementName(t, node);
            const current = last && selectedId === targetId;
            return (
              <Fragment key={node?.id ?? 'report'}>
                {i > 1 && <span aria-hidden>›</span>}
                {current ? (
                  <span aria-current="location" className="min-w-0 shrink-0 truncate px-1 font-medium text-foreground">
                    {label}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelect(targetId)}
                    className={cn(
                      'min-w-0 cursor-pointer truncate rounded-control px-1 hover:bg-fill hover:text-foreground',
                      last && 'shrink-0 font-medium text-foreground',
                    )}
                  >
                    {label}
                  </button>
                )}
              </Fragment>
            );
          })}
        </nav>

        {/* Interactive Visual Canvas */}
        <div className="relative min-h-0 flex-1">
          <ZoomBar
            value={zoom}
            menu={zoomMenu}
            onStep={stepZoom}
            onReset={() => changeZoom('fit')}
            labels={{ bar: t.canvasZoom, zoomOut: t.canvasZoomOut, zoomIn: t.canvasZoomIn, reset: t.canvasZoomFit }}
            className="absolute bottom-3 right-4 z-20"
          />
          <div
            ref={canvasRef}
            data-testid="visual-canvas"
            className="absolute inset-0 overflow-auto bg-desk p-4 pb-16 [scrollbar-gutter:stable]"
            onClick={() => onSelect(report.id)}
          >
          {selectionTag && selectedNode && (
            <span
              aria-hidden
              style={{ top: selectionTag.top, left: selectionTag.left }}
              className="pointer-events-none absolute z-10 -translate-x-full -translate-y-full whitespace-nowrap rounded-t bg-primary px-1.5 text-detail font-medium text-primary-foreground"
            >
              {kindOf(t, selectedNode)} #{selectedNode.id}
            </span>
          )}
          <CanvasSpelling page={pageRef} />
          <CanvasNotes key={report.path} report={report.path} version={report} zoom={zoom} scroller={canvasRef} page={pageRef} onSelect={onSelect} t={t} />
          <div
            ref={pageRef}
            style={{
              ...PAPER_THEME,
              ...accentVariables(accent, false),
              zoom,
              width: page.width,
              minHeight: page.height,
              paddingLeft: pageMargin(masterPage?.leftMargin),
              paddingRight: pageMargin(masterPage?.rightMargin),
            }}
            className={cn(
              'mx-auto flex flex-col rounded-sm border border-border-soft bg-paper py-6 shadow-md',
              dark && '[filter:invert(0.92)_hue-rotate(180deg)]',
            )}
          >
            {/* Master Page Header Region */}
            {masterPage && (
              <div
                data-tour="master-header"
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
                title={`${t.masterPage} #${masterPage.id} (${masterPage.pageType || 'us-letter'} · ${masterPage.orientation || 'auto'})`}
                className={`mb-4 rounded-sm border border-dashed px-2 py-0.5 transition ${
                  dropIndicator?.targetId === masterPage.id && dropIndicator.slotName === 'pageHeader'
                    ? 'border-primary bg-primary/10'
                    : selectedId === masterPage.id
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-muted-foreground'
                }`}
              >
                <div className="flex select-none items-center justify-between text-detail text-muted-foreground">
                  <span>{t.pageHeader}{pageModelName}</span>
                  {/* The zoom of the page is taken off: 24px at every zoom */}
                  <div style={{ zoom: 1 / zoom }} className="flex items-center gap-1 text-detail">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddElement('Label', { parentId: masterPage.id, slotName: 'pageHeader', text: t.newHeaderText });
                      }}
                      className="h-6 cursor-pointer whitespace-nowrap rounded-control px-1.5 hover:bg-fill hover:text-foreground"
                    >
                      +{t.canvasTypes.Label}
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
                      className="h-6 cursor-pointer whitespace-nowrap rounded-control px-1.5 hover:bg-fill hover:text-foreground"
                    >
                      {t.addPageNum}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddElement('AutoText', { parentId: masterPage.id, slotName: 'pageHeader', text: 'total-page' });
                      }}
                      title={extraText().page.totalPages}
                      className="h-6 cursor-pointer whitespace-nowrap rounded-control px-1.5 hover:bg-fill hover:text-foreground"
                    >
                      {extraText().page.addTotal}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onNewPage(masterPage.id);
                      }}
                      title={extraText().page.menu}
                      className="h-6 cursor-pointer whitespace-nowrap rounded-control px-1.5 hover:bg-fill hover:text-foreground"
                    >
                      {extraText().page.button}
                    </button>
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
                        onResize={resizeElement}
                        onPickImage={pickImage}
                        onResizeColumns={resizeColumns}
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
              className="flex-1 space-y-4"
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
                  onResize={resizeElement}
                  onPickImage={pickImage}
                  onResizeColumns={resizeColumns}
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
                <div className="rounded border border-dashed border-border py-12 text-center text-dense text-muted-foreground">
                  {t.emptyBody}
                </div>
              )}
            </div>

            {/* Master Page Footer Region */}
            {masterPage && (
              <div
                data-tour="master-footer"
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
                title={`${t.masterPage} #${masterPage.id}`}
                className={`mt-6 rounded-sm border border-dashed px-2 py-0.5 transition ${
                  dropIndicator?.targetId === masterPage.id && dropIndicator.slotName === 'pageFooter'
                    ? 'border-primary bg-primary/10'
                    : 'border-border hover:border-muted-foreground'
                }`}
              >
                <div className="flex select-none items-center justify-between text-detail text-muted-foreground">
                  <span>{t.pageFooter}{pageModelName}</span>
                  {/* The zoom of the page is taken off: 24px at every zoom */}
                  <div style={{ zoom: 1 / zoom }} className="flex items-center gap-1 text-detail">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddElement('Label', { parentId: masterPage.id, slotName: 'pageFooter', text: t.newFooterText });
                      }}
                      className="h-6 cursor-pointer whitespace-nowrap rounded-control px-1.5 hover:bg-fill hover:text-foreground"
                    >
                      +{t.canvasTypes.Label}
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
                      className="h-6 cursor-pointer whitespace-nowrap rounded-control px-1.5 hover:bg-fill hover:text-foreground"
                    >
                      {t.addPageNum}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddElement('AutoText', { parentId: masterPage.id, slotName: 'pageFooter', text: 'total-page' });
                      }}
                      title={extraText().page.totalPages}
                      className="h-6 cursor-pointer whitespace-nowrap rounded-control px-1.5 hover:bg-fill hover:text-foreground"
                    >
                      {extraText().page.addTotal}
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
                        onResize={resizeElement}
                        onPickImage={pickImage}
                        onResizeColumns={resizeColumns}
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

      {/* Laid over the canvas: nothing moves under the pointer, and popovers opened from the bar do not hide it */}
      {format.error && (
        <div className="relative z-20 h-0 shrink-0">
          <div role="alert" className="absolute inset-x-0 bottom-0 bg-background">
            <button type="button" className="block w-full cursor-pointer border-t border-border bg-destructive/10 px-3 py-1 text-left text-dense text-destructive" title={format.error} onClick={format.dismiss}>
              {t.fmt.failed}
              {format.error}
            </button>
          </div>
        </div>
      )}

      {/* Drag handle to resize ROM Inspector */}
      <div
        onPointerDown={(e) => {
          if (!propertiesOpen) return;
          const startH = (e.currentTarget.nextElementSibling as HTMLElement).offsetHeight;
          const maxH = Math.min(560, e.currentTarget.parentElement!.clientHeight - 120);
          startDrag(e, (_, dy) => {
            const next = Math.max(150, Math.min(maxH, startH - dy));
            localStorage.setItem(PROPERTIES_HEIGHT_KEY, String(next));
            setInspectorHeight(next);
          });
        }}
        className={cn('h-1 shrink-0 touch-none border-t border-border', propertiesOpen && 'cursor-row-resize transition-colors hover:bg-primary')}
      />

      <div style={{ height: focusProperties ? '55%' : propertiesOpen ? inspectorHeight : undefined }} className="max-h-[70%] shrink-0 min-h-0">
        <RomInspector
          open={focusProperties || propertiesOpen}
          onToggle={() => {
            setPropertiesOpen(!propertiesOpen);
            localStorage.setItem('birt-studio-properties-open', propertiesOpen ? 'off' : 'on');
          }}
          inspector={inspector}
          kind={selectedNode ? kindOf(t, selectedNode) : inspector ? typeName(t, inspector.type) : ''}
          t={t}
          onSetProperty={onSetProperty}
          onMutateStructure={onMutateStructure}
          onSendReference={onSendReference}
          styles={[...report.styles.map((s) => s.name ?? ''), ...(report.cssStyles ?? []).map((s) => s.name)]}
          onEditStyle={(name) => {
            const style = report.styles.find((s) => s.name === name);
            if (style) setStyleWindow({ style, target: null });
          }}
          canEditStyle={(name) => report.styles.some((s) => s.name === name)}
          onNewStyle={() => setStyleWindow({ style: null, target: selectedNode })}
          onSelectSource={(id) => onSelect(id)}
        />
      </div>
      </div>

      {/* Right-click Context Menu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title={`${kindOf(t, contextMenu.node)} #${contextMenu.node.id}${contextMenu.node.displayLabel ? ` · ${contextMenu.node.displayLabel}` : ''}`}
          items={buildContextMenuItems(contextMenu.node)}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* Live & Offline Mock Data Preview Modal */}
      {previewDataSet && (
        <DataPreviewModal
          dataSet={previewDataSet}
          database={readsDatabase(report, previewDataSet)}
          params={keptParams(report.path, report.parameters)}
          t={t}
          onClose={() => setPreviewDataSetId(null)}
        />
      )}

      {styleWindow && (
        <StyleDialog
          key={styleWindow.style?.id ?? 'new'}
          style={styleWindow.style}
          target={styleWindow.target}
          targetLabel={styleWindow.target ? `${kindOf(t, styleWindow.target)} #${styleWindow.target.id}` : ''}
          t={t}
          onSaved={onReportEdited}
          onClose={() => setStyleWindow(null)}
        />
      )}
      {cssWindow && <CssImportDialog t={t} onImported={onReportEdited} onClose={() => setCssWindow(false)} />}

      {textBlock && <TextBlockDialog node={textBlock} run={format.run} onClose={() => setTextBlock(null)} t={t} />}

      {/* Table Data Workbench Modal */}
      {workbenchTable && (
        <TableDataWorkbench
          table={workbenchTable}
          report={report}
          t={t}
          onClose={() => setWorkbenchTableId(null)}
          onBindTableColumn={onBindTableColumn}
          onManageTableGroup={onManageTableGroup}
          onSetDataSet={(id, name) => onSetProperty(id, 'dataSet', name)}
          onMutateStructure={onMutateStructure}
        />
      )}
    </div>
    </ListParts.Provider>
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
  tabbable,
}: {
  tabbable?: boolean;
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
  const childEntries = slotChildEntries(node, (c) => nodeMatchesFilter(c, filter));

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
  const isDraggable = canMove(node) && Boolean(onDragStartNode);
  const { custom, fallback } = getNodeLabel(node);
  // Rows and cells look alike: their first content tells them apart
  const hint = custom ? '' : node.type === 'Row' || node.type === 'Cell' ? firstContent(node) || t.emptyCell : !fallback && node.type !== 'Chart' ? node.dataSet : '';
  const columnEntries = childEntries.filter((entry) => entry.child.type === 'Column');
  const [columnsOpen, setColumnsOpen] = useState(false);
  useEffect(() => {
    if (selectedId != null && columnEntries.some((entry) => entry.child.id === selectedId)) setColumnsOpen(true);
  }, [selectedId]);
  const expanded = childEntries.length > 0 ? open || Boolean(filter) : undefined;

  const isDropBefore = dropIndicator?.targetId === node.id && dropIndicator.mode === 'before';
  const isDropAfter = dropIndicator?.targetId === node.id && dropIndicator.mode === 'after';
  const isDropInside = dropIndicator?.targetId === node.id && dropIndicator.mode === 'inside';

  return (
    <div>
      <TreeRow
        data-element-id={node.id}
        depth={depth}
        selected={isSelected}
        {...(tabbable ? { tabIndex: 0 } : {})}
        expanded={expanded}
        onToggle={() => setOpen((v) => !v)}
        icon={typeIcon(node.type)}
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
            canMove(node) &&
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
            canMove(node) &&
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
        title={`${kindOf(t, node)} #${node.id}${custom || fallback ? ` · ${custom || fallback}` : ''}`}
        className={cn(
          'group',
          isDropBefore && 'border-t-2 border-primary',
          isDropAfter && 'border-b-2 border-primary',
          isDropInside && 'bg-primary/15 ring-1 ring-primary',
          dragId === node.id && 'opacity-40',
        )}
        label={
          isEditing ? (
            <span className="flex min-w-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
              <input
                autoFocus
                type="text"
                aria-label={t.rename}
                value={editDraft}
                onChange={(e) => onEditChange(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === 'Enter') onCommitRename(node.id);
                  if (e.key === 'Escape') onCancelRename();
                }}
                onBlur={() => onCommitRename(node.id)}
                className="min-w-0 flex-1 rounded border border-primary bg-field px-1 text-dense text-foreground focus:outline-none"
              />
              <button
                type="button"
                aria-label={t.rename}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onCommitRename(node.id);
                }}
                className="text-success"
              >
                <Check className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label={t.cancel}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onCancelRename();
                }}
                className="text-muted-foreground hover:text-destructive"
              >
                <X className="size-3.5" />
              </button>
            </span>
          ) : (
            <>
              {custom || fallback || kindOf(t, node)}
              {hint && <span className="ml-1.5 text-muted-foreground">{hint}</span>}
            </>
          )
        }
        meta={
          !isEditing && (
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onStartRename(node);
                }}
                className="hidden cursor-pointer rounded hover:text-link group-hover:inline-flex"
                title={t.rename}
                aria-label={t.rename}
              >
                <Pencil className="size-3" />
              </button>
              {slotLabel && <span className="group-hover:hidden">{bandName(t, slotLabel)}</span>}#{node.id}
            </span>
          )
        }
      />

      {(open || filter) && childEntries.length > 0 && (
        <div role="group" className="space-y-px pt-px">
          {[...childEntries.filter((entry) => entry.child.type !== 'Column'), null, ...(columnsOpen || filter ? columnEntries : [])].map((entry) => {
            if (!entry) {
              return (
                columnEntries.length > 0 && (
                  <TreeRow
                    key="columns"
                    depth={depth + 1}
                    icon={typeIcon('Column')}
                    label={t.treeColumns}
                    meta={columnEntries.length}
                    expanded={columnsOpen || Boolean(filter)}
                    onToggle={() => setColumnsOpen((v) => !v)}
                    onClick={() => setColumnsOpen((v) => !v)}
                  />
                )
              );
            }
            const { child, slotName, rawSlotName, indexInSlot } = entry;
            return (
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
              depth={depth + (child.type === 'Column' ? 2 : 1)}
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
          );
          })}
        </div>
      )}
    </div>
  );
}

function SidebarFilter({ value, onChange, placeholder, title }: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  title?: string;
}) {
  return (
    <div className="relative mx-2 my-2 shrink-0">
      <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        title={title}
        className="h-[30px] pl-8"
      />
    </div>
  );
}

function ResourceSubGroup({
  title,
  icon,
  nodes,
  actions,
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
  actions?: React.ReactNode;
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
      <div className="flex items-center">
      <TreeRow
        depth={0}
        className="min-w-0 flex-1"
        expanded={open}
        onToggle={() => setOpen((v) => !v)}
        onClick={() => setOpen((v) => !v)}
        icon={icon}
        label={title}
        meta={nodes.length}
      />
      {actions}
      </div>
      {open &&
        nodes.map((n) => (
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
  );
}

/** One part of a list: items and columns can be dropped in it, also when it is empty. */
function ListBand({ listId, band, owner, slotName, empty, dragId, canDropOn, onDropMove, t, children }: {
  listId: number;
  band: string;
  owner: number;
  slotName: string;
  empty: boolean;
  dragId: number | null;
  canDropOn: (sourceId: number | null, targetId: number) => boolean;
  onDropMove: (sourceId: number, targetParentId: number, slotName: string | undefined, position?: number) => void;
  t: Messages;
  children: React.ReactNode;
}) {
  const parts = useContext(ListParts);
  const [over, setOver] = useState(false);
  const label = t.styling.insertIn.replace('{band}', () => bandName(t, band));
  const accepts = (e: React.DragEvent) => isColumnDrag(e) || (dragId != null && canDropOn(dragId, owner));
  return (
    <div
      data-list-band={`${owner}:${slotName}`}
      onDragOver={(e) => {
        if (!accepts(e)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = isColumnDrag(e) ? 'copy' : 'move';
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        if (!accepts(e)) return;
        e.preventDefault();
        e.stopPropagation();
        const col = isColumnDrag(e) ? parseDraggedColumn(e) : null;
        if (col) parts?.dropColumn(listId, col, owner, slotName);
        else if (dragId != null) onDropMove(dragId, owner, slotName);
      }}
      className={cn('border-t border-dashed border-border-soft p-1', over && 'bg-primary/10 outline-1 -outline-offset-1 outline-primary')}
    >
      <div className="flex h-6 items-center gap-1 font-sans text-detail text-muted-foreground">
        <span className="truncate">{bandName(t, band)}</span>
        {parts && (
          // A click in the menu must not select the list behind it
          <span className="flex" onClick={(e) => e.stopPropagation()}>
            <Menu
              align="start"
              entries={parts.entries(owner, slotName)}
              trigger={<IconButton label={label} className="size-5"><Plus aria-hidden /></IconButton>}
            />
          </span>
        )}
      </div>
      {children}
      {empty && <div className="rounded-control border border-dashed border-border-soft px-2 py-1 font-sans text-detail italic text-muted-foreground">{t.styling.emptyBand}</div>}
    </div>
  );
}

const cssLength = (value?: string | null) => (value?.trim().endsWith('%') ? value : (lengthToPx(value) ?? undefined));

function ImageCanvasBox({
  node,
  renderVersion,
  ring,
  t,
  onPick,
  onClick,
  onContextMenu,
}: {
  node: ElementNode;
  renderVersion: number;
  t: Messages;
  onPick: (picture: { name: string; data: string }) => Promise<unknown>;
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

  // The PDF prints a picture at the density written in its file, which browsers ignore
  const [dpi, setDpi] = useState(96);
  useEffect(() => {
    setDpi(96);
    if (!imgSrc?.startsWith('/')) return;
    let gone = false;
    fetch(imgSrc)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((data) => !gone && data && setDpi(imageDpi(new Uint8Array(data)) ?? 96))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [imgSrc]);
  const [pixels, setPixels] = useState(0);

  return (
    <div
      onClick={onClick}
      onContextMenu={onContextMenu}
      style={birtToCss(node.style)}
      className={`inline-flex items-center gap-1.5 cursor-pointer text-xs ${
        imgSrc && !broken
          ? 'p-0.5 bg-transparent'
          : 'px-2.5 py-2 bg-fill border border-border text-muted-foreground'
      } ${ring}`}
    >
      {imgSrc && !broken ? (
        <img
          src={imgSrc}
          alt={node.displayLabel || node.imageName || 'BIRT Image'}
          onError={() => setBroken(true)}
          onLoad={(e) => setPixels(e.currentTarget.naturalWidth)}
          style={{
            width: cssLength(node.width) ?? (node.height ? undefined : pixels ? (pixels * 96) / dpi : undefined),
            height: cssLength(node.height),
          }}
          className="max-w-full"
        />
      ) : (
        <>
          <ImageIcon className="size-4" />
          <span className="truncate max-w-[200px]">{node.displayLabel || node.imageName || node.uri || 'Image'}</span>
          {!node.imageName && !node.uri && node.source !== 'expr' && <ImagePicker t={t} onPick={onPick} />}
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
  onResize,
  onPickImage,
  onResizeColumns,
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
  /** Resolves to false when the size is refused */
  onResize: (id: number, name: 'width' | 'height', value: string) => Promise<boolean>;
  onPickImage: (id: number, picture: { name: string; data: string }) => Promise<unknown>;
  onResizeColumns: (widths: { id: number; width: string }[]) => Promise<boolean>;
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
  const isDraggable = canMove(node) && !isInlineEditing;
  const isDropBefore = dropIndicator?.targetId === node.id && dropIndicator.mode === 'before';
  const isDropAfter = dropIndicator?.targetId === node.id && dropIndicator.mode === 'after';

  const ring = `${
    isSelected ? 'outline-2 -outline-offset-2 outline-primary relative' : 'hover:outline-1 hover:-outline-offset-1 hover:outline-primary/60 relative'
  } ${isDropBefore ? 'border-t-2 border-t-primary' : ''} ${isDropAfter ? 'border-b-2 border-b-primary' : ''} ${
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
      className="pointer-events-none absolute right-0 top-0 h-2.5 w-2.5 rounded-bl bg-warning/10 p-px text-warning"
    />
  ) : null;
  const tip = (...lines: (string | false | null | undefined)[]) => [...lines, visibilityNote].filter(Boolean).join('\n\n');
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

  // What the items inside need too
  const inner = {
    selectedId, inlineEditId, inlineDraft, dragId, dropIndicator, columnDropTarget, renderVersion, zoom, t, onSelect,
    onStartInlineEdit, onInlineChange, onCommitInlineEdit, onCancelInlineEdit, onResize, onPickImage, onResizeColumns, onDragStartNode,
    onDragEndNode, onSetDropIndicator, onSetColumnDropTarget, onDropColumn, onOpenTableWorkbench, canDropOn, onDropMove, onContextMenuNode,
  };

  if (node.type === 'List') {
    const bands = listBands(node);
    return (
      <div
        {...dragProps}
        onClick={handleClick}
        onContextMenu={handleContext}
        title={tip(`${kindOf(t, node)}${node.displayLabel ? ` · ${node.displayLabel}` : ''} #${node.id}`, node.dataSet && `[${node.dataSet}]`)}
        style={boxStyle}
        className={`min-w-0 cursor-pointer border border-dashed border-border ${ring}`}
      >
        {visibilityMark}
        <div className="truncate px-1 text-detail text-muted-foreground">
          {kindOf(t, node)} #{node.id}{node.displayLabel ? ` · ${node.displayLabel}` : ''}{node.dataSet ? ` [${node.dataSet}]` : ''}
        </div>
        {bands.map(({ band, rows, parentId: owner, slotName }, i) => (
          <ListBand key={`${band}-${i}`} listId={node.id} band={band} owner={owner} slotName={slotName} empty={!rows.length} dragId={dragId} canDropOn={canDropOn} onDropMove={onDropMove} t={t}>
            {rows.map((child, at) => (
              <CanvasNode key={child.id} {...inner} node={child} parentId={owner} parentSlotName={slotName} indexInParent={at} enclosingTableId={node.id} />
            ))}
          </ListBand>
        ))}
      </div>
    );
  }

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

    // The border follows the pointer: the sizes are shown while dragging and saved on release
    function startColumnResize(index: number, e: React.PointerEvent<HTMLElement>) {
      e.stopPropagation();
      const table = e.currentTarget.closest('table');
      const cols = table?.querySelectorAll<HTMLElement>(':scope > colgroup > col');
      if (!cols) return;
      const screen = Array.from(cols, (c) => c.getBoundingClientRect().width);
      const before = Array.from(cols, (c) => c.style.width);
      const restore = () => cols.forEach((c, i) => (c.style.width = before[i]));
      let drag: ReturnType<typeof columnDrag> = null;
      startDrag(
        e,
        (dx) => {
          drag = columnDrag(columns, screen, index, dx, zoom);
          if (!drag) return restore();
          const { widths } = drag;
          const shares = columnPercents(widths);
          cols.forEach((c, i) => (c.style.width = shares ? `${shares[i]}%` : widths[i] || ''));
        },
        () => {
          if (drag) onResizeColumns(drag.changes).then((saved) => saved || restore());
          else restore();
        },
      );
    }

    function startRowResize(row: ElementNode, e: React.PointerEvent<HTMLElement>) {
      e.stopPropagation();
      const tr = e.currentTarget.closest('tr');
      if (!tr) return;
      const startH = tr.getBoundingClientRect().height;
      const before = tr.style.height;
      let height: string | null = null;
      startDrag(
        e,
        (_, dy) => {
          const endH = Math.max(10, startH + dy);
          height = Math.abs(endH - startH) >= 3 ? `${Math.round(endH / zoom)}px` : null;
          tr.style.height = height ?? before;
        },
        () => {
          if (height) onResize(row.id, 'height', height).then((saved) => saved || (tr.style.height = before));
        },
      );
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
          data-element-id={row.id}
          className={`${selectedId === row.id ? 'outline-2 outline-primary' : ''} ${row.hidden ? 'opacity-40' : ''}`}
        >
          {cells.map((cell, cellIdx) => {
            const cellStartCol = starts[cellIdx];
            const span = Math.max(1, cell.colSpan || 1);
            // A column has no box of its own on the page: its cells show the selection
            const inSelectedColumn = columns.slice(cellStartCol, cellStartCol + span).some((c) => c.id === selectedId);
            // Only a border that follows the pointer gets a handle: the table's outer edge stays put,
            // a merged cell's width is not the width of one column, and a repeated column has no border of its own
            const colHandle = span === 1 && columns[cellStartCol + 1] && columns[cellStartCol + 1].id !== columns[cellStartCol].id ? columns[cellStartCol] : undefined;
            const conditionalCol = columns[cellStartCol]?.visibilitySummary;
            const cellTag = `${bandLabel ? `${bandLabel} · ` : ''}${cell.displayLabel || `${kindOf(t, cell)} #${cell.id}`}${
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
                  border: '1px dashed var(--border)',
                  padding: '6px',
                  verticalAlign: 'top',
                  ...birtToCss(cell.style),
                  ...(conditionalCol ? { boxShadow: 'inset 0 2px 0 var(--warning)' } : {}),
                }}
                className={`relative max-w-0 overflow-hidden cursor-pointer transition-colors ${
                  cellColumnDrop
                    ? 'bg-success/15 outline-2 outline-success'
                    : cellDropInside
                      ? 'bg-primary/15 outline-2 outline-primary'
                      : selectedId === cell.id
                        ? 'outline-2 outline-primary'
                        : inSelectedColumn
                          ? 'outline-2 -outline-offset-2 outline-primary bg-primary/10'
                        : 'hover:bg-primary/5'
                }`}
              >
                {cellColumnDrop && (
                  <span className="pointer-events-none absolute right-0 top-0 z-10 max-w-full truncate rounded-bl bg-success px-1 font-sans text-[8px] font-semibold text-paper">
                    {t.dropToBindColumn}
                  </span>
                )}
                {isEmptyRow && cellIdx === 0 && bandLabel && (
                  <span className="absolute inset-0 px-1 truncate text-[9px] leading-4 font-sans font-normal text-muted-foreground pointer-events-none">
                    {bandLabel}
                  </span>
                )}
                {cell.hidden && (
                  <EyeOff
                    aria-label={t.canvasCellHidden}
                    className="pointer-events-none absolute left-0 top-0 h-2.5 w-2.5 rounded-br bg-warning/10 p-px text-warning"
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
                      {...inner}
                      enclosingTableId={activeTableId}
                    />
                  ))}
                </div>

                {/* Column width resize handle */}
                {colHandle && (
                  <div
                    onPointerDown={(e) => startColumnResize(cellStartCol, e)}
                    title={`${t.resizeColumn}${colHandle.width ? ` (${colHandle.width})` : ''}`}
                    className="absolute top-0 right-0 bottom-0 w-1.5 touch-none cursor-col-resize hover:bg-primary/50 transition"
                  />
                )}
                {/* Row height resize handle: the bottom of a cell spanning rows is not this row's border */}
                {(cell.rowSpan || 1) === 1 && (
                  <div
                    onPointerDown={(e) => startRowResize(row, e)}
                    title={`${t.resizeRow}${row.height ? ` (${row.height})` : ''}`}
                    className={`absolute left-0 bottom-0 h-1 touch-none cursor-row-resize hover:bg-primary/50 transition ${colHandle ? 'right-1.5' : 'right-0'}`}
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
        title={tip(
          `${kindOf(t, node)}${titleLabel ? ` · ${titleLabel}` : ''} #${node.id}`,
          node.dataSet && `[${node.dataSet}]`,
          columns.length > 0 && `${columns.length} ${t.cols}`,
        )}
        style={node.type === 'Table' || !isNested ? { marginTop: (node.type === 'Table' ? 20 : 12) / zoom, paddingTop: 8 / zoom } : undefined}
        className={`min-w-0 border border-dashed border-border ${
          isTableDirectColumnDrop ? 'relative outline-2 outline-success bg-success/10' : ring
        }`}
      >
        {visibilityMark}
        {/* Nested grids stay bare, like on paper; tables keep a one-line bar */}
        {(node.type === 'Table' || !isNested) && (
          // The name of the block sits on its top border
          // The zoom of the page is taken off, so that it can be read and clicked at every zoom
          <div style={{ zoom: 1 / zoom }} className="absolute inset-x-2 bottom-full -mb-2 flex select-none items-center gap-1.5 font-mono text-detail font-normal text-muted-foreground @container">
            <span className="truncate bg-paper px-1 leading-4">
              {kindOf(t, node)}
              <span className="hidden @3xs:inline"> #{node.id}</span>
              {titleLabel ? ` · ${titleLabel}` : ''}
              <span className="hidden @xs:inline">{node.dataSet ? ` [${node.dataSet}]` : ''}</span>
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
                aria-label={t.dataAndGroups}
                className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-primary px-2.5 font-sans text-detail font-semibold text-primary-foreground shadow-float hover:brightness-110"
              >
                <FolderTree className="size-3.5" />
                <span className="hidden @[15rem]:inline">{t.dataAndGroups}</span>
              </button>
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
                {((starts) => b.rows.map((row, r) => renderRow(row, b.band === 'rows' ? null : bandName(t, b.band), starts[r])))(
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
        className={`px-0.5 cursor-pointer text-sm overflow-hidden break-words ${ring}`}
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
            className="w-full rounded border border-primary bg-field px-1 py-0.5 text-foreground focus:outline-none"
          />
        ) : (
          node.text ? <span data-spelled>{node.text}</span> : <span className="italic text-muted-foreground">{t.canvasEmptyLabel}</span>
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
          if (node.type === 'Text' || node.type === 'TextData' || translationKey(node) != null) {
            e.stopPropagation();
            onStartInlineEdit(node);
          }
        }}
        title={tip(node.bindingHint, node.text, node.type === 'Text' || node.type === 'TextData' || translationKey(node) != null ? t.dblClickEditHint : null)}
        style={boxStyle}
        className={`px-0.5 cursor-pointer text-xs ${isInlineEditing ? '' : 'whitespace-pre-line break-words'} ${ring}`}
      >
        {visibilityMark}
        {isInlineEditing ? (
          <textarea
            autoFocus
            rows={translationKey(node) == null ? 3 : 1}
            value={inlineDraft}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onInlineChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || translationKey(node) != null)) onCommitInlineEdit(node);
              if (e.key === 'Escape') onCancelInlineEdit();
            }}
            onBlur={() => onCommitInlineEdit(node)}
            className="w-full rounded border border-primary bg-field px-1.5 py-1 font-mono text-xs text-foreground focus:outline-none"
          />
        ) : (
          segments.map((seg, i) =>
            seg.kind === 'text' ? (
              <span key={i} data-spelled>{seg.value}</span>
            ) : (
              <span key={i} title={seg.raw} className="inline-block max-w-full truncate border-b border-dotted border-link/50 align-bottom">
                {seg.label}
              </span>
            ),
          )
        )}
        {!isInlineEditing && segments.length === 0 && (
          <span className="italic text-muted-foreground">{t.canvasEmptyText}</span>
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
        className={`px-0.5 cursor-pointer text-xs truncate ${ring}`}
      >
        {visibilityMark}
        <span className="border-b border-dotted border-link/50">[{node.resultSetColumn || node.name || 'data'}]</span>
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
        className={`inline-flex cursor-pointer items-center gap-1 rounded-sm bg-fill px-1.5 font-mono text-xs text-muted-foreground ${ring}`}
      >
        <Hash className="size-3" />
        {node.autoTextType === 'total-page' ? extraText().page.totalPages : !node.autoTextType || node.autoTextType === 'page-number' ? t.canvasPageNumber : node.autoTextType}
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
          t={t}
          onPick={(picture) => onPickImage(node.id, picture)}
          onClick={handleClick}
          onContextMenu={handleContext}
        />
      </div>
    );
  }

  if (node.type === 'ExtendedItem' || node.type === 'Chart') {
    return (
      <div
        {...dragProps}
        onClick={handleClick}
        onContextMenu={handleContext}
        className={`flex cursor-pointer items-center gap-2 px-2 py-3 text-xs text-muted-foreground ${ring}`}
      >
        <PieChart className="size-4" />
        <span>{node.displayLabel || kindOf(t, node)}</span>
        <span className="font-mono">#{node.id}</span>
      </div>
    );
  }

  // The parts of a crosstab are in the structure only: its box shows that one of them is selected
  const holdsSelection = !isSelected && selectedId != null && isDescendant(node, selectedId);
  return (
    <div
      {...dragProps}
      onClick={handleClick}
      onContextMenu={handleContext}
      className={`cursor-pointer border border-border px-2 py-1 text-xs ${holdsSelection ? 'relative outline-2 -outline-offset-2 outline-dashed outline-primary' : ring}`}
    >
      {kindOf(t, node)} #{node.id} {node.displayLabel || node.name || ''}
    </div>
  );
}

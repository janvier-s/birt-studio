import { createContext, Fragment, useContext, useEffect, useState } from 'react';
export const CanvasDarkContext = createContext(false);
import { startDrag } from '../../lib/drag';
import { EyeOff, FolderTree, Hash, Image as ImageIcon, PieChart, Plus } from 'lucide-react';
import { extraText } from '../../lib/extra-text';
import type { DraggedColumnData, ElementNode } from '../../types';
import type { Messages } from '../../i18n';
import {
  columnDrag,
  columnPercents,
  expandColumns,
  lengthToPx,
  listBands,
  orderTableBands,
  parseTextContent,
  birtToCss,
  cellStartColumns,
  translationKey,
} from '../../lib/canvas';
import { imageDpi } from '../../lib/image-dpi';
import { canMove, isDescendant } from '../../lib/report-tree';
import { ImagePicker } from '../ImagePicker';
import { IconButton } from '../ui/icon-button';
import { Menu, type MenuEntry } from '../ui/menu';
import { cn } from '../../lib/cn';
import { bandName, kindOf } from './OutlineTree';
import { WidthWarning } from './WidthWarning';
import type { DropIndicator } from './drop-indicator';

/** What the parts of a list on the canvas can do: insert an item, take a column */
export const ListParts = createContext<{
  entries: (parentId: number, slotName: string) => MenuEntry[];
  dropColumn: (listId: number, col: DraggedColumnData, parentId: number, slotName: string) => void;
} | null>(null);

export interface ColumnDropTarget {
  tableId: number;
  cellId?: number;
}

export function isColumnDrag(e: React.DragEvent): boolean {
  return Array.from(e.dataTransfer.types || []).includes('application/x-birt-column');
}

export function parseDraggedColumn(e: React.DragEvent): DraggedColumnData | null {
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

/** One part of a list: items and columns can be dropped in it, also when it is empty. */
export function ListBand({ listId, band, owner, slotName, empty, marked, dragId, canDropOn, onDropMove, t, children }: {
  listId: number;
  band: string;
  owner: number;
  slotName: string;
  empty: boolean;
  /** A picture file held over the page would go here */
  marked: boolean;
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
      className={cn('border-t border-dashed border-border-soft p-1', (over || marked) && 'bg-primary/10 outline-1 -outline-offset-1 outline-primary')}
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

export function ImageCanvasBox({
  node,
  renderVersion,
  trusted,
  ring,
  t,
  background = '#ffffff',
  onPick,
  onClick,
  onContextMenu,
}: {
  node: ElementNode;
  renderVersion: number;
  trusted?: boolean;
  t: Messages;
  background?: string;
  onPick: (picture: { name: string; data: string }) => Promise<unknown>;
  ring: string;
  onClick: (e: React.MouseEvent) => void;
  onContextMenu: (e: React.MouseEvent) => void;
}) {
  const dark = useContext(CanvasDarkContext);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [node.id, node.imageName, node.uri, node.source, renderVersion]);

  const imgSrc =
    node.source === 'url' && node.uri?.startsWith('http')
      ? (trusted ? node.uri : null)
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
      style={birtToCss(node.style, dark, background)}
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

export function CanvasNode({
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
  trusted,
  background = '#ffffff',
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
  trusted?: boolean;
  /** Effective background behind this node, to pick a readable text colour on a dark page */
  background?: string;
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
  const dark = useContext(CanvasDarkContext);
  const ownBackground = node.style?.backgroundColor || background;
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
    ...birtToCss(node.style, dark, background),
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
    selectedId, inlineEditId, inlineDraft, dragId, dropIndicator, columnDropTarget, renderVersion, trusted, background: ownBackground, zoom, t, onSelect,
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
          <ListBand key={`${band}-${i}`} listId={node.id} band={band} owner={owner} slotName={slotName} empty={!rows.length} marked={dropIndicator?.targetId === owner && dropIndicator.slotName === slotName} dragId={dragId} canDropOn={canDropOn} onDropMove={onDropMove} t={t}>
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
      const rowBg = row.style?.backgroundColor || ownBackground;
      return (
        <tr
          key={row.id}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(row.id);
          }}
          onContextMenu={(e) => onContextMenuNode(e, row)}
          style={birtToCss(row.style, dark, ownBackground)}
          title={row.hidden ? t.canvasAlwaysHidden : undefined}
          data-element-id={row.id}
          className={`${selectedId === row.id ? 'outline-2 outline-primary' : ''} ${row.hidden ? 'opacity-40' : ''}`}
        >
          {cells.map((cell, cellIdx) => {
            const cellBg = cell.style?.backgroundColor || rowBg;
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
                  ...birtToCss(cell.style, dark, rowBg),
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
                      background={cellBg}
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
        <WidthWarning id={node.id} zoom={zoom} />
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
                data-table-badge
                title={t.workbenchTitle}
                aria-label={t.dataAndGroups}
                className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-primary px-1.5 @[24rem]:px-2.5 font-sans text-detail font-semibold text-primary-foreground shadow-float hover:brightness-110"
              >
                <FolderTree className="size-3.5" />
                <span className="hidden @[24rem]:inline">{t.dataAndGroups}</span>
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
            style={birtToCss(node.style, dark, background)}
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
        style={birtToCss(node.style, dark, background)}
        className={`inline-flex cursor-pointer items-center gap-1 rounded-sm bg-fill px-1.5 font-mono text-xs text-muted-foreground ${ring}`}
      >
        <Hash className="size-3" />
        {node.autoTextType === 'total-page' ? extraText().page.totalPages : !node.autoTextType || node.autoTextType === 'page-number' ? t.canvasPageNumber : node.autoTextType}
      </div>
    );
  }

  if (node.type === 'Image') {
    const takesPicture = dropIndicator?.targetId === node.id && dropIndicator.mode === 'inside';
    return (
      <div {...dragProps} className={cn('inline-block', takesPicture && 'relative bg-primary/15 outline-2 outline-primary')}>
        {takesPicture && (
          <span className="pointer-events-none absolute left-0 top-0 z-10 whitespace-nowrap rounded-br bg-primary px-1 font-sans text-detail font-semibold text-primary-foreground">
            {t.dropToReplaceImage}
          </span>
        )}
        <ImageCanvasBox
          node={node}
          renderVersion={renderVersion}
          trusted={trusted}
          background={background}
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

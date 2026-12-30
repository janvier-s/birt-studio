import { createContext, useContext, useEffect, useState } from 'react';
import {
  AlignLeft,
  Braces,
  Check,
  Columns3,
  Database,
  FileText,
  Grid3x3,
  Hash,
  Image as ImageIcon,
  List,
  Pencil,
  Palette,
  PieChart,
  Rows2,
  Search,
  Server,
  SlidersHorizontal,
  Square,
  Table,
  Tag,
  X,
} from 'lucide-react';
import type { ElementNode } from '../../types';
import type { Messages } from '../../i18n';
import { shownText } from '../../lib/canvas';
import { canMove, findNodeInList, slotChildEntries } from '../../lib/report-tree';
import { Input } from '../ui/field';
import { firstContent, firstKind, typeName } from '../../lib/element-name';
import { TreeRow } from '../ui/tree-row';
import { cn } from '../../lib/cn';
import type { DropIndicator } from './drop-indicator';
import { useIsHovered } from '../../lib/hover';
import type { Note } from '../../lib/annotations';
import { Pin } from '../PdfNotes';

/** What the rows of the outline show besides the main selection */
export const OutlineMarks = createContext<{
  selected: ReadonlySet<number>;
  /** Where the thing looked for is used */
  used: ReadonlySet<number>;
  notes: ReadonlyMap<number, Note[]>;
}>({ selected: new Set(), used: new Set(), notes: new Map() });

export function getNodeLabel(node: ElementNode): { custom: string | null; fallback: string } {
  const custom = node.displayLabel || node.name || node.comments || null;
  const fallback =
    shownText(node).slice(0, 40) ||
    (node.resultSetColumn ? `[${node.resultSetColumn}]` : '') ||
    (node.autoTextType ? `[${node.autoTextType}]` : '') ||
    '';
  return { custom, fallback };
}

export function nodeMatchesFilter(node: ElementNode, q: string): boolean {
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

export const kindOf = (t: Messages, node: ElementNode) => typeName(t, node.type, node.extensionName);

/** "group header" and the like, in the language of the interface */
export const bandName = (t: Messages, band: string) => t.canvasBands[band] || band;

/** Up and down move between the rows of a tree */
export function onTreeArrows(e: React.KeyboardEvent<HTMLElement>) {
  if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || (e.target as HTMLElement).tagName === 'INPUT') return;
  const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"]'));
  const next = rows[rows.indexOf(e.target as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1)];
  if (!next) return;
  e.preventDefault();
  next.focus();
}

export function BodyTreeNode({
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
  onCommitRename: (id: number, explicit?: boolean) => void;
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

  const marks = useContext(OutlineMarks);
  const notes = marks.notes.get(node.id);
  const isHovered = useIsHovered(node.id, 'canvas');
  const isUsed = marks.used.has(node.id);
  // The use looked for may be in a closed branch
  useEffect(() => {
    if (marks.used.size && [...marks.used].some((id) => id !== node.id && findNodeInList([node], id))) setOpen(true);
  }, [marks.used]);

  const isSelected = selectedId === node.id || marks.selected.has(node.id);
  const isEditing = editingId === node.id;
  const isDraggable = canMove(node) && Boolean(onDragStartNode);
  const { custom, fallback } = getNodeLabel(node);
  // Rows and cells look alike: their first content tells them apart
  const hint = custom ? '' : node.type === 'Row' || node.type === 'Cell' ? firstContent(node) || firstKind(t, node) || t.emptyCell : !fallback && node.type !== 'Chart' ? node.dataSet : '';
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
          isUsed && 'ring-1 ring-inset ring-warning bg-warning/15',
          isHovered && 'outline-1 -outline-offset-1 outline-dashed outline-primary',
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
                  if (e.key === 'Enter') onCommitRename(node.id, true);
                  if (e.key === 'Escape') onCancelRename();
                }}
                onBlur={() => onCommitRename(node.id, false)}
                className="min-w-0 flex-1 rounded border border-primary bg-field px-1 text-dense text-foreground focus:outline-none"
              />
              <button
                type="button"
                aria-label={t.rename}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onCommitRename(node.id, true);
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
              {notes?.map((note) => <Pin key={note.id} n={note.n} state={note.state} by={note.by} className="h-3.5 min-w-3.5 px-0.5 font-sans text-[9px]" />)}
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

export function SidebarFilter({ value, onChange, placeholder, title }: {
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

export function ResourceSubGroup({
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
  onCommitRename: (id: number, explicit?: boolean) => void;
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

// Pure navigation over the report tree: find a node, its path, its parent slot, or the table around it.
// No React and no interface strings here, so these can be read and tested on their own.
import type { ElementNode, ReportSnapshot } from '../types';

export interface ParentContext {
  parentId: number;
  slotName: string;
  index: number;
  siblingCount: number;
}

export function findEnclosingTable(
  nodes: ElementNode[],
  targetId: number,
  currentTable: ElementNode | null = null,
): ElementNode | null {
  for (const n of nodes) {
    const nextTable = n.type === 'Table' || n.type === 'List' ? n : currentTable;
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
  'Chart',
  'List',
]);

/** What can be moved, copied and duplicated: not the parts of a crosstab */
export const canMove = (node: ElementNode) => DRAGGABLE_TYPES.has(node.type) && !node.fixed;

/** The elements from the top of the tree down to `id` */
export function findPath(nodes: ElementNode[], id: number): ElementNode[] | null {
  for (const n of nodes) {
    if (n.id === id) return [n];
    for (const s of n.slots || []) {
      const hit = findPath(s.children, id);
      if (hit) return [n, ...hit];
    }
  }
  return null;
}

export function findNodeInList(nodes: ElementNode[], id: number): ElementNode | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    for (const s of n.slots || []) {
      const hit = findNodeInList(s.children, id);
      if (hit) return hit;
    }
  }
  return null;
}

export function findNodeInReport(report: ReportSnapshot, id: number): ElementNode | null {
  return (
    findNodeInList(report.body, id) ||
    findNodeInList(report.masterPages, id) ||
    findNodeInList(report.dataSources, id) ||
    findNodeInList(report.dataSets, id) ||
    findNodeInList(report.cubes, id) ||
    findNodeInList(report.parameters, id) ||
    findNodeInList(report.styles, id)
  );
}

export function findParentContextInList(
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

export function findParentContext(report: ReportSnapshot, targetId: number): ParentContext | null {
  return (
    findParentContextInList(report.body, report.id, 'body', targetId) ||
    findParentContextInList(report.masterPages, report.id, 'pageSetup', targetId)
  );
}

export interface ChildEntry {
  child: ElementNode;
  rawSlotName: string;
  indexInSlot: number;
  slotName?: string;
}

const BAND_SLOTS = ['header', 'detail', 'footer', 'groups', 'pageHeader', 'pageFooter'];

/**
 * The children of a node to show in the tree, each with its real index in its slot. The index must be the real one
 * and not the one in the filtered list, or a drop in the tree while a filter is typed would land at the wrong place.
 */
export function slotChildEntries(node: ElementNode, matches: (child: ElementNode) => boolean): ChildEntry[] {
  return (node.slots || []).flatMap((s) =>
    s.children
      .map((child, indexInSlot) => ({ child, indexInSlot }))
      .filter((entry) => matches(entry.child))
      .map(({ child, indexInSlot }) => ({
        child,
        rawSlotName: s.name,
        indexInSlot,
        slotName: BAND_SLOTS.includes(s.name) ? s.name : undefined,
      })),
  );
}

export function isDescendant(root: ElementNode | null, targetId: number): boolean {
  if (!root) return false;
  if (root.id === targetId) return true;
  for (const s of root.slots || []) {
    for (const c of s.children) {
      if (isDescendant(c, targetId)) return true;
    }
  }
  return false;
}

/** Room before a row of the tree. Deep in tables the steps get shorter and never take more than a third: the name must stay readable. */
export function treeIndent(depth: number): string {
  return `min(${6 + Math.min(depth, 4) * 16 + Math.max(0, depth - 4) * 6}px, 34%)`;
}

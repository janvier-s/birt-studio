import type { BoundColumnInfo, DataSetColumn, ElementNode } from '../types';

// Not row._outer["X"], which reads the table around
const ROW_RE = /(?<![\w$.])row\s*\[\s*(["'])((?:(?!\1).)+)\1\s*\]/g;

const rowNames = (expression?: string | null) => Array.from((expression || '').matchAll(ROW_RE), (m) => m[2]);

/** The columns of the data set that expressions read with row["X"], while the table does not know X yet */
export function unboundColumns(expressions: string[], bound: BoundColumnInfo[], columns: DataSetColumn[]): DataSetColumn[] {
  const names = new Set(expressions.flatMap(rowNames).filter((name) => !bound.some((b) => b.name === name)));
  return columns.filter((c) => names.has(c.name));
}

export type BindingUse = ElementNode | 'binding' | 'group' | 'sort' | 'filter';

/** What still needs a linked column: the items that show it, then the other settings of the table that read it */
export function bindingUses(table: ElementNode, name: string): BindingUse[] {
  const uses: BindingUse[] = [];
  const walk = (node: ElementNode) => {
    for (const slot of node.slots || []) {
      for (const child of slot.children) {
        if (child.resultSetColumn === name) uses.push(child);
        // A table inside has columns of its own
        if (!child.boundDataColumns?.some((b) => b.name === name)) walk(child);
      }
    }
  };
  walk(table);
  const reads = (...expressions: (string | null | undefined)[]) => expressions.some((e) => rowNames(e).includes(name));
  if (table.boundDataColumns?.some((b) => b.name !== name && reads(b.expression, b.filterExpr))) uses.push('binding');
  if (table.tableGroups?.some((g) => reads(g.keyExpr))) uses.push('group');
  if (table.sortKeys?.some((s) => reads(s.key))) uses.push('sort');
  if (table.filterConds?.some((f) => reads(f.expr, f.value1, f.value2))) uses.push('filter');
  return uses;
}

/** A place for the item of a new column: an empty cell in the rows repeated for each record */
export function hasEmptyDetailCell(table: ElementNode): boolean {
  const rows = table.slots?.find((s) => s.name === 'detail')?.children ?? [];
  return rows.some((row) => row.slots?.some((s) => s.children.some((c) => c.type === 'Cell' && !c.slots?.some((x) => x.children.length > 0))));
}

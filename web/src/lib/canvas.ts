// Pure helpers behind the visual canvas (tested in scripts/tests/01d-canvas.test.mjs).
import type { CSSProperties } from 'react';
import { canvasFont } from './font-names.ts';
import { colorHex } from './format.ts';
import { hexToRgb, rgbToHsv } from './color-space.ts';
import { contrast } from './color.ts';

export type TextSegment =
  | { kind: 'text'; value: string }
  | { kind: 'expr'; label: string; raw: string };

const FIELD_RE = /(?:row|dataSetRow|params|vars)(?:\._outer)*\s*\[\s*["']([^"']+)["']\s*\]/g;

/** Short label for a BIRT JavaScript expression, e.g. `fmt(price)` or `translation | unitname`. */
export function summarizeExpression(expr: string): string {
  const src = expr.trim();
  const format = src.match(/Formatter\.format\(([^,]*)/);
  if (format) {
    const field = [...format[1].matchAll(FIELD_RE)][0]?.[1];
    if (field) return `fmt(${field})`;
  }
  const fields = [...new Set([...src.matchAll(FIELD_RE)].map((m) => m[1]))];
  if (fields.length === 0) {
    const flat = src.replace(/\s+/g, ' ');
    return flat.length > 40 ? `${flat.slice(0, 39)}…` : flat;
  }
  const conditional = /\bif\s*\(|\?[^:]*:/.test(src);
  const shown = fields.slice(0, 2).join(conditional ? ' | ' : ' + ');
  return fields.length > 2 ? `${shown}…` : shown;
}

function htmlToText(html: string): string {
  return html
    // Source newlines are plain spaces in HTML; only tags break a line
    .replace(/\s+/g, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n');
}

/** Splits a BIRT text item into literal text and `<VALUE-OF>` expressions.
 *  `hint` is the literal bound to the item's data set, such as an Axelor translation key. */
export function parseTextContent(content: string, hint?: string | null): TextSegment[] {
  const out: TextSegment[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const last = out[out.length - 1];
    if (last?.kind === 'text') last.value = (last.value + value).replace(/[^\S\n]+/g, ' ');
    else out.push({ kind: 'text', value });
  };
  let pos = 0;
  for (const m of content.matchAll(/<VALUE-OF[^>]*>([\s\S]*?)<\/VALUE-OF>/gi)) {
    pushText(htmlToText(content.slice(pos, m.index)));
    pos = m.index + m[0].length;
    const raw = m[1].trim();
    const literal = raw.match(/^(["'])([^"']*)\1$/);
    if (literal) {
      pushText(literal[2]);
      continue;
    }
    let label = summarizeExpression(raw);
    if (hint) label = label.replace(/^translation\b/, hint.split('.').pop() || hint);
    out.push({ kind: 'expr', label, raw });
  }
  pushText(htmlToText(content.slice(pos)));
  // Blank lines at the end take no room in the PDF
  const end = out[out.length - 1];
  if (end?.kind === 'text') end.value = end.value.replace(/\n[\s]*$/, '');
  return out.filter((s) => s.kind === 'expr' || s.value.trim() || out.length > 1);
}

const PX_PER_UNIT: Record<string, number> = { in: 96, cm: 96 / 2.54, mm: 96 / 25.4, pt: 96 / 72, pc: 16, px: 1 };

function parseLength(value: string | null | undefined): { n: number; unit: string } | null {
  const m = value?.trim().match(/^([\d.]+)\s*(in|cm|mm|pt|pc|px|%)$/i);
  return m ? { n: Number(m[1]), unit: m[2].toLowerCase() } : null;
}

export function lengthToPx(value: string | null | undefined): number | null {
  const len = parseLength(value);
  return len && len.unit !== '%' ? len.n * PX_PER_UNIT[len.unit] : null;
}

/** Pixels as a size in the unit of the report. A report without a unit is in inches, as BIRT reads it. */
export function pxToLength(px: number, unit: string | null | undefined): string {
  const u = unit && unit in PX_PER_UNIT ? unit : 'in';
  const decimals = { in: 2, cm: 2, mm: 1, pt: 1, pc: 2, px: 0 }[u] ?? 2;
  return `${Number((px / PX_PER_UNIT[u]).toFixed(decimals))}${u}`;
}

/** Widths as percentages of their sum. Null when a width is missing or units cannot be compared,
 *  in which case the browser lays the columns out from the declared widths. */
export function columnPercents(widths: (string | null | undefined)[]): number[] | null {
  const parsed = widths.map(parseLength);
  const allPercent = parsed.every((p) => p?.unit === '%');
  const values = parsed.map((p, i) => (allPercent ? p!.n : lengthToPx(widths[i])));
  if (values.length === 0 || values.some((v) => v == null)) return null;
  const sum = (values as number[]).reduce((a, b) => a + b, 0);
  return sum > 0 ? (values as number[]).map((v) => Math.round((v / sum) * 10000) / 100) : null;
}

export function expandColumns<T extends { repeat?: number }>(columns: T[]): T[] {
  return columns.flatMap((c) => Array<T>(Math.max(1, c.repeat || 1)).fill(c));
}

/** First column of each cell, row by row: a cell spanning rows also takes its columns in the rows below. */
export function cellStartColumns(rows: { colSpan?: number; rowSpan?: number }[][]): number[][] {
  const takenUntil: number[] = [];
  return rows.map((cells, r) => {
    let col = 0;
    return cells.map((cell) => {
      while ((takenUntil[col] ?? 0) > r) col++;
      const start = col;
      for (let i = Math.max(1, cell.colSpan || 1); i > 0; i--) takenUntil[col++] = r + Math.max(1, cell.rowSpan || 1);
      return start;
    });
  });
}

/** New declared width after a drag from `startPx` to `endPx` on screen. */
export function resizeWidth(declared: string | null | undefined, startPx: number, endPx: number, zoom: number): string {
  const len = parseLength(declared);
  if (!len || startPx <= 0) return `${Math.round(endPx / zoom)}px`;
  return `${Number((len.n * (endPx / startPx)).toFixed(3))}${len.unit}`;
}

const PAGE_SIZES: Record<string, [number, number]> = {
  a3: [1123, 1587],
  a4: [794, 1123],
  a5: [559, 794],
  'us-letter': [816, 1056],
  'us-legal': [816, 1344],
  'us-ledger': [1056, 1632],
  'us-super-b': [1152, 1824],
};

export function pageSizePx(
  type?: string | null,
  orientation?: string | null,
  customWidth?: string | null,
  customHeight?: string | null,
): { width: number; height: number } {
  if (type === 'custom') {
    return { width: lengthToPx(customWidth) || 816, height: lengthToPx(customHeight) || 1056 };
  }
  const [w, h] = PAGE_SIZES[type || ''] || PAGE_SIZES['us-letter'];
  return orientation === 'landscape' ? { width: h, height: w } : { width: w, height: h };
}

type TextNode = { type: string; text?: string | null; bindingHint?: string | null };

/** The key a text prints the translation of, when its data set is given one */
export const translationKey = (node: TextNode): string | null =>
  node.bindingHint && /\brow\s*\[\s*["']translation["']\s*\]/.test(node.text || '') ? node.bindingHint : null;

/** What a formula prints, when it only joins texts and values: `"<b>" + row["CITY"] + "</b>"` is `[CITY]`. Any other formula as it is written. */
function formulaWords(formula: string, gap: string): string {
  let words = '';
  const rest = formula.replace(/\b(?:row|dataSetRow|params|vars)\s*\[\s*(["'])(.*?)\1\s*\](?:\.value\b)?|(["'])((?:\\.|(?!\3)[^\\])*)\3|\+/g, (_, _q, name?: string, _p?: string, literal?: string) => {
    words += name !== undefined ? `[${name}]` : (literal ?? '').replace(/<[^>]+>/g, gap).replace(/\\[nrt]/g, ' ').replace(/\\(.)/g, '$1');
    return '';
  });
  return (rest.trim() ? formula : words).replace(/\s+/g, ' ').trim();
}

/** A text without its tags; `gap` takes their place. The tags inside a formula are only part of its texts. */
export const withoutTags = (node: TextNode, gap = ''): string =>
  (node.type === 'TextData' ? formulaWords(node.text || '', gap) : (node.text || '').replace(/<[^>]+>/g, gap)).trim();

/** The words of a text as the page shows them, on one line: the key in place of `row["translation"]` */
export function shownText(node: TextNode): string {
  const text = node.text || '';
  if (translationKey(node) == null) return withoutTags(node);
  return parseTextContent(node.type === 'TextData' ? `<VALUE-OF>${text}</VALUE-OF>` : text, node.bindingHint)
    .map((s) => (s.kind === 'text' ? s.value : s.label))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

interface SlotLike<R> {
  name: string;
  children: R[];
}

/** Table rows in the order they print: header, group headers, detail, group footers, footer. */
export function orderTableBands<R extends { slots?: SlotLike<R>[] }>(
  slots: SlotLike<R>[],
): { band: string; rows: R[] }[] {
  const rows = (list: SlotLike<R>[] | undefined, name: string) => list?.find((s) => s.name === name)?.children || [];
  const groups = rows(slots, 'groups');
  return [
    { band: 'header', rows: rows(slots, 'header') },
    ...groups.map((g) => ({ band: 'group header', rows: rows(g.slots, 'header') })),
    { band: 'detail', rows: rows(slots, 'detail') },
    { band: 'rows', rows: rows(slots, 'rows') },
    ...[...groups].reverse().map((g) => ({ band: 'group footer', rows: rows(g.slots, 'footer') })),
    { band: 'footer', rows: rows(slots, 'footer') },
  ].filter((b) => b.rows.length > 0);
}

/** The parts of a list in the order they print, the empty ones too: each says where an item dropped in it goes. */
export function listBands<R extends { id: number; slots?: SlotLike<R>[] }>(list: R): { band: string; parentId: number; slotName: string; rows: R[] }[] {
  const part = (owner: R, slotName: string, band = slotName) => ({ band, parentId: owner.id, slotName, rows: owner.slots?.find((s) => s.name === slotName)?.children ?? [] });
  const groups = part(list, 'groups').rows;
  return [
    part(list, 'header'),
    ...groups.map((g) => part(g, 'header', 'group header')),
    part(list, 'detail'),
    ...[...groups].reverse().map((g) => part(g, 'footer', 'group footer')),
    part(list, 'footer'),
  ];
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function filterFiles<F extends { name: string; relPath: string }>(files: F[], query: string): F[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return files.filter((f) => words.every((w) => fold(`${f.name} ${f.relPath}`).includes(w)));
}

/** A dark page keeps chosen colours; neutral text picks the ink that reads best on its background. */
function darkPageText(value: string, background: string): string {
  const hex = colorHex(value);
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return value;
  const [r, g, b] = hexToRgb(hex);
  const { s, v } = rgbToHsv(r, g, b);
  if (s >= 0.1 || (v >= 0.2 && v <= 0.85)) return value;
  const behind = /^#[0-9a-f]{6}$/i.test(colorHex(background)) ? colorHex(background) : '#161616';
  const light = '#f2f2f2';
  const ink = '#0a0a0a';
  return contrast(light, behind) >= contrast(ink, behind) ? light : ink;
}

/** BIRT style properties, as computed by the daemon, to CSS for the canvas. */
export function birtToCss(s?: Record<string, string>, dark = false, background = '#161616'): CSSProperties {
  if (!s) return {};
  const css: CSSProperties = {};
  const behind = s.backgroundColor || background;
  if (s.backgroundColor) css.backgroundColor = s.backgroundColor;
  if (s.color) css.color = dark ? darkPageText(s.color, behind) : s.color;
  if (s.fontFamily) css.fontFamily = canvasFont(s.fontFamily);
  if (s.fontSize) css.fontSize = s.fontSize;
  if (s.fontWeight) css.fontWeight = s.fontWeight as any;
  if (s.fontStyle) css.fontStyle = s.fontStyle as any;
  if (s.textAlign) css.textAlign = s.textAlign as any;
  if (s.verticalAlign) css.verticalAlign = s.verticalAlign as any;
  if (s.paddingTop) css.paddingTop = s.paddingTop;
  if (s.paddingRight) css.paddingRight = s.paddingRight;
  if (s.paddingBottom) css.paddingBottom = s.paddingBottom;
  if (s.paddingLeft) css.paddingLeft = s.paddingLeft;
  if (s.marginTop) css.marginTop = s.marginTop;
  if (s.marginRight) css.marginRight = s.marginRight;
  if (s.marginBottom) css.marginBottom = s.marginBottom;
  if (s.marginLeft) css.marginLeft = s.marginLeft;
  const lines = [
    s.textUnderline === 'underline' && 'underline',
    s.textOverline === 'overline' && 'overline',
    s.textLineThrough === 'line-through' && 'line-through',
  ].filter(Boolean);
  if (lines.length) css.textDecoration = lines.join(' ');
  if (s.textTransform) css.textTransform = s.textTransform as any;
  if (s.letterSpacing) css.letterSpacing = s.letterSpacing;
  if (s.wordSpacing) css.wordSpacing = s.wordSpacing;
  if (s.lineHeight) css.lineHeight = s.lineHeight;
  if (s.whiteSpace) css.whiteSpace = s.whiteSpace as any;
  if (s.textIndent) css.textIndent = s.textIndent;
  if (s.fontVariant) css.fontVariant = s.fontVariant as any;
  if (s.bidiTextDirection) css.direction = s.bidiTextDirection as any;
  if (s.height) css.height = s.height;
  if (s.width) css.width = s.width;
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

/** The page stays white paper in both themes: the theme variables used on it keep their light values. */
export const PAPER_THEME = {
  '--background': '#ffffff',
  '--foreground': '#0a0a0a',
  '--muted-foreground': '#646464',
  '--fill': '#ececec',
  '--selected': '#e8e8e8',
  '--border': '#d9d9d9',
  '--border-soft': '#ebebeb',
  '--field': '#ffffff',
  '--paper': '#ffffff',
  '--primary': '#195be3',
  '--primary-foreground': '#ffffff',
  '--link': '#1650c8',
  '--ring': '#195be3',
  '--success': '#07703b',
  '--warning': '#9a4807',
  '--destructive': '#c5221f',
  color: '#0a0a0a',
  colorScheme: 'light',
} as Record<string, string>;

/** The same page controls on a dark page: BIRT colours stay as they were chosen. */
export const DARK_PAPER_THEME = {
  ...PAPER_THEME,
  '--background': '#161616',
  '--foreground': '#f2f2f2',
  '--muted-foreground': '#a3a3a3',
  '--fill': '#262626',
  '--selected': '#303030',
  '--border': '#3a3a3a',
  '--border-soft': '#2b2b2b',
  '--field': '#1e1e1e',
  '--paper': '#161616',
  '--link': '#8fb4ff',
  '--ring': '#8fb4ff',
  '--success': '#5fd8a3',
  '--warning': '#f5b96a',
  '--destructive': '#ff8a82',
  color: '#f2f2f2',
  colorScheme: 'dark',
} as Record<string, string>;

interface CellNode {
  id: number;
  type: string;
  colSpan?: number;
  rowSpan?: number;
  repeat?: number;
  slots?: { name: string; children: CellNode[] }[];
}

/** For a cell of a table or grid: its row, and the column element it starts in (merged cells counted). */
export function cellPlace(nodes: CellNode[], cellId: number): { rowId: number; columnIndex: number; columnId: number | null } | null {
  for (const node of nodes) {
    if (node.type === 'Table' || node.type === 'Grid') {
      const columns = expandColumns(node.slots?.find((s) => s.name === 'columns')?.children || []);
      for (const { rows } of orderTableBands(node.slots || [])) {
        const starts = cellStartColumns(rows.map((row) => row.slots?.[0]?.children || []));
        for (const [r, row] of rows.entries()) {
          const c = (row.slots?.[0]?.children || []).findIndex((cell) => cell.id === cellId);
          if (c >= 0) return { rowId: row.id, columnIndex: starts[r][c], columnId: columns[starts[r][c]]?.id ?? null };
        }
      }
    }
    for (const slot of node.slots || []) {
      const hit = cellPlace(slot.children, cellId);
      if (hit) return hit;
    }
  }
  return null;
}

/** The closest cell of a table or grid around an element. */
export function cellHolding<T extends CellNode>(nodes: T[], id: number, cell: T | null = null): T | null {
  for (const node of nodes) {
    if (node.id === id) return cell;
    for (const slot of node.slots || []) {
      const hit = cellHolding(slot.children as T[], id, node.type === 'Cell' ? node : cell);
      if (hit) return hit;
    }
  }
  return null;
}

/** The cell whose row, column and cell commands fit a node: itself, or the one around an item. A table in a cell has its own. */
export function commandCell<T extends CellNode>(nodes: T[], node: { id: number; type: string }): T | null {
  if (node.type === 'Cell') return findCell(nodes, node.id);
  return ['Table', 'Grid', 'Row', 'Column'].includes(node.type) ? null : cellHolding(nodes, node.id);
}

function findCell<T extends CellNode>(nodes: T[], id: number): T | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    for (const slot of node.slots || []) {
      const hit = findCell(slot.children as T[], id);
      if (hit) return hit;
    }
  }
  return null;
}

/** Whether a row exists under this cell (merged rows counted) in the same section of its table or grid. */
export function canMergeDown(nodes: CellNode[], cellId: number): boolean {
  for (const node of nodes) {
    if (node.type === 'Table' || node.type === 'Grid') {
      for (const { rows } of orderTableBands(node.slots || [])) {
        for (const [r, row] of rows.entries()) {
          const cell = (row.slots?.[0]?.children || []).find((c) => c.id === cellId);
          if (cell) return r + Math.max(1, cell.rowSpan || 1) < rows.length;
        }
      }
    }
    if ((node.slots || []).some((slot) => canMergeDown(slot.children, cellId))) return true;
  }
  return false;
}

/**
 * A drag of the border right of column `index` by `dx` screen pixels: what one column gains, the next one loses.
 * `screen` holds the widths on screen. Columns are expanded: a repeated one appears several times.
 * Null when nothing is to be changed.
 */
export function columnDrag(
  columns: { id: number; width?: string | null }[],
  screen: number[],
  index: number,
  dx: number,
  zoom: number,
  min = 12,
): { changes: { id: number; width: string }[]; widths: (string | null | undefined)[] } | null {
  const a = columns[index];
  const b = columns[index + 1];
  if (!a || !b || a.id === b.id || Math.abs(dx) < 3) return null;
  // The instances of a repeated column share its width
  const na = columns.filter((c) => c.id === a.id).length;
  const nb = columns.filter((c) => c.id === b.id).length;
  const lo = Math.min(0, na * (min - screen[index]));
  const hi = Math.max(0, nb * (screen[index + 1] - min));
  const d = Math.min(hi, Math.max(lo, dx));
  if (Math.abs(d) < 0.5 || !(screen[index] > 0) || !(screen[index + 1] > 0)) return null;
  // The declared unit is kept; a column without a width gets pixels
  const resized = (declared: string | null | undefined, from: number, to: number) => {
    const len = parseLength(declared);
    return len ? `${Number(((len.n * to) / from).toFixed(3))}${len.unit}` : `${Number((to / zoom).toFixed(3))}px`;
  };
  const changes = [
    { id: a.id, width: resized(a.width, screen[index], screen[index] + d / na) },
    { id: b.id, width: resized(b.width, screen[index + 1], screen[index + 1] - d / nb) },
  ];
  return { changes, widths: columns.map((c) => changes.find((x) => x.id === c.id)?.width ?? c.width) };
}

// What the Visual and Code bars fold into menus at a given panel width.
// The Code bar: widths of its parts, in pixels. `...` and Apply take about 100px.
const REST = 100;
const TAB = 60;
const SCRIPT_MENU = 140;

export function codeBarFold(width: number, tabs: number, scriptMenu: boolean, labels = false) {
  const full = tabs * TAB + (scriptMenu ? SCRIPT_MENU : 0);
  const tabsAsMenu = tabs > 1 && width < REST + full;
  // With labels, the discard and auto-apply buttons show their names.
  const autoAndDiscard = labels ? 290 : 100;
  return { tabsAsMenu, endInMenu: width < REST + (tabsAsMenu ? TAB : full) + autoAndDiscard };
}

/** A button with a caption under its icon: 11px text, 12px padding, at least 28px wide. */
export function captionWidth(label: string): number {
  return Math.max(28, Math.min(160, Math.ceil(label.length * 6.8) + 14));
}

/** Width of a row of captioned buttons, 2px apart. */
export function captionedWidth(labels: readonly string[]): number {
  return labels.reduce((sum, label) => sum + captionWidth(label), 0) + Math.max(0, labels.length - 1) * 2;
}

export interface VisualBarNeed {
  insert: number;
  format: number;
  table: number;
  insertFolded: number;
  formatFolded: number;
  tableFolded: number;
}

/** What the Visual bar folds at a given width. With labels on, Insert stays open as long as it can. */
export function visualBarFold(width: number, labels: boolean, need: VisualBarNeed) {
  if (!(width > 0)) return { insert: false, format: false, table: false };
  if (!labels) return { insert: width < 930, format: width < 720, table: width < 780 };
  // Padding, the "..." button and the separators between groups
  const other = 58;
  const total = (insert: boolean, format: boolean, table: boolean) =>
    (insert ? need.insert : need.insertFolded) + (format ? need.format : need.formatFolded) + (table ? need.table : need.tableFolded) + other;
  const pick = (insert: boolean, format: boolean, table: boolean) => ({ insert: !insert, format: !format, table: !table });
  if (total(true, true, true) <= width) return pick(true, true, true);
  if (total(true, false, true) <= width) return pick(true, false, true);
  if (total(true, true, false) <= width) return pick(true, true, false);
  if (total(true, false, false) <= width) return pick(true, false, false);
  if (total(false, true, true) <= width) return pick(false, true, true);
  if (total(false, false, true) <= width) return pick(false, false, true);
  if (total(false, true, false) <= width) return pick(false, true, false);
  return pick(false, false, false);
}

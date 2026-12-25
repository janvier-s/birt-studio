// What the Code bar moves into menus at a given panel width, so that nothing is cut off.
// Widths are those of the bar's parts: padding, "...", Apply and the gaps take about 100px.
const REST = 100;
const TAB = 60;
const SCRIPT_MENU = 140;
const AUTO_AND_DISCARD = 100;

export function codeBarFold(width: number, tabs: number, scriptMenu: boolean) {
  const full = tabs * TAB + (scriptMenu ? SCRIPT_MENU : 0);
  const tabsAsMenu = tabs > 1 && width < REST + full;
  return { tabsAsMenu, endInMenu: width < REST + (tabsAsMenu ? TAB : full) + AUTO_AND_DISCARD };
}

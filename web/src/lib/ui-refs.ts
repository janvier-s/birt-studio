// The controls an answer of the AI can show, written [[ui:id]] in its text. The ids are also listed
// in server/ai-plan.mjs, for the agents: scripts/tests/67-ui-refs.test.mjs keeps the two alike.
import { Bot, GraduationCap, Code, Database, Eye, FilePlus, FolderOpen, Waypoints, LayoutTemplate, ListTree, Play, Redo2, Save, SlidersHorizontal, SquareTerminal, Undo2 } from 'lucide-react';
import type { Messages } from '../i18n';

export interface UiRef {
  icon: typeof Save;
  label: (t: Messages) => string;
  /** CSS selectors: the first one on screen is pointed at */
  target: (t: Messages) => string[];
  /** Buttons that show the target. Pressed only when they say that it is hidden. */
  show?: (t: Messages) => string[];
}

const quoted = (label: string) => label.replace(/["\\]/g, '\\$&');
const named = (label: string) => `[aria-label="${quoted(label)}"]`;
const startsWith = (label: string) => `[aria-label^="${quoted(label)}"]`;
const inBar = (label: (t: Messages) => string) => (t: Messages) => `nav${named(t.panelsBar)} button${named(label(t))}`;

const button = (icon: UiRef['icon'], label: UiRef['label']): UiRef => ({ icon, label, target: (t) => [`button${named(label(t))}`] });
const panel = (icon: UiRef['icon'], label: UiRef['label']): UiRef => ({ icon, label, target: (t) => [inBar(label)(t)] });

export const UI_REFS: Record<string, UiRef> = {
  open: button(FolderOpen, (t) => t.modalOpenTitle),
  new: button(FilePlus, (t) => t.templates.newBirtTip),
  save: { icon: Save, label: (t) => t.save, target: (t) => [`button${startsWith(`${t.save} (`)}`] },
  undo: { icon: Undo2, label: (t) => t.undo, target: (t) => [`button${startsWith(t.undo)}`] },
  redo: { icon: Redo2, label: (t) => t.redo, target: (t) => [`button${startsWith(t.redo)}`] },
  versions: button(Waypoints, (t) => t.versions.open),
  render: { icon: Play, label: (t) => t.render, target: () => ['[data-tour="render"]'] },
  help: { icon: GraduationCap, label: (t) => t.tour.help, target: () => ['[data-tour="help"]'] },
  terminal: button(SquareTerminal, (t) => t.terminal.open),
  outline: panel(ListTree, (t) => t.sidebarOutline),
  code: panel(Code, (t) => t.panelCode),
  visual: panel(LayoutTemplate, (t) => t.panelVisual),
  preview: panel(Eye, (t) => t.panelPreview),
  assistant: panel(Bot, (t) => t.panelAi),
  structure: { icon: ListTree, label: (t) => t.sidebarOutline, target: (t) => [`[data-tour="sidebar"] button${named(t.sidebarOutline)}`], show: (t) => [inBar((x) => x.sidebarOutline)(t)] },
  data: { icon: Database, label: (t) => t.sidebarData, target: () => ['[data-section="data"]'], show: (t) => [inBar((x) => x.sidebarOutline)(t), `[data-tour="sidebar"] button${named(t.sidebarData)}`] },
  properties: { icon: SlidersHorizontal, label: (t) => t.romProperties, target: () => ['[data-tour="properties"]'], show: (t) => [inBar((x) => x.panelVisual)(t), `[data-tour="properties"] button${named(t.romProperties)}`] },
};

/** An element of the report: on the page, else in the lists of the sidebar. A data item opens its list first. */
export const elementRef = (id: number, isData: boolean): Pick<UiRef, 'target' | 'show'> => ({
  target: () => [`[data-testid="visual-canvas"] [data-element-id="${id}"]`, `[data-ref-id="${id}"]`, `[data-element-id="${id}"]`],
  show: (t) => [inBar((x) => x.panelVisual)(t), ...(isData ? UI_REFS.data.show!(t) : [])],
});

// Guided tours: what each step points at. The texts are in tour-text.ts.
import type { Messages } from '../i18n';

/** The recommended order, from the first steps to the finer tools: the next tour is suggested from it. */
export const TOUR_IDS = ['start', 'layout', 'data', 'pdf', 'ai', 'properties', 'tables', 'rules', 'aiBulk', 'scripts', 'axelor', 'code', 'versions', 'aiPro', 'terminal', 'git'] as const;
export type TourId = (typeof TOUR_IDS)[number];

/** How the full list is arranged, to find a subject */
export const TOUR_TOPICS = [
  { id: 'basics', tours: ['start', 'layout', 'properties', 'pdf', 'versions'] },
  { id: 'data', tours: ['data', 'tables', 'rules', 'scripts'] },
  { id: 'ai', tours: ['ai', 'aiBulk', 'aiPro'] },
  { id: 'expert', tours: ['code', 'axelor', 'terminal', 'git'] },
] as const satisfies readonly { id: string; tours: readonly TourId[] }[];
export type TourTopic = (typeof TOUR_TOPICS)[number]['id'];

/** The tours that count. That of Axelor only does for who works with it: see `axelor-mode.ts`. */
export const tourIds = (axelor: boolean): readonly TourId[] => TOUR_IDS.filter((id) => axelor || id !== 'axelor');

/** The tours that also have an exercise, done on an example kept in memory */
export const PRACTICE_IDS = ['layout', 'data', 'ai', 'tables', 'rules', 'aiBulk', 'scripts', 'axelor', 'code', 'versions', 'aiPro'] as const satisfies readonly TourId[];
export type PracticeId = (typeof PRACTICE_IDS)[number];
export const hasPractice = (id: TourId): id is PracticeId => (PRACTICE_IDS as readonly TourId[]).includes(id);

export interface TourStep {
  id: string;
  /** CSS selectors: the first one on screen is the target. None: the step is skipped. */
  target: (t: Messages) => string[];
  /** Buttons that show the target. Pressed only when they say that it is hidden. */
  show?: (t: Messages) => string[];
}

const named = (label: string) => `[aria-label="${label.replace(/["\\]/g, '\\$&')}"]`;
const inBar = (label: (t: Messages) => string) => (t: Messages) => `nav${named(t.panelsBar)} button${named(label(t))}`;
/** Its button opens and closes the sidebar */
export const sidebar = inBar((t) => t.sidebarOutline);
const visual = inBar((t) => t.panelVisual);
const preview = inBar((t) => t.panelPreview);
const code = inBar((t) => t.panelCode);
const assistant = inBar((t) => t.panelAi);

const VISUAL = '[data-panel="visual"]';
const PREVIEW = '[data-panel="preview"]';
const CODE = '[data-panel="code"]';
const AI = '[data-panel="ai"]';
const PROPERTIES = '[data-tour="properties"]';
const CANVAS = `${VISUAL} [data-testid="visual-canvas"]`;
/** The button on top of each data table. Grids do not have one, and look the same otherwise. */
const workbench = (t: Messages) => [`${CANVAS} button${named(t.dataAndGroups)}`, `${VISUAL} button${named(t.dataAndGroups)}`, CANVAS];
const dataTable = (t: Messages) => [`${CANVAS} div:has(> div > button${named(t.dataAndGroups)}) > table`, CANVAS];
const propertiesOpen = (t: Messages) => [visual(t), `${PROPERTIES} button${named(t.romProperties)}`];
const propertyTabs = (t: Messages) => [`${PROPERTIES} ${named(t.romGroups)}`, PROPERTIES];
const formula = (t: Messages) => [`${PROPERTIES} button[aria-label^="${t.exprOpen}"]`, PROPERTIES];
const codeTabs = (t: Messages) => [`${CODE} [role="radiogroup"]${named(t.codeToolbar)}`, CODE];
const dataOpen = (t: Messages) => [sidebar(t), `[data-tour="sidebar"] button${named(t.sidebarData)}`];
/** In a narrow window, these buttons are in the menu of the bar */
const inTopBar = (label: (t: Messages) => string) => (t: Messages) => [`[data-tour="open"] button${named(label(t))}`, `[data-tour="open"] button${named(t.moreActions)}`];
const versions = inTopBar((t) => t.versions.open);
const terminal = inTopBar((t) => t.terminal.open);
const resourcesOpen = (t: Messages) => [sidebar(t), `[data-tour="sidebar"] button${named(t.reportResources)}`];

export const TOURS: Record<TourId, { needsReport: boolean; steps: readonly TourStep[] }> = {
  start: {
    needsReport: true,
    steps: [
      { id: 'open', target: () => ['[data-tour="open"]'] },
      { id: 'structure', target: () => ['[data-tour="sidebar"]'], show: (t) => [sidebar(t)] },
      { id: 'visual', target: () => [`${VISUAL} [data-testid="visual-canvas"]`], show: (t) => [visual(t)] },
      { id: 'properties', target: () => [PROPERTIES], show: (t) => [visual(t)] },
      { id: 'preview', target: () => [PREVIEW], show: (t) => [preview(t)] },
      { id: 'render', target: () => ['[data-tour="render"]'] },
      { id: 'panels', target: (t) => [`nav${named(t.panelsBar)}`] },
      { id: 'help', target: () => ['[data-tour="help"]'] },
    ],
  },
  layout: {
    needsReport: true,
    steps: [
      { id: 'insert', target: () => ['[data-tour="visual-insert"]', `${VISUAL} [role="toolbar"]`], show: (t) => [visual(t)] },
      { id: 'master', target: () => ['[data-tour="master-header"]', '[data-tour="master-footer"]', `${VISUAL} [data-testid="visual-canvas"]`], show: (t) => [visual(t)] },
      { id: 'format', target: () => ['[data-tour="visual-format"]', `${VISUAL} [role="toolbar"]`], show: (t) => [visual(t)] },
      { id: 'columns', target: () => ['[data-tour="visual-table"]', `${VISUAL} [data-testid="visual-canvas"] table`, `${VISUAL} [data-testid="visual-canvas"]`], show: (t) => [visual(t)] },
      { id: 'styles', target: () => ['[data-tour="resources-styles"]', '[data-section="resources"]'], show: resourcesOpen },
      { id: 'breaks', target: (t) => [`${PROPERTIES} ${named(t.romGroups)}`, PROPERTIES], show: propertiesOpen },
    ],
  },
  data: {
    needsReport: true,
    steps: [
      { id: 'section', target: () => ['[data-section="data"]'], show: dataOpen },
      { id: 'sources', target: () => ['[data-tour="data-sources"]'], show: dataOpen },
      { id: 'sets', target: () => ['[data-tour="data-sets"]'], show: dataOpen },
      { id: 'page', target: () => [`${VISUAL} [data-testid="visual-canvas"]`], show: (t) => [visual(t)] },
      { id: 'parameters', target: () => ['[data-tour="data-parameters"]'], show: dataOpen },
    ],
  },
  tables: {
    needsReport: true,
    steps: [
      { id: 'rows', target: dataTable, show: (t) => [visual(t)] },
      { id: 'workbench', target: workbench, show: (t) => [visual(t)] },
      { id: 'totals', target: workbench, show: (t) => [visual(t)] },
      { id: 'groups', target: workbench, show: (t) => [visual(t)] },
      { id: 'sorting', target: workbench, show: (t) => [visual(t)] },
      { id: 'repeat', target: propertyTabs, show: propertiesOpen },
    ],
  },
  properties: {
    needsReport: true,
    steps: [
      { id: 'panel', target: () => [PROPERTIES], show: propertiesOpen },
      { id: 'groups', target: (t) => [`${PROPERTIES} ${named(t.romGroups)}`], show: propertiesOpen },
      { id: 'search', target: () => [`${PROPERTIES} [data-tour="properties-search"]`], show: propertiesOpen },
      { id: 'modified', target: (t) => [`${PROPERTIES} button${named(t.modifiedOnly)}`], show: propertiesOpen },
      { id: 'formula', target: (t) => [`${PROPERTIES} button[aria-label^="${t.exprOpen}"]`], show: propertiesOpen },
    ],
  },
  rules: {
    needsReport: true,
    steps: [
      { id: 'parameters', target: () => ['[data-tour="data-parameters"]'], show: dataOpen },
      { id: 'lists', target: () => ['[data-tour="data-parameters"]'], show: dataOpen },
      { id: 'query', target: () => ['[data-tour="data-sets"]'], show: dataOpen },
      { id: 'visibility', target: propertyTabs, show: propertiesOpen },
      { id: 'highlight', target: propertyTabs, show: propertiesOpen },
      { id: 'map', target: propertyTabs, show: propertiesOpen },
    ],
  },
  scripts: {
    needsReport: true,
    steps: [
      { id: 'formula', target: formula, show: propertiesOpen },
      { id: 'rows', target: formula, show: propertiesOpen },
      { id: 'functions', target: formula, show: propertiesOpen },
      { id: 'code', target: codeTabs, show: (t) => [code(t)] },
      { id: 'events', target: codeTabs, show: (t) => [code(t)] },
      { id: 'check', target: () => [CODE], show: (t) => [code(t)] },
    ],
  },
  ai: {
    needsReport: true,
    steps: [
      { id: 'panel', target: () => [AI], show: (t) => [assistant(t)] },
      { id: 'paste', target: () => [`${AI} textarea`, AI], show: (t) => [assistant(t)] },
      { id: 'mode', target: (t) => [`${AI} ${named(t.aiMode)}`], show: (t) => [assistant(t)] },
      { id: 'agent', target: (t) => [`${AI} button[title^="${t.aiAgent} : "]`], show: (t) => [assistant(t)] },
      { id: 'level', target: (t) => [`${AI} button[title^="${t.aiLevel} : "]`], show: (t) => [assistant(t)] },
      { id: 'write', target: () => [`${AI} textarea`], show: (t) => [assistant(t)] },
    ],
  },
  aiBulk: {
    needsReport: true,
    steps: [
      { id: 'welcome', target: () => ['[data-tour="ai-welcome"]', `${AI} textarea`, AI], show: (t) => [assistant(t)] },
      { id: 'commands', target: () => [`${AI} textarea`, AI], show: (t) => [assistant(t)] },
      { id: 'selection', target: (t) => [`${AI} [title="${t.aiSeesReport}"]`, `${AI} textarea`, AI], show: (t) => [assistant(t)] },
      { id: 'annotate', target: (t) => [`${PREVIEW} button${named(t.notes.region)}`, PREVIEW], show: (t) => [preview(t)] },
    ],
  },
  aiPro: {
    needsReport: true,
    steps: [
      { id: 'fix', target: () => [`${AI} textarea`, AI], show: (t) => [assistant(t)] },
      { id: 'complex', target: () => [`${AI} textarea`, AI], show: (t) => [assistant(t)] },
      { id: 'tabs', target: (t) => [`${AI} button${named(t.aiNewTab)}`, AI], show: (t) => [assistant(t)] },
      { id: 'axelor', target: () => [`${AI} textarea`, AI], show: (t) => [assistant(t)] },
    ],
  },
  pdf: {
    needsReport: true,
    steps: [
      { id: 'panel', target: () => [PREVIEW], show: (t) => [preview(t)] },
      { id: 'pages', target: () => [`${PREVIEW} [data-testid="pdf-page-count"]`] },
      { id: 'search', target: (t) => [`${PREVIEW} button${named(t.pdfSearch)}`] },
      { id: 'notes', target: (t) => [`${PREVIEW} button${named(t.notes.region)}`] },
      { id: 'print', target: (t) => [`${PREVIEW} button[aria-label^="${t.pdfPrint}"]`, `${PREVIEW} button${named(t.moreActions)}`] },
    ],
  },
  axelor: {
    needsReport: true,
    steps: [
      { id: 'parameters', target: () => ['[data-tour="data-parameters"]'], show: dataOpen },
      { id: 'source', target: () => ['[data-tour="data-sources"]'], show: dataOpen },
      { id: 'files', target: () => ['[data-tour="data-parameters"]'], show: dataOpen },
      { id: 'locale', target: () => ['[data-tour="data-parameters"]'], show: dataOpen },
      { id: 'translations', target: () => [`${VISUAL} [data-testid="visual-canvas"]`], show: (t) => [visual(t)] },
      { id: 'fonts', target: (t) => [`button${named(t.settings.title)}`] },
      { id: 'check', target: () => [`${AI} textarea`], show: (t) => [assistant(t)] },
    ],
  },
  code: {
    needsReport: true,
    steps: [
      { id: 'xml', target: codeTabs, show: (t) => [code(t)] },
      { id: 'sync', target: () => [CODE], show: (t) => [code(t)] },
      { id: 'definition', target: () => [CODE], show: (t) => [code(t)] },
      { id: 'colors', target: () => [CODE], show: (t) => [code(t)] },
      { id: 'errors', target: () => [CODE], show: (t) => [code(t)] },
      { id: 'apply', target: (t) => [`${CODE} button${named(t.codeAutoHint)}`, `${CODE} button[aria-label^="${t.codeApply}"]`, CODE], show: (t) => [code(t)] },
    ],
  },
  versions: {
    needsReport: true,
    steps: [
      { id: 'saved', target: versions },
      { id: 'compare', target: versions },
      { id: 'restore', target: versions },
      { id: 'newBirt', target: inTopBar((t) => t.templates.newBirtTip) },
      { id: 'templates', target: (t) => [`button${named(t.settings.title)}`] },
      { id: 'export', target: (t) => ['[data-tour="export"]', `[data-tour="open"] button${named(t.moreActions)}`] },
    ],
  },
  terminal: {
    needsReport: true,
    steps: [
      { id: 'what', target: terminal },
      { id: 'turnOn', target: terminal },
      { id: 'ask', target: () => [`${AI} textarea`, AI], show: (t) => [assistant(t)] },
      { id: 'sendBack', target: terminal },
    ],
  },
  git: {
    needsReport: true,
    steps: [
      { id: 'why', target: versions },
      { id: 'start', target: versions },
      { id: 'commit', target: versions },
      { id: 'share', target: versions },
      { id: 'restore', target: versions },
    ],
  },
};

/** The step to try after this one, in one direction. Null past either end. */
export function stepAfter(index: number, way: 1 | -1, count: number, missing: ReadonlySet<number>): number | null {
  for (let i = index + way; i >= 0 && i < count; i += way) if (!missing.has(i)) return i;
  return null;
}

type Box = { left: number; top: number; width: number; height: number };
const GAP = 14;
const EDGE = 12;

/** Where the card goes: beside the target where there is room, else over it. */
export function cardPlace(target: Box, card: { width: number; height: number }, view: { width: number; height: number }): { left: number; top: number } {
  const within = (value: number, size: number, room: number) => Math.max(EDGE, Math.min(value, room - size - EDGE));
  const right = target.left + target.width;
  const bottom = target.top + target.height;
  const middleX = within(target.left + target.width / 2 - card.width / 2, card.width, view.width);
  const startY = within(target.top + Math.min(target.height / 2 - card.height / 2, 80), card.height, view.height);
  if (bottom + GAP + card.height + EDGE <= view.height) return { left: middleX, top: bottom + GAP };
  if (right + GAP + card.width + EDGE <= view.width) return { left: right + GAP, top: startY };
  if (target.left - GAP - card.width >= EDGE) return { left: target.left - GAP - card.width, top: startY };
  if (target.top - GAP - card.height >= EDGE) return { left: middleX, top: target.top - GAP - card.height };
  return { left: middleX, top: within(bottom - card.height - 24, card.height, view.height) };
}

const KEY = 'birt-studio-tours';
type Seen = { offered: boolean; done: TourId[] };

export function toursSeen(): Seen {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { offered: saved?.offered === true, done: TOUR_IDS.filter((id) => Array.isArray(saved?.done) && saved.done.includes(id)) };
  } catch {
    return { offered: false, done: [] };
  }
}

/** The tour is offered once. `done`: a tour followed to its end */
export function rememberTour(done?: TourId): Seen {
  const before = toursSeen();
  const seen = { offered: true, done: done ? [...new Set([...before.done, done])] : before.done };
  try {
    localStorage.setItem(KEY, JSON.stringify(seen));
  } catch {
    // Blocked storage: it will be offered again
  }
  return seen;
}

/** How many tours are done in each topic */
export const topicProgress = (done: readonly TourId[]) =>
  Object.fromEntries(TOUR_TOPICS.map((topic) => [topic.id, topic.tours.filter((id) => done.includes(id)).length])) as Record<TourTopic, number>;

/** What to offer first: the tour left in the middle, else the first one not done. Null when all are done. */
export function nextTour(done: readonly TourId[], paused = pausedTour(), axelor = true): { tour: TourId; step: number; resume: boolean } | null {
  const ids = tourIds(axelor);
  if (paused && ids.includes(paused.tour)) return { ...paused, resume: true };
  const tour = ids.find((id) => !done.includes(id));
  return tour ? { tour, step: 0, resume: false } : null;
}

/** Suggest the first remaining tour, including when tours are taken out of order. `topic`: the one this tour has just completed. */
export function finishTour(id: TourId, axelor = true) {
  const ids = tourIds(axelor);
  const before = toursSeen().done;
  const { done } = rememberTour(id);
  const complete = (tours: readonly TourId[], among: readonly TourId[]) => tours.every((other) => among.includes(other) || !ids.includes(other));
  const topic = TOUR_TOPICS.find(({ tours }) => complete(tours, done) && !complete(tours, before))?.id;
  return { id, done, next: ids.find((other) => !done.includes(other)), topic };
}

const PAUSED_KEY = 'birt-studio-tour-paused';

/** The tour left in the middle (the page was reloaded or closed), and the step it was at */
export function pausedTour(): { tour: TourId; step: number } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(PAUSED_KEY) ?? 'null');
    const tour = TOUR_IDS.find((id) => id === saved?.tour);
    return tour && Number.isInteger(saved.step) && saved.step >= 0 && saved.step < TOURS[tour].steps.length ? { tour, step: saved.step } : null;
  } catch {
    return null;
  }
}

export function pauseTour(paused: { tour: TourId; step: number } | null): void {
  try {
    if (paused) localStorage.setItem(PAUSED_KEY, JSON.stringify(paused));
    else localStorage.removeItem(PAUSED_KEY);
  } catch {
    // Blocked storage: the tour cannot be resumed
  }
}

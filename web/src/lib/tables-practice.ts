import { freshPracticeState, practice, type PracticeMove, type PracticeState } from './practice.ts';

/** Disposable orders for the Tables practice exercise. Never touches the active report. */
export const tablesRows = [
  { order: 'C-101', client: 'Durand', amount: 120, status: 'Payée' },
  { order: 'C-102', client: 'Martin', amount: 80, status: 'Payée' },
  { order: 'C-103', client: 'Martin', amount: 300, status: 'Payée' },
  { order: 'C-104', client: 'Durand', amount: 200, status: 'Annulée' },
  { order: 'C-105', client: 'Martin', amount: 250, status: 'Payée' },
] as const;
type Order = (typeof tablesRows)[number];

export const tablesExercises = ['group', 'total', 'sort', 'filter', 'repeat'] as const;
export type TablesExercise = (typeof tablesExercises)[number];
export const tablesTabs = ['bindings', 'groups', 'sorting', 'filtering'] as const;
export type TablesTab = (typeof tablesTabs)[number];
/** The tab of the workbench each step happens in */
export const tablesTabOf: Record<TablesExercise, TablesTab> = { group: 'groups', total: 'bindings', sort: 'sorting', filter: 'filtering', repeat: 'groups' };

export type TablesAction =
  | `tab:${TablesTab}` | 'group:client' | 'group:amount' | 'total:SUM' | 'total:COUNT'
  | 'sort:asc' | 'sort:desc' | 'filter:only' | 'filter:without' | 'repeat';

export interface TablesPracticeState extends PracticeState {
  tab: TablesTab;
  group: boolean;
  sum: boolean;
  sorted: boolean;
  filtered: boolean;
  repeat: boolean;
}

export const freshTablesPractice: TablesPracticeState = {
  ...freshPracticeState, tab: 'bindings', group: false, sum: false, sorted: false, filtered: false, repeat: false,
};

const FLAG = { group: 'group', total: 'sum', sort: 'sorted', filter: 'filtered', repeat: 'repeat' } as const satisfies Record<TablesExercise, keyof TablesPracticeState>;
const RIGHT: Record<TablesExercise, TablesAction> = { group: 'group:client', total: 'total:SUM', sort: 'sort:desc', filter: 'filter:without', repeat: 'repeat' };
const HINTS: Partial<Record<TablesAction, { step: TablesExercise; hint: string }>> = {
  'group:amount': { step: 'group', hint: 'amount' },
  'total:COUNT': { step: 'total', hint: 'count' },
  'sort:asc': { step: 'sort', hint: 'asc' },
  'filter:only': { step: 'filter', hint: 'only' },
};

export const tablesPracticeStep: (state: TablesPracticeState, action: TablesAction | PracticeMove) => TablesPracticeState = practice<TablesExercise, TablesPracticeState, TablesAction>(tablesExercises, {
  // Every step after the first needs the group: a total at its end, rows sorted inside it, its first row repeated
  enter: (state) => ({ ...state, group: true }),
  solve: (state, step) => ({ ...state, tab: tablesTabOf[step], [FLAG[step]]: true }),
  attempt: (state, step, action) => {
    if (action.startsWith('tab:')) return { ...state, tab: action.slice(4) as TablesTab, hint: '' };
    if (state.tab !== tablesTabOf[step]) return state;
    if (action === RIGHT[step]) return { ...state, [FLAG[step]]: true, done: true, hint: '' };
    const wrong = HINTS[action];
    return wrong?.step === step ? { ...state, hint: wrong.hint } : state;
  },
});

export type TablesLine =
  | { kind: 'header'; client: string }
  | ({ kind: 'row' } & Order)
  | { kind: 'footer'; client: string; total: number };

/** Lines of the first page, once the exercise is about pages */
const PAGE = 5;

/** The table as BIRT would print it: one page, then two for the last step */
export function tablesPages(state: TablesPracticeState): TablesLine[][] {
  const kept = tablesRows.filter((row) => !state.filtered || row.status !== 'Annulée');
  const ordered = state.sorted ? [...kept].sort((a, b) => b.amount - a.amount) : kept;
  const row = (order: Order): TablesLine => ({ kind: 'row', ...order });
  const lines = !state.group ? ordered.map(row) : [...new Set(kept.map((r) => r.client))].sort().flatMap((client): TablesLine[] => {
    const own = ordered.filter((r) => r.client === client);
    const total = own.reduce((sum, r) => sum + r.amount, 0);
    return [{ kind: 'header', client }, ...own.map(row), ...(state.sum ? [{ kind: 'footer' as const, client, total }] : [])];
  });
  if (tablesExercises[state.index] !== 'repeat') return [lines];
  const rest = lines.slice(PAGE);
  const cut = rest[0];
  return [lines.slice(0, PAGE), state.repeat && cut && cut.kind !== 'header' ? [{ kind: 'header', client: cut.client }, ...rest] : rest];
}

import { freshPracticeState, practice, type PracticeMove, type PracticeState } from './practice.ts';

/** Disposable invoice lines for the Expressions and scripts exercise. Never touches the active report. */
export const scriptsRows = [
  { client: 'Durand', quantity: 5, price: 120, date: '2026-01-15' },
  { client: 'Léger', quantity: 2, price: 40, date: '2026-02-10' },
] as const;

export const scriptsExercises = ['total', 'date', 'text', 'order', 'script'] as const;
export type ScriptsExercise = (typeof scriptsExercises)[number];
/** In the order BIRT runs them */
export const scriptEvents = ['beforeOpen', 'onFetch', 'onCreate', 'onRender'] as const;
export type ScriptEvent = (typeof scriptEvents)[number];
export type ScriptsAction =
  | 'total:add' | 'total:multiply' | 'date:plus' | 'date:addDay' | 'text:trim' | 'text:upper'
  | `event:${ScriptEvent}` | `script:${ScriptEvent}`;

/** The formula of each choice, as it is written in the editor */
export const scriptsFormulas = {
  'total:add': 'row["quantite"] + row["prix"]',
  'total:multiply': 'row["quantite"] * row["prix"]',
  'date:plus': 'row["date"] + 30',
  'date:addDay': 'BirtDateTime.addDay(row["date"], 30)',
  'text:trim': 'BirtStr.trim(row["client"])',
  'text:upper': 'BirtStr.toUpper(row["client"])',
} as const;
type Formula = keyof typeof scriptsFormulas;

export interface ScriptsPracticeState extends PracticeState {
  /** The last formula tried for each column: a wrong one shows its result too */
  total: Formula | '';
  date: Formula | '';
  text: Formula | '';
  order: ScriptEvent[];
  coloured: boolean;
}

export const freshScriptsPractice: ScriptsPracticeState = {
  ...freshPracticeState, total: '', date: '', text: '', order: [], coloured: false,
};

const SOLVED: Record<ScriptsExercise, Partial<ScriptsPracticeState>> = {
  total: { total: 'total:multiply' }, date: { date: 'date:addDay' }, text: { text: 'text:upper' },
  order: { order: [...scriptEvents] }, script: { coloured: true },
};

export const scriptsPracticeStep: (state: ScriptsPracticeState, action: ScriptsAction | PracticeMove) => ScriptsPracticeState = practice<ScriptsExercise, ScriptsPracticeState, ScriptsAction>(scriptsExercises, {
  // The amounts coloured by the last step are those of the first
  enter: (state, step) => (step === 'script' ? { ...state, ...SOLVED.total } : state),
  solve: (state, step) => ({ ...state, ...SOLVED[step] }),
  attempt: (state, step, action) => {
    const [kind, name] = action.split(':');
    if (step === 'order') {
      if (kind !== 'event' || state.order.includes(name as ScriptEvent)) return state;
      if (name !== scriptEvents[state.order.length]) return { ...state, hint: 'order' };
      const order = [...state.order, name as ScriptEvent];
      return { ...state, order, done: order.length === scriptEvents.length, hint: '' };
    }
    if (kind !== step) return state;
    if (step === 'script') return name === 'onCreate' ? { ...state, coloured: true, done: true, hint: '' } : { ...state, hint: name };
    const done = action === SOLVED[step][step];
    return { ...state, [step]: action, done, hint: done ? '' : name };
  },
});

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const french = (date: Date) => date.toLocaleDateString('fr-FR', { timeZone: 'UTC' });

/** What each formula gives, row by row. Computed here: nothing is run by BIRT. */
export function scriptsView(state: ScriptsPracticeState) {
  return scriptsRows.map((row) => {
    const total = row.quantity * row.price;
    const date = utc(row.date);
    const later = new Date(date.getTime() + 30 * 86_400_000);
    return {
      client: state.text === 'text:upper' ? row.client.toUpperCase() : row.client,
      quantity: row.quantity,
      price: row.price,
      total: state.total === 'total:multiply' ? String(total) : state.total === 'total:add' ? String(row.quantity + row.price) : '',
      due: state.date === 'date:addDay' ? french(later) : state.date === 'date:plus' ? `${date.toUTCString().slice(0, 16)}…30` : '',
      red: state.coloured && total > 500,
    };
  });
}

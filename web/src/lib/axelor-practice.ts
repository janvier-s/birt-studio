import { freshPracticeState, practice, type PracticeMove, type PracticeState } from './practice.ts';

/** The properties of the data source, and the parameter Axelor sends for each. See server/docs/axelor-reports.md. */
export const axelorConnection = [
  ['odaURL', 'DBName'],
  ['odaUser', 'UserName'],
  ['odaPassword', 'Password'],
  ['odaDriverClass', 'DefaultDriver'],
] as const;
export const axelorParameters = ['AttachmentPath', 'DefaultDriver', 'Password', 'DBName', 'UserName'] as const;
export type AxelorParameter = (typeof axelorParameters)[number];

export const axelorExercises = ['connect', 'key', 'locale', 'font', 'check'] as const;
export type AxelorExercise = (typeof axelorExercises)[number];
export type AxelorAction =
  | `param:${AxelorParameter}` | 'title:fixed' | 'title:key' | 'locale:fr' | 'locale:en' | 'locale:timezone'
  | 'font:mac' | 'font:server' | 'command:explain' | 'command:axelor';

export interface AxelorPracticeState extends PracticeState {
  /** How many properties of the connection have their parameter */
  linked: number;
  translated: boolean;
  locale: 'fr' | 'en';
  font: 'mac' | 'server' | '';
  checked: boolean;
}

export const freshAxelorPractice: AxelorPracticeState = {
  ...freshPracticeState, linked: 0, translated: false, locale: 'fr', font: '', checked: false,
};

const SOLVED: Record<AxelorExercise, Partial<AxelorPracticeState>> = {
  connect: { linked: axelorConnection.length }, key: { translated: true }, locale: { locale: 'en' }, font: { font: 'server' }, check: { checked: true },
};
/** The choices of each step after the first. A wrong one can show its effect too. */
const CHOICES: Partial<Record<AxelorAction, { step: AxelorExercise; hint?: string; effect?: Partial<AxelorPracticeState> }>> = {
  'title:key': { step: 'key' }, 'title:fixed': { step: 'key', hint: 'fixed' },
  'locale:en': { step: 'locale' }, 'locale:fr': { step: 'locale', hint: 'fr' }, 'locale:timezone': { step: 'locale', hint: 'timezone' },
  'font:server': { step: 'font' }, 'font:mac': { step: 'font', hint: 'missing', effect: { font: 'mac' } },
  'command:axelor': { step: 'check' }, 'command:explain': { step: 'check', hint: 'explain' },
};

export const axelorPracticeStep: (state: AxelorPracticeState, action: AxelorAction | PracticeMove) => AxelorPracticeState = practice<AxelorExercise, AxelorPracticeState, AxelorAction>(axelorExercises, {
  // The language only changes a title that has a key
  enter: (state, step) => (step === 'locale' ? { ...state, ...SOLVED.key } : state),
  solve: (state, step) => ({ ...state, ...SOLVED[step] }),
  attempt: (state, step, action) => {
    if (step === 'connect') {
      if (!action.startsWith('param:')) return state;
      const name = action.slice(6);
      if (name !== axelorConnection[state.linked][1]) return { ...state, hint: name === 'AttachmentPath' ? 'files' : 'other' };
      const linked = state.linked + 1;
      return { ...state, linked, done: linked === axelorConnection.length, hint: '' };
    }
    const choice = CHOICES[action];
    if (choice?.step !== step) return state;
    return choice.hint ? { ...state, ...choice.effect, hint: choice.hint } : { ...state, ...SOLVED[step], done: true, hint: '' };
  },
});

/** The title as the server would print it */
export function axelorView(state: AxelorPracticeState) {
  return {
    title: state.translated && state.locale === 'en' ? 'Invoice' : 'Facture',
    font: state.font === 'mac' ? 'Times' : 'Liberation Sans',
  };
}

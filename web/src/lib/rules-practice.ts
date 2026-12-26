import { freshPracticeState, practice, type PracticeMove, type PracticeState } from './practice.ts';

/** Disposable invoices for the Parameters and rules exercise. Never touches the active report. */
export const rulesRows = [
  { invoice: 'F-01', city: 'Lyon', amount: 620, discount: 0, status: 'P' },
  { invoice: 'F-02', city: 'Paris', amount: 150, discount: 10, status: 'A' },
  { invoice: 'F-03', city: 'Lyon', amount: 240, discount: 20, status: 'A' },
  { invoice: 'F-04', city: 'Bruxelles', amount: 900, discount: 0, status: 'P' },
] as const;
export const rulesCountries = { France: ['Lyon', 'Paris'], Belgique: ['Bruxelles'] } as const;
export type Country = keyof typeof rulesCountries;
export type City = (typeof rulesCountries)[Country][number];

export const rulesExercises = ['answer', 'mark', 'hide', 'highlight', 'map'] as const;
export type RulesExercise = (typeof rulesExercises)[number];
export type RulesAction =
  | `country:${Country}` | `city:${City}` | 'mark:Ville' | 'mark:montant' | 'hide:zero' | 'hide:always'
  | 'color:over' | 'color:under' | 'map:paid' | 'map:reversed';

export interface RulesPracticeState extends PracticeState {
  country: Country | '';
  city: City | '';
  linked: boolean;
  hideZero: boolean;
  red: boolean;
  mapped: boolean;
}

export const freshRulesPractice: RulesPracticeState = {
  ...freshPracticeState, country: '', city: '', linked: false, hideZero: false, red: false, mapped: false,
};

const ANSWER = { country: 'France', city: 'Lyon' } as const;
const SOLVED: Record<RulesExercise, Partial<RulesPracticeState>> = {
  answer: ANSWER, mark: { linked: true }, hide: { hideZero: true }, highlight: { red: true }, map: { mapped: true },
};
/** The two choices of each step after the first */
const CHOICES: Partial<Record<RulesAction, { step: RulesExercise; hint?: string }>> = {
  'mark:Ville': { step: 'mark' }, 'mark:montant': { step: 'mark', hint: 'column' },
  'hide:zero': { step: 'hide' }, 'hide:always': { step: 'hide', hint: 'always' },
  'color:over': { step: 'highlight' }, 'color:under': { step: 'highlight', hint: 'under' },
  'map:paid': { step: 'map' }, 'map:reversed': { step: 'map', hint: 'reversed' },
};

/** The second list: it waits for the first answer, and follows it */
export const citiesOf = (state: Pick<RulesPracticeState, 'country'>): readonly City[] => (state.country ? rulesCountries[state.country] : []);

export const rulesPracticeStep: (state: RulesPracticeState, action: RulesAction | PracticeMove) => RulesPracticeState = practice<RulesExercise, RulesPracticeState, RulesAction>(rulesExercises, {
  // The query needs an answer, even when the first step was skipped
  enter: (state) => ({ ...state, ...ANSWER }),
  solve: (state, step) => ({ ...state, ...SOLVED[step] }),
  attempt: (state, step, action) => {
    if (step === 'answer') {
      const [list, value] = action.split(':');
      if (list === 'country') return { ...state, country: value as Country, city: '', hint: value === ANSWER.country ? '' : 'country' };
      if (list !== 'city' || !citiesOf(state).includes(value as City)) return state;
      const done = value === ANSWER.city;
      return { ...state, city: value as City, done, hint: done ? '' : state.country === ANSWER.country ? 'city' : 'country' };
    }
    const choice = CHOICES[action];
    if (choice?.step !== step) return state;
    return choice.hint ? { ...state, hint: choice.hint } : { ...state, ...SOLVED[step], done: true, hint: '' };
  },
});

/** The invoices as BIRT would print them */
export function rulesView(state: RulesPracticeState) {
  return rulesRows.filter((row) => !state.linked || row.city === state.city).map((row) => ({
    ...row,
    discountShown: !(state.hideZero && row.discount === 0),
    red: state.red && row.amount > 500,
    status: state.mapped && row.status === 'P' ? 'Payée' : row.status,
  }));
}

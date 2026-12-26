// The steps every practice exercise shares: Skip, Show me and Next. All of it stays in memory.
export interface PracticeState {
  index: number;
  done: boolean;
  /** Why the last try was not the right one: a key of `hints` in the texts. Empty: nothing to say. */
  hint: string;
}
export type PracticeMove = 'show' | 'skip' | 'next';

export const freshPracticeState: PracticeState = { index: 0, done: false, hint: '' };

/** `attempt`: what an action does at a step. `solve`: the step done. `enter`: what a step needs, even when the ones before were skipped. */
export function practice<Step extends string, State extends PracticeState, Action extends string>(
  steps: readonly Step[],
  { attempt, solve, enter = (state) => state }: {
    attempt: (state: State, step: Step, action: Action) => State;
    solve: (state: State, step: Step) => State;
    enter?: (state: State, step: Step) => State;
  },
) {
  return (state: State, action: Action | PracticeMove): State => {
    if (action === 'next' || action === 'skip') {
      if ((action === 'next' && !state.done) || state.index === steps.length - 1) return state;
      const index = state.index + 1;
      return enter({ ...state, index, done: false, hint: '' }, steps[index]);
    }
    if (state.done) return state;
    const step = steps[state.index];
    if (action === 'show') return { ...solve(state, step), done: true, hint: '' };
    return attempt(state, step, action);
  };
}

/** The invoices of the exercises are French ones, in both languages */
export const euros = (amount: number) => `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`;

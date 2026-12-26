/** A small, disposable view of the built-in invoice. Nothing here opens the daemon's active report. */
export const invoiceLines = [
  { reference: 'CH-120', quantite: 2 },
  { reference: 'CH-045', quantite: 8 },
  { reference: 'ET-210', quantite: 4 },
] as const;

export const exercises = ['source', 'expand', 'quantite'] as const;
type Action = (typeof exercises)[number] | 'reference' | 'show' | 'skip' | 'next';
type Practice = { index: number; done: boolean; wrongColumn: boolean };
export const freshPractice: Practice = { index: 0, done: false, wrongColumn: false };

export function practiceStep(state: Practice, action: Action): Practice {
  const expected = exercises[state.index];
  if (action === 'next' || action === 'skip') {
    if ((!state.done && action === 'next') || state.index === exercises.length - 1) return state;
    return { ...freshPractice, index: state.index + 1 };
  }
  if (state.done) return state;
  if (action === expected || action === 'show') return { ...state, done: true, wrongColumn: false };
  if (action === 'reference' && expected === 'quantite') return { ...state, wrongColumn: true };
  return state;
}

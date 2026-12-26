/** In-memory practice state for Tuto IA : Deleguer le repetitif. Never calls any API or CLI agent. */
export const aiBulkExercises = ['rename', 'formats', 'notes'] as const;
export type AiBulkExercise = (typeof aiBulkExercises)[number];
export type AiBulkAction = 'cmdRename' | 'cmdFormats' | 'sendNotes' | 'wrongCmd' | 'show' | 'skip' | 'next';

export interface AiBulkState {
  index: number;
  done: boolean;
  wrongCmd: boolean;
  renamed: boolean;
  formatted: boolean;
  notesSent: boolean;
}

export const freshAiBulk: AiBulkState = {
  index: 0,
  done: false,
  wrongCmd: false,
  renamed: false,
  formatted: false,
  notesSent: false,
};

export function aiBulkStep(state: AiBulkState, action: AiBulkAction): AiBulkState {
  const step = aiBulkExercises[state.index];
  if (action === 'next' || action === 'skip') {
    if ((!state.done && action === 'next') || state.index === aiBulkExercises.length - 1) return state;
    return { ...state, index: state.index + 1, done: false, wrongCmd: false };
  }
  if (state.done) return state;
  if (action === 'show') {
    if (step === 'rename') return { ...state, renamed: true, done: true, wrongCmd: false };
    if (step === 'formats') return { ...state, formatted: true, done: true, wrongCmd: false };
    return { ...state, notesSent: true, done: true, wrongCmd: false };
  }
  if (action === 'wrongCmd') return { ...state, wrongCmd: true };
  if (step === 'rename' && action === 'cmdRename') return { ...state, renamed: true, done: true, wrongCmd: false };
  if (step === 'formats' && action === 'cmdFormats') return { ...state, formatted: true, done: true, wrongCmd: false };
  if (step === 'notes' && action === 'sendNotes') return { ...state, notesSent: true, done: true, wrongCmd: false };
  return state;
}

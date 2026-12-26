/** In-memory practice state for Tuto IA : Taches complexes. Never calls any API or CLI agent. */
export const aiProExercises = ['fix', 'prompt', 'axelor'] as const;
export type AiProExercise = (typeof aiProExercises)[number];
export type AiProAction = 'cmdFix' | 'vaguePrompt' | 'sharpPrompt' | 'cmdAxelor' | 'wrongCmd' | 'show' | 'skip' | 'next';

export interface AiProState {
  index: number;
  done: boolean;
  nudge: 'wrongCmd' | 'vaguePrompt' | null;
  fixed: boolean;
  prompted: boolean;
  audited: boolean;
}

export const freshAiPro: AiProState = {
  index: 0,
  done: false,
  nudge: null,
  fixed: false,
  prompted: false,
  audited: false,
};

export function aiProStep(state: AiProState, action: AiProAction): AiProState {
  const step = aiProExercises[state.index];
  if (action === 'next' || action === 'skip') {
    if ((!state.done && action === 'next') || state.index === aiProExercises.length - 1) return state;
    return { ...state, index: state.index + 1, done: false, nudge: null };
  }
  if (state.done) return state;
  if (action === 'show') {
    if (step === 'fix') return { ...state, fixed: true, done: true, nudge: null };
    if (step === 'prompt') return { ...state, prompted: true, done: true, nudge: null };
    return { ...state, audited: true, done: true, nudge: null };
  }
  if (action === 'wrongCmd') return { ...state, nudge: 'wrongCmd' };
  if (step === 'fix' && action === 'cmdFix') return { ...state, fixed: true, done: true, nudge: null };
  if (step === 'prompt') {
    if (action === 'sharpPrompt') return { ...state, prompted: true, done: true, nudge: null };
    if (action === 'vaguePrompt') return { ...state, nudge: 'vaguePrompt' };
  }
  if (step === 'axelor' && action === 'cmdAxelor') return { ...state, audited: true, done: true, nudge: null };
  return state;
}

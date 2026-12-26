/** In-memory practice state for Tuto IA (Agir & Comprendre). Never calls any API or CLI agent. */
export const aiExploreExercises = ['understand', 'permission', 'continue'] as const;
export type AiExploreExercise = (typeof aiExploreExercises)[number];
export type AiExploreAction =
  | 'modeUnderstand'
  | 'modeAct'
  | 'permAsk'
  | 'permApply'
  | 'continueAct'
  | 'show'
  | 'skip'
  | 'next';

export interface AiExploreState {
  index: number;
  done: boolean;
  nudge: 'wrongMode' | 'wrongPerm' | null;
  mode: 'act' | 'understand';
  permission: 'read' | 'ask' | 'apply';
  continued: boolean;
}

export const freshAiExplore: AiExploreState = {
  index: 0,
  done: false,
  nudge: null,
  mode: 'act',
  permission: 'apply',
  continued: false,
};

export function aiExploreStep(state: AiExploreState, action: AiExploreAction): AiExploreState {
  const step = aiExploreExercises[state.index];
  if (action === 'next' || action === 'skip') {
    if ((!state.done && action === 'next') || state.index === aiExploreExercises.length - 1) return state;
    return { ...state, index: state.index + 1, done: false, nudge: null };
  }
  if (state.done) return state;
  if (action === 'show') {
    if (step === 'understand') return { ...state, mode: 'understand', done: true, nudge: null };
    if (step === 'permission') return { ...state, permission: 'ask', done: true, nudge: null };
    return { ...state, mode: 'act', continued: true, done: true, nudge: null };
  }
  if (step === 'understand') {
    if (action === 'modeUnderstand') return { ...state, mode: 'understand', done: true, nudge: null };
    if (action === 'modeAct') return { ...state, nudge: 'wrongMode' };
    return state;
  }
  if (step === 'permission') {
    if (action === 'permAsk') return { ...state, permission: 'ask', done: true, nudge: null };
    if (action === 'permApply') return { ...state, nudge: 'wrongPerm' };
    return state;
  }
  if (step === 'continue' && action === 'continueAct') {
    return { ...state, mode: 'act', continued: true, done: true, nudge: null };
  }
  return state;
}

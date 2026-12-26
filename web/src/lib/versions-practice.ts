import { freshPracticeState, practice, type PracticeMove, type PracticeState } from './practice.ts';

/** A disposable invoice with its saved versions. Never touches the active report, nor its versions. */
export const versionsExercises = ['save', 'compare', 'restore', 'template', 'export'] as const;
export type VersionsExercise = (typeof versionsExercises)[number];
/** `sent`: still has the total. `preview`: kept later, when it was already gone. `before`: kept when going back. */
export type VersionId = 'sent' | 'preview' | 'before';
export type ExportFormat = 'pdf' | 'word' | 'excel';
export type VersionsAction =
  | 'save' | 'compare:sent' | 'compare:preview' | 'restore:sent' | 'restore:preview'
  | 'template:save' | 'template:copy' | `export:${ExportFormat}`;

export interface VersionsPracticeState extends PracticeState {
  saved: boolean;
  /** The total was deleted after the first version */
  lost: boolean;
  compared: 'sent' | 'preview' | '';
  restored: boolean;
  template: boolean;
  format: ExportFormat | '';
}

export const freshVersionsPractice: VersionsPracticeState = {
  ...freshPracticeState, saved: false, lost: false, compared: '', restored: false, template: false, format: '',
};

const SOLVED: Record<VersionsExercise, Partial<VersionsPracticeState>> = {
  save: { saved: true },
  compare: { compared: 'sent' },
  restore: { restored: true, lost: false },
  template: { template: true },
  export: { format: 'excel' },
};
/** What a step starts from, even when the ones before were skipped */
const NEEDS: Partial<Record<VersionsExercise, Partial<VersionsPracticeState>>> = {
  compare: { saved: true, lost: true },
  restore: { compared: '' },
  template: { restored: true, lost: false },
};
const HINTS: Partial<Record<VersionsAction, string>> = {
  'compare:preview': 'same', 'restore:preview': 'late', 'template:copy': 'copy', 'export:pdf': 'pdf', 'export:word': 'word',
};

export const versionsPracticeStep: (state: VersionsPracticeState, action: VersionsAction | PracticeMove) => VersionsPracticeState = practice<VersionsExercise, VersionsPracticeState, VersionsAction>(versionsExercises, {
  enter: (state, step) => ({ ...state, ...NEEDS[step] }),
  solve: (state, step) => ({ ...state, ...SOLVED[step] }),
  attempt: (state, step, action) => {
    if (action.split(':')[0] !== step) return state;
    const hint = HINTS[action];
    if (!hint) return { ...state, ...SOLVED[step], done: true, hint: '' };
    return { ...state, hint, ...(action === 'compare:preview' && { compared: 'preview' as const }) };
  },
});

export interface DiffLine { sign: '+' | '-' | ' '; text: string }
/** What going back to the version sent to the client would change */
const DIFF: readonly DiffLine[] = [
  { sign: ' ', text: '<table id="12">' },
  { sign: '-', text: '  <footer/>' },
  { sign: '+', text: '  <footer>' },
  { sign: '+', text: '    <label>Total : 620,00 €</label>' },
  { sign: '+', text: '  </footer>' },
  { sign: ' ', text: '</table>' },
];

/** The report and its versions, the most recent first */
export function versionsView(state: VersionsPracticeState): { total: boolean; versions: VersionId[]; diff: readonly DiffLine[] } {
  const later = state.lost || state.restored;
  return {
    total: !state.lost,
    versions: [...(state.restored ? ['before' as const] : []), ...(later ? ['preview' as const] : []), ...(state.saved ? ['sent' as const] : [])],
    diff: state.compared === 'sent' ? DIFF : [],
  };
}

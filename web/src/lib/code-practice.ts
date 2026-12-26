import { freshPracticeState, practice, type PracticeMove, type PracticeState } from './practice.ts';

/** A disposable piece of report XML for the Code exercise. Never touches the active report. */
export const codeExercises = ['sync', 'definition', 'color', 'error', 'apply'] as const;
export type CodeExercise = (typeof codeExercises)[number];
export const codeColors = { blue: '#1F4E79', green: '#1E7B4F', red: '#C0392B' } as const;
export type CodeColor = keyof typeof codeColors;
export type CodeElement = 'title' | 'client';
export type CodeAction =
  | `select:${CodeElement}` | 'go:uses' | 'go:definition' | 'swatch' | `color:${CodeColor}`
  | 'fix:quotes' | 'fix:amp' | 'apply:once' | 'apply:auto';

/** The customer name as it is written in the code */
export const codeTexts = { plain: 'Durand', broken: 'Durand & Fils', quotes: 'Durand "&" Fils', amp: 'Durand &amp; Fils' } as const;

export interface CodePracticeState extends PracticeState {
  selected: CodeElement | '';
  found: 'uses' | 'definition' | '';
  palette: boolean;
  color: CodeColor;
  text: keyof typeof codeTexts;
  /** The page shows what the code says */
  applied: boolean;
  auto: boolean;
}

export const freshCodePractice: CodePracticeState = {
  ...freshPracticeState, selected: '', found: '', palette: false, color: 'blue', text: 'plain', applied: false, auto: false,
};

const SOLVED: Record<CodeExercise, Partial<CodePracticeState>> = {
  sync: { selected: 'title' },
  definition: { found: 'definition' },
  color: { color: 'green', palette: false },
  error: { text: 'amp' },
  apply: { applied: true, auto: true },
};
/** What a step starts from, even when the ones before were skipped */
const NEEDS: Partial<Record<CodeExercise, Partial<CodePracticeState>>> = {
  color: { palette: false, color: 'blue' },
  error: { ...SOLVED.color, text: 'broken' },
  apply: { ...SOLVED.color, ...SOLVED.error },
};

export const codePracticeStep: (state: CodePracticeState, action: CodeAction | PracticeMove) => CodePracticeState = practice<CodeExercise, CodePracticeState, CodeAction>(codeExercises, {
  enter: (state, step) => ({ ...state, ...NEEDS[step] }),
  solve: (state, step) => ({ ...state, ...SOLVED[step] }),
  attempt: (state, step, action) => {
    const right = (): CodePracticeState => ({ ...state, ...SOLVED[step], done: true, hint: '' });
    switch (`${step} ${action}`) {
      case 'sync select:title': case 'definition go:definition': case 'error fix:amp': case 'apply apply:auto': return right();
      case 'sync select:client': return { ...state, selected: 'client', hint: 'client' };
      case 'definition go:uses': return { ...state, found: 'uses', hint: 'uses' };
      case 'color swatch': return { ...state, palette: true };
      case 'color color:green': return state.palette ? right() : state;
      case 'color color:red': return state.palette ? { ...state, color: 'red', hint: 'red' } : state;
      case 'error fix:quotes': return { ...state, text: 'quotes', hint: 'quotes' };
      case 'apply apply:once': return { ...state, applied: true, hint: 'once' };
      default: return state;
    }
  },
});

export interface CodeLine { text: string; lit: boolean; mistake: boolean; swatch: string }

/** The code as the editor shows it, and the page, which keeps the last code applied */
export function codeView(state: CodePracticeState): { lines: CodeLine[]; page: { color: string; client: string } } {
  const step = codeExercises[state.index];
  const color = codeColors[state.color];
  const wrong = state.text === 'broken' || state.text === 'quotes';
  const lines: [text: string, of?: string][] = [
    ['<style name="titre">', 'definition'],
    [`  <property name="color">${color}</property>`, 'color'],
    ['</style>'],
    ['<label id="7">', 'title'],
    ['  <property name="style">titre</property>', 'title uses'],
    ['  <text-property name="text">Facture</text-property>', 'title'],
    ['</label>', 'title'],
    ['<label id="8">', 'client'],
    [`  <text-property name="text">${codeTexts[state.text]}</text-property>`, 'client text'],
    ['</label>', 'client'],
  ];
  const lit = (of: string) => (step === 'sync'
    ? state.selected !== '' && of.includes(state.selected)
    : step === 'definition' && (state.found === 'uses' ? /uses|definition/.test(of) : state.found === 'definition' && of === 'definition'));
  return {
    lines: lines.map(([text, of = '']) => ({ text, lit: lit(of), mistake: wrong && of.endsWith('text'), swatch: of === 'color' ? color : '' })),
    page: { color: state.applied ? color : codeColors.blue, client: state.applied && state.text === 'amp' ? 'Durand & Fils' : codeTexts.plain },
  };
}

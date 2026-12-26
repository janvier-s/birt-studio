/** A disposable in-memory invoice for the Layout practice exercise. Never touches the active report. */
export const layoutInvoiceRows = [
  { item: 'CH-120 · Chaise bureau', amount: '480,00 €' },
  { item: 'ET-210 · Étagère acier', amount: '760,00 €' },
] as const;

export const layoutExercises = ['pageNum', 'total', 'border'] as const;
export type LayoutExercise = (typeof layoutExercises)[number];
export type LayoutAction = 'footerPageNum' | 'bodyClick' | 'bold' | 'alignRight' | 'headerBorder' | 'show' | 'skip' | 'next';

export interface LayoutPracticeState {
  index: number;
  done: boolean;
  wrongPlace: boolean;
  pageNum: boolean;
  bold: boolean;
  alignRight: boolean;
  headerBorder: boolean;
}

export const freshLayoutPractice: LayoutPracticeState = {
  index: 0,
  done: false,
  wrongPlace: false,
  pageNum: false,
  bold: false,
  alignRight: false,
  headerBorder: false,
};

export function layoutPracticeStep(state: LayoutPracticeState, action: LayoutAction): LayoutPracticeState {
  const step = layoutExercises[state.index];
  if (action === 'next' || action === 'skip') {
    if ((!state.done && action === 'next') || state.index === layoutExercises.length - 1) return state;
    const nextIndex = state.index + 1;
    // Keep visual progress from previous steps so the invoice builds up naturally
    return { ...state, index: nextIndex, done: false, wrongPlace: false };
  }
  if (state.done) return state;
  if (action === 'show') {
    if (step === 'pageNum') return { ...state, pageNum: true, done: true, wrongPlace: false };
    if (step === 'total') return { ...state, bold: true, alignRight: true, done: true, wrongPlace: false };
    return { ...state, headerBorder: true, done: true, wrongPlace: false };
  }
  if (step === 'pageNum') {
    if (action === 'footerPageNum') return { ...state, pageNum: true, done: true, wrongPlace: false };
    if (action === 'bodyClick') return { ...state, wrongPlace: true };
    return state;
  }
  if (step === 'total') {
    if (action === 'bold') {
      const bold = true;
      return { ...state, bold, done: bold && state.alignRight, wrongPlace: false };
    }
    if (action === 'alignRight') {
      const alignRight = true;
      return { ...state, alignRight, done: state.bold && alignRight, wrongPlace: false };
    }
    return state;
  }
  if (step === 'border' && action === 'headerBorder') {
    return { ...state, headerBorder: true, done: true, wrongPlace: false };
  }
  return state;
}

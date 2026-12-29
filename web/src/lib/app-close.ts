// The desktop window asks the page before it closes: desktop/src-tauri/src/closing.rs. The page has no command of its own there,
// so the window calls `birtMayClose` and reads the answer, again and again while the user decides.
export type MayClose = 'wait' | 'stay' | 'close';

/** Open editors with text that is nowhere else yet, such as a formula: saving the report would not keep it */
const editors = new Set<object>();
export const typedElsewhere = () => editors.size > 0;
export function holdTyped(): () => void {
  const editor = {};
  editors.add(editor);
  return () => void editors.delete(editor);
}

/** `ask`: true when nothing is lost by closing, or when the user agreed to lose it. Gives what takes the question back */
export function answerClosing(ask: () => Promise<boolean>, scope: { birtMayClose?: (first: boolean) => MayClose } = globalThis as never) {
  let now: MayClose = 'stay';
  const mayClose = (first: boolean) => {
    if (first && now !== 'wait') {
      now = 'wait';
      // An error is not a yes: the window stays
      ask().then((yes) => (now = yes ? 'close' : 'stay'), () => (now = 'stay'));
    }
    return now;
  };
  scope.birtMayClose = mayClose;
  return () => {
    if (scope.birtMayClose === mayClose) delete scope.birtMayClose;
  };
}

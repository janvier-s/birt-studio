/** One tool call of the AI. `at`: how much of the answer was written when it began. */
export interface TurnStep {
  id: string;
  tool: string;
  target?: number;
  at: number;
  state: 'running' | 'done' | 'failed' | 'refused';
}
export type WorkRow = { text: string; step?: undefined } | { step: TurnStep; text?: undefined };

/** The steps and the words between them in their order, and the answer itself: what is written after the last step. `live`: more can come. */
export function foldedTurn(content: string, steps: readonly TurnStep[], live = false): { work: WorkRow[]; answer: string } {
  const work: WorkRow[] = [];
  let from = 0;
  const upTo = (end: number) => {
    const text = content.slice(from, end).trim();
    if (text) work.push({ text });
    from = Math.max(from, end);
  };
  for (const step of steps) {
    upTo(step.at);
    work.push({ step });
  }
  const answer = content.slice(from).trim();
  if (answer || live) return { work, answer };
  // It ended with a tool: its last words are the answer, not hidden with the steps
  const last = work.map((row) => row.text !== undefined).lastIndexOf(true);
  return last < 0 ? { work, answer: '' } : { work: work.filter((_, i) => i !== last), answer: work[last].text! };
}

/** "11s", "1m 5s": in the words of the language */
export function durationText(ms: number, words: { seconds: (s: number) => string; minutes: (m: number, s: number) => string; instant: string }): string {
  const total = Math.round(ms / 1000);
  if (total < 1) return words.instant;
  return total < 60 ? words.seconds(total) : words.minutes(Math.floor(total / 60), total % 60);
}

/** Why an answer cannot be taken back now, as the server would say it; null when it can. `current`: the name Git gives to the report on screen */
export function revertProblem(changes: { path: string; after: string; mixed: boolean }, path: string, current: string): 'OTHER_REPORT' | 'MIXED' | 'CHANGED_SINCE' | null {
  if (changes.path !== path) return 'OTHER_REPORT';
  if (changes.mixed) return 'MIXED';
  return changes.after === current ? null : 'CHANGED_SINCE';
}

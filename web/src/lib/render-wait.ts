export type RenderPhase = 'waiting' | 'run' | 'data' | 'layout' | 'output';
export type RenderStatus = { running: boolean; seconds: number; phase: RenderPhase | null; page: number | null };
export type WaitWords = { waiting: string; data: string; layout: string; page: string; dataPage: string; output: string; other: string };

/** What the engine is doing, in words. It only says what the engine really told. */
export function waitText(status: RenderStatus | null, words: WaitWords): string {
  if (!status?.phase || status.phase === 'run') return words.other;
  if (status.phase === 'layout' && status.page) return words.page.replace('{n}', String(status.page));
  // Slow rows are read while the pages are laid out
  if (status.phase === 'data' && status.page) return words.dataPage.replace('{n}', String(status.page));
  return words[status.phase];
}

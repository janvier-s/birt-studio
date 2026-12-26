// The stages of a render, as BIRT really goes through them. Rows are read while the pages are laid out,
// so the two are one stage: one never ends before the other.
import type { RenderPhase } from './render-wait.ts';

export type StageStatus = 'queued' | 'running' | 'done' | 'failed' | 'stopped' | 'skipped';
export type StageKey = 'open' | 'pages' | 'file';
export type RenderEnd = 'failed' | 'stopped';
export type RenderStage = { key: StageKey; status: StageStatus };

const KEYS: StageKey[] = ['open', 'pages', 'file'];

/** The stage of a phase told by the engine */
export function stageOf(phase: RenderPhase | 'open' | null | undefined): number {
  if (phase === 'run' || phase === 'data' || phase === 'layout') return 1;
  return phase === 'output' ? 2 : 0;
}

/** `at` is the stage the render is in, or was in when it ended without a result */
export function renderStages(at: number, end?: RenderEnd): RenderStage[] {
  return KEYS.map((key, i) => ({ key, status: i < at ? 'done' : i === at ? end ?? 'running' : end ? 'skipped' : 'queued' }));
}

const fr = {
  heading: { failed: 'Échec de l’aperçu', stopped: 'Aperçu arrêté' },
  count: '{done}/{total} fait',
  progress: 'Étapes de l’aperçu',
  title: { open: 'Ouverture du BIRT', pages: 'Données et pages', file: 'Fichier {format}' },
  detail: {
    open: { queued: '', running: 'Le BIRT est lu et vérifié', done: 'BIRT ouvert' },
    pages: { queued: 'Attend l’ouverture du BIRT', running: 'Le BIRT s’exécute', done: 'Données lues, pages mises en page' },
    file: { queued: 'Attend les pages', running: 'Écriture du fichier', done: '' },
    failed: 'Une erreur est survenue ici',
    stopped: 'Arrêté ici',
    skipped: 'Pas commencé',
  },
  status: { queued: 'en attente', running: 'en cours', done: 'fait', failed: 'échec', stopped: 'arrêté', skipped: 'non fait' } as Record<StageStatus, string>,
};
const en: typeof fr = {
  heading: { failed: 'Preview failed', stopped: 'Preview stopped' },
  count: '{done}/{total} done',
  progress: 'Stages of the preview',
  title: { open: 'Opening the report', pages: 'Data and pages', file: '{format} file' },
  detail: {
    open: { queued: '', running: 'The report is read and checked', done: 'Report opened' },
    pages: { queued: 'Waiting for the report', running: 'The report is running', done: 'Data read, pages laid out' },
    file: { queued: 'Waiting for the pages', running: 'Writing the file', done: '' },
    failed: 'An error happened here',
    stopped: 'Stopped here',
    skipped: 'Not started',
  },
  status: { queued: 'queued', running: 'running', done: 'done', failed: 'failed', stopped: 'stopped', skipped: 'not done' },
};
export const stageText = (lang: string) => (lang === 'en' ? en : fr);

// Everything the preview knows of its renders, as one value, changed by `renderStep` only. It belongs to one report.
// The engine makes one file at a time. A file to download goes before the preview, and never changes what is said of it:
// a preview that had to give way is still owed (`next`), however the file ends.
import type { OutputFormat } from '../components/preview/output-format';
import type { WritingQueries } from '../api';
import type { PdfArea } from './pdf-areas';
import type { RenderProblem } from './render-problems';

/** Made to be downloaded, not shown. PDFUA: a PDF for screen readers, whatever the setting of the preview says */
export type OfficeFormat = 'DOCX' | 'XLSX' | 'PPTX' | 'PDFUA';
export type RenderTarget = OutputFormat | OfficeFormat;
export const isOffice = (target: RenderTarget): target is OfficeFormat => target !== 'PDF' && target !== 'HTML';

/** Why a change was not rendered by itself */
export type Pause = 'pausedStopped' | 'pausedOff' | 'pausedDatabase' | 'pausedWrites' | 'pausedTrust';
/** `at`: the last stage the engine told */
export type Run = { id: string; since: number; target: RenderTarget; at: number };
/** The errors of a render. `refused`: the chosen connection refuses this BIRT, another try would say the same */
export type Said = { text: string; problems: RenderProblem[]; refused?: boolean };
export type Pages = { ms: number; fonts: string[]; at: number } & ({ format: 'PDF'; url: string; areas: PdfArea[]; blob: Blob } | { format: 'HTML'; html: string | null; trusted?: boolean });
/** Queries that change the database wait for an answer, at every render */
export type Question = WritingQueries & { target: RenderTarget };

export interface RenderState {
  run: Run | null;
  /** The preview still to make, or why it is not made */
  next: { step: 'scheduled'; wait: number } | { step: 'interrupted' } | { step: 'paused'; why: Pause } | null;
  question: Question | null;
  /** What the last preview was made from */
  madeFrom: string;
  /** How the last preview ended, when there is something to say */
  last: { end: 'done'; said: Said } | { end: 'failed'; said: Said; at: number; target: RenderTarget } | { end: 'stopped'; at: number; target: RenderTarget } | null;
  /** What the last file to download said */
  exported: Said | null;
  /** The last preview that gave a result */
  pages: Pages | null;
  /** A preview failed since: `pages` are to look at only */
  failed: boolean;
  /** The last PDF, and the one before it, to compare them */
  lastPdf: Blob | null;
  previousPdf: Blob | null;
  /** The parameters the report was missing. They stay in place while they are typed. */
  needed: string[];
  /** The words of BIRT are shown under the errors */
  detail: boolean;
}

export type RenderEvent =
  | { type: 'otherReport' | 'declined' | 'trusted' | 'detail' }
  /** Something to render by itself, or why not */
  | { type: 'changed'; wait: number; why: Pause | null }
  /** The same while the automatic preview is off */
  | { type: 'changedOff'; from: string }
  | { type: 'started'; run: Run; from: string }
  // The end of a run: ignored when another took its place
  | { type: 'stage'; id: string; at: number }
  | { type: 'done'; id: string; said: Said | null; pages: Pages | null }
  | { type: 'failed'; id: string; said: Said; at?: number; needed: string[] }
  | { type: 'stopped'; id: string; at?: number }
  | { type: 'refused'; id: string; why: Pause; question: Question | null };

export const nothingRendered: RenderState = {
  run: null, next: null, question: null, madeFrom: '', last: null, exported: null, pages: null, failed: false, lastPdf: null, previousPdf: null, needed: [], detail: false,
};

/** A preview scheduled meanwhile still comes: nothing is paused */
const paused = ({ next }: RenderState, why: Pause): RenderState['next'] => (next?.step === 'scheduled' ? next : { step: 'paused', why });

export function renderStep(state: RenderState, event: RenderEvent): RenderState {
  const { run, next } = state;
  if ('id' in event && event.id !== run?.id) return state;
  const office = run !== null && isOffice(run.target);
  switch (event.type) {
    case 'otherReport':
      return nothingRendered;
    case 'changed':
      return { ...state, next: event.why ? { step: 'paused', why: event.why } : { step: 'scheduled', wait: event.wait } };
    case 'changedOff':
      if (next?.step === 'interrupted') return state; // Made again from the report as it is then
      if (state.madeFrom && state.madeFrom !== event.from) return { ...state, next: { step: 'paused', why: 'pausedOff' } };
      return next?.step === 'scheduled' || (next?.step === 'paused' && next.why === 'pausedOff') ? { ...state, next: null } : state;
    case 'started':
      if (isOffice(event.run.target)) return { ...state, run: event.run, question: null, next: run && !office ? { step: 'interrupted' } : next };
      // After a file that went first, its errors stay
      return { ...state, run: event.run, question: null, next: null, madeFrom: event.from, exported: next?.step === 'interrupted' ? state.exported : null };
    case 'stage':
      return event.at === run!.at ? state : { ...state, run: { ...run!, at: event.at } };
    case 'done':
      if (office) return { ...state, run: null, exported: event.said };
      return {
        ...state, run: null, last: event.said && { end: 'done', said: event.said }, pages: event.pages, failed: false, needed: [], detail: false,
        ...(event.pages?.format === 'PDF' && { previousPdf: state.lastPdf, lastPdf: event.pages.blob }),
      };
    case 'failed': {
      const needed = event.needed.length ? event.needed : state.needed;
      if (office) return { ...state, run: null, exported: event.said, needed };
      return { ...state, run: null, last: { end: 'failed', said: event.said, at: event.at ?? run!.at, target: run!.target }, failed: true, needed };
    }
    case 'stopped':
      if (office) return { ...state, run: null, exported: null };
      return { ...state, run: null, last: { end: 'stopped', at: event.at ?? run!.at, target: run!.target }, next: paused(state, 'pausedStopped') };
    case 'refused':
      if (office) return { ...state, run: null, exported: null, question: event.question };
      return { ...state, run: null, last: null, next: paused(state, event.why), question: event.question };
    case 'declined':
      return { ...state, question: null };
    case 'trusted':
      return next?.step === 'paused' && next.why === 'pausedTrust' ? { ...state, next: { step: 'interrupted' } } : state;
    case 'detail':
      return { ...state, detail: !state.detail };
  }
}

/** In how many milliseconds the next preview starts, `null` when none does. A file to download, or a question, goes first. */
export function startsIn({ run, next, question }: RenderState): number | null {
  if (question || (run && isOffice(run.target))) return null;
  return next?.step === 'scheduled' ? next.wait : next?.step === 'interrupted' ? 0 : null;
}

/** From one run to the next without a rest between them */
export const isBusy = (state: RenderState) => state.run !== null || startsIn(state) === 0;


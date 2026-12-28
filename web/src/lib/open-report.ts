// The report on screen, in one value: docs/specs/REPORT_LIFECYCLE.md, rule 2.
import type { InUse, PasteMissing } from '../api';
import type { ElementInspector, ReportSnapshot } from '../types';

/** An open report, and what is only about it: opening another one replaces it whole, with its questions */
export interface OpenDoc {
  /** A new number each time: an answer, a question or a click made for another one is dropped */
  visit: number;
  snapshot: ReportSnapshot;
  selectedId: number | null;
  /** With Cmd+click: the element above and others. A plain selection leaves only itself. */
  manySelected: number[];
  inspector: ElementInspector | null;
  // Questions before a change that breaks something else, and copies that do not fit
  renameAsk: { detail: InUse; name: string; left: boolean; uses?: { count: number; byName?: boolean }; run: () => Promise<void>; dropped?: () => void } | null;
  deleteAsk: { detail: InUse; ids: number[] } | null;
  pasteMissing: PasteMissing | null;
  newPage: { like?: number; from?: number } | null;
}
export type DocChange = Partial<Omit<OpenDoc, 'visit'>>;

export const NOTHING: Omit<OpenDoc, 'visit' | 'snapshot'> = { selectedId: null, manySelected: [], inspector: null, renameAsk: null, deleteAsk: null, pasteMissing: null, newPage: null };

/** `doc` is read at once: an answer can come before the next drawing */
export function holdReport(draw: (doc: OpenDoc | null) => void) {
  let visits = 0;
  const put = (next: OpenDoc | null) => {
    const asked = held.doc?.renameAsk;
    held.doc = next;
    draw(next);
    // Answered, cancelled, replaced or gone with the report: a form that waits for the answer always hears of it
    if (asked !== next?.renameAsk) asked?.dropped?.();
  };
  const held = {
    doc: null as OpenDoc | null,
    open: (snapshot: ReportSnapshot, selectedId: number | null) => put({ ...NOTHING, visit: ++visits, snapshot, selectedId }),
    close: () => put(null),
    /** False when that report is not the one on screen any more: nothing is changed */
    change(visit: number | undefined, change: DocChange): boolean {
      if (!held.doc || held.doc.visit !== visit) return false;
      put({ ...held.doc, ...change });
      return true;
    },
  };
  return held;
}

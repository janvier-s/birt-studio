// Notes on the PDF preview. A note holds on to its element, so that it follows it when the PDF is made again.
import type { ChatRef } from './chat-refs';
import { boxesOf, type PdfArea } from './pdf-areas.ts';

/** x, y, width, height in points, from the top left */
export type Rect = [number, number, number, number];
export type NoteState = 'open' | 'sent' | 'done';

export interface Spot {
  page: number;
  rect: Rect;
  element?: number;
  /** An element is drawn once per row or page: which of its copies */
  copy?: number;
  /** From the top left of the element, and the size of the zone */
  offset?: Rect;
  /** The elements in the zone */
  under: number[];
}
export interface Note extends Spot {
  id: string;
  n: number;
  /** Name of the element when the note was written, for when it is gone */
  label: string;
  text: string;
  state: NoteState;
  /** Found by the AI while it proofread the PDF. Rewritten by the user, it becomes theirs. */
  by?: 'ai';
}

const shared = ([ax, ay, aw, ah]: Rect, [bx, by, bw, bh]: Rect) =>
  Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx)) * Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));

/** What a zone drawn on a page points at: the element that looks most like it in place and size */
export function spotOf(areas: PdfArea[], page: number, rect: Rect): Spot {
  const [x, y, w, h] = rect;
  const boxOf = (a: PdfArea): Rect => [a[2], a[3], a[4], a[5]];
  const size = (a: PdfArea) => a[4] * a[5];
  const touched = areas.filter((a) => a[0] === page && shared(rect, boxOf(a)) > 0);
  const likeness = (a: PdfArea) => shared(rect, boxOf(a)) / (size(a) + w * h - shared(rect, boxOf(a)));
  // With equal boxes the innermost element comes last
  const main = touched.reduce<PdfArea | null>((best, a) => (!best || likeness(a) >= likeness(best) ? a : best), null);
  const inside = touched.filter((a) => shared(rect, boxOf(a)) >= size(a) / 2);
  const under = [...new Set(inside.map((a) => a[1]))].filter((id) => id !== main?.[1]).slice(0, 12);
  if (!main) return { page, rect, under };
  return { page, rect, under, element: main[1], copy: boxesOf(areas, main[1]).indexOf(main), offset: [x - main[2], y - main[3], w, h] };
}

/** Where the note is in the PDF of now, or null when its element is not there any more */
export function placeOf(note: Spot, areas: PdfArea[], pages: number): { page: number; rect: Rect } | null {
  if (note.element == null || !note.offset) return note.page <= pages ? { page: note.page, rect: note.rect } : null;
  const boxes = boxesOf(areas, note.element);
  if (!boxes.length) return null;
  const [page, , x, y] = boxes[Math.min(note.copy ?? 0, boxes.length - 1)];
  const [dx, dy, w, h] = note.offset;
  return { page, rect: [x + dx, y + dy, w, h] };
}

/** The notes still to be done, with the element each is about, for the canvas */
export function notesByElement(notes: Note[]): { element: number; notes: Note[] }[] {
  const groups = new Map<number, Note[]>();
  for (const note of notes) {
    if (note.element != null && note.state !== 'done') groups.set(note.element, [...(groups.get(note.element) ?? []), note]);
  }
  return [...groups].map(([element, own]) => ({ element, notes: own }));
}

export const nextNumber = (notes: Note[]) => Math.max(0, ...notes.map((note) => note.n)) + 1;

/** The notes after a review: its findings, in the place of those of an earlier one on the same pages that were never sent */
export function withFindings(notes: Note[], findings: (Spot & { text: string; label: string })[], pages: number[], newId: () => string, placed: (note: Note) => number = (note) => note.page): Note[] {
  const kept = notes.filter((note) => note.by !== 'ai' || note.state !== 'open' || !pages.includes(placed(note)));
  return findings.reduce<Note[]>((all, found) => [...all, { ...found, id: newId(), n: nextNumber(all), state: 'open', by: 'ai' }], kept);
}

/** What the AI reads. `reference` gives the link of an element, or null when the report lost it. */
export function noteRef(note: Note, { report, place, copies, reference, picture }: {
  report: string;
  place: { page: number; rect: Rect } | null;
  copies: number;
  reference: (id: number) => string | null;
  picture?: string;
}): ChatRef {
  const main = note.element == null ? null : reference(note.element);
  const inside = note.under.map(reference).filter(Boolean);
  const [x, y, w, h] = (place?.rect ?? note.rect).map(Math.round);
  const lines = [
    `[Annotation ${note.n} on the PDF preview, page ${place?.page ?? note.page}, zone of ${w} x ${h} points at ${x}, ${y} from the top left]`,
    main ?? (note.element == null ? 'No element there: an empty place of the page.' : `The element it was on is gone: ${JSON.stringify(note.label)}.`),
    copies > 1 ? `This element is printed ${copies} times: a change applies to all of them.` : '',
    inside.length ? `Also in the zone:\n${inside.join('\n')}` : '',
    note.by === 'ai'
      ? `Found by the AI while proofreading the PDF, and the user asks to fix it: ${JSON.stringify(note.text)}`
      : `Note of the user: ${JSON.stringify(note.text)}`,
  ];
  return { kind: 'note', label: `${note.n} · ${note.text.length > 30 ? `${note.text.slice(0, 30)}...` : note.text}`, text: lines.filter(Boolean).join('\n'), note: { id: note.id, n: note.n, report }, ...(picture && { picture }) };
}

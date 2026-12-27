// The notes of a report, on its five surfaces. A note holds on to its element, or to its text in the code, so that it
// follows them when they move.
import { fenced, type ChatRef } from './chat-refs.ts';
import { elementCode } from './code-drafts.ts';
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

export type Surface = 'pdf' | 'html' | 'canvas' | 'property' | 'code';
export type CodeKind = 'xml' | 'script' | 'sql';

export interface ElementTarget {
  surface: 'html' | 'canvas';
  elementId: number;
}
export interface PropertyTarget {
  surface: 'property';
  elementId: number;
  propertyName: string;
  propertyLabel: string;
  /** When the note was written. Never that of a password */
  propertyValue: string;
}
export interface CodeTarget {
  surface: 'code';
  codeKind: CodeKind;
  scriptName?: string;
  startLine: number;
  endLine: number;
  /** The selected text, cut at `MAX_SNIPPET_LINES` lines: the note is found again by it */
  snippet: string;
  /** The owner of the script or of the query. In the XML, the element around the text */
  elementId?: number;
}
/** What a note outside the PDF is about */
export type NoteTarget = ElementTarget | PropertyTarget | CodeTarget;

interface NoteText {
  id: string;
  n: number;
  /** Name of the element when the note was written, for when it is gone */
  label: string;
  text: string;
  state: NoteState;
  /** Found by the AI while it proofread the PDF. Rewritten by the user, it becomes theirs. */
  by?: 'ai';
}
/** The first notes were all on the PDF: theirs have no surface */
export type PdfNote = NoteText & Spot & { surface?: undefined };
export type Note = PdfNote | (NoteText & NoteTarget);

export const isPdfNote = (note: Note): note is PdfNote => note.surface === undefined;
export const surfaceOf = (note: Note): Surface => note.surface ?? 'pdf';
export const elementOf = (note: Note): number | undefined => (isPdfNote(note) ? note.element : note.elementId);

export const MAX_SNIPPET_LINES = 20;
const MAX_SNIPPET = 6000;
const MAX_VALUE = 2000;

/** The passwords of the data sources stay out of the notes, which are kept and sent */
export const withoutPasswords = (xml: string) => xml.replace(/(<encrypted-property\b[^>]*>)[^<]*/g, '$1***');

export function codeTarget(selection: Omit<CodeTarget, 'surface' | 'snippet'> & { text: string }): CodeTarget {
  const { text, ...place } = selection;
  return { surface: 'code', ...place, snippet: withoutPasswords(text).split('\n').slice(0, MAX_SNIPPET_LINES).join('\n').slice(0, MAX_SNIPPET) };
}

export function propertyTarget(elementId: number, name: string, label: string, value: unknown): PropertyTarget {
  const text = value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value);
  return { surface: 'property', elementId, propertyName: name, propertyLabel: label, propertyValue: /password/i.test(name) ? '' : text.slice(0, MAX_VALUE) };
}

/** The lines of a code note in the text of now: the closest place that still has its text, or null */
export function codePlace(note: Pick<CodeTarget, 'startLine' | 'endLine' | 'snippet'>, code: string): { startLine: number; endLine: number } | null {
  if (!note.snippet.trim()) return null;
  const text = withoutPasswords(code).replace(/\r\n/g, '\n');
  let best: number | null = null;
  let line = 1;
  let from = 0;
  for (let at = text.indexOf(note.snippet); at >= 0; at = text.indexOf(note.snippet, at + 1)) {
    for (let next = text.indexOf('\n', from); next >= 0 && next < at; next = text.indexOf('\n', from)) {
      line++;
      from = next + 1;
    }
    if (best === null || Math.abs(line - note.startLine) < Math.abs(best - note.startLine)) best = line;
  }
  return best === null ? null : { startLine: best, endLine: best + note.endLine - note.startLine };
}

/** The text a code note is about, in the XML of the report. Undefined when the XML cannot tell. */
export function codeOfNote(note: Pick<CodeTarget, 'codeKind' | 'scriptName' | 'elementId'>, xml: string): string | undefined {
  if (note.codeKind === 'xml') return xml;
  const name = note.codeKind === 'sql' ? 'queryText' : note.scriptName;
  return note.elementId == null || !name ? undefined : elementCode(xml, note.elementId, name);
}

/** The note with its lines of now. Unchanged when its text is not found, or when it is not on code. */
export function atLines<T extends Note>(note: T, code: string | undefined): T {
  const place = note.surface === 'code' && code !== undefined ? codePlace(note, code) : null;
  return place ? { ...note, ...place } : note;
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
    const element = elementOf(note);
    if (element != null && note.state !== 'done') groups.set(element, [...(groups.get(element) ?? []), note]);
  }
  return [...groups].map(([element, own]) => ({ element, notes: own }));
}

/** The width of the numbers of some notes, side by side */
const pinWidth = (notes: Pick<Note, 'n' | 'by'>[]) => notes.reduce((sum, { n, by }) => sum + 1 + Math.max(20, 8 + 7 * String(n).length) + (by ? 12 : 0), -1);
const PIN_HEIGHT = 20;

/** Where to draw the numbers of each element: on its top left corner, inside the canvas, and beside those already there */
export function pinPlaces(places: { top: number; left: number; notes: Pick<Note, 'n' | 'by'>[] }[]): { top: number; left: number }[] {
  const drawn: { top: number; left: number; width: number }[] = [];
  for (const { top, left, notes } of places) {
    const width = pinWidth(notes);
    const pin = { top: Math.max(4, top - 12), left: Math.max(4, left - width * 0.95), width };
    for (let hit; (hit = drawn.find((o) => Math.abs(o.top - pin.top) < PIN_HEIGHT && pin.left < o.left + o.width && o.left < pin.left + pin.width)); ) pin.left = hit.left + hit.width + 2;
    drawn.push(pin);
  }
  return drawn.map(({ top, left }) => ({ top, left }));
}

export const nextNumber = (notes: Note[]) => Math.max(0, ...notes.map((note) => note.n)) + 1;

/** The notes after a review: its findings, in the place of those of an earlier one on the same pages that were never sent */
export function withFindings(notes: Note[], findings: (Spot & { text: string; label: string })[], pages: number[], newId: () => string, placed: (note: PdfNote) => number = (note) => note.page): Note[] {
  const kept = notes.filter((note) => !isPdfNote(note) || note.by !== 'ai' || note.state !== 'open' || !pages.includes(placed(note)));
  return findings.reduce<Note[]>((all, found) => [...all, { ...found, id: newId(), n: nextNumber(all), state: 'open', by: 'ai' }], kept);
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

function pdfLines(note: PdfNote, place: { page: number; rect: Rect } | null, copies: number, reference: (id: number) => string | null): string[] {
  const main = note.element == null ? null : reference(note.element);
  const inside = note.under.map(reference).filter(Boolean);
  const [x, y, w, h] = (place?.rect ?? note.rect).map(Math.round);
  return [
    `[Annotation ${note.n} on the PDF preview, page ${place?.page ?? note.page}, zone of ${w} x ${h} points at ${x}, ${y} from the top left]`,
    main ?? (note.element == null ? 'No element there: an empty place of the page.' : `The element it was on is gone: ${JSON.stringify(note.label)}.`),
    copies > 1 ? `This element is printed ${copies} times: a change applies to all of them.` : '',
    inside.length ? `Also in the zone:\n${inside.join('\n')}` : '',
  ];
}

function targetLines(note: Exclude<Note, PdfNote>, reference: (id: number) => string | null): string[] {
  const element = note.elementId == null ? '' : reference(note.elementId) ?? `The element it was on is gone: ${JSON.stringify(note.label)}.`;
  if (note.surface === 'property') {
    return [
      `[Annotation ${note.n} on a property: ${oneLine(note.propertyLabel)} (${note.propertyName})]`,
      element,
      note.propertyValue ? `Value when the note was written: ${JSON.stringify(note.propertyValue)}` : 'It had no value of its own when the note was written, or the value is not shown.',
    ];
  }
  if (note.surface === 'code') {
    const lines = note.startLine === note.endLine ? `line ${note.startLine}` : `lines ${note.startLine}-${note.endLine}`;
    const where = note.codeKind === 'xml' ? 'the XML of the report' : note.codeKind === 'sql' ? 'the SQL query' : `the script ${note.scriptName ?? ''}`.trim();
    const cut = note.endLine - note.startLine + 1 > MAX_SNIPPET_LINES ? `\n[cut after ${MAX_SNIPPET_LINES} lines]` : '';
    return [`[Annotation ${note.n} on ${where}, ${lines}]`, element, fenced(note.codeKind === 'script' ? 'javascript' : note.codeKind, `${note.snippet}${cut}`)];
  }
  return [`[Annotation ${note.n} on ${note.surface === 'html' ? 'the HTML preview' : 'the canvas'}]`, element];
}

/** What the AI reads. `reference` gives the link of an element, or null when the report lost it. The rest is for the PDF. */
export function noteRef(note: Note, { report, place = null, copies = 0, reference, picture }: {
  report: string;
  place?: { page: number; rect: Rect } | null;
  copies?: number;
  reference: (id: number) => string | null;
  picture?: string;
}): ChatRef {
  const lines = [
    ...(isPdfNote(note) ? pdfLines(note, place, copies, reference) : targetLines(note, reference)),
    note.by === 'ai'
      ? `Found by the AI while proofreading the PDF, and the user asks to fix it: ${JSON.stringify(note.text)}`
      : `Note of the user: ${JSON.stringify(note.text)}`,
  ];
  return { kind: 'note', label: `${note.n} · ${note.text.length > 30 ? `${note.text.slice(0, 30)}...` : note.text}`, text: lines.filter(Boolean).join('\n'), note: { id: note.id, n: note.n, report }, ...(picture && { picture }) };
}

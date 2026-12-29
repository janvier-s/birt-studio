// The rules for opening, saving, closing and switching reports, as a pure function: docs/specs/REPORT_LIFECYCLE.md.
// 111-report-session.test.mjs plays them in any order.
import type { InUse, PasteMissing, VersionChoice, VersionNeed } from '../api';
import type { ElementInspector, ReportSnapshot } from '../types';
import type { CodeDrafts } from './code-drafts';

export type Next = { open: string; close?: undefined } | { close: true; open?: undefined };
/** Is the report of this window still the one of the engine? If not, `other` is what the engine has, or null.
    `typed`: this window opened it, and the user went on typing here. `engine`: it started again, and this window has the only copy of unsaved edits, if any */
export type Owner = 'here' | { other: string | null; why: 'elsewhere' | 'typed' | 'engine' };

/** What is only about the report on screen, and goes away with it */
export interface View {
  selectedId: number | null;
  /** With Cmd+click: the element above and others. A plain selection leaves only itself. */
  manySelected: number[];
  inspector: ElementInspector | null;
  // Questions before a change that breaks something else, and copies that do not fit
  renameAsk: { detail: InUse; name: string; left: boolean; uses?: { count: number; byName?: boolean }; run: () => Promise<void>; dropped?: () => void } | null;
  deleteAsk: { detail: InUse; ids: number[] } | null;
  pasteMissing: PasteMissing | null;
  newPage: { like?: number; from?: number } | null;
  /** The "save as" window: what is typed in it, and why the last try failed */
  saveAs: { name: string; folder: string; browse: boolean; error?: string } | null;
  // Waits until the code editor has shown it
  scriptAsked: number | null;
  xmlLineAsked: number | null;
}
export const NOTHING: View = { selectedId: null, manySelected: [], inspector: null, renameAsk: null, deleteAsk: null, pasteMissing: null, newPage: null, saveAs: null, scriptAsked: null, xmlLineAsked: null };

/** Typed XML, and the text it was typed in: what both changed can then be put together */
export interface SetAside {
  base: string;
  text: string;
}

/** Typed in the code, and not in the engine yet */
interface Typed {
  drafts: CodeDrafts;
  xmlTyped: boolean;
  /** XML that changes made elsewhere have replaced, until the user takes it back or drops it */
  aside: SetAside[];
}
export interface Doc extends View, Typed {
  /** A new number for each report shown */
  visit: number;
  snapshot: ReportSnapshot;
  owner: Owner;
  /** Changes with each typed text */
  typedSeq: number;
}

/** What a save needs, kept from one question to the next */
interface SaveChoices { next?: Next; target?: string; disk?: string; version?: VersionChoice }
/** `agreed` and `xml`: what the user agreed to lose. `keep`: the same report comes back. `save`: the other one is saved first */
interface Leaving { next?: Next; agreed?: number; xml?: string; expected?: string | null; keep?: boolean; save?: boolean }
type NewTask = { kind: 'start' | 'leave' | 'show' | 'save' } & Leaving & SaveChoices;
export type Task = NewTask & { id: number };
type SaveAsk = { kind: 'overwrite'; code: 'FILE_CHANGED' | 'FILE_EXISTS'; disk?: string } | { kind: 'version'; need: VersionNeed };
/** `other`: the report of another window has unsaved edits, and stands in the way back to this one */
export type Ask = { kind: 'leave'; next: Next } | { kind: 'other'; path: string; xml: string } | (SaveAsk & SaveChoices);

export interface Session {
  engine: 'starting' | 'down' | 'up';
  doc: Doc | null;
  /** One at a time */
  task: Task | null;
  ask: Ask | null;
  /** The server said something: look again when no task runs */
  stale: boolean;
  /** And it was an edit of the AI: another report may be shown at once */
  follow: boolean;
  ids: number;
  /** Changes with the task, the snapshot and the owner */
  rev: number;
}

/** What the engine has open. `closed`: a user closed the last one. If not, the engine started again */
interface Found { snapshot: ReportSnapshot | null; closed: boolean }
/** `id`: the task it answers. `visit`: the report it is about */
export type SessionEvent =
  | { type: 'connect' | 'discard' | 'saveOther' | 'cancel' | 'back' | 'show' | 'look' }
  | { type: 'leave'; next: Next; agreed?: boolean; visit?: number }
  /** `answer`: yes to the question on screen. A plain save answers nothing */
  | { type: 'save'; answer?: boolean; target?: string; version?: VersionChoice }
  | { type: 'typed' | 'moved'; visit: number | undefined; change: Partial<Typed> }
  | { type: 'view'; visit: number | undefined; change: Partial<View> }
  | { type: 'edited'; visit: number | undefined; snapshot: ReportSnapshot }
  | { type: 'opened'; id: number; snapshot: ReportSnapshot }
  | { type: 'closed'; id: number }
  | { type: 'failed'; id: number; down?: boolean }
  | ({ type: 'refused'; id: number } & Found)
  | { type: 'conflict'; id: number; ask: SaveAsk }
  | { type: 'saved'; id: number; path: string; revision: string }
  | { type: 'event' | 'unread'; follow?: boolean }
  | ({ type: 'seen'; rev: number; follow?: boolean } & Found);

export const typed = (doc: Doc) => doc.drafts.length > 0 || doc.xmlTyped || doc.aside.length > 0;
export const dirty = (doc: Doc) => typed(doc) || !!doc.snapshot.needsSave;
/** What this window believes is open in the engine: an open or a close is refused when it is something else */
export const expected = ({ doc }: Session) => (!doc ? null : doc.owner === 'here' ? doc.snapshot.path : doc.owner.other);
/** The engine started again: its unsaved edits are on this screen, and nowhere else */
export const onlyHere = (doc: Doc) => doc.owner !== 'here' && doc.owner.why === 'engine' && !!doc.snapshot.needsSave;
/** Another report is open, and the user must choose before anything else */
export const mustChoose = (doc: Doc | null) => !!doc && doc.owner !== 'here' && doc.owner.other !== null && !onlyHere(doc);

export const START: Session = { engine: 'starting', doc: null, task: null, ask: null, stale: false, follow: false, ids: 0, rev: 0 };

/** Another report: everything that belonged to the one before goes with it */
const fresh = (s: Session, snapshot: ReportSnapshot): Session => ({
  ...s, ids: s.ids + 1, engine: 'up', ask: null,
  doc: { ...NOTHING, visit: s.ids + 1, snapshot, owner: 'here', drafts: [], xmlTyped: false, aside: [], typedSeq: 0 },
});
const put = (s: Session, doc: Partial<Doc>): Session => ({ ...s, doc: { ...s.doc!, ...doc } });
/** The typed text may go: there is none, or it is the very text the user agreed to lose */
const mayGo = (doc: Doc, agreed?: number) => !typed(doc) || doc.typedSeq === agreed;
/** One task at a time. Its answer is known by its number */
const begin = (s: Session, task: NewTask): Session => ({ ...s, ids: s.ids + 1, ask: null, task: { ...task, id: s.ids + 1 } });
/** To open or close. `xml` is the unsaved text of the engine that the user agreed to lose */
const leaving = (s: Session, next: Next, xml?: string) => begin(s, { kind: 'leave', next, xml, agreed: s.doc?.typedSeq, expected: expected(s) });
const mine = (s: Session, snapshot: ReportSnapshot) => put(s, { snapshot, owner: 'here' });
const taken = (s: Session, other: string | null, why: 'elsewhere' | 'typed' | 'engine') => put({ ...s, ask: null }, { owner: { other, why } });

/** The engine has nothing open. Closed in another window: its unsaved edits were given up there */
function empty(s: Session, closed: boolean): Session {
  const { doc } = s;
  if (!doc) return s;
  if (onlyHere(doc) || !closed) return taken(s, null, 'engine');
  if (!typed(doc)) return { ...s, doc: null, ask: null };
  const { why } = doc.owner === 'here' ? { why: 'elsewhere' as const } : doc.owner;
  return put(taken(s, null, why), { snapshot: { ...doc.snapshot, needsSave: false } });
}

/** What the engine says is only good if nothing moved since it was asked */
export function reduce(s: Session, e: SessionEvent): Session {
  const next = step(s, e);
  const moved = next.task !== s.task || next.doc?.snapshot !== s.doc?.snapshot || next.doc?.owner !== s.doc?.owner;
  return moved ? { ...next, rev: s.rev + 1 } : next;
}

function step(s: Session, e: SessionEvent): Session {
  const { doc, task, ask } = s;
  const late = { ...s, stale: true };
  const answers = task && 'id' in e && e.id === task.id;
  const done = { ...s, task: null };
  switch (e.type) {
    case 'connect': return task || doc ? s : begin({ ...s, engine: 'starting' }, { kind: 'start' });
    case 'leave':
      if ((task && task.kind !== 'start') || mustChoose(doc) || (e.next.close && !doc)) return s;
      // The button already said what is lost, about the report of that moment
      if (e.agreed) return e.visit === doc?.visit ? leaving(s, e.next, doc?.snapshot.xml) : s;
      return doc && dirty(doc) ? { ...done, ask: { kind: 'leave', next: e.next } } : leaving(s, e.next);
    case 'discard':
      if (task) return s;
      if (ask?.kind === 'leave') return leaving(s, ask.next, doc?.snapshot.xml);
      if (ask?.kind === 'other') return begin(s, { kind: 'leave', next: { open: doc!.snapshot.path }, keep: true, xml: ask.xml, expected: ask.path });
      return s;
    case 'saveOther': // The other report is saved first, in the same task
      if (task || ask?.kind !== 'other') return s;
      return begin(s, { kind: 'leave', next: { open: doc!.snapshot.path }, keep: true, save: true, expected: ask.path });
    case 'cancel': return task ? s : { ...s, ask: null };
    case 'back':
      if (!doc || task || doc.owner === 'here') return s;
      return begin(s, { kind: 'leave', next: { open: doc.snapshot.path }, keep: true, expected: expected(s) });
    case 'show': return task || !doc || !mustChoose(doc) ? s : begin(s, { kind: 'show', agreed: doc.typedSeq });
    case 'save': {
      if (!doc || task || doc.owner !== 'here') return s;
      const { next, target, disk, version }: SaveChoices = !e.answer || !ask || ask.kind === 'other' ? {} : ask;
      return begin(s, { kind: 'save', next, target: e.target ?? target, disk, version: e.version ?? version });
    }
    case 'typed': return e.visit !== doc?.visit ? s : put(s, { ...e.change, typedSeq: doc!.typedSeq + 1 });
    // Applied, set aside, or renamed with its report: what the user agreed to lose stays the same
    case 'moved':
    case 'view': return e.visit !== doc?.visit ? s : put(s, e.change);
    case 'edited': return !doc || e.visit !== doc.visit || e.snapshot.path !== doc.snapshot.path ? late : put(s, { snapshot: e.snapshot });
    case 'opened': // also what `show` read, and what a start found
      if (!answers) return late;
      if (!doc) return fresh(done, e.snapshot);
      if (task.keep || (e.snapshot.path === doc.snapshot.path && (task.kind === 'show' || !mayGo(doc, task.agreed)))) return mine(done, e.snapshot);
      return mayGo(doc, task.agreed) ? fresh(done, e.snapshot) : taken(done, e.snapshot.path, 'typed');
    case 'closed': // also a start that found nothing
      if (!answers) return late;
      return !doc || mayGo(doc, task.agreed) ? { ...done, engine: 'up', doc: null } : put(taken(done, null, 'typed'), { snapshot: { ...doc.snapshot, needsSave: false } });
    case 'failed':
      return !answers ? s : { ...done, stale: !e.down, engine: doc ? s.engine : e.down ? 'down' : 'up' };
    case 'refused': { // The engine has another report, or other edits: `snapshot` is what it has now
      if (!answers) return late;
      const { snapshot: now } = e;
      const next = task.next!; // only an open or a close is refused
      const agreed = doc && !task.keep && task.xml === doc.snapshot.xml && mayGo(doc, task.agreed);
      if (!now) return agreed ? { ...done, doc: null } : empty(done, e.closed);
      const wanted = now.path === next.open;
      if (!doc || (agreed && onlyHere(doc)) || (wanted && now.path !== doc.snapshot.path && mayGo(doc, task.agreed))) {
        const found = fresh(done, now);
        return !wanted && now.needsSave ? { ...found, ask: { kind: 'leave', next } } : found;
      }
      if (now.path !== doc.snapshot.path) {
        if (!task.keep || !now.needsSave) return onlyHere(doc) ? taken(done, now.path, 'engine') : taken(done, now.path, 'elsewhere');
        // Nothing to lose here: the other report is shown, and the question is about it
        if (!typed(doc)) return { ...fresh(done, now), ask: { kind: 'leave', next } };
        return { ...taken(done, now.path, 'elsewhere'), ask: { kind: 'other', path: now.path, xml: now.xml } };
      }
      const same = mine(done, now);
      return !task.keep && dirty(same.doc!) ? { ...same, ask: { kind: 'leave', next } } : same;
    }
    case 'conflict': { // Each question keeps what the other one was answered
      const { next, target, disk, version }: SaveChoices = task ?? {};
      return answers ? { ...done, ask: { next, target, disk, version, ...e.ask } } : s;
    }
    case 'saved': { // A new name is still the same report, but a later edit may already be on screen.
      if (!answers) return late;
      const snapshot = doc!.snapshot;
      const needsSave = e.revision !== snapshot.revision;
      return { ...put(done, { snapshot: { ...snapshot, path: e.path, fileName: e.path.split('/').pop()!, needsSave } }), stale: true };
    }
    case 'event': return { ...late, follow: s.follow || !!e.follow };
    case 'look': return { ...s, stale: false, follow: false };
    case 'unread': return { ...s, follow: s.follow || !!e.follow }; // No answer says nothing about the report
    case 'seen': { // What the engine has open now
      if (task || e.rev !== s.rev) return { ...late, follow: s.follow || !!e.follow };
      const { snapshot } = e;
      if (!doc) return snapshot && e.follow ? fresh(s, snapshot) : s;
      if (!snapshot) return doc.owner !== 'here' && doc.owner.other === null ? s : empty(s, e.closed);
      if (onlyHere(doc)) return taken(s, snapshot.path, 'engine');
      if (snapshot.path === doc.snapshot.path) return mine(ask?.kind === 'other' ? { ...s, ask: null } : s, snapshot);
      if (e.follow && !typed(doc)) return fresh(s, snapshot);
      // The question about the other report stays until its answer, and so does the reason
      if (doc.owner !== 'here' && doc.owner.other === snapshot.path) return s;
      return taken(s, snapshot.path, 'elsewhere');
    }
    default: throw new Error((e as { type: string }).type);
  }
}

/** The session of a window. `state` is read at once: an answer can come before the next drawing */
export function holdSession(draw: (state: Session) => void) {
  const held = {
    state: START,
    /** False when the event changed nothing: it came too late, or something else is on its way */
    send(event: SessionEvent): boolean {
      const before = held.state;
      const next = (held.state = reduce(before, event));
      if (next === before) return false;
      const [was, is] = [before.doc, next.doc];
      // Each letter typed counts, but only what is new on screen is drawn
      if (event.type !== 'typed' || (Object.keys(event.change) as (keyof Typed)[]).some((key) => was![key] !== is![key])) draw(next);
      // Answered, cancelled, replaced or gone with the report: a form that waits for the answer always hears of it
      if (was?.renameAsk !== is?.renameAsk) was?.renameAsk?.dropped?.();
      return true;
    },
  };
  return held;
}

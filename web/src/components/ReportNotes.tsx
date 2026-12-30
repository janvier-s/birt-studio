// The notes of the open report, shared by the canvas, the properties, the code and the previews: one list, one note box
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Check, Trash2 } from 'lucide-react';
import type { Messages } from '../i18n';
import { atLines, codeOfNote, codePlace, elementOf, isPdfNote, nextNumber, noteRef, type Note, type NoteTarget, type PdfNote } from '../lib/annotations';
import type { ChatRef } from '../lib/chat-refs';
import { multiText } from '../lib/multi-annot-text';
import { changeNotes } from '../lib/notes-store';
import { NoteComposer, NotesPanel, useNotes } from './PdfNotes';
import { IconButton } from './ui/icon-button';

/** Where the note box opens, in the window */
export type Anchor = Pick<DOMRect, 'left' | 'top' | 'bottom'>;

/** What only the PDF on screen knows about its notes */
export type PdfNoteReader = (note: PdfNote) => Promise<ChatRef>;

interface ReportNotesValue {
  notes: Note[];
  /** Opens the box of a new note */
  write: (target: NoteTarget, at: Anchor) => void;
  /** Opens the box of a note already written */
  edit: (note: Note, at: Anchor) => void;
  /** Closes the box when the user turns to something else, never with words that are not saved. `except`: the element whose property note stays */
  dismiss: (except?: number) => void;
  /** Resolves to null when the notes could not be kept */
  change: (change: (notes: Note[]) => Note[]) => Promise<Note[] | null>;
  problem: string;
  /** Shows the target of the note, wherever it is */
  go: (note: Note) => void;
  /** The note whose target a panel must show, until it has */
  asked: Note | null;
  taken: () => void;
  send: (notes: Note[]) => Promise<void>;
  /** Filled by the PDF preview while it is open */
  pdf: RefObject<PdfNoteReader | null>;
  /** `code`: the text on screen, when the note is about it. Without it, that of the report */
  isMissing: (note: Note, code?: string) => boolean;
  /** Its text is gone, but the element it was in can still be shown */
  canShow: (note: Note) => boolean;
  /** Its name with the lines of now */
  labelNow: (note: Note, code?: string) => string;
  /** The note box is open: another click must not lose its words */
  writing: boolean;
}

const NONE: ReportNotesValue = {
  notes: [], write: () => {}, edit: () => {}, dismiss: () => {}, change: async () => null, problem: '', go: () => {}, asked: null, taken: () => {}, send: async () => {}, pdf: { current: null }, isMissing: () => false, canShow: () => true, labelNow: (note) => note.label, writing: false,
};
const Context = createContext<ReportNotesValue>(NONE);
export const useReportNotes = () => useContext(Context);

const BOX_WIDTH = 320;
const BOX_HEIGHT = 190;

type Box = { token: number; at: Anchor } & ({ target: NoteTarget } | { note: Note });

export function ReportNotes({ report, xml, nameOf, referenceOf, onGo, onSend, t, children }: {
  report: string | undefined;
  xml: string | undefined;
  /** The name shown for an element, or null when the report no longer has it */
  nameOf: (id: number) => string | null;
  referenceOf: (id: number) => string | null;
  /** Opens the panel of the note and selects its element */
  onGo: (note: Note) => void;
  onSend: (refs: ChatRef[]) => void;
  t: Messages;
  children: ReactNode;
}) {
  const notes = useNotes(report);
  const [box, setBox] = useState<Box | null>(null);
  const boxSeq = useRef(0);
  const typedVersion = useRef(0);
  const unsaved = useRef(false);
  const [problem, setProblem] = useState('');
  const [asked, setAsked] = useState<Note | null>(null);
  const pdf = useRef<PdfNoteReader | null>(null);
  useEffect(() => {
    setBox(null);
    setProblem('');
    setAsked(null);
  }, [report]);

  const labelOf = (target: NoteTarget) => {
    const s = multiText().notes;
    const element = target.elementId == null ? '' : nameOf(target.elementId) ?? `#${target.elementId}`;
    if (target.surface === 'property') return `${element} · ${target.propertyLabel}`;
    if (target.surface !== 'code') return element;
    const code = target.codeKind === 'script' ? target.scriptName : target.codeKind.toUpperCase();
    return [`${code}, ${s.line(target.startLine, target.endLine)}`, element].filter(Boolean).join(' · ');
  };

  // The same functions for as long as the report is open: the panels are not drawn again for them
  const now = useRef({ xml, nameOf, referenceOf, onGo, onSend, labelOf });
  now.current = { xml, nameOf, referenceOf, onGo, onSend, labelOf };
  const actions = useMemo(() => {
    const change: ReportNotesValue['change'] = async (edit) => {
      if (!report) return null;
      setProblem('');
      try {
        return await changeNotes(report, edit);
      } catch (e) {
        setProblem((e as Error).message);
        return null;
      }
    };
    const codeNow = (note: Note) => (note.surface === 'code' && now.current.xml !== undefined ? codeOfNote(note, now.current.xml) : undefined);
    const isGone = (note: Note) => {
      const id = elementOf(note);
      return id != null && now.current.nameOf(id) === null;
    };
    const isMissing: ReportNotesValue['isMissing'] = (note, code = codeNow(note)) => isGone(note) || (note.surface === 'code' && code !== undefined && codePlace(note, code) === null);
    return {
      change,
      write: (target: NoteTarget, at: Anchor) => {
        unsaved.current = false;
        typedVersion.current++;
        setBox({ token: ++boxSeq.current, target, at });
      },
      edit: (note: Note, at: Anchor) => {
        unsaved.current = false;
        typedVersion.current++;
        setBox({ token: ++boxSeq.current, note, at });
      },
      dismiss: (except?: number) => setBox((open) => {
        if (!open || unsaved.current) return open;
        const about = 'note' in open ? open.note : open.target;
        // The selection moves with the notes of the other surfaces: only that of a property stays behind
        if (except !== undefined && (about.surface !== 'property' || about.elementId === except)) return open;
        return null;
      }),
      go: (note: Note) => {
        if (!unsaved.current) setBox(null);
        now.current.onGo(note);
        setAsked(note);
      },
      taken: () => setAsked(null),
      send: async (chosen: Note[]) => {
        const refs: ChatRef[] = [];
        for (const note of chosen) {
          refs.push(isPdfNote(note) && pdf.current ? await pdf.current(note) : noteRef(atLines(note, codeNow(note)), { report: report!, reference: now.current.referenceOf }));
        }
        now.current.onSend(refs);
      },
      isMissing,
      // A line of the XML may be outside every element
      canShow: (note: Note) => elementOf(note) != null && !isGone(note),
      labelNow: (note: Note, code = codeNow(note)) => {
        const live = atLines(note, code);
        return live === note || live.surface !== 'code' || isGone(note) ? note.label : now.current.labelOf(live);
      },
    };
  }, [report]);
  const value = useMemo(() => ({ notes, problem, asked, pdf, writing: box !== null, ...actions }), [notes, problem, asked, box !== null, actions]);

  async function save(text: string, send: boolean) {
    if (!box) return;
    const openBox = box;
    const version = typedVersion.current;
    const id = 'note' in openBox ? openBox.note.id : crypto.randomUUID();
    const saved = await actions.change((all) =>
      'note' in openBox
        ? // Rewritten by the user, it is theirs, and not sent yet
          all.map((note) => (note.id === id && note.text !== text ? { ...note, text, state: 'open', by: undefined } : note))
        : [...all, { ...openBox.target, id, n: nextNumber(all), label: labelOf(openBox.target), text, state: 'open' }],
    );
    const note = saved?.find((one) => one.id === id);
    if (!saved) return;
    setBox((cur) => (cur === openBox && typedVersion.current === version ? null : cur));
    if (send && note) await actions.send([note]);
  }

  return (
    <Context.Provider value={value}>
      {children}
      {box && createPortal(
        <div
          className="fixed z-50"
          style={{
            left: Math.max(8, Math.min(box.at.left, window.innerWidth - BOX_WIDTH - 8)),
            // Above the target when there is no room below it
            top: box.at.bottom + 6 + BOX_HEIGHT <= window.innerHeight ? Math.max(8, box.at.bottom + 6) : Math.max(8, Math.min(box.at.top, window.innerHeight) - BOX_HEIGHT - 6),
          }}
        >
          <NoteComposer
            key={box.token}
            target={'note' in box ? `${multiText().notes.editing(box.note.n)} · ${actions.labelNow(box.note)}` : labelOf(box.target)}
            copies={0}
            initial={'note' in box ? box.note.text : undefined}
            problem={problem}
            onTyped={(typed) => {
              unsaved.current = typed;
              typedVersion.current++;
            }}
            tools={'note' in box && (
              <>
                <IconButton label={t.notes.finish} className="size-7" onClick={() => { void actions.change((all) => all.map((note) => (note.id === box.note.id ? { ...note, state: 'done' } : note))); setBox(null); }}><Check aria-hidden /></IconButton>
                <IconButton label={t.notes.remove} className="size-7" onClick={() => { void actions.change((all) => all.filter((note) => note.id !== box.note.id)); setBox(null); }}><Trash2 aria-hidden /></IconButton>
              </>
            )}
            onSave={(text, send) => void save(text, send)}
            onCancel={() => setBox(null)}
            t={t}
          />
        </div>,
        document.body,
      )}
    </Context.Provider>
  );
}

/** The list of the notes, over the right side of a panel */
export function ReportNotesPanel({ codeOf, onClose, t }: {
  /** The text on screen, not applied yet maybe, when the note is about it */
  codeOf?: (note: Note) => string | undefined;
  onClose: () => void;
  t: Messages;
}) {
  const { notes, isMissing, canShow, labelNow, problem, go, change, send } = useReportNotes();
  const [active, setActive] = useState<string | null>(null);
  return (
    <NotesPanel
      notes={notes}
      active={active}
      missing={new Set(notes.filter((note) => isMissing(note, codeOf?.(note))).map((note) => note.id))}
      canShow={canShow}
      labelOf={(note) => labelNow(note, codeOf?.(note))}
      problem={problem}
      empty={multiText().notes.empty}
      onGo={(note) => {
        setActive(note.id);
        go(note);
      }}
      onChange={(edit) => void change(edit)}
      onSend={(chosen) => {
        onClose();
        void send(chosen);
      }}
      onClose={onClose}
      t={t}
    />
  );
}

export const openCount = (notes: Note[]) => notes.filter((note) => note.state !== 'done').length;

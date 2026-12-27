// The notes of the open report, shared by the canvas, the properties, the code and the previews: one list, one note box
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Check, Trash2 } from 'lucide-react';
import type { Messages } from '../i18n';
import { codePlace, elementOf, isPdfNote, nextNumber, noteRef, type Note, type NoteTarget, type PdfNote } from '../lib/annotations';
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
  isMissing: (note: Note) => boolean;
  /** The note box is open: another click must not lose its words */
  writing: boolean;
}

const NONE: ReportNotesValue = {
  notes: [], write: () => {}, edit: () => {}, change: async () => null, problem: '', go: () => {}, asked: null, taken: () => {}, send: async () => {}, pdf: { current: null }, isMissing: () => false, writing: false,
};
const Context = createContext<ReportNotesValue>(NONE);
export const useReportNotes = () => useContext(Context);

const BOX_WIDTH = 320;
const BOX_HEIGHT = 190;

type Box = { at: Anchor } & ({ target: NoteTarget } | { note: Note });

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
    return {
      change,
      write: (target: NoteTarget, at: Anchor) => setBox({ target, at }),
      edit: (note: Note, at: Anchor) => setBox({ note, at }),
      go: (note: Note) => {
        now.current.onGo(note);
        setAsked(note);
      },
      taken: () => setAsked(null),
      send: async (chosen: Note[]) => {
        const refs: ChatRef[] = [];
        for (const note of chosen) {
          refs.push(isPdfNote(note) && pdf.current ? await pdf.current(note) : noteRef(note, { report: report!, reference: now.current.referenceOf }));
        }
        now.current.onSend(refs);
      },
      // A line of the XML may be outside every element
      isMissing: (note: Note) => {
        const id = elementOf(note);
        if (id != null && now.current.nameOf(id) === null) return true;
        return note.surface === 'code' && note.codeKind === 'xml' && now.current.xml !== undefined && codePlace(note, now.current.xml) === null;
      },
    };
  }, [report]);
  const value = useMemo(() => ({ notes, problem, asked, pdf, writing: box !== null, ...actions }), [notes, problem, asked, box !== null, actions]);

  async function save(text: string, send: boolean) {
    if (!box) return;
    const id = 'note' in box ? box.note.id : crypto.randomUUID();
    const saved = await actions.change((all) =>
      'note' in box
        ? // Rewritten by the user, it is theirs, and not sent yet
          all.map((note) => (note.id === id && note.text !== text ? { ...note, text, state: 'open', by: undefined } : note))
        : [...all, { ...box.target, id, n: nextNumber(all), label: labelOf(box.target), text, state: 'open' }],
    );
    const note = saved?.find((one) => one.id === id);
    if (!saved) return;
    setBox(null);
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
            key={'note' in box ? box.note.id : JSON.stringify(box.target)}
            target={'note' in box ? `${multiText().notes.editing(box.note.n)} · ${box.note.label}` : labelOf(box.target)}
            copies={0}
            initial={'note' in box ? box.note.text : undefined}
            problem={problem}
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
export function ReportNotesPanel({ onClose, t }: { onClose: () => void; t: Messages }) {
  const { notes, isMissing, problem, go, change, send } = useReportNotes();
  const [active, setActive] = useState<string | null>(null);
  return (
    <NotesPanel
      notes={notes}
      active={active}
      missing={new Set(notes.filter(isMissing).map((note) => note.id))}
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

// The notes of a report: kept by the bridge, and changed by the preview and by the chat
import { api } from '../api';
import type { Note } from './annotations';
import type { ChatRef } from './chat-refs';

const CHANGED = 'birt-studio-notes';
let queue: Promise<unknown> = Promise.resolve();

/** Every change goes through here, one after the other: the chat and the preview both make some */
export function changeNotes(report: string, change: (notes: Note[]) => Note[]): Promise<Note[]> {
  const next = queue.then(async () => {
    const base = await api.notes(report);
    const { notes } = await api.saveNotes(report, change(base.notes), base.revision);
    window.dispatchEvent(new CustomEvent(CHANGED, { detail: { report, notes } }));
    return notes;
  });
  queue = next.catch(() => {});
  return next;
}

export function onNotesChanged(report: string, show: (notes: Note[]) => void) {
  const listen = (e: Event) => {
    const { detail } = e as CustomEvent<{ report: string; notes: Note[] }>;
    if (detail.report === report) show(detail.notes);
  };
  window.addEventListener(CHANGED, listen);
  return () => window.removeEventListener(CHANGED, listen);
}

/** Once the message is on its way. A note marked as done meanwhile stays so. */
export function markSent(refs: ChatRef[]) {
  const sent = refs.flatMap((ref) => ref.note ?? []);
  for (const report of new Set(sent.map((one) => one.report))) {
    const ids = sent.filter((one) => one.report === report).map((one) => one.id);
    void changeNotes(report, (notes) => notes.map((note) => (ids.includes(note.id) && note.state === 'open' ? { ...note, state: 'sent' } : note))).catch(() => {});
  }
}

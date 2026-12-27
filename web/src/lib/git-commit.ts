import { chosen, isAlone, isLeftOut, keepChoice, type Choice } from './git-choice.ts';
import type { ChosenFile, GitChange, GitChanges } from './versions.ts';

type Seen = { changes: GitChanges; choice: Choice };

/** What the tab shows as ready to go in the commit */
export type Wanted = {
  seen: Seen | null;
  /** The files have their checkboxes. Otherwise the open report is the only one that can go */
  isList: boolean;
  files: GitChange[];
  hasOpen: boolean;
};

/**
 * What a commit takes, as it was when the user asked for it. A question keeps it, and its yes sends this and nothing else.
 * `files`: null for the open report alone, only when nothing else was ever shown.
 */
export type Order = { message: string; isList: boolean; files: ChosenFile[] | null };

/** `seen`: null when no list could be read. The open report can still go alone then */
export function wanted(seen: Seen | null): Wanted {
  if (!seen) return { seen, isList: false, files: [], hasOpen: true };
  const { changes, choice } = seen;
  const isList = !isAlone(changes) || isLeftOut(choice, changes);
  const files = isList ? chosen(choice, changes) : changes.files;
  return { seen, isList, files, hasOpen: !isList || files.some((f) => f.path === changes.open) };
}

interface Tools {
  /** The open report is not on the disk as it is in the editor */
  needsSave: () => Promise<boolean>;
  save: () => Promise<boolean>;
  /** The list, read again */
  changes: () => Promise<GitChanges>;
}

/** Saves the open report when it goes in the commit. `stop`: why nothing is to be sent */
export async function prepare({ seen, isList, files, hasOpen }: Wanted, message: string, tools: Tools): Promise<{ order: Order } | { stop: 'notSaved' | 'listChanged' | 'UNCHANGED' }> {
  const order = (going: GitChange[]) => ({ order: { message, isList, files: going.length ? going.map(({ path, mark, from }) => ({ path, mark, from })) : null } });
  if (!hasOpen || !(await tools.needsSave())) return order(files);
  if (!(await tools.save())) return { stop: 'notSaved' };
  if (!seen) return order([]);
  const { changes, choice } = seen;
  const now = await tools.changes();
  // What the report uses since its last change was in no list
  if (chosen(keepChoice(choice, changes, now), now).some((f) => f.usedBy.length && !changes.files.some((old) => old.path === f.path))) return { stop: 'listChanged' };
  // The others go in as they were seen: only the open report has a new mark
  const saved = now.files.find((f) => f.path === now.open);
  const going = files.flatMap((f) => (f.path !== now.open ? [f] : saved ? [saved] : []));
  return going.length ? order(going) : { stop: 'UNCHANGED' };
}

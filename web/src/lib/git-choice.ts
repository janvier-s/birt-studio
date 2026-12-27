import type { GitChange, GitChanges, GitState } from './versions.ts';

/** What the user ticked in the list of the Git tab. Paths, as in the list */
export type Choice = {
  /** Ticked: the reports, and the used files ticked without their report */
  reports: ReadonlySet<string>;
  /** The used files that do not follow their report */
  without: ReadonlySet<string>;
};
type Listed = Pick<GitChanges, 'files' | 'open'>;

/** The open report is the only change: the tab needs no list */
export const isAlone = ({ files, open }: Listed) => files.every((f) => f.path === open);

/** The user took the tick off the open report: it needs its checkbox, also when it is the only change left */
export const isLeftOut = (choice: Choice, { files, open }: Listed) => files.some((f) => f.path === open && !f.blocked) && !chosen(choice, { files }).some((f) => f.path === open);

/** The open report, and with it the files it uses */
export function firstChoice(changes: Listed, openPath: string): Choice {
  const open = changes.files.find((f) => f.path === openPath);
  // Nobody can tell if it changed: only when there is nothing else to choose
  return { reports: new Set(open?.state === 'unknown' && !isAlone(changes) ? [] : [openPath]), without: new Set() };
}

/** What goes in the commit, in the order of the list */
export function chosen({ reports, without }: Choice, { files }: Pick<GitChanges, 'files'>): GitChange[] {
  // The open report counts too when only a file it uses has changed: it is not in the list then
  const ticked = new Set(reports);
  for (const f of files) if (f.blocked) ticked.delete(f.path);
  // A library brings what it uses in turn
  for (let before = -1; before !== ticked.size;) {
    before = ticked.size;
    for (const f of files) {
      if (f.kind === 'used' && !f.blocked && f.state !== 'unknown' && !without.has(f.path) && f.usedBy.some((by) => ticked.has(by))) ticked.add(f.path);
    }
  }
  return files.filter((f) => ticked.has(f.path));
}

export function toggle(choice: Choice, path: string, changes: Pick<GitChanges, 'files'>): Choice {
  const has = (one: Choice) => chosen(one, changes).some((f) => f.path === path);
  const reports = new Set(choice.reports);
  const without = new Set(choice.without);
  if (has(choice)) {
    reports.delete(path);
    if (has({ reports, without })) without.add(path);
  } else {
    without.delete(path);
    if (!has({ reports, without })) reports.add(path);
  }
  return { reports, without };
}

/** After the list is read again. Nothing new is ticked by itself, but the files that a ticked report uses */
export function keepChoice(choice: Choice, before: Pick<GitChanges, 'files'>, now: Listed): Choice {
  const there = new Set(now.files.map((f) => f.path));
  const known = new Set(before.files.map((f) => f.path));
  // The open report stays ticked while it has not changed: its next change goes in
  const reports = [...choice.reports].filter((path) => there.has(path) || (path === now.open && !known.has(path)));
  return { reports: new Set(reports), without: new Set([...choice.without].filter((path) => there.has(path))) };
}

/** The list with the open report as it is in the editor: it has a line too when its changes are not saved. */
export function withOpen(changes: GitChanges, { state, summary }: Pick<Extract<GitState, { state: unknown }>, 'state' | 'summary'>): GitChanges {
  const { open, files } = changes;
  if (files.some((f) => f.path === open)) return { ...changes, files: files.map((f) => (f.path === open && summary ? { ...f, summary } : f)) };
  const line: GitChange = { path: open, state: state === 'unknown' ? 'unknown' : 'changed', kind: 'report', usedBy: [], mark: null, blocked: null, summary };
  return { ...changes, files: [line, ...files] };
}

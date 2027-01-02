import type { Lang, Messages } from '../i18n';
import { fill } from './data-text.ts';
import { typeName } from './element-name.ts';

/** A setting that changed on an element: its name, and its old and new values when safe to show */
export type VersionProperty = { name: string; part?: string; from?: string; to?: string };
export type VersionItem = { type: string; extension?: string; name: string; /** Its name or its text before */ was?: string; properties?: VersionProperty[] };
export type VersionPart = { count: number; items: VersionItem[] };
/** What changed, by element, or only the two sizes for a very large BIRT */
export type VersionSummary = { v?: number; sizes: [number, number] } | { v?: number; sizes?: undefined; added: VersionPart; removed: VersionPart; changed: VersionPart; moved: VersionPart };
export type SavedVersion = {
  id: string;
  at: number;
  kind: 'auto' | 'save' | 'manual' | 'restore' | 'copy';
  name: string;
  /** As Git names its text: two versions with the same one are identical */
  blob: string;
  bytes: number;
  errors: boolean;
  from: string;
  summary: VersionSummary | null;
};
export type ReportCommit = { id: string; at: number; subject: string; author: string };
/** Where the report stands in the repository of the user. `blocked`: why a commit is not possible, as a code. */
export type GitState =
  | { repository: null; folder: string; canStart: boolean }
  | {
    repository: { root: string; branch: string };
    /** 'unknown': Git stores another form of the file, through a filter */
    state: 'same' | 'changed' | 'new' | 'unknown';
    blocked: 'MERGING' | 'NO_BRANCH' | 'CASE_RENAMED' | 'IS_FOLDER' | 'IGNORED' | 'UNCHANGED' | 'NO_IDENTITY' | null;
    /** Why nothing of this repository can be committed now */
    repositoryBlocked: 'MERGING' | 'NO_BRANCH' | 'NO_IDENTITY' | null;
    /** What the repository runs at a commit */
    programs: string[];
    /** From the last commit to now. Null for a new file, or an unknown state */
    summary: VersionSummary | null;
    /** The connections, data sets and parameters with a password that is not in Git yet. '' for the rest of the report */
    secrets: string[];
  };
/** A line of the list of what can be committed. Paths are from the root of the repository, with "/". */
export type GitChange = {
  path: string;
  /** The old path of a renamed file */
  from?: string;
  /** 'unknown': a filter such as Git LFS hides whether it changed */
  state: 'changed' | 'new' | 'deleted' | 'renamed' | 'unknown';
  kind: 'report' | 'used';
  /** The files of the list, or the open report, that use it */
  usedBy: string[];
  /** The hash of what was seen. Null for a deleted file */
  mark: string | null;
  blocked: 'CASE_RENAMED' | 'IS_FOLDER' | null;
  summary: VersionSummary | null;
};
export type GitChanges = {
  root: string;
  branch: string;
  /** The folder of the open report. '' for the root */
  folder: string;
  /** The open report */
  open: string;
  files: GitChange[];
  /** Lines that are not shown */
  more: number;
  /** Changed files that are neither reports nor used by one */
  others: number;
  /** Files used by a report that the team will not get: out of the repository, ignored by Git, or in another repository inside this one */
  outside: { path: string; usedBy: string; reason: 'outside' | 'ignored' | 'nested' }[];
};
export type ChosenFile = Pick<GitChange, 'path' | 'mark' | 'from'>;
/** `reports`: those it changes. `others`: how many other files */
export type ShareCommit = { id: string; subject: string; author: string; at: number; reports: string[]; others: number };
/** A report changed here and by the team. `authors`: who changed it there */
export type BothSides = { path: string; mine: 'changed' | 'deleted'; theirs: 'changed' | 'deleted'; authors: string[] };
/** Where the branch stands with the server of the team. Nothing here asks the server but a Check. */
export type Share = {
  /** `sendAddress`: only when the user's own settings send to another address */
  server: { name: string; address: string; sendAddress?: string } | null;
  branch: string;
  /** The branch of the server */
  to: string;
  /** A mark of the server and the two branches: a yes is about them too */
  place: string;
  /** False: the server does not have this branch from here yet */
  isPublished: boolean;
  /** Null: not since BIRT Studio started */
  checkedAt: number | null;
  head: string | null;
  theirs: string | null;
  receive: ShareCommit[];
  send: ShareCommit[];
  moreReceive: number;
  moreSend: number;
  both: BothSides[];
  /** The open report, from the root of the repository */
  open: string;
  /** Why nothing is possible, as a code */
  blocked: string | null;
  /** Why only sending is not possible */
  sendBlocked: string | null;
};
/** Where a file holds passwords, never their values. `unread`: it could not be searched */
export type SecretFile = { path: string; names: string[]; unread?: boolean };
/** What the user saw, and that they say yes to */
export type ShareSeen = Pick<Share, 'head' | 'theirs' | 'place'>;
export type LostVersions = { id: string; name: string; path: string; count: number; latest: number };
export type VersionList = {
  git: boolean;
  auto: boolean;
  days: number;
  versions: SavedVersion[];
  /** Where the file stands in a Git repository of the user, for information */
  repository: { branch: string; state: 'same' | 'changed' | 'new' } | null;
  lost: LostVersions[];
  /** What the editor changed since the newest version, when it differs */
  pending?: VersionSummary | null;
};
export type VersionSettings = {
  git: boolean;
  auto: boolean;
  days: number;
  folder: string;
  reports: { id: string; name: string; path: string; exists: boolean; count: number; named: number; latest: number; bytes: number }[];
};

/** A window event with { report, problem? }: the versions changed, or one could not be saved */
export const VERSIONS_CHANGED = 'birt-versions';

/** A window event with { report }: received files are being put in place, and nothing stops it */
export const GIT_PLACING = 'birt-git-placing';

export const problemText = (t: Messages, code?: string) => (code && t.versions.problems[code]) || t.versions.problemOther;

/** The name Git gives to a text, to see which version is on screen */
export async function blobOf(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const head = new TextEncoder().encode(`blob ${data.length}\0`);
  const all = new Uint8Array(head.length + data.length);
  all.set(head);
  all.set(data, head.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function sizeText(bytes: number, lang: Lang): string {
  const [value, unit] = bytes < 1e6 ? [bytes / 1e3, 'kilobyte'] : [bytes / 1e6, 'megabyte'];
  return new Intl.NumberFormat(lang, { style: 'unit', unit, maximumFractionDigits: 1 }).format(value);
}

const dayStart = (at: number) => new Date(at).setHours(0, 0, 0, 0);
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Aujourd’hui", "Hier", "Lundi 22 décembre" */
export function dayText(at: number, now: number, lang: Lang, t: Messages): string {
  const days = Math.round((dayStart(now) - dayStart(at)) / 86_400_000);
  if (days <= 0) return t.versions.today;
  if (days === 1) return t.versions.yesterday;
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return upper(new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', ...(!sameYear && { year: 'numeric' }) }).format(at));
}

/** The versions under the day they were saved, in their order */
export function byDay<T extends { at: number }>(versions: T[], now: number, lang: Lang, t: Messages): { day: string; versions: T[] }[] {
  const days: { day: string; versions: T[] }[] = [];
  for (const v of versions) {
    const day = dayText(v.at, now, lang, t);
    if (days.at(-1)?.day === day) days.at(-1)!.versions.push(v);
    else days.push({ day, versions: [v] });
  }
  return days;
}

export const clock = (at: number, lang: Lang) => new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(at);

/** "il y a 5 minutes", only for the last hour: later the time says more */
export function agoText(at: number, now: number, lang: Lang, t: Messages): string {
  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 1) return t.versions.justNow;
  return minutes < 60 ? new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-minutes, 'minute') : '';
}

/** Its name, or the time it was saved */
export const versionTitle = (v: Pick<SavedVersion, 'name' | 'at'>, lang: Lang, t: Messages) => v.name || fill(t.versions.unnamed, { time: clock(v.at, lang) });

/** A setting name in the language of the interface: BIRT's French names, or an English one made readable */
function propertyName(name: string, lang: Lang, t: Messages): string {
  if (lang === 'fr' && t.romLabels?.[name]) return t.romLabels[name];
  return name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').toLowerCase();
}

function propertyText(p: VersionProperty, lang: Lang, t: Messages): string {
  const name = [p.name, p.part].filter((x): x is string => Boolean(x)).map((x) => propertyName(x, lang, t)).join(', ');
  if (p.from === undefined && p.to === undefined) return name;
  const value = (text: string | undefined) => (text === undefined ? t.versions.notSet : t.romChoices?.[text] || text);
  return `${name}${lang === 'fr' ? ' : ' : ': '}${value(p.from)} → ${value(p.to)}`;
}

function partText(part: VersionPart, lang: Lang, t: Messages): string {
  const quoted = (name: string) => (lang === 'fr' ? `«\u00a0${name}\u00a0»` : `“${name}”`);
  // Two cells without a name are said once: "cellule (2)"
  const said = new Map<string, number>();
  for (const item of part.items) {
    const kind = item.type === 'ReportDesign' ? t.versions.reportItself : typeName(t, item.type, item.extension).toLocaleLowerCase();
    const base = item.name && item.type !== 'ReportDesign' ? `${kind} ${item.was ? `${quoted(item.was)} → ` : ''}${quoted(item.name)}` : kind;
    const details = item.properties?.length ? ` (${item.properties.map((p) => propertyText(p, lang, t)).join(', ')})` : '';
    const words = `${base}${details}`;
    said.set(words, (said.get(words) ?? 0) + 1);
  }
  const words = [...said].map(([text, n]) => (n > 1 ? `${text} (${n})` : text)).join(', ');
  const left = part.count - part.items.length;
  return left > 0 ? `${words} ${t.versions.andMore(left)}` : words;
}

/** One line for each kind of change: [what happened, to what]. `would`: about a change that is not made yet. */
export function summaryLines(summary: VersionSummary, lang: Lang, t: Messages, would = false): [string, string][] {
  const own = t.versions;
  if (summary.sizes) return [['', fill(own.sizes, { before: sizeText(summary.sizes[0], lang), after: sizeText(summary.sizes[1], lang) })]];
  const parts: [string, VersionPart][] = would
    ? [[own.wouldChange, summary.changed], [own.wouldAdd, summary.added], [own.wouldRemove, summary.removed], [own.wouldMove, summary.moved]]
    : [[own.changed, summary.changed], [own.added, summary.added], [own.removed, summary.removed], [own.moved, summary.moved]];
  const lines = parts.filter(([, part]) => part.count > 0).map(([what, part]): [string, string] => [what, partText(part, lang, t)]);
  return lines.length ? lines : [['', own.codeOnly]];
}

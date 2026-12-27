import type { Lang, Messages } from '../i18n';
import { fill } from './data-text.ts';
import { summaryLines, type GitChange, type VersionSummary } from './versions.ts';

const LONGEST = 72;

function shorten(text: string): string {
  const line = text.replace(/[^\S\u00a0]+/g, ' ').trim();
  if (line.length <= LONGEST) return line;
  const start = line.slice(0, LONGEST - 3);
  const word = start.lastIndexOf(' ');
  // A single very long word is cut anywhere
  return `${start.slice(0, word > LONGEST / 2 ? word : undefined).trimEnd()}...`;
}

/** One line for a commit, from what changed since the last one. `summary` is null for a file that Git does not know. */
export function suggestMessage(summary: VersionSummary | null, fileName: string, lang: Lang, t: Messages): string {
  if (!summary) return shorten(fill(t.versions.commitNew, { name: fileName }));
  if (summary.sizes) return shorten(fill(t.versions.commitUpdate, { name: fileName }));
  const [colon, next] = lang === 'fr' ? [' : ', ' ; '] : [': ', '; '];
  return shorten(summaryLines(summary, lang, t).map(([what, words]) => (what ? `${what}${colon}${words}` : words)).join(next));
}

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** One line for the commit of these files. The files that a report uses are not named: they come with it. */
export function suggestForMany(files: GitChange[], lang: Lang, t: Messages): string {
  const own = t.versions;
  const reports = files.filter((f) => f.kind === 'report');
  const named = reports.length ? reports : files;
  if (!named.length) return '';
  if (named.length === 1) {
    const [{ path, state, from, summary }] = named;
    const name = nameOf(path);
    if (state === 'renamed' && from) return shorten(fill(own.commitRenamed, { from: nameOf(from), name }));
    if (state === 'deleted') return shorten(fill(own.commitRemoved, { name }));
    return state === 'new' || summary ? suggestMessage(state === 'new' ? null : summary, name, lang, t) : shorten(fill(own.commitUpdate, { name }));
  }
  const names = named.map((f) => nameOf(f.path).replace(/\.\w+$/, ''));
  // The number of the others is never cut: long names give way
  const all = names.length === 2 ? own.commitTwo(names[0], names[1]) : own.commitMany(names.slice(0, 2).join(', '), names.length - 2);
  if (all.length <= LONGEST) return all;
  const room = LONGEST - own.commitMany('', names.length - 1).length;
  const [first] = names;
  return own.commitMany(first.length <= room ? first : `${first.slice(0, room - 3).trimEnd()}...`, names.length - 1);
}

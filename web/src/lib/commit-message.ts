import type { Lang, Messages } from '../i18n';
import { fill } from './data-text.ts';
import { summaryLines, type VersionSummary } from './versions.ts';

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

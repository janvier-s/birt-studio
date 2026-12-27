/** Paths and lines for the "Files" section and the search in all the BIRT files. */
import { elementRange } from './code-drafts.ts';

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Without capitals and accents. Every word must be there */
export const matchesName = (name: string, filter: string) => plain(filter).split(/\s+/).every((word) => plain(name).includes(word));

/** "Invoice.v2.rptdesign" is "Invoice.v2" and ".rptdesign" */
export function splitName(name: string): [string, string] {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
}

const inside = (dir: string, root: string) => dir === root || (dir.startsWith(root) && /[\\/]/.test(dir[root.length]));

/** The report folder a folder is in: the closest one */
export const rootOf = (dir: string, roots: readonly string[]): string | null =>
  roots.filter((root) => inside(dir, root)).sort((a, b) => b.length - a.length)[0] ?? null;

/** The steps from the report folder to `dir`, both included */
export function crumbsOf(dir: string, root: string): { name: string; path: string }[] {
  const crumbs = [{ name: root.split(/[\\/]/).filter(Boolean).pop() ?? root, path: root }];
  const separator = dir[root.length] ?? '/';
  for (const name of dir.slice(root.length).split(/[\\/]/).filter(Boolean)) crumbs.push({ name, path: `${crumbs.at(-1)!.path}${separator}${name}` });
  return crumbs;
}

/**
 * The line of a match in the XML on screen. BIRT may have written it again since the file was read, on other lines: the
 * found text is then looked for in its element. Null when it is nowhere.
 */
export function lineOfMatch(xml: string, match: { line: number; elementId?: number }, query: string): number | null {
  const wanted = query.toLowerCase();
  const read = (line: string) => line.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&(?:quot|#34);/g, '"').replace(/&(?:apos|#39);/g, "'").replace(/&amp;/g, '&').toLowerCase();
  const lines = xml.split('\n').map(read);
  const lineAt = (offset: number) => xml.slice(0, offset).split('\n').length;
  const range = match.elementId === undefined ? null : elementRange(xml, match.elementId);
  const [first, last] = range ? [lineAt(range.start), lineAt(range.end)] : [1, lines.length];
  if (match.line >= first && match.line <= last && lines[match.line - 1].includes(wanted)) return match.line;
  if (!range) return null;
  const at = lines.slice(first - 1, last).findIndex((line) => line.includes(wanted));
  return first + Math.max(at, 0);
}

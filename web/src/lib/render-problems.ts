import type { Messages } from '../i18n';

/** One error of a render, as the server sends it: `count` times, on the element it names */
export interface RenderProblem {
  message: string;
  elementId?: number;
  count: number;
}

export function parseProblems(header: string | null): RenderProblem[] {
  if (!header) return [];
  try {
    const list = JSON.parse(decodeURIComponent(header));
    return Array.isArray(list) ? list.filter((p) => p && typeof p.message === 'string') : [];
  } catch {
    return [];
  }
}

type Causes = Messages['renderCauses'];

const RULES: [RegExp, keyof Causes][] = [
  [/Group on column: (.+?) is not a supported operation/, 'groupColumn'],
  [/Column binding "(.+?)" has referred to a data set column "(.+?)" which does not exist/, 'bindingColumn'],
  [/Invalid bound column name: (.+?)\.?(?:\n|$)/, 'unboundColumn'],
  [/^Image (?:".*"|#\d+) has no address: it is not shown/, 'noImage'],
  [/The binding "(.+?)" is not (?:found|defined)/, 'unboundColumn'],
  [/DataSet "(.+?)" is not defined/, 'noDataSet'],
  [/Cannot load JDBC Driver class: ([\w.$]+?)\.?(?:\s|$)/, 'noDriver'],
  [/The original dataType of value (.+?) is class java\.lang\.String which can not be converted/, 'wrongType'],
  [/There is an error in get connection, ([^\n]+?)\.*(?:\n|$)/, 'noConnection'],
  [/data set: (.+)\n[\s\S]*SQL error #1:\s*([^\n]+?)\s*(?:\n|;|$)/, 'badQuery'],
  [/SQL error #1:\s*([^\n]+?)\s*(?:\n|;|$)/, 'badSql'],
  [/((?:\w*Error: [^\n]+?|syntax error)) \([^\n]*method\[@name="(\w+)"\]#(\d+)\)/, 'badScript'],
  [/((?:Type|Reference|Syntax|Range)Error: [^\n(]+)/, 'badExpression'],
];

const knownProblem = (message: string, causes: Causes) => {
  for (const [pattern, key] of RULES) {
    const found = message.match(pattern);
    if (found) return causes[key].replace(/\{(\d)\}/g, (_, n) => (found[Number(n)] ?? '').trim());
  }
  return null;
};

/** The words of BIRT, Java or the database: never shown as the sentence of the interface */
const TECHNICAL = /Exception\b|\b(java|org)\.[a-z]|\bSQL\b.*\berror\b|\berror (is|in|#)|\b(There is|Cannot (load|find|open|create|get|read|convert)|Can't|Can not|Failed to|Unable to)\b|^\s*ERROR:|\b(refused|timed out|is not (defined|found|supported))\b/i;

/** A sentence of the interface's language, and the original message when the sentence replaces it */
export function plainProblem(message: string, causes: Causes): { text: string; detail: string | null } {
  const known = knownProblem(message, causes);
  if (known) return { text: known, detail: message };
  return TECHNICAL.test(message) ? { text: causes.unknown, detail: message } : { text: message, detail: null };
}

/** The same, when the detail is already on screen */
export const explainProblem = (message: string, causes: Causes) => plainProblem(message, causes).text;

/** The data set whose query failed: the mistake is there, not in the table that shows it */
export const failedDataSet = (message: string) => message.match(/for the data set: (.+)/)?.[1].trim() ?? null;

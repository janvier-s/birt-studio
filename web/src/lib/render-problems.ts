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
  [/There is an error in get connection, ([^\n]+?)\.*(?:\n|$)/, 'noConnection'],
  [/data set: (.+)\n[\s\S]*SQL error #1:\s*([^\n]+?)\s*(?:\n|;|$)/, 'badQuery'],
  [/SQL error #1:\s*([^\n]+?)\s*(?:\n|;|$)/, 'badSql'],
  [/((?:\w*Error: [^\n]+?|syntax error)) \([^\n]*method\[@name="(\w+)"\]#(\d+)\)/, 'badScript'],
  [/((?:Type|Reference|Syntax|Range)Error: [^\n(]+)/, 'badExpression'],
];

/** The cause in one sentence of the interface's language, or the first line of BIRT when it is not a known one */
export function explainProblem(message: string, causes: Causes): string {
  for (const [pattern, key] of RULES) {
    const found = message.match(pattern);
    if (found) return causes[key].replace(/\{(\d)\}/g, (_, n) => (found[Number(n)] ?? '').trim());
  }
  // BIRT begins some messages with a sentence that says nothing
  const lines = message.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.find((l) => !/^(An exception occurred during processing|A BIRT exception occurred|Unhandled exception|Error happened while running)/.test(l)) || lines[0] || message;
}

/** The data set whose query failed: the mistake is there, not in the table that shows it */
export const failedDataSet = (message: string) => message.match(/for the data set: (.+)/)?.[1].trim() ?? null;

import type { Messages } from '../i18n';

/** One error of a render, as the server sends it: `count` times, on the element it names */
export interface RenderProblem {
  message: string;
  elementId?: number;
  /** Elements that could be the faulty one, when BIRT does not say */
  places?: number[];
  /** The script of the element, and the line in it */
  script?: string;
  line?: number;
  count: number;
}

const isProblem = (p: any): p is RenderProblem => Boolean(p) && typeof p.message === 'string';

/** The problems of a render that gave no pages. At least one: the message itself. */
export function problemsOf(error: { message: string; detail?: unknown }): RenderProblem[] {
  const list = (error.detail as { problems?: unknown } | undefined)?.problems;
  const known = Array.isArray(list) ? list.filter(isProblem) : [];
  return known.length ? known : [{ message: error.message, count: 1 }];
}

export function parseProblems(header: string | null): RenderProblem[] {
  if (!header) return [];
  try {
    const list = JSON.parse(decodeURIComponent(header));
    return Array.isArray(list) ? list.filter(isProblem) : [];
  } catch {
    return [];
  }
}

type Causes = Messages['renderCauses'];

const RULES: [RegExp, keyof Causes][] = [
  [/com\.axelor\.apps[\s\S]*ReferenceError: "(\w+)" (?:is not defined|n'est pas défini)/, 'axelorService'],
  [/Report parameter "(.+?)" does not exist/, 'undeclaredParameter'],
  // The scripts speak the language of the render: English or French
  [/(?:Cannot (?:call method|read property)|Impossible (?:d'appeler la méthode|de lire la propriété)) "(\w+)" (?:of|from|de) (?:null|undefined)/, 'emptyValue'],
  [/ReferenceError: "(\w+)" (?:is not defined|n'est pas défini)/, 'unknownName'],
  [/(?:Can't find method|Cannot find function|La méthode) ['"]?([\w.$]+?)['"]?(?:\(| in | est introuvable|\.?(?:\s|$))/, 'unknownMethod'],
  [/Can ?not convert the value of ([\s\S]+?) to (\w+) type/, 'valueType'],
  [/Unknown time zone: (.+)/, 'badZone'],
  [/Group on column: (.+?) is not a supported operation/, 'groupColumn'],
  [/Column binding "(.+?)" has referred to a data set column "(.+?)" which does not exist/, 'bindingColumn'],
  [/Invalid bound column name: (.+?)\.?(?:\n|$)/, 'unboundColumn'],
  [/DDL\/write SQL blocked|^(?:Not rendered: this report has SQL|The query of this list may change|This query changes the database)/, 'writesQuery'],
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

/** What the database says, in the language of the interface. PostgreSQL only: the database of Axelor. */
const SQL_RULES: [RegExp, keyof Causes][] = [
  [/relation "(.+?)" does not exist/, 'sqlTable'],
  [/column "?(.+?)"? does not exist/, 'sqlColumn'],
  [/function (.+?)\(.*\) does not exist/, 'sqlFunction'],
  [/syntax error at or near "(.+?)"/, 'sqlSyntax'],
  [/password authentication failed for user "(.+?)"/, 'sqlLogin'],
  [/permission denied for \w+ (\S+)/, 'sqlDenied'],
  [/cannot execute (\w+(?: \w+)?) in a read-only transaction/, 'sqlReadOnly'],
];

function sqlReason(text: string, causes: Causes): string {
  for (const [pattern, key] of SQL_RULES) {
    const found = text.match(pattern);
    if (found) return causes[key].replace('{1}', found[1]);
  }
  return text;
}

export const knownProblem = (message: string, causes: Causes) => {
  for (const [pattern, key] of RULES) {
    const found = message.match(pattern);
    if (found) return causes[key].replace(/\{(\d)\}/g, (_, n) => {
      const part = (found[Number(n)] ?? '').trim();
      return key === 'badQuery' && n === '2' || key === 'badSql' ? sqlReason(part, causes) : part;
    });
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

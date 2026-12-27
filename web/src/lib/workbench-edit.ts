// Small rules of the data workbench and the property panel, kept out of the components so that they can be tested.

const NUMBER = /^[+-]?((0|[1-9]\d*)(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/;
const SUM_OF_NUMBERS = /^[\d.]+(\s+[-+*/%]\s+[\d.]+)+$/;
const QUOTED = /^"(?:[^"\\]|\\.)*"$|^'(?:[^'\\]|\\.)*'$/;
/** What only an expression has: data of the report, a call or a member of a script object, text joined with a sign */
const EXPRESSION = [
  /\b(row|dataSetRow|params|vars)\s*[[.(]/,
  /\b(reportContext|Total|Math|Date|JSON|String|Number|Finance|Birt[A-Z]\w*)\s*[.(]/,
  /^new\s+\w+/,
  /^\[.*\]$/s,
  /^\/.+\/[gimsuy]*$/,
  /^["'].*["']\s*[+.,]|[+,]\s*["'].*["']$/s,
];

/**
 * What to write in a filter for a typed value. BIRT reads it as a script: the plain word Ferrari would be a variable
 * that does not exist, and the preview fails. A text gets its quotes; a number, an expression or a quoted text stays.
 * In a list (IN), the texts are separated by commas.
 */
export function filterValue(typed: string, operator = 'eq'): string {
  const value = typed.trim();
  if (!value || QUOTED.test(value) || NUMBER.test(value) || SUM_OF_NUMBERS.test(value)) return value;
  if (/^(true|false|null)$/.test(value) || EXPRESSION.some((pattern) => pattern.test(value))) return value;
  if ((operator === 'in' || operator === 'not-in') && value.includes(',')) {
    return `[${value.split(',').map((part) => filterValue(part)).filter(Boolean).join(', ')}]`;
  }
  return JSON.stringify(value);
}

/** What to store for a value shown in a form. Left as it was, it stays: "12" may be a text, and its quotes are not shown. */
export function filterEdit(typed: string, operator: string, stored?: string | null): string {
  const isList = operator === 'in' || operator === 'not-in';
  if (stored && typed === shownValue(stored) && (isList || !stored.trimStart().startsWith('['))) return stored;
  return filterValue(typed, operator);
}

/** The direction after a click on the one shown; BIRT takes no direction for ascending. */
export const otherDirection = (direction?: string | null): 'asc' | 'desc' => (direction?.toLowerCase() === 'desc' ? 'asc' : 'desc');

/** The tab of a property: the content of a Text is with the fonts, as the text of a Label. */
export const propertyGroup = (property: { name: string; group: string }) => (property.name === 'content' ? 'Font & Text' : property.group);

/** Three sizes to show as an example, in the units that the property takes. */
export function sizeExamples(units?: string[] | null): string {
  const usual: Record<string, string> = { in: '2in', cm: '5cm', mm: '50mm', pt: '12pt', '%': '50%' };
  const shown = Object.keys(usual).filter((unit) => !units?.length || units.includes(unit));
  return (shown.length ? shown : ['in', 'cm', 'pt']).slice(0, 3).map((unit) => usual[unit]).join(', ');
}

/** The column of an expression that is only a column: row["COUNTRY"] */
export const columnOf = (expression: string): string | null => {
  const quoted = /^\s*(?:dataSetRow|row)\[("(?:[^"\\]|\\.)*")\]\s*$/.exec(expression)?.[1];
  try {
    return quoted ? JSON.parse(quoted) : null;
  } catch {
    return null;
  }
};

/** A value of a filter as it was typed, without the quotes that BIRT needs */
export function shownValue(value: string): string {
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed === 'string') return parsed;
    if (Array.isArray(parsed)) return parsed.join(', ');
  } catch {
    // An expression: shown as it is
  }
  return value;
}

// A hide rule between the script that BIRT stores and the words of the form.
import { filterValue, shownValue } from './workbench-edit.ts';

export const HIDE_TESTS = ['empty', 'filled', 'eq', 'ne', 'gt', 'ge', 'lt', 'le', 'true', 'false'] as const;
export type HideTest = (typeof HIDE_TESTS)[number];
export interface HideCondition {
  /** As in the script: row["PRICE"], params["Pays"].value, vars["x"] */
  field: string;
  test: HideTest;
  /** As typed, for the tests that compare */
  value: string;
}
/** `never`: BIRT ignores a rule without a script. null: a script that the form cannot show. */
export type HideRule = 'never' | 'always' | HideCondition | null;

const SIGNS = { eq: '==', ne: '!=', gt: '>', ge: '>=', lt: '<', le: '<=' } as const;
export const compares = (test: HideTest): test is keyof typeof SIGNS => test in SIGNS;

const FIELD = String.raw`(?:(?:row|dataSetRow|vars|params)\[(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\](?:\.value)?)`;
const LITERAL = String.raw`(?:"(?:[^"\\]|\\.)*"|'(?:[^'"\\]|\\.)*'|-?\d+(?:\.\d+)?)`;
const EMPTY = new RegExp(String.raw`^(${FIELD}) == null \|\| String\((${FIELD})\)\.trim\(\) == ""$`);
const FILLED = new RegExp(String.raw`^(${FIELD}) != null && String\((${FIELD})\)\.trim\(\) != ""$`);
const SIMPLE = new RegExp(String.raw`^(${FIELD})\s*(===?|!==?|>=|<=|>|<)\s*(null|true|false|${LITERAL})$`);

/** The name of the column, parameter or variable */
export const fieldName = (field: string) => field.replace(/^\w+\[["']|["']\](?:\.value)?$/g, '').replace(/\\(.)/g, '$1');

export function readHideRule(script: string): HideRule {
  const text = script.trim().replace(/;$/, '').trim();
  if (!text) return 'never';
  if (text === 'true') return 'always';
  for (const [pattern, test] of [[EMPTY, 'empty'], [FILLED, 'filled']] as const) {
    const m = pattern.exec(text);
    if (m && m[1] === m[2]) return { field: m[1], test, value: '' };
  }
  const m = SIMPLE.exec(text);
  if (!m) return null;
  const sign = m[2].replace('===', '==').replace('!==', '!=');
  const equal = sign === '==';
  if (/^(null|true|false)$/.test(m[3])) {
    // "greater than true" is for the script
    if (!equal && sign !== '!=') return null;
    if (m[3] === 'null') return { field: m[1], test: equal ? 'empty' : 'filled', value: '' };
    return equal ? { field: m[1], test: m[3] as HideTest, value: '' } : null;
  }
  const test = (Object.keys(SIGNS) as (keyof typeof SIGNS)[]).find((key) => SIGNS[key] === sign)!;
  const quoted = /^'(.*)'$/s.exec(m[3]);
  return { field: m[1], test, value: quoted ? quoted[1].replace(/\\(.)/g, '$1') : shownValue(m[3]) };
}

/** '' while something is missing: BIRT would not run half a script */
export function writeHideRule(rule: Exclude<HideRule, null>): string {
  if (rule === 'never') return '';
  if (rule === 'always') return 'true';
  const { field, test, value } = rule;
  if (!field) return '';
  if (test === 'empty') return `${field} == null || String(${field}).trim() == ""`;
  if (test === 'filled') return `${field} != null && String(${field}).trim() != ""`;
  if (!compares(test)) return `${field} == ${test}`;
  const written = filterValue(value);
  return written && `${field} ${SIGNS[test]} ${written}`;
}

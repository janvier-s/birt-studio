// The texts of the form that hides an element.
import { compares, fieldName, readHideRule, type HideTest } from './hide-rule.ts';

const en = {
  when: 'Hide',
  modes: { always: 'Always', when: 'When…', script: 'By a script' },
  field: 'Column or parameter',
  chooseField: 'Choose…',
  columns: 'Columns',
  parameters: 'Parameters',
  variables: 'Variables',
  test: 'Test',
  tests: {
    empty: 'is empty', filled: 'is not empty', eq: 'equals', ne: 'is not', gt: 'is greater than', ge: 'is at least', lt: 'is less than', le: 'is at most',
    true: 'is true', false: 'is false',
  } satisfies Record<HideTest, string>,
  value: 'Value',
  valueExample: 'For example 0 or Paris',
  noFields: 'No data here: the element is in no table or list with data, and the BIRT has no parameter. Use a script, or bind it to data first.',
  incomplete: 'Choose what to look at, and the value to compare with.',
  script: 'Script',
  scriptHint: 'The element is hidden when the script gives “true”.',
  never: 'Without a condition: hides nothing',
  sentence: 'Hidden {where} {when}',
  sentenceAlways: 'Always hidden {where}',
  anywhere: 'Everywhere',
  everywhere: 'everywhere',
  inFormat: 'in {format}',
  whenIs: 'when {name} {test} {value}',
  byScript: 'according to a script',
};
export type HideText = typeof en;

const fr: HideText = {
  when: 'Masquer',
  modes: { always: 'Toujours', when: 'Quand…', script: 'Selon un script' },
  field: 'Colonne ou paramètre',
  chooseField: 'Choisir…',
  columns: 'Colonnes',
  parameters: 'Paramètres',
  variables: 'Variables',
  test: 'Test',
  tests: {
    empty: 'est vide', filled: 'n’est pas vide', eq: 'est égal à', ne: 'est différent de', gt: 'est plus grand que', ge: 'est au moins', lt: 'est plus petit que', le: 'est au plus',
    true: 'est vrai', false: 'est faux',
  },
  value: 'Valeur',
  valueExample: 'Par exemple 0 ou Paris',
  noFields: 'Aucune donnée ici : l’élément n’est dans aucun tableau ou liste relié à des données, et le BIRT n’a pas de paramètre. Utilisez un script, ou reliez-le d’abord à des données.',
  incomplete: 'Choisissez ce qu’il faut regarder, puis la valeur à comparer.',
  script: 'Script',
  scriptHint: 'L’élément est masqué quand le script donne « true ».',
  never: 'Sans condition : ne masque rien',
  sentence: 'Masqué {where} {when}',
  sentenceAlways: 'Toujours masqué {where}',
  anywhere: 'Partout',
  everywhere: 'partout',
  inFormat: 'en {format}',
  whenIs: 'quand {name} {test} {value}',
  byScript: 'selon un script',
};
export const HIDE_TEXT = { en, fr };

/** A rule in words, for the list */
export function hideSentence(entry: Record<string, string>, t: HideText): string {
  const rule = readHideRule(entry.valueExpr ?? '');
  if (rule === 'never') return t.never;
  const where = !entry.format || entry.format === 'all' ? t.everywhere : t.inFormat.replace('{format}', () => entry.format.toUpperCase());
  if (rule === 'always') return t.sentenceAlways.replace('{where}', () => where);
  const when = rule
    ? t.whenIs.replace('{name}', () => fieldName(rule.field)).replace('{test}', t.tests[rule.test]).replace('{value}', () => (compares(rule.test) ? rule.value : '')).trim()
    : t.byScript;
  return t.sentence.replace('{where}', () => where).replace('{when}', () => when);
}

// The texts of the notes that the code editor writes beside the code.
import type { XmlMistake } from './code-hints';

const en = {
  crossed: '</{name}> closes a tag that is not the last one open: <{open}>, line {line}, is not closed yet.',
  unopened: '</{name}> closes a tag that was never opened.',
  badTag: 'The tag <{name}> is not finished, or one of its quotes is missing.',
  unclosed: '<{name}> is never closed.',
  ampersand: 'A lone “&” is not allowed here: write “&amp;”.',
  lessThan: 'A lone “<” is not allowed here: write “&lt;”.',
  second: 'Only one main element is allowed: this one comes after the end.',
  other: 'The XML is not correct here.',
  expected: '“{what}” is missing here.',
  unfinishedText: 'This text has no closing quote.',
  unfinishedComment: 'This comment is never closed: “*/” is missing.',
  valueExpected: 'A value is missing here.',
  nameExpected: 'A name is missing here.',
  badCharacter: 'This character is not allowed here.',
  extra: 'This has no place here: a brace or a parenthesis may be wrong above.',
  script: 'The script is not correct here.',
  notInBirt: 'BIRT does not know “{word}” in scripts.',
  unknownName: '“{names}” is defined nowhere in this BIRT: check its spelling.',
  unknownNames: 'Defined nowhere in this BIRT: {names}. Check their spelling.',
  addWord: 'Add “{word}” to the dictionary',
  removeWord: 'Remove “{word}” from the dictionary',
  noSuggestion: 'No suggestion for “{word}”',
};
export type CodeHintText = typeof en;

const fr: CodeHintText = {
  crossed: '</{name}> ferme une balise qui n’est pas la dernière ouverte : <{open}>, ligne {line}, n’est pas encore fermée.',
  unopened: '</{name}> ferme une balise qui n’a jamais été ouverte.',
  badTag: 'La balise <{name}> n’est pas terminée, ou il lui manque un guillemet.',
  unclosed: '<{name}> n’est jamais fermée.',
  ampersand: 'Un « & » seul n’est pas permis ici : écrivez « &amp; ».',
  lessThan: 'Un « < » seul n’est pas permis ici : écrivez « &lt; ».',
  second: 'Un seul élément principal est permis : celui-ci vient après la fin.',
  other: 'Le XML n’est pas correct ici.',
  expected: 'Il manque « {what} » ici.',
  unfinishedText: 'Il manque le guillemet qui ferme ce texte.',
  unfinishedComment: 'Ce commentaire n’est jamais fermé : il manque « */ ».',
  valueExpected: 'Il manque une valeur ici.',
  nameExpected: 'Il manque un nom ici.',
  badCharacter: 'Ce caractère n’est pas permis ici.',
  extra: 'Ceci n’a pas sa place ici : une accolade ou une parenthèse est peut-être en trop ou manque plus haut.',
  script: 'Le script n’est pas correct ici.',
  notInBirt: 'BIRT ne connaît pas « {word} » dans les scripts.',
  unknownName: '« {names} » n’est défini nulle part dans ce BIRT : vérifiez son orthographe.',
  unknownNames: 'Définis nulle part dans ce BIRT : {names}. Vérifiez leur orthographe.',
  addWord: 'Ajouter « {word} » au dictionnaire',
  removeWord: 'Retirer « {word} » du dictionnaire',
  noSuggestion: 'Aucune suggestion pour « {word} »',
};
export const CODE_HINT_TEXT = { en, fr };

export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, key) => (key in values ? String(values[key]) : all));

export const xmlMistakeText = (m: XmlMistake | null, t: CodeHintText) => (m ? fill(t[m.kind], m as unknown as Record<string, string | number>) : t.other);

/** The messages of the script checker exist in English only: the frequent ones by their number */
export function scriptMistakeText(code: string, message: string, t: CodeHintText): string {
  switch (Number(code)) {
    case 1005: {
      const what = message.match(/^'(.+)' expected/)?.[1];
      return what ? fill(t.expected, { what }) : t.script;
    }
    case 1002: case 1160: return t.unfinishedText;
    case 1010: return t.unfinishedComment;
    case 1109: case 1135: case 1137: return t.valueExpected;
    case 1003: case 1136: case 1134: return t.nameExpected;
    case 1127: return t.badCharacter;
    case 1128: return t.extra;
    default: return t.script;
  }
}

/** Texts of the data, format, font and expression tools. `{x}` parts are filled in by `fill`. */
const en = {
  columnsUnread: 'The data set is created, but its columns could not be read from the query: {reason}',
  columnsAuto: 'Leave empty: the columns are read from the query.',
  keepColumns: 'Keep these columns',
  keepColumnsHint: 'The report does not list the same columns as the query.',
  driverMissing: 'The driver for this database is not installed. Put its .jar file in {folder}, then restart BIRT Studio.',
  previewFailed: 'The query did not run, so there is no real data to show: {reason}',
  showSample: 'Show made-up rows',
  sampleRows: 'These rows are made up. They do not come from the database.',
  fontMissing: 'The PDF cannot print "{font}". It will use {used}.',
  fieldRequired: 'Fill in: {detail}',
  fileNotFound: 'File not found: {detail}. The path starts from the folder of the report.',
  unknownNames: 'Unknown here: {names}',
  unknownNamesTip: 'The syntax is correct, but the report has nothing with this name in this place.',
  discardText: 'Your changes are not applied yet.',
  discard: 'Discard them',
  keepEditing: 'Keep editing',
  noFormat: 'No format',
  customFormat: 'Custom',
  formatPattern: 'Pattern',
  formatLanguage: 'Language',
  reportLanguage: 'Language of the report',
  uppercase: 'UPPERCASE',
  lowercase: 'lowercase',
  /** Given to a format chosen in a list */
  formatLocale: 'en_US',
  imageFile: 'Image file',
  isLibrary: 'This file is a library, not a report. BIRT Studio cannot open it yet: open a report that uses it.',
  fields: { linkType: 'Kind of link', uri: 'Address', targetWindow: 'Opens in', toolTip: 'Tooltip' } as Record<string, string>,
};

const fr: typeof en = {
  columnsUnread: "Le jeu de données est créé, mais ses colonnes n'ont pas pu être lues dans la requête : {reason}",
  columnsAuto: 'Laissez vide : les colonnes sont lues dans la requête.',
  keepColumns: 'Garder ces colonnes',
  keepColumnsHint: "Le rapport n'a pas les mêmes colonnes que la requête.",
  driverMissing: "Le pilote de cette base de données n'est pas installé. Placez son fichier .jar dans {folder}, puis relancez BIRT Studio.",
  previewFailed: "La requête n'a pas fonctionné, il n'y a donc pas de vraies données à montrer : {reason}",
  showSample: 'Voir des lignes inventées',
  sampleRows: 'Ces lignes sont inventées. Elles ne viennent pas de la base de données.',
  fontMissing: 'Le PDF ne peut pas imprimer « {font} ». Il utilisera {used}.',
  fieldRequired: 'À remplir : {detail}',
  fileNotFound: 'Fichier introuvable : {detail}. Le chemin part du dossier du rapport.',
  unknownNames: 'Inconnu ici : {names}',
  unknownNamesTip: "La syntaxe est correcte, mais le rapport n'a rien de ce nom à cet endroit.",
  discardText: 'Vos modifications ne sont pas encore appliquées.',
  discard: 'Les abandonner',
  keepEditing: 'Continuer',
  noFormat: 'Aucun format',
  customFormat: 'Personnalisé',
  formatPattern: 'Modèle',
  formatLanguage: 'Langue',
  reportLanguage: 'Langue du rapport',
  uppercase: 'MAJUSCULES',
  lowercase: 'minuscules',
  formatLocale: 'fr_FR',
  imageFile: 'Fichier image',
  isLibrary: "Ce fichier est une bibliothèque, pas un rapport. BIRT Studio ne sait pas encore l'ouvrir : ouvrez un rapport qui l'utilise.",
  fields: { linkType: 'Type de lien', uri: 'Adresse', targetWindow: "S'ouvre dans", toolTip: 'Info-bulle' },
};

export const DATA_TEXT = { en, fr };

/** What the database said, without the words added around it */
export const queryReason = (message: string) =>
  message.replace(/^Live preview failed: /, '').replace(/^Live preview unavailable \(([\s\S]*)\); using mock data\.$/, '$1');

export const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);

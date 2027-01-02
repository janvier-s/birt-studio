/** Texts of the data, format, font and expression tools. `{x}` parts are filled in by `fill`. */
import type { ConnectionProblem } from './connection-problem';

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
  connection: {
    test: 'Test the connection', testing: 'Connecting...', works: 'The connection works: {database}.',
    testHint: 'Try the connection with these settings, without rendering the preview.',
    problems: {
      INCOMPLETE: 'Fill in the driver and the address first.',
      NO_DRIVER: 'The driver for this database is not installed.',
      BAD_ADDRESS: 'The address does not suit this driver. Check how it starts.',
      LOGIN: 'The database refuses this user or this password.',
      NO_DATABASE: 'The server answers, but it has no database with this name.',
      UNREACHABLE: 'The server cannot be reached. Check the address, the port and the network.',
      TIMEOUT: 'The server did not answer within 10 seconds.',
      CALCULATED: 'The address or the login is worked out when the BIRT runs. It can only be tested by previewing a data set.',
      FAILED: 'The connection did not work.',
    } as Record<ConnectionProblem, string>,
  },
  filter: {
    column: 'Column', chooseColumn: 'Choose a column', otherExpression: 'Another expression...', keep: 'Keep the rows where',
    quotes: 'Type the text as it is: the quotes are added for you.', list: 'Separate the values with commas.', like: '% replaces any letters: Par% finds Paris.',
    and: 'and', value: 'Value', valueFrom: 'From', valueTo: 'To',
    ops: {
      eq: 'is equal to (=)', ne: 'is not equal to (≠)', lt: 'is less than (<)', le: 'is at most (≤)', gt: 'is greater than (>)', ge: 'is at least (≥)',
      like: 'looks like', 'not-like': 'does not look like', between: 'is between', 'not-between': 'is not between', in: 'is one of', 'not-in': 'is none of',
      'is-null': 'is empty', 'is-not-null': 'is not empty', 'is-true': 'is true', 'is-false': 'is false',
    } as Record<string, string>,
  },
  fields: { linkType: 'Kind of link', uri: 'Address', targetWindow: 'Opens in', toolTip: 'Tooltip' } as Record<string, string>,
};

const fr: typeof en = {
  columnsUnread: "Le jeu de données est créé, mais ses colonnes n'ont pas pu être lues dans la requête : {reason}",
  columnsAuto: 'Laissez vide : les colonnes sont lues dans la requête.',
  keepColumns: 'Garder ces colonnes',
  keepColumnsHint: "Le BIRT n'a pas les mêmes colonnes que la requête.",
  driverMissing: "Le pilote de cette base de données n'est pas installé. Placez son fichier .jar dans {folder}, puis relancez BIRT Studio.",
  previewFailed: "La requête n'a pas fonctionné, il n'y a donc pas de vraies données à montrer : {reason}",
  showSample: 'Voir des lignes inventées',
  sampleRows: 'Ces lignes sont inventées. Elles ne viennent pas de la base de données.',
  fontMissing: 'Le PDF ne peut pas imprimer « {font} ». Il utilisera {used}.',
  fieldRequired: 'À remplir : {detail}',
  fileNotFound: 'Fichier introuvable : {detail}. Le chemin part du dossier du BIRT.',
  unknownNames: 'Inconnu ici : {names}',
  unknownNamesTip: "La syntaxe est correcte, mais le BIRT n'a rien de ce nom à cet endroit.",
  discardText: 'Vos modifications ne sont pas encore appliquées.',
  discard: 'Les abandonner',
  keepEditing: 'Continuer',
  noFormat: 'Aucun format',
  customFormat: 'Personnalisé',
  formatPattern: 'Modèle',
  formatLanguage: 'Langue',
  reportLanguage: 'Langue du BIRT',
  uppercase: 'MAJUSCULES',
  lowercase: 'minuscules',
  formatLocale: 'fr_FR',
  imageFile: 'Fichier image',
  isLibrary: "Ce fichier est une bibliothèque, pas un BIRT. BIRT Studio ne sait pas encore l'ouvrir : ouvrez un BIRT qui l'utilise.",
  connection: {
    test: 'Tester la connexion', testing: 'Connexion en cours...', works: 'La connexion fonctionne : {database}.',
    testHint: 'Essaie la connexion avec ces réglages, sans générer l’aperçu.',
    problems: {
      INCOMPLETE: "Remplissez d'abord le pilote et l'adresse.",
      NO_DRIVER: "Le pilote de cette base de données n'est pas installé.",
      BAD_ADDRESS: "L'adresse ne convient pas à ce pilote. Vérifiez son début.",
      LOGIN: 'La base de données refuse cet utilisateur ou ce mot de passe.',
      NO_DATABASE: "Le serveur répond, mais il n'a pas de base de données de ce nom.",
      UNREACHABLE: "Le serveur est injoignable. Vérifiez l'adresse, le port et le réseau.",
      TIMEOUT: "Le serveur n'a pas répondu en 10 secondes.",
      CALCULATED: "L'adresse ou l'identifiant est calculé quand le BIRT s'exécute. Pour le tester, affichez les données d'un jeu de données.",
      FAILED: "La connexion n'a pas fonctionné.",
    },
  },
  filter: {
    column: 'Colonne', chooseColumn: 'Choisir une colonne', otherExpression: 'Une autre expression...', keep: 'Garder les lignes où',
    quotes: 'Écrivez le texte tel quel : les guillemets sont ajoutés pour vous.', list: 'Séparez les valeurs par des virgules.', like: '% remplace des lettres : Par% trouve Paris.',
    and: 'et', value: 'Valeur', valueFrom: 'De', valueTo: 'À',
    ops: {
      eq: 'est égal à (=)', ne: 'est différent de (≠)', lt: 'est inférieur à (<)', le: 'est au plus (≤)', gt: 'est supérieur à (>)', ge: 'est au moins (≥)',
      like: 'ressemble à', 'not-like': 'ne ressemble pas à', between: 'est entre', 'not-between': "n'est pas entre", in: 'fait partie de', 'not-in': 'ne fait pas partie de',
      'is-null': 'est vide', 'is-not-null': "n'est pas vide", 'is-true': 'est vrai', 'is-false': 'est faux',
    },
  },
  fields: { linkType: 'Type de lien', uri: 'Adresse', targetWindow: "S'ouvre dans", toolTip: 'Info-bulle' },
};

export const DATA_TEXT = { en, fr };

/** What the database said, without the words added around it */
export const queryReason = (message: string) =>
  message.replace(/^Live preview failed: /, '').replace(/^Live preview unavailable \(([\s\S]*)\); using mock data\.$/, '$1');

export const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);

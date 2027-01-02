export const CONNECTION_TEXT = {
  fr: {
    title: 'Connexions enregistrées', menu: 'Base de données', own: 'Celle du BIRT', ownHint: 'L’adresse écrite dans le BIRT ou donnée par ses paramètres.',
    intro: 'La connexion choisie sert à ce BIRT dans BIRT Studio. Elle n’est jamais écrite dans le fichier.',
    add: 'Nouvelle connexion', addHint: 'Enregistrer une adresse de base et son identifiant pour les réutiliser dans tous les BIRT.', edit: 'Modifier', remove: 'Supprimer', removeSure: 'Supprimer vraiment ?', back: 'Retour', save: 'Enregistrer', close: 'Fermer', choose: 'Base de données de ce BIRT',
    name: 'Nom', namePlaceholder: 'ex. Axelor développement', url: 'Adresse de la base', driver: 'Pilote', user: 'Utilisateur', password: 'Mot de passe',
    kept: 'Enregistré. Laissez vide pour le garder.', local: 'Gardé sur cet ordinateur, dans un fichier lisible par vous seul.',
    test: 'Tester', testing: 'Test en cours...', works: 'La connexion fonctionne.', fails: 'La connexion ne fonctionne pas.',
    testHint: 'Essaie la connexion avec ces réglages.',
    writes: 'SQL qui modifie la base', never: 'Interdire', ask: 'Demander', allow: 'Autoriser',
    neverHint: 'Lecture seule. Un BIRT qui modifie la base n’est pas généré.', askHint: 'BIRT Studio montre les requêtes et vous demande à chaque fois.',
    allowHint: 'Aucune question. À réserver aux bases de développement.', ai: 'Autoriser aussi l’IA, sans me demander',
    readOnly: 'Rien n’a été exécuté : ce BIRT contient du SQL qui peut modifier la base, et la connexion « {name} » l’interdit. Pour changer cela, ouvrez Connexions enregistrées (menu de l’aperçu, Base de données), modifiez « {name} », puis « SQL qui modifie la base ».',
    problems: { NAME: 'Donnez un nom.', NAME_TAKEN: 'Ce nom existe déjà.', ADDRESS: 'L’adresse doit commencer par jdbc:', DRIVER: 'Indiquez le pilote.', NO_REPORT: 'Ouvrez d’abord un BIRT.' } as Record<string, string>,
  },
  en: {
    title: 'Saved connections', menu: 'Database', own: 'The one of the BIRT', ownHint: 'The address written in the BIRT or given by its parameters.',
    intro: 'The chosen connection is used for this BIRT in BIRT Studio. It is never written in the file.',
    add: 'New connection', addHint: 'Save a database address and its login once to reuse it in every report.', edit: 'Edit', remove: 'Delete', removeSure: 'Really delete?', back: 'Back', save: 'Save', close: 'Close', choose: 'Database of this BIRT',
    name: 'Name', namePlaceholder: 'e.g. Axelor development', url: 'Database address', driver: 'Driver', user: 'User', password: 'Password',
    kept: 'Saved. Leave empty to keep it.', local: 'Kept on this computer, in a file only you can read.',
    test: 'Test', testing: 'Testing...', works: 'The connection works.', fails: 'The connection does not work.',
    testHint: 'Try the connection with these settings.',
    writes: 'SQL that changes the database', never: 'Refuse', ask: 'Ask', allow: 'Allow',
    neverHint: 'Read only. A BIRT that changes the database is not rendered.', askHint: 'BIRT Studio shows the queries and asks you each time.',
    allowHint: 'No question. Keep it for development databases.', ai: 'Allow the AI too, without asking me',
    readOnly: 'Nothing was run: this BIRT has SQL that may change the database, and the connection "{name}" refuses it. To change that, open Saved connections (menu of the preview, Database), edit "{name}", then "SQL that changes the database".',
    problems: { NAME: 'Give a name.', NAME_TAKEN: 'This name is taken.', ADDRESS: 'The address must start with jdbc:', DRIVER: 'Give the driver.', NO_REPORT: 'Open a BIRT first.' } as Record<string, string>,
  },
};

const DRIVERS: [RegExp, string][] = [
  [/^jdbc:postgresql:/i, 'org.postgresql.Driver'],
  [/^jdbc:mysql:/i, 'com.mysql.cj.jdbc.Driver'],
  [/^jdbc:mariadb:/i, 'org.mariadb.jdbc.Driver'],
  [/^jdbc:sqlserver:/i, 'com.microsoft.sqlserver.jdbc.SQLServerDriver'],
  [/^jdbc:oracle:/i, 'oracle.jdbc.OracleDriver'],
];
/** The usual driver of an address, '' when unknown */
export const driverOf = (url: string) => DRIVERS.find(([start]) => start.test(url.trim()))?.[1] ?? '';

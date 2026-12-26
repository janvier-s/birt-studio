import type { ReportSnapshot } from '../types';

/** The questions asked by the windows that add data to a BIRT. The rare settings wait under `more`. */
const fr = {
  more: 'Options avancées',
  other: 'Autre chose : écrire une formule',
  name: 'Nom interne',
  nameHint: 'Rempli tout seul. Il sert dans les formules.',
  type: 'Type de valeur',
  formula: 'Formule',
  onlySome: 'Ne prendre que certaines lignes',
  onlySomeHint: 'Exemple : row["ville"] == "Paris"',
  add: 'Ajouter',
  edit: 'Modifier',
  save: 'Enregistrer',
  column: {
    intro: 'Exemple : le nom du client, affiché sur chaque ligne du tableau.',
    which: 'Quelle colonne voulez-vous ajouter ?',
    current: 'Quelle colonne ?',
    title: 'Titre de la colonne',
    titleExample: 'ex. Client',
    show: 'L’afficher dans la première colonne vide du tableau',
    noRoom: 'Ce tableau n’a pas de colonne vide : elle sera seulement ajoutée à la liste ci-dessus. Pour l’afficher, ajoutez d’abord une colonne au tableau.',
  },
  total: {
    intro: 'Exemple : la somme des montants, affichée en bas du tableau.',
    what: 'Que voulez-vous calculer ?',
    numeric: 'Choisissez une colonne de nombres. Les colonnes grisées ne contiennent pas de valeurs numériques.',
    of: 'De quelle colonne ?',
    separator: 'Que mettre entre les textes ?',
    separatorHint: 'Exemple : une virgule et une espace.',
    rank: 'Qui est le premier ?',
    largestFirst: 'La plus grande valeur',
    smallestFirst: 'La plus petite valeur',
    where: 'Où afficher le total ?',
    atEnd: 'À la fin du tableau',
    atGroupEnd: 'À la fin de chaque groupe « {name} »',
    label: 'Texte affiché devant',
    labelExample: 'ex. Total à payer',
    hide: 'Le calculer sans l’afficher (pour l’utiliser dans une formule)',
  },
  group: {
    intro: 'Exemple : regrouper les factures par client. Chaque client a alors sa propre partie dans le tableau.',
    by: 'Regrouper les lignes par quelle colonne ?',
    order: 'Dans quel ordre ?',
    header: 'Ajouter une ligne de titre au début de chaque groupe',
    footer: 'Ajouter une ligne de total à la fin de chaque groupe',
    name: 'Nom du groupe',
    auto: 'Par_{name}',
  },
  sort: {
    intro: 'Exemple : les factures de la plus récente à la plus ancienne.',
    by: 'Trier les lignes par quelle colonne ?',
    order: 'Dans quel ordre ?',
  },
  source: {
    intro: 'D’où viennent les données de ce BIRT ? Le plus souvent, d’une base de données.',
    introAxelor: 'D’où viennent les données de ce BIRT ? Le plus souvent, de la base de données d’Axelor.',
    name: 'Comment l’appeler ?',
    nameExample: 'ex. Base de gestion',
    nameExampleAxelor: 'ex. Axelor',
    kind: 'Quel type de base ?',
    url: 'Où se trouve la base ?',
    user: 'Utilisateur de la base',
  },
  set: {
    intro: 'Quelles lignes voulez-vous afficher ? Par exemple, les factures du mois.',
    name: 'Comment l’appeler ?',
    source: 'Où les chercher ?',
    query: 'Requête SQL',
  },
  formulaWindow: {
    intro: 'Cliquez sur une colonne ou une fonction pour l’ajouter à la formule.',
  },
  parameter: {
    name: 'Un mot court, sans espace. Il sert dans les requêtes.',
    nameAxelor: 'Un mot court, sans espace. Il sert dans les requêtes et dans Axelor.',
    hidden: 'Ne pas demander : le programme qui ouvre le BIRT donne la valeur',
    hiddenAxelor: 'Ne pas demander : Axelor donne la valeur',
  },
};

const en: typeof fr = {
  more: 'Advanced options',
  other: 'Something else: write a formula',
  name: 'Internal name',
  nameHint: 'Filled in for you. Formulas use it.',
  type: 'Type of value',
  formula: 'Formula',
  onlySome: 'Use only some of the rows',
  onlySomeHint: 'Example: row["city"] == "Paris"',
  add: 'Add',
  edit: 'Edit',
  save: 'Save',
  column: {
    intro: 'Example: the name of the customer, shown on each row of the table.',
    which: 'Which column do you want to add?',
    current: 'Which column?',
    title: 'Title of the column',
    titleExample: 'e.g. Customer',
    show: 'Show it in the first empty column of the table',
    noRoom: 'This table has no empty column: it will only be added to the list above. To show it, first add a column to the table.',
  },
  total: {
    intro: 'Example: the sum of the amounts, shown at the bottom of the table.',
    what: 'What do you want to calculate?',
    numeric: 'Choose a column of numbers. The greyed-out columns contain other types of data.',
    of: 'Of which column?',
    separator: 'What goes between the texts?',
    separatorHint: 'Example: a comma and a space.',
    rank: 'Which one is first?',
    largestFirst: 'The largest value',
    smallestFirst: 'The smallest value',
    where: 'Where should the total appear?',
    atEnd: 'At the end of the table',
    atGroupEnd: 'At the end of each group “{name}”',
    label: 'Text shown before it',
    labelExample: 'e.g. Total to pay',
    hide: 'Calculate it without showing it (to use it in a formula)',
  },
  group: {
    intro: 'Example: group the invoices by customer. Each customer then has their own part of the table.',
    by: 'Group the rows by which column?',
    order: 'In what order?',
    header: 'Add a title row at the start of each group',
    footer: 'Add a total row at the end of each group',
    name: 'Name of the group',
    auto: 'By_{name}',
  },
  sort: {
    intro: 'Example: invoices from the newest to the oldest.',
    by: 'Sort the rows by which column?',
    order: 'In what order?',
  },
  source: {
    intro: 'Where does the data of this BIRT come from? Most often, from a database.',
    introAxelor: 'Where does the data of this BIRT come from? Most often, from the Axelor database.',
    name: 'What should it be called?',
    nameExample: 'e.g. Business database',
    nameExampleAxelor: 'e.g. Axelor',
    kind: 'Which kind of database?',
    url: 'Where is the database?',
    user: 'Database user',
  },
  set: {
    intro: 'Which rows do you want to show? For example, the invoices of the month.',
    name: 'What should it be called?',
    source: 'Where should they come from?',
    query: 'SQL query',
  },
  formulaWindow: {
    intro: 'Click a column or a function to add it to the formula.',
  },
  parameter: {
    name: 'One short word, no spaces. Queries use it.',
    nameAxelor: 'One short word, no spaces. Queries and Axelor use it.',
    hidden: 'Do not ask: the program that opens the BIRT gives the value',
    hiddenAxelor: 'Do not ask: Axelor gives the value',
  },
};

export const formText = () => (document.documentElement.lang === 'en' ? en : fr);

/** Axelor's own code, its translation table, the folder it hands to every BIRT, or a database named after it */
const AXELOR = /com\.axelor|\bmeta_translation\b|name="AttachmentPath"|jdbc:[^<"]*axelor/i;
export const isAxelorReport = (report: Pick<ReportSnapshot, 'xml'>) => AXELOR.test(report.xml);

/** A name nobody uses yet: total_amount, then total_amount_2 */
export function freeName(base: string, taken: string[]): string {
  let name = base;
  for (let n = 2; taken.includes(name); n++) name = `${base}_${n}`;
  return name;
}

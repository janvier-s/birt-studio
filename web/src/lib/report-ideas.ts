// Ideas of requests for the open report. Simple rules on what the app already knows: nothing is sent to an AI.
import type { Lang } from '../i18n';
import type { BoundColumnInfo, Diagnostics, ElementNode, ReportSnapshot } from '../types';
import { fixPromptOf, messageOf } from './diagnostics-text.ts';

export interface Idea {
  title: string;
  prompt: string;
}

const MAX_IDEAS = 3;
const MAX_FINDINGS = 5;
/** Below this, naming the elements by hand is as quick */
const MANY_UNNAMED = 10;

const fr = {
  heading: 'Pour ce BIRT',
  others: 'Autres idées',
  table: (data: string, id: number) => (data ? `du tableau « ${data} » (#${id})` : `du tableau #${id}`),
  fixOne: 'Corriger le problème trouvé',
  fixMany: (n: number) => `Corriger les ${n} problèmes trouvés`,
  fixManyPrompt: (list: string, more: number) => `Corrige ces problèmes trouvés par la vérification :\n${list}${more ? `\nPuis les ${more} autres.` : ''}\nEnsuite, vérifie à nouveau le BIRT.`,
  query: 'Compléter la requête',
  queryPrompt: (name: string) => `Des valeurs « ? » de la requête « ${name} » ne sont reliées à rien. Relie-les aux bons paramètres, et demande-moi en cas de doute.`,
  total: 'Ajouter un total',
  totalPrompt: (column: string, table: string) => `Ajoute à la fin ${table} le total de la colonne ${column}, avec le même format que la colonne.`,
  group: 'Grouper les lignes',
  groupPrompt: (column: string, table: string, amount: string | null) => `Groupe les lignes ${table} par ${column}${amount ? `, avec un sous-total de ${amount} pour chaque groupe` : ''}.`,
  dates: 'Harmoniser les dates',
  datesPrompt: (list: string) => `Les dates de ce BIRT ont plusieurs formats : ${list}. Utilise le même partout.`,
  amounts: 'Harmoniser les montants',
  amountsPrompt: (list: string) => `Les montants de ce BIRT ont plusieurs formats : ${list}. Utilise le même partout.`,
  names: 'Nommer les éléments',
  namesPrompt: (n: number) => `Donne un nom clair aux ${n} tableaux, grilles, textes et champs sans nom de ce BIRT.`,
  why: 'Comprendre les problèmes trouvés',
  whyPrompt: (list: string) => `La vérification a trouvé ces problèmes. Explique-les simplement, et dis lesquels corriger en premier :\n${list}`,
  origin: (column: string) => `D’où vient ${column} ?`,
  originPrompt: (column: string, table: string) => `Comment est calculée la colonne ${column} ${table} ? Remonte jusqu’à la requête.`,
  dataSet: (name: string) => `Comprendre « ${name} »`,
  dataSetPrompt: (name: string) => `Explique simplement la requête du jeu de données « ${name} » : ce qu’elle lit, ce qu’elle filtre et où ses colonnes servent dans le BIRT.`,
};
const en: typeof fr = {
  heading: 'For this report',
  others: 'Other ideas',
  table: (data, id) => (data ? `of the table "${data}" (#${id})` : `of the table #${id}`),
  fixOne: 'Fix the problem found',
  fixMany: (n) => `Fix the ${n} problems found`,
  fixManyPrompt: (list, more) => `Fix these problems found by the check:\n${list}${more ? `\nThen the ${more} others.` : ''}\nAfterwards, check the report again.`,
  query: 'Complete the query',
  queryPrompt: (name) => `Some "?" values of the query "${name}" are connected to nothing. Connect them to the right parameters, and ask me if in doubt.`,
  total: 'Add a total',
  totalPrompt: (column, table) => `At the end ${table}, add the total of the column ${column}, with the same format as the column.`,
  group: 'Group the rows',
  groupPrompt: (column, table, amount) => `Group the rows ${table} by ${column}${amount ? `, with a subtotal of ${amount} for each group` : ''}.`,
  dates: 'Use one date format',
  datesPrompt: (list) => `The dates of this report have several formats: ${list}. Use the same one everywhere.`,
  amounts: 'Use one amount format',
  amountsPrompt: (list) => `The amounts of this report have several formats: ${list}. Use the same one everywhere.`,
  names: 'Name the elements',
  namesPrompt: (n) => `Give a clear name to the ${n} tables, grids, texts and fields of this report that have none.`,
  why: 'Understand the problems found',
  whyPrompt: (list) => `The check found these problems. Explain them simply, and say which ones to fix first:\n${list}`,
  origin: (column) => `Where does ${column} come from?`,
  originPrompt: (column, table) => `How is the column ${column} ${table} computed? Trace it back to the query.`,
  dataSet: (name) => `Understand "${name}"`,
  dataSetPrompt: (name) => `Explain the query of the data set "${name}" simply: what it reads, what it filters, and where its columns are used in the report.`,
};
export const REPORT_IDEAS_TEXTS = { fr, en };

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
/** One of these words in the name of a column: on its own ("prix_ht", "totalAmount") or, when it is long enough to be sure, stuck to another ("TOTALREVENUE") */
const named = (words: string) => {
  const long = words.split('|').filter((w) => w.length >= 5).join('|');
  const found = new RegExp(`(^|[^a-z])(${words})s?([^a-z]|$)${long && `|^(${long})|(${long})s?$`}`);
  return (name: string) => found.test(plain(name));
};
// A unit price is an amount for its format, but adding unit prices up means nothing
const isAmount = named('montant|total|prix|solde|remise|ca|amount|price|revenue|balance|discount|ht|ttc|tva');
const isSum = named('montant|total|solde|ca|amount|revenue|balance|ttc');
/** A percentage: "taux_tva" */
const isRate = named('taux|rate|percent|pourcentage');
const isUnit = named('prix|price|unit|unitaire|taux|rate');
const isCategory = named('categorie|category|famille|family|region|pays|country|client|customer|fournisseur|supplier|activite|departement|department|service|statut|status|type');
const isNumber = (type?: string | null) => ['decimal', 'float', 'integer'].includes(type ?? '');

const children = (node: ElementNode) => (node.slots ?? []).flatMap((s) => s.children);
function* walk(nodes: readonly ElementNode[]): Generator<ElementNode> {
  for (const node of nodes) {
    yield node;
    yield* walk(children(node));
  }
}

const quoted = (name: string) => [`["${name}"]`, `['${name}']`];
const plainColumns = (table: ElementNode) => (table.boundDataColumns ?? []).filter((c) => !c.aggregateFunction);
const sumsOf = (table: ElementNode) => (table.boundDataColumns ?? []).filter((c) => c.aggregateFunction);
/** What the page shows inside the table, nested tables excluded: a column can be bound and never used */
function shownColumns(table: ElementNode): Set<string> {
  const names = new Set<string>();
  const look = (nodes: readonly ElementNode[]) => {
    for (const node of nodes) {
      if (node.type === 'Data' && node.resultSetColumn) names.add(node.resultSetColumn);
      if (node.type !== 'Table' && node.type !== 'List') look(children(node));
    }
  };
  look(children(table));
  return names;
}
const sumColumn = (table: ElementNode, shown: Set<string>): BoundColumnInfo | undefined =>
  plainColumns(table).find((c) => shown.has(c.name) && isNumber(c.dataType) && isSum(c.name) && !isUnit(c.name));

/** The formats written in the fields themselves, by kind. Those of a style are shared already. */
function formatsIn(report: ReportSnapshot): { dates: string[]; amounts: string[] } {
  const types = new Map<string, string>();
  for (const node of walk(report.body)) for (const c of node.boundDataColumns ?? []) if (c.dataType) types.set(c.name, c.dataType);
  const dates = new Set<string>();
  const amounts = new Set<string>();
  for (const [, inside] of report.xml.matchAll(/<data\b[^>]*[^/]>([\s\S]*?)<\/data>/g)) {
    const column = /<property name="resultSetColumn">([^<]+)</.exec(inside)?.[1];
    const pattern = /<property name="pattern">([^<]+)</.exec(inside)?.[1];
    if (!column || !pattern) continue;
    const type = types.get(column);
    if (type === 'date' || type === 'date-time') dates.add(pattern);
    // A whole number is a count: "commandes_total"
    else if (isNumber(type) && type !== 'integer' && isAmount(column) && !isRate(column)) amounts.add(pattern);
  }
  return { dates: [...dates], amounts: [...amounts] };
}

/** The best ideas for this report, most useful first. `selectedId`: its table comes before the others. */
export function reportIdeas(report: ReportSnapshot, { help, selectedId, diagnostics, lang }: { help: boolean; selectedId: number | null; diagnostics: Diagnostics | null; lang: Lang }): Idea[] {
  const text = REPORT_IDEAS_TEXTS[lang];
  const ideas: Idea[] = [];
  const holds = (table: ElementNode) => selectedId != null && [...walk([table])].some((n) => n.id === selectedId);
  const tables = [...walk(report.body)].filter((n) => n.type === 'Table');
  // Innermost first when the selected element is in a table inside a table
  const ordered = [...tables.filter(holds).reverse(), ...tables.filter((n) => !holds(n))];
  const findings = (diagnostics?.findings ?? []).filter((f) => f.severity !== 'info');
  const list = findings.slice(0, MAX_FINDINGS).map((f) => `- ${messageOf(f, lang)}`).join('\n');
  const where = (table: ElementNode) => text.table(table.dataSet ?? '', table.id);

  if (help) {
    if (findings.length) ideas.push({ title: text.why, prompt: text.whyPrompt(list) });
    for (const table of ordered) {
      const shown = shownColumns(table);
      const column = sumsOf(table).find((c) => shown.has(c.name)) ?? sumColumn(table, shown);
      if (!column) continue;
      ideas.push({ title: text.origin(column.name), prompt: text.originPrompt(column.name, where(table)) });
      break;
    }
    const used = ordered.find((n) => n.dataSet)?.dataSet;
    const dataSet = report.dataSets.find((d) => d.name === used && d.queryText) ?? report.dataSets.find((d) => d.name && d.queryText);
    if (dataSet?.name) ideas.push({ title: text.dataSet(dataSet.name), prompt: text.dataSetPrompt(dataSet.name) });
    return ideas.slice(0, MAX_IDEAS);
  }

  if (findings.length === 1) ideas.push({ title: text.fixOne, prompt: fixPromptOf(findings[0], lang) });
  else if (findings.length) ideas.push({ title: text.fixMany(findings.length), prompt: text.fixManyPrompt(list, Math.max(0, findings.length - MAX_FINDINGS)) });

  const waiting = report.dataSets.find((d) => d.name && d.missingInputs);
  if (waiting) ideas.push({ title: text.query, prompt: text.queryPrompt(waiting.name!) });

  for (const table of ordered) {
    const column = sumColumn(table, shownColumns(table));
    if (!column || sumsOf(table).some((s) => quoted(column.name).some((q) => s.expression?.includes(q)))) continue;
    ideas.push({ title: text.total, prompt: text.totalPrompt(column.name, where(table)) });
    break;
  }
  for (const table of ordered) {
    if (table.tableGroups?.length) continue;
    const shown = shownColumns(table);
    const column = plainColumns(table).find((c) => shown.has(c.name) && c.dataType === 'string' && isCategory(c.name));
    if (!column) continue;
    ideas.push({ title: text.group, prompt: text.groupPrompt(column.name, where(table), sumColumn(table, shown)?.name ?? null) });
    break;
  }

  const { dates, amounts } = formatsIn(report);
  if (dates.length > 1) ideas.push({ title: text.dates, prompt: text.datesPrompt(dates.join(', ')) });
  if (amounts.length > 1) ideas.push({ title: text.amounts, prompt: text.amountsPrompt(amounts.join(', ')) });

  const unnamed = [...walk(report.body)].filter((n) => ['Table', 'Grid', 'List', 'Label', 'Text', 'Data'].includes(n.type) && !n.name).length;
  if (unnamed >= MANY_UNNAMED) ideas.push({ title: text.names, prompt: text.namesPrompt(unnamed) });
  return ideas.slice(0, MAX_IDEAS);
}

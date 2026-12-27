// How the names of a database are written in a query.
import type { DatabaseSchema, DatabaseTable } from '../types';

type Rules = Pick<DatabaseSchema, 'quote' | 'nameCase' | 'defaultSchema'>;

/** Words that a database reads as its own: without quotes, `user` would even give the name of the login */
const RESERVED = new Set(
  ('all and any as asc between both by case check column constraint create cross current_date current_time current_user default delete desc distinct drop else end '
    + 'except exists false fetch for foreign from full grant group having in index inner insert intersect into is join key left level like limit natural not null number '
    + 'offset on or order outer primary references right row rows select session_user set some start table then to true union unique update user using values view when where with').split(' '),
);

export function sqlName(name: string, { quote, nameCase }: Rules): string {
  // Without quotes, the database changes the letters to its own case
  const same = nameCase === 'mixed' || name === (nameCase === 'upper' ? name.toUpperCase() : name.toLowerCase());
  if (!quote || (same && /^[A-Za-z_]\w*$/.test(name) && !RESERVED.has(name.toLowerCase()))) return name;
  const end = quote === '[' ? ']' : quote;
  return quote + name.replaceAll(end, end + end) + end;
}

/** With its schema when it is not the usual one */
export const sqlTable = (table: Pick<DatabaseTable, 'schema' | 'name'>, rules: Rules) =>
  (table.schema && table.schema !== rules.defaultSchema ? `${sqlName(table.schema, rules)}.` : '') + sqlName(table.name, rules);

export const starterQuery = (table: DatabaseTable, rules: Rules) =>
  `SELECT ${table.columns?.length ? table.columns.map((c) => sqlName(c.name, rules)).join(', ') : '*'}\nFROM ${sqlTable(table, rules)}`;

/** `text` kept apart from what surrounds it: a whole query on its own lines, a name not glued to a word */
export function apart(before: string, text: string, after: string): string {
  if (text.includes('\n')) return (/[^\n]$/.test(before) ? '\n' : '') + text + (/^[^\n]/.test(after) ? '\n' : '');
  return (/[\w,)"'`\]*]$/.test(before) ? ' ' : '') + text + (/^[\w("'`[*]/.test(after) ? ' ' : '');
}

// ---- The query on screen in the Code panel ----

let open: { source: string; insert: (text: string) => void } | null = null;

/** `source`: the name of the data source the query reads. Gives what closes it. */
export function openQuery(source: string, insert: (text: string) => void): () => void {
  const mine = { source, insert };
  open = mine;
  return () => {
    if (open === mine) open = null;
  };
}

/** False when no query of this data source is open. */
export function insertInQuery(source: string, text: string): boolean {
  if (open?.source !== source) return false;
  open.insert(text);
  return true;
}

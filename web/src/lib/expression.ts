import type { ExpressionContext } from '../types';

/** Text after inserting `snippet` over the selection. The cursor goes inside the empty
 *  parentheses of a function, or after them when the selection became its argument. */
export function insertSnippet(text: string, start: number, end: number, snippet: string): { text: string; cursor: number } {
  const selected = text.slice(start, end);
  const isCall = snippet.endsWith('()');
  const inserted = isCall && selected ? `${snippet.slice(0, -1)}${selected})` : snippet;
  return {
    text: text.slice(0, start) + inserted + text.slice(end),
    cursor: start + inserted.length - (isCall && !selected ? 1 : 0),
  };
}

const QUOTED = String.raw`(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')`;
const SINGLE_REFERENCE = new RegExp(
  String.raw`^\s*(?:(?:dataSetRow|row(?:\._outer)*|data|measure|vars)\[\s*${QUOTED}\s*\]|params\[\s*${QUOTED}\s*\](?:\.value)?)\s*;?\s*$`,
);

/** True for an expression that only reads one column, parameter or variable. */
export const isSingleReference = (expression: string) => SINGLE_REFERENCE.test(expression);

/** The columns and parameters the text reads and the report does not have in this place. */
export function unknownNames(text: string, context: Pick<ExpressionContext, 'columns' | 'parameters'>): string[] {
  const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/g, (_whole, quoted) => quoted ?? ' ');
  const reference = new RegExp(String.raw`(?<![\w$.])(dataSetRow|row(?:\._outer)*|params)\[\s*(${QUOTED})\s*\]`, 'g');
  const known = new Set([
    ...context.columns.map((c) => `${c.insert.slice(0, c.insert.indexOf('['))} ${c.name}`),
    ...context.parameters.map((p) => `params ${p.name}`),
  ]);
  const out = new Set<string>();
  for (const [, scope, quoted] of code.matchAll(reference)) {
    const name = quoted.slice(1, -1).replace(/\\(.)/g, '$1');
    // The row number is there without being a column
    if (name !== '__rownum' && !known.has(`${scope} ${name}`)) out.add(name);
  }
  return [...out];
}

export interface ValueOfPart {
  expression: string;
  start: number;
  end: number;
}

/** The expressions of the `<VALUE-OF>` parts of a dynamic text, with their position. */
export function listValueOf(content: string): ValueOfPart[] {
  return [...content.matchAll(/(<VALUE-OF[^>]*>)([\s\S]*?)<\/VALUE-OF>/gi)].map((m) => {
    const start = m.index + m[1].length;
    return { expression: m[2], start, end: start + m[2].length };
  });
}

export function replaceValueOf(content: string, index: number, expression: string): string {
  const part = listValueOf(content)[index];
  return part ? content.slice(0, part.start) + expression + content.slice(part.end) : content;
}

type DeclaredContext = Pick<ExpressionContext, 'columns' | 'parameters' | 'variables' | 'functions'>;

const fields = (names: string[], type: string) => names.map((n) => `${JSON.stringify(n)}: ${type}; `).join('');

/** TypeScript declarations of what the expression can use: this is what feeds the editor's autocomplete. */
export function buildDeclarations(context: DeclaredContext): string {
  // "row._outer" => names of its columns
  const scopes = new Map<string, string[]>();
  for (const c of context.columns) {
    const scope = c.insert.slice(0, c.insert.indexOf('['));
    scopes.set(scope, [...(scopes.get(scope) || []), c.name]);
  }
  const rowType = (scope: string): string => {
    const outer = `${scope}._outer`;
    const hasOuter = [...scopes.keys()].some((s) => s.startsWith(outer));
    return `{ ${fields(scopes.get(scope) || [], 'any')}${hasOuter ? `_outer: ${rowType(outer)} ` : ''}}`;
  };
  const roots = new Set([...scopes.keys()].map((s) => s.split('.')[0]));

  const lines = [...roots].map((root) => `declare const ${root}: ${rowType(root)};`);
  lines.push(`declare const params: { ${fields(context.parameters.map((p) => p.name), '{ value: any }')}};`);
  lines.push(`declare const vars: { ${fields(context.variables.map((v) => v.name), 'any')}};`);

  const groups = new Map<string, string[]>();
  for (const f of context.functions) {
    if (f.axelorOnly) continue;
    const doc = `/** ${`${f.signature}\n${f.description}`.replaceAll('*/', '')} */`;
    groups.set(f.group, [...(groups.get(f.group) || []), `${doc}\n${f.name}(...args: any[]): any;`]);
  }
  for (const [group, methods] of groups) lines.push(`declare const ${group}: {\n${methods.join('\n')}\n};`);
  return lines.join('\n');
}

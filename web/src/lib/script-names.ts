// Finds the names that no script of a BIRT defines: most often a typing mistake.
// Adapted from BIRT Script Tools (https://github.com/PhanVinhLong/birt-vscode-extension, src/core), Copyright (c) 2026 Long Phan, MIT
// (web/src/lib/BIRT-SCRIPT-TOOLS-LICENSE.txt). Changed for BIRT Studio: what a report imports, `typeof`, libraries, and only this check.
import { parse, parseExpressionAt, type Node, type Options } from 'acorn';
import { full } from 'acorn-walk';

export interface UnknownName {
  name: string;
  start: number;
  end: number;
}

interface Script {
  code: string;
  /** From a place in `code` to its place in the XML */
  map: Int32Array;
  expression: boolean;
}

const KNOWN = `
  Array ArrayBuffer BigInt Boolean DataView Date Error EvalError Function Infinity Intl Iterator JSON Map Math NaN Number Object Promise Proxy RangeError ReferenceError
  Reflect RegExp Set String Symbol SyntaxError TypeError URIError WeakMap WeakSet WeakRef Float32Array Float64Array Int8Array Int16Array Int32Array Uint8Array
  Uint8ClampedArray Uint16Array Uint32Array decodeURI decodeURIComponent encodeURI encodeURIComponent escape eval globalThis isFinite isNaN isXMLName parseFloat
  parseInt undefined unescape uneval arguments QName Namespace XML XMLList
  reportContext params vars config design report reportElement row rows dataSetRow data dataSet dataSource self measure dimension inputParams outputParams
  extensionProperties currentPage pageNumber totalPage value chart icsc dataElement
  Total Finance DateTimeSpan BirtDateTime BirtStr BirtMath BirtComp BirtDuration Formatter JavascriptException
  Packages java javax org com edu net importPackage importClass JavaAdapter JavaImporter getClass
`.trim().split(/\s+/);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** BIRT writes `&&` as `&amp;&amp;`, also inside CDATA */
function decode(raw: string, base: number): Pick<Script, 'code' | 'map'> {
  let code = '';
  const places: number[] = [];
  const add = (text: string, at: number, step: number) => {
    for (let i = 0; i < text.length; i++) places.push(at + i * step);
    code += text;
  };
  let last = 0;
  for (const m of raw.matchAll(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi)) {
    const point = m[1] ? parseInt(m[1], 16) : Number(m[2]);
    const text = m[3] ? ENTITIES[m[3].toLowerCase()] : point <= 0x10ffff ? String.fromCodePoint(point) : m[0];
    add(raw.slice(last, m.index), base + last, 1);
    add(text, base + m.index, 0);
    last = m.index + m[0].length;
  }
  add(raw.slice(last), base + last, 1);
  places.push(base + raw.length);
  return { code, map: Int32Array.from(places) };
}

function scriptsIn(xml: string): Script[] {
  const scripts: Script[] = [];
  const add = (raw: string, start: number, expression: boolean) => {
    const wrap = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(raw);
    const inner = wrap ? wrap[1] : raw;
    if (inner.trim()) scripts.push({ ...decode(inner, start + (wrap ? raw.indexOf('<![CDATA[') + 9 : 0)), expression });
  };
  for (const m of xml.matchAll(/<!--[\s\S]*?-->|<(method|expression|value-of)\b([^>]*?)(?<!\/)>([\s\S]*?)<\/\1\s*>/gi)) {
    // A constant is a text, not a script
    if (!m[1] || /\stype\s*=\s*["']constant["']/.test(m[2])) continue;
    const kind = m[1].toLowerCase();
    // In a method, "<" + "/method>" can only close it. A value-of of a text may be HTML itself.
    add(m[3], m.index + m[0].lastIndexOf(m[3] + '</'), kind !== 'method');
  }
  return scripts;
}

const OPTIONS: Options = { ecmaVersion: 2022, sourceType: 'script', allowReturnOutsideFunction: true };

/** null: a syntax mistake, which has its own note */
function read({ code, expression }: Pick<Script, 'code' | 'expression'>): Node | null {
  try {
    if (expression) {
      try {
        const node = parseExpressionAt(code, 0, OPTIONS);
        if (!code.slice(node.end).replace(/;\s*$/, '').trim()) return node;
      } catch {
        // Several statements, whose last one gives the value
      }
    }
    return parse(code, OPTIONS);
  } catch {
    return null;
  }
}

function patternNames(node: any, out: Set<string>) {
  if (!node) return;
  if (node.type === 'Identifier') out.add(node.name);
  else if (node.type === 'ObjectPattern') node.properties.forEach((p: any) => patternNames(p.value ?? p.argument, out));
  else if (node.type === 'ArrayPattern') node.elements.forEach((e: any) => patternNames(e, out));
  else if (node.type === 'AssignmentPattern') patternNames(node.left, out);
  else if (node.type === 'RestElement') patternNames(node.argument, out);
}

interface Defined {
  names: Set<string>;
  /** `importPackage` brings classes that only Java knows: a name with a capital may be one */
  anyClass: boolean;
}

/** A script often sets a name that another one reads: what one defines counts for all */
function define(tree: Node, into: Defined) {
  full(tree, (node: any) => {
    switch (node.type) {
      case 'VariableDeclarator': patternNames(node.id, into.names); break;
      case 'ClassDeclaration': case 'ClassExpression': patternNames(node.id, into.names); break;
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression':
        patternNames(node.id, into.names);
        node.params.forEach((p: any) => patternNames(p, into.names));
        break;
      case 'CatchClause': patternNames(node.param, into.names); break;
      case 'AssignmentExpression': patternNames(node.left, into.names); break;
      case 'ForInStatement': case 'ForOfStatement': patternNames(node.left, into.names); break;
      case 'CallExpression':
        if (node.callee.name === 'importPackage' || node.callee.name === 'JavaImporter') into.anyClass = true;
        if (node.callee.name === 'importClass') for (const a of node.arguments) if (a.property?.name) into.names.add(a.property.name);
        break;
      case 'WithStatement': into.anyClass = true; break;
    }
  });
}

function unknownIn(tree: Node, defined: Defined): UnknownName[] {
  const reads: UnknownName[] = [];
  const skip = new Set<number>();
  full(tree, (node: any) => {
    switch (node.type) {
      case 'Identifier': reads.push({ name: node.name, start: node.start, end: node.end }); break;
      case 'MemberExpression': if (!node.computed) skip.add(node.property.start); break;
      case 'Property': case 'MethodDefinition': case 'PropertyDefinition': if (!node.computed && !node.shorthand) skip.add(node.key.start); break;
      case 'LabeledStatement': case 'BreakStatement': case 'ContinueStatement': if (node.label) skip.add(node.label.start); break;
      // Asks whether the name exists
      case 'UnaryExpression': if (node.operator === 'typeof' && node.argument.type === 'Identifier') skip.add(node.argument.start); break;
    }
  });
  const seen = new Set<string>();
  return reads
    .sort((a, b) => a.start - b.start)
    .filter(({ name, start }) => {
      if (skip.has(start) || seen.has(name) || defined.names.has(name) || (defined.anyClass && /^\p{Lu}/u.test(name))) return false;
      seen.add(name);
      return true;
    });
}

/** Names may come from a file that is not on screen: nothing can be said then */
const usesOtherFiles = (xml: string) => /<list-property name="(?:libraries|includeScripts)">\s*<(?:structure|property|value)\b/.test(xml) || /<(?:simple-)?property-list name="includeScripts">/.test(xml);

function definedIn(trees: (Node | null)[]): Defined {
  const defined: Defined = { names: new Set(KNOWN), anyClass: false };
  for (const tree of trees) if (tree) define(tree, defined);
  return defined;
}

/** In the whole XML, in its order */
export function unknownNamesInXml(xml: string): UnknownName[] {
  if (usesOtherFiles(xml)) return [];
  const scripts = scriptsIn(xml);
  const trees = scripts.map(read);
  // The script that cannot be read may define the name
  if (trees.includes(null)) return [];
  const defined = definedIn(trees);
  return trees.flatMap((tree, i) => unknownIn(tree!, defined).map(({ name, start, end }) => ({ name, start: scripts[i].map[start], end: scripts[i].map[end - 1] + 1 })));
}

/** In one script on screen, with what the others of the BIRT define */
export function unknownNamesInScript(code: string, xml: string): UnknownName[] {
  if (usesOtherFiles(xml)) return [];
  const tree = read({ code, expression: false });
  const trees = scriptsIn(xml).map(read);
  return tree && !trees.includes(null) ? unknownIn(tree, definedIn([...trees, tree])) : [];
}

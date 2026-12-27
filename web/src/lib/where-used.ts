// Where the report uses a data set, a column, a parameter, a variable or a style. Read from its XML: the tree of the
// report leaves out most expressions and scripts.
import type { ElementNode, ReportSnapshot } from '../types';

export type UsageKind = 'style' | 'dataSet' | 'column' | 'parameter' | 'variable';
export interface UsageTarget {
  kind: UsageKind;
  name: string;
  /** For a column: two data sets often have columns of the same name */
  dataSet?: string;
}
/** How the element uses it: its style, its data, a formula or a script */
export type UsageReason = 'style' | 'highlight' | 'data' | 'formula' | 'script' | 'queryValue' | 'text';
export interface Usage {
  elementId: number;
  elementName: string;
  reason: UsageReason;
}

interface XmlNode {
  tag: string;
  /** The `name` attribute: that of a property, or of an element */
  name: string;
  id?: number;
  text: string;
  children: XmlNode[];
}

// Comments and CDATA first: tags inside them are text. A ">" may sit inside quotes.
const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<(\/?)([\w:-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|[^<]+/g;
const ENTITIES: Record<string, string> = { quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' };
const decode = (text: string) =>
  text.includes('&')
    ? text.replace(/&(?:#x([\da-f]+)|#(\d+)|(quot|apos|lt|gt|amp));/gi, (whole, hex, dec, name) => {
        const code = hex ? parseInt(hex, 16) : Number(dec);
        return name ? ENTITIES[name.toLowerCase()] : code <= 0x10ffff ? String.fromCodePoint(code) : whole;
      })
    : text;
const attribute = (attributes: string, name: string) => {
  const found = new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`).exec(attributes);
  return found ? decode(found[1] ?? found[2]) : '';
};

function parse(xml: string): XmlNode {
  const root: XmlNode = { tag: '', name: '', text: '', children: [] };
  const open = [root];
  for (const [whole, cdata, end, tag, attributes, empty] of xml.matchAll(TOKEN)) {
    const parent = open[open.length - 1];
    if (!tag) {
      // Charts keep an XML of their own in there, with its own entities
      if (cdata !== undefined) parent.text += /^\s*</.test(cdata) ? decode(cdata) : cdata;
      else if (whole[0] !== '<') parent.text += decode(whole);
      continue;
    }
    if (end) {
      if (open.length > 1) open.pop();
      continue;
    }
    const id = attribute(attributes, 'id');
    const node: XmlNode = { tag, name: attribute(attributes, 'name'), ...(/^\d+$/.test(id) && { id: Number(id) }), text: '', children: [] };
    parent.children.push(node);
    if (!empty) open.push(node);
  }
  return root;
}

const quote = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** object["name"], and object.name when the name can be written so */
const member = (object: string, name: string) =>
  `\\b${object}\\s*(?:\\[\\s*(["'])${quote(name)}\\1\\s*\\]${/^[\w$]+$/.test(name) ? `|\\.\\s*${quote(name)}(?![\\w$])` : ''})`;

/** The reads of a column in a formula: those of the query, and those of a binding, by name */
const ROW_READ = /\b(dataSetRow|row)((?:\s*\.\s*_outer)*)\s*(?:\[\s*(?:"([^"]*)"|'([^']*)')\s*\]|\.\s*(?!_outer\b)([\w$]+))/g;

const readsOf: Partial<Record<UsageKind, (name: string) => RegExp>> = {
  parameter: (name) => new RegExp(`${member('params', name)}|\\b(?:[gs]etParameter(?:Value|DisplayText)|findParameter)\\s*\\(\\s*(["'])${quote(name)}\\2`),
  variable: (name) => new RegExp(`${member('vars', name)}|\\b[gs]etPageVariable\\s*\\(\\s*(["'])${quote(name)}\\2`),
};

const isElement = (node: XmlNode) => node.id !== undefined;
const isDataSet = (node: XmlNode) => /(^|-)data-set$/.test(node.tag);
const valueOf = (node: XmlNode, ...names: string[]) => node.children.find((child) => names.includes(child.name) && !child.children.length)?.text.trim();

interface Scope {
  /** The data set the rows come from */
  dataSet?: string;
  /** The names given to columns here, and whether each one reads the column looked for */
  bindings: Map<string, boolean>;
  up: Scope | null;
}

function columnUses(root: XmlNode, target: UsageTarget, report: (node: XmlNode, reason: UsageReason) => void) {
  const fits = (scope: Scope | null) => !target.dataSet || !scope?.dataSet || scope.dataSet === target.dataSet;
  /** `row["X"]` is the binding X of the element or of one around it. Without any, the column itself. */
  const bound = (name: string, scope: Scope | null): boolean => {
    for (let at = scope; at; at = at.up) {
      const reads = at.bindings.get(name);
      if (reads !== undefined) return reads;
    }
    return name === target.name && fits(scope);
  };
  const reads = (code: string, scope: Scope | null) =>
    [...code.matchAll(ROW_READ)].some(([, object, outer, a, b, c]) => {
      const name = a ?? b ?? c;
      let from = scope;
      for (let n = outer.split('_outer').length - 1; n > 0 && from; n--) from = from.up;
      return object === 'dataSetRow' ? name === target.name && fits(from) : bound(name, from);
    });

  const visit = (node: XmlNode, scope: Scope | null) => {
    let own = scope;
    if (isElement(node)) {
      const dataSet = isDataSet(node) ? node.name : valueOf(node, 'dataSet', 'dataSetName');
      const list = node.children.find((child) => child.name === 'boundDataColumns');
      if (dataSet || list) {
        own = { dataSet: dataSet ?? scope?.dataSet, bindings: new Map(), up: scope };
        for (const binding of list?.children ?? []) {
          const name = valueOf(binding, 'name');
          // A binding may read one written above it
          if (name) own.bindings.set(name, reads(allText(binding), own));
        }
      }
    }
    const look = (part: XmlNode) => {
      if (isElement(part)) return visit(part, own);
      // A binding alone shows nothing: what reads it does. A query lists its own columns.
      if (part.name === 'boundDataColumns' || (isDataSet(node) && ['resultSet', 'resultSetHints', 'columnHints'].includes(part.name))) return;
      if (part.name === 'resultSetColumn' && bound(part.text.trim(), own)) report(node, 'data');
      else if (reads(part.text, own)) report(node, part.tag === 'method' ? 'script' : 'formula');
      part.children.forEach(look);
    };
    node.children.forEach(look);
  };
  root.children.forEach((child) => visit(child, null));
}

const allText = (node: XmlNode): string => node.text + node.children.map(allText).join('\n');

function reasonOf(target: UsageTarget, part: XmlNode, parents: XmlNode[], pattern: RegExp | undefined): UsageReason | null {
  const value = part.text.trim();
  if (!value) return null;
  if (target.kind === 'style') {
    if (part.name !== 'style' || value !== target.name) return null;
    return parents.some((parent) => parent.name === 'highlightRules') ? 'highlight' : 'style';
  }
  if (target.kind === 'dataSet') {
    // Joined data sets are named one by one in a list
    const named = part.name === 'dataSet' || part.name === 'dataSetName' || (part.tag === 'value' && parents.at(-1)?.name === 'dataSets');
    return named && value === target.name ? 'data' : null;
  }
  if (target.kind === 'parameter' && (part.name === 'paramName' || part.name === 'dynamicFilterParameter') && value === target.name) return 'queryValue';
  if (!pattern?.test(value)) return null;
  return part.tag === 'method' ? 'script' : part.name === 'content' ? 'text' : 'formula';
}

function nameOf(report: Pick<ReportSnapshot, 'body'> & Partial<ReportSnapshot>): Map<number, string> {
  const names = new Map<number, string>();
  const add = (node: ElementNode) => {
    const label = node.displayLabel || node.name || node.resultSetColumn || (node.text ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
    names.set(node.id, label || `${node.type} #${node.id}`);
    for (const slot of node.slots ?? []) slot.children.forEach(add);
  };
  for (const list of [report.body, report.masterPages, report.dataSources, report.dataSets, report.cubes, report.parameters, report.styles]) list?.forEach(add);
  return names;
}

/** The elements that use the target, each once, in the order of the report */
export function findUsages(report: Pick<ReportSnapshot, 'body'> & Partial<ReportSnapshot>, xml: string, target: UsageTarget): Usage[] {
  if (!target.name) return [];
  const root = parse(xml);
  const names = nameOf(report);
  const found = new Map<number, Usage>();
  const add = (node: XmlNode, reason: UsageReason) => {
    if (node.id === undefined || found.has(node.id)) return;
    found.set(node.id, { elementId: node.id, elementName: names.get(node.id) ?? (node.name || `${node.tag} #${node.id}`), reason });
  };
  if (target.kind === 'column') {
    columnUses(root, target, add);
  } else {
    const pattern = readsOf[target.kind]?.(target.name);
    const visit = (node: XmlNode, owner: XmlNode | null, parents: XmlNode[]) => {
      const own = isElement(node) ? node : owner;
      if (own && own !== node) {
        const reason = reasonOf(target, node, parents, pattern);
        if (reason) add(own, reason);
      }
      for (const child of node.children) visit(child, own, isElement(node) ? [] : [...parents, node]);
    };
    visit(root, null, []);
  }
  return [...found.values()];
}

/** The variables of the report: its tree does not list them */
export function reportVariables(xml: string): string[] {
  return [...xml.matchAll(/<variable-element\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)].map(([, attributes]) => attribute(attributes, 'name')).filter(Boolean);
}

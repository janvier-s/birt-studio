export interface CodePlace {
  /** Path of the report */
  report: string;
  id: number;
  /** Type of the element, such as Label */
  type: string;
  /** Script or property, such as onCreate or queryText */
  name: string;
}

/** Script or SQL text typed but not applied yet. */
export interface CodeDraft extends CodePlace {
  text: string;
  /** What the report had when the typing began */
  base: string;
  /** The element was deleted or replaced: its ID may belong to another one now */
  replaced?: boolean;
}

export type CodeDrafts = CodeDraft[];

type Key = Pick<CodePlace, 'report' | 'id' | 'name'>;

const isAt = (key: Key) => (d: CodeDraft) => d.report === key.report && d.id === key.id && d.name === key.name;

export const findDraft = (drafts: CodeDrafts, key: Key) => drafts.find(isAt(key));

export const discardDraft = (drafts: CodeDrafts, key: Key) => drafts.filter((d) => !isAt(key)(d));

export function keepDraft(drafts: CodeDrafts, place: CodePlace, text: string, saved: string): CodeDrafts {
  if (text === saved) return discardDraft(drafts, place);
  const known = findDraft(drafts, place);
  return [...discardDraft(drafts, place), known ? { ...known, text } : { ...place, text, base: saved }];
}

/** True when applying the draft would overwrite something its author has not seen. */
export const isOutdated = (draft: CodeDraft, type: string, saved: string) =>
  draft.replaced === true || draft.type !== type || (draft.base !== saved && draft.text !== saved);

/** The user saw what the report has now, and keeps the draft. */
export const rebaseDraft = (drafts: CodeDrafts, { report, id, name, type }: CodePlace, saved: string): CodeDrafts =>
  drafts.map((d) => (isAt({ report, id, name })(d) ? { report, id, name, type, text: d.text, base: saved } : d));

/** After applying a draft: what was typed meanwhile stays. */
export const settleDraft = (drafts: CodeDrafts, applied: CodeDraft): CodeDrafts =>
  drafts.flatMap((d) => (!isAt(applied)(d) ? [d] : d.text === applied.text ? [] : [{ ...d, base: applied.text }]));

/** After "Save as" */
export const moveDrafts = (drafts: CodeDrafts, from: string, to: string): CodeDrafts =>
  from === to ? drafts : drafts.map((d) => (d.report === from ? { ...d, report: to } : d));

// Comments and CDATA are matched first so that tags inside them are skipped; a ">" may sit inside quotes
const TAG = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([\w:-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
const ownId = (attributes: string) => /\sid="(\d+)"/.exec(attributes)?.[1];

/** Where an element is: its tag, its parent and its rank. Typed XML can give an ID to another element. */
export function elementSpot(xml: string, id: number): string | null {
  const parents = [{ id: '', children: 0 }];
  for (const [, end, tag, attributes, empty] of xml.matchAll(TAG)) {
    if (!tag) continue;
    if (end) {
      parents.pop();
      continue;
    }
    const parent = parents[parents.length - 1];
    const own = ownId(attributes);
    if (own) parent.children++;
    if (own === String(id)) return `${tag} ${parent.children} of ${parent.id}`;
    if (!empty) parents.push({ id: own ?? parent.id, children: 0 });
  }
  return null;
}

/** Offsets of every element that has an id, from "<" of its opening tag to ">" of its closing one. */
function* blocks(xml: string): Generator<{ id: number; start: number; end: number }> {
  const open: { id?: string; start: number }[] = [];
  for (const match of xml.matchAll(TAG)) {
    const [whole, end, tag, attributes, empty] = match;
    if (!tag) continue;
    const stop = match.index + whole.length;
    if (end) {
      const from = open.pop();
      if (from?.id) yield { id: Number(from.id), start: from.start, end: stop };
      continue;
    }
    const id = ownId(attributes);
    if (!empty) open.push({ id, start: match.index });
    else if (id) yield { id: Number(id), start: match.index, end: stop };
  }
}

export function elementRange(xml: string, id: number): { start: number; end: number } | null {
  for (const block of blocks(xml)) if (block.id === id) return { start: block.start, end: block.end };
  return null;
}

/** Entities as text. CDATA is kept as it is */
const plainText = (inner: string) =>
  inner.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(?:#(\d+)|#x([\da-f]+)|(lt|gt|amp|quot|apos));/gi, (_, cdata, decimal, hex, name) =>
    cdata ?? (name ? { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[name.toLowerCase() as string]! : String.fromCodePoint(decimal ? Number(decimal) : parseInt(hex, 16))));

/** The text of a script or of the query of an element, never that of an element inside it. '' when it has none, and
 * undefined when the XML cannot tell: the element is not there, or it takes its code from a library. */
export function elementCode(xml: string, id: number, name: string): string | undefined {
  const block = elementRange(xml, id);
  if (!block) return undefined;
  const own = xml.slice(block.start, block.end);
  let depth = 0;
  let inherits = false;
  let from = -1;
  for (const match of own.matchAll(TAG)) {
    const [whole, end, tag, attributes, empty] = match;
    if (!tag) continue;
    if (end) {
      depth--;
      if (depth === 1 && from >= 0) return plainText(own.slice(from, match.index));
      continue;
    }
    if (depth === 0) inherits = /\sextends="/.test(attributes);
    if (empty) continue;
    if (depth === 1 && /^(method|xml-property)$/.test(tag) && /\sname="([^"]*)"/.exec(attributes)?.[1] === name) from = match.index + whole.length;
    depth++;
  }
  return inherits ? undefined : '';
}

/** The line to bring back when the editor changes its width: the first one of the selected element on screen, or null */
export function lineInView(block: { startLineNumber: number; endLineNumber: number }, views: { startLineNumber: number; endLineNumber: number }[]): number | null {
  for (const view of views) {
    const line = Math.max(block.startLineNumber, view.startLineNumber);
    if (line <= Math.min(block.endLineNumber, view.endLineNumber)) return line;
  }
  return null;
}

type Span = { start: number; end: number };

/** By element type, the names of the properties that hold what the element shows or reads */
const DATA_PROPERTIES: Record<string, string[]> = {
  label: ['text', 'textID'],
  text: ['content', 'contentID', 'dataSet'],
  'text-data': ['valueExpr', 'dataSet'],
  data: ['resultSetColumn', 'dataSet'],
  image: ['uri', 'imageName', 'typeExpr', 'valueExpr', 'dataSet'],
  'auto-text': ['type'],
  table: ['dataSet', 'cube', 'dataBindingRef'],
  list: ['dataSet', 'cube', 'dataBindingRef'],
  grid: ['dataSet', 'cube', 'dataBindingRef'],
  'extended-item': ['dataSet', 'cube'],
  group: ['groupName', 'keyExpr'],
  'oda-data-source': ['odaDriverClass', 'odaURL', 'odaUser', 'FILELIST'],
  'oda-data-set': ['dataSource', 'queryText'],
  'script-data-set': ['dataSource', 'open', 'fetch', 'close'],
  'scalar-parameter': ['promptText', 'defaultValue', 'dataSetName', 'valueExpr', 'labelExpr', 'selectionList'],
  'tabular-level': ['columnName'],
  'tabular-measure': ['measureExpression'],
};

/** The `id="N"` of an element and the parts that hold its own data, never those of the elements inside it */
export function elementData(xml: string, id: number): { id: Span | null; data: Span[] } {
  const found: { id: Span | null; data: Span[] } = { id: null, data: [] };
  const block = elementRange(xml, id);
  if (!block) return found;
  const open: { tag: string; name: string; start: number }[] = [];
  let binding = '';
  const columns: (Span & { name: string })[] = [];
  for (const match of xml.slice(block.start, block.end).matchAll(TAG)) {
    const [whole, end, tag, attributes, empty] = match;
    if (!tag) continue;
    const at = block.start + match.index;
    const stop = at + whole.length;
    const name = /\sname="([^"]*)"/.exec(attributes)?.[1] ?? '';
    if (!end && open.length === 0) {
      const own = /\sid="\d+"/.exec(whole);
      if (own) found.id = { start: at + own.index + 1, end: at + own.index + own[0].length };
    }
    if (!end && !empty) {
      open.push({ tag, name, start: at });
      continue;
    }
    const part = end ? open.pop() : { tag, name, start: at };
    if (!part || open.length === 0) continue;
    const root = open[0].tag;
    // A direct child: a property of the element itself
    if (open.length === 1 && DATA_PROPERTIES[root]?.includes(part.name)) {
      found.data.push({ start: part.start, end: stop });
      if (part.name === 'resultSetColumn') binding = xml.slice(part.start, stop).replace(/<[^>]*>/g, '').trim();
    }
    // A column binding kept on the element
    if (open.length === 2 && part.tag === 'structure' && open[1].name === 'boundDataColumns') {
      const column = /<property name="name">([^<]*)</.exec(xml.slice(part.start, stop))?.[1] ?? '';
      columns.push({ name: column, start: part.start, end: stop });
    }
  }
  // Only the binding that a data item shows: containers have too many to point at anything
  for (const { name, start, end } of columns) if (binding && name === binding) found.data.push({ start, end });
  return found;
}

/** The innermost element with an id around the offset */
export function elementAt(xml: string, offset: number): number | null {
  // Inner blocks are closed, so yielded, before the ones around them
  for (const block of blocks(xml)) if (offset >= block.start && offset < block.end) return block.id;
  return null;
}

/** Marks the drafts whose element is gone. After typed XML, `before` also tells the elements that were replaced. */
export function trackElements(drafts: CodeDrafts, report: string, xml: string, before?: string): CodeDrafts {
  const lost = drafts.filter((d) => {
    if (d.report !== report || d.replaced) return false;
    const spot = elementSpot(xml, d.id);
    return spot === null || (before !== undefined && spot !== elementSpot(before, d.id));
  });
  return lost.length === 0 ? drafts : drafts.map((d) => (lost.includes(d) ? { ...d, replaced: true } : d));
}

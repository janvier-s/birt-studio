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

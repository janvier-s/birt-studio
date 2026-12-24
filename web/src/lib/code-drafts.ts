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

/** Where an element is: its tag, its parent and its rank. Typed XML can give an ID to another element. */
export function elementSpot(xml: string, id: number): string | null {
  const parents = [{ id: '', children: 0 }];
  for (const [, end, tag, attributes, empty] of xml.matchAll(
    /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([\w:-]+)([^>]*?)(\/?)>/g,
  )) {
    if (!tag) continue;
    if (end) {
      parents.pop();
      continue;
    }
    const parent = parents[parents.length - 1];
    const own = /\sid="(\d+)"/.exec(attributes)?.[1];
    if (own) parent.children++;
    if (own === String(id)) return `${tag} ${parent.children} of ${parent.id}`;
    if (!empty) parents.push({ id: own ?? parent.id, children: 0 });
  }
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

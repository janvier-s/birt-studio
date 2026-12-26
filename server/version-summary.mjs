// What changed between two versions of a BIRT, element by element. Names and kinds only: a value may be a password.

/** Above this the text is not read element by element: only its size is compared */
const MAX_TEXT = 3_000_000;
const SHOWN = 4;

export const TAG = /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:-]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const SLOT = /^(header|detail|footer)$/;
const attribute = (attributes, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes)?.[1];
const plain = (text) => text
  .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
/** "oda-data-set" is "OdaDataSet" in the rest of the app */
const typeOf = (tag) => (tag === 'report' ? 'ReportDesign' : tag.replace(/(?:^|-)(\w)/g, (_, c) => c.toUpperCase()));

// What tells an element without a name apart, by kind. Never a query, a script or an address.
const LABELS = { label: 'text', text: 'content', data: 'resultSetColumn', image: 'imageName' };

/** Map of id -> { type, name, extension, parent, order, slot, own }: `own` is its text without the elements inside it. */
export function elementsOf(xml) {
  const found = new Map();
  const open = []; // { tag, element } of each open tag
  let owner = null;
  let last = 0;
  let property = null; // The label of `owner` being read
  const add = (text) => {
    if (!owner) return;
    const part = text.trim();
    if (!part) return;
    owner.own += `${part}\n`;
    if (property !== null) owner.label ||= plain(part).slice(0, 60);
  };
  for (const match of xml.matchAll(TAG)) {
    add(xml.slice(last, match.index));
    last = match.index + match[0].length;
    const [text, closing, tag, attributes = ''] = match;
    if (!tag) {
      if (text.startsWith('<![CDATA[')) add(text);
      continue;
    }
    if (closing) {
      const closed = open.pop();
      property = null;
      if (closed?.element) owner = open.findLast((o) => o.element)?.element ?? null;
      else add(text);
      continue;
    }
    const alone = attributes.endsWith('/');
    const id = attribute(attributes, 'id');
    if (id && !found.has(id)) {
      // The part of a table it is in, for a row
      const slot = SLOT.exec(open.at(-1)?.element ? '' : open.at(-1)?.tag ?? '')?.[1];
      const element = {
        type: typeOf(tag), tag, name: plain(attribute(attributes, 'name') ?? '').slice(0, 60), extension: attribute(attributes, 'extensionName'),
        parent: owner?.id ?? null, order: found.size, id, slot, own: `${attributes.replace(/\/$/, '').trim()}\n`, label: '',
      };
      found.set(id, element);
      if (!alone) {
        open.push({ tag, element });
        owner = element;
      }
      continue;
    }
    add(text);
    if (!alone) {
      open.push({ tag });
      if (owner && LABELS[owner.tag] && LABELS[owner.tag] === attribute(attributes, 'name')) property = tag;
    }
  }
  return found;
}

/** The elements that left their place among those that stayed: all but the longest run still in order. */
function movedAmong(orders) {
  const best = orders.map(() => 1);
  const from = orders.map(() => -1);
  let end = 0;
  for (let i = 0; i < orders.length; i++) {
    for (let j = 0; j < i; j++) if (orders[j] < orders[i] && best[j] + 1 > best[i]) [best[i], from[i]] = [best[j] + 1, j];
    if (best[i] > best[end]) end = i;
  }
  const kept = new Set();
  for (let i = orders.length ? end : -1; i >= 0; i = from[i]) kept.add(i);
  return orders.map((_, i) => i).filter((i) => !kept.has(i));
}

const nameOf = (e) => e.name || e.label;
/** `old`: the elements as they were, for those whose name or text is not the same any more */
const shown = (elements, old) => ({
  count: elements.length,
  items: elements.slice(0, SHOWN).map((e) => {
    const was = old && nameOf(old.get(e.id));
    return { type: e.type, ...(e.extension && { extension: e.extension }), name: nameOf(e), ...(was && was !== nameOf(e) && { was }) };
  }),
});

/** From `before` to `after`: { added, removed, changed, moved }, each { count, items }, or the two sizes for a very large BIRT. */
export function summarize(before, after) {
  const found = compareElements(before, after);
  if (found.sizes) return found;
  const { old, added, removed, changed, moved } = found;
  return { added: shown(added), removed: shown(removed), changed: shown(changed, old), moved: shown(moved) };
}

/** The elements themselves: { old, now } as `elementsOf` gives them, and the lists of those added, removed, changed and moved. */
export function compareElements(before, after) {
  if (before.length > MAX_TEXT || after.length > MAX_TEXT) return { sizes: [before.length, after.length] };
  const [old, now] = [elementsOf(before), elementsOf(after)];
  // A table that comes or goes counts once, not once for each of its cells
  const alone = (mine, other) => [...mine.values()].filter((e) => !other.has(e.id) && (e.parent === null || other.has(e.parent)));
  const common = [...now.values()].filter((e) => old.has(e.id));
  const moved = common.filter((e) => old.get(e.id).parent !== e.parent);
  const siblings = Map.groupBy(common.filter((e) => old.get(e.id).parent === e.parent), (e) => e.parent);
  for (const group of siblings.values()) {
    if (group.length > 1 && group.length < 2000) moved.push(...movedAmong(group.map((e) => old.get(e.id).order)).map((i) => group[i]));
  }
  return { old, now, added: alone(now, old), removed: alone(old, now), changed: common.filter((e) => old.get(e.id).own !== e.own), moved };
}

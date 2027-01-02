// What changed between two versions of a BIRT, element by element. Values are only shown for safe presentation settings: a value may be a password or a query.

/** Above this the text is not read element by element: only its size is compared */
const MAX_TEXT = 3_000_000;
const SHOWN = 4;
/** Longer than this, or on several lines: only said to have changed. The comparison shows the text */
export const MAX_VALUE = 80;
/** Settings whose value is never shown, also in the changes of an answer */
export const SECRET = /password|passwd|secret|token|odaurl|privatedriverproperties/i;

export const TAG = /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:-]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const SLOT = /^(header|detail|footer)$/;
const attribute = (attributes, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes)?.[1];
const plain = (text) => text
  .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&')
  .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
/** The same for a value: its lines and spaces are kept, for a script too */
const plainValue = (text) => text
  .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');

/** The settings written in the text of one element (`own` of `elementsOf`): path -> value. */
function settingsOf(element) {
  const values = new Map();
  const secret = new Set();
  const scripts = new Set();
  const end = element.own.indexOf('\n');
  // Attributes, on the first line
  for (const [, name, value] of element.own.slice(0, end).matchAll(/([\w:-]+)="([^"]*)"/g)) if (name !== 'id') values.set(name, plainValue(value));
  const open = []; // { key, seen, text, leaf }
  let last = 0;
  const body = element.own.slice(end + 1);
  const root = { key: '', seen: new Map(), text: '', leaf: false };
  const top = () => open.at(-1) ?? root;
  const text = (part) => { if (part.trim()) top().text += part.startsWith('<![CDATA[') ? plainValue(part) : plainValue(part.trim()); };
  for (const match of body.matchAll(TAG)) {
    text(body.slice(last, match.index));
    last = match.index + match[0].length;
    const [whole, closing, tag, attributes = ''] = match;
    if (!tag) {
      if (whole.startsWith('<![CDATA[')) text(whole);
      continue;
    }
    if (closing) {
      const closed = open.pop();
      if (closed?.leaf && closed.text) values.set(closed.key, closed.text);
      continue;
    }
    const parent = top();
    parent.leaf = false;
    const name = /(?:^|\s)name="([^"]*)"/.exec(attributes)?.[1] ?? tag;
    const n = parent.seen.get(name) ?? 0;
    parent.seen.set(name, n + 1);
    const key = `${parent.key ? `${parent.key}/` : ''}${name}${n ? `#${n}` : ''}`;
    if (tag === 'encrypted-property') secret.add(key);
    if (tag === 'method') scripts.add(key);
    // The key of a translated text, the kind of an expression
    for (const [, attribute, value] of attributes.matchAll(/([\w:-]+)="([^"]*)"/g)) if (attribute !== 'name') values.set(`${key}/@${attribute}`, plainValue(value));
    if (!attributes.endsWith('/')) open.push({ key, seen: new Map(), text: '', leaf: true });
  }
  return { values, secret, scripts };
}

export const shortValue = (value) => value === undefined || (value.length <= MAX_VALUE && !value.includes('\n'));

/** [{ name, part?, script?, from?, to?, hidden?, long? }]: `part` is the detail inside a list or a structure. No `from`: it was not set. */
export function propertiesChanged(old, now) {
  const [a, b] = [settingsOf(old), settingsOf(now)];
  const groups = new Map(); // Property -> its paths that differ
  for (const key of new Set([...a.values.keys(), ...b.values.keys()])) {
    if (a.values.get(key) === b.values.get(key)) continue;
    const name = key.split('/')[0].replace(/#\d+$/, '');
    groups.set(name, [...(groups.get(name) ?? []), key]);
  }
  return [...groups].map(([name, keys]) => {
    if (keys.some((key) => SECRET.test(key) || a.secret.has(key) || b.secret.has(key))) return { name, hidden: true };
    const only = keys.filter((key) => !key.includes('/@'));
    // Several details at once: the comparison says them better
    if (only.length !== 1) return { name, long: true };
    const [key] = only;
    const part = key.includes('/') ? key.split('/').at(-1).replace(/#\d+$/, '') : undefined;
    const [from, to] = [a.values.get(key), b.values.get(key)];
    return { name, ...(part && { part }), ...((a.scripts.has(key) || b.scripts.has(key)) && { script: true }), ...(shortValue(from) && shortValue(to) ? { from, to } : { long: true }) };
  });
}

// Presentation settings whose value is safe to read in a list or a commit message. Never a query, a script or an address.
const SAFE_VALUE = new Set([
  'color', 'backgroundColor', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant',
  'textAlign', 'verticalAlign', 'textUnderline', 'textOverline', 'textLineThrough', 'textDecoration',
  'textTransform', 'textIndent', 'letterSpacing', 'wordSpacing', 'lineHeight', 'whiteSpace',
  'borderTopStyle', 'borderTopWidth', 'borderTopColor', 'borderBottomStyle', 'borderBottomWidth', 'borderBottomColor',
  'borderLeftStyle', 'borderLeftWidth', 'borderLeftColor', 'borderRightStyle', 'borderRightWidth', 'borderRightColor',
  'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'topMargin', 'bottomMargin', 'leftMargin', 'rightMargin',
  'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight',
  'width', 'height', 'x', 'y', 'zIndex', 'orientation', 'size', 'scale', 'fitToContainer', 'proportionalScale',
  'visibility', 'display', 'isVisible', 'showIfBlank', 'canShrink', 'overflow',
  'pageBreakBefore', 'pageBreakAfter', 'pageBreakInside', 'repeatHeader', 'text', 'content',
]);

/** The changed settings that may appear in a version list: no secrets, and values only for safe presentation settings. */
function propertyDetails(old, now, hiddenName) {
  return propertiesChanged(old, now).flatMap((p) => {
    if (p.hidden) return [];
    // The name of the element already says this change: "label A -> B"
    if (hiddenName && p.name === hiddenName && !p.part) return [];
    const kept = { name: p.name, ...(p.part && { part: p.part }) };
    if (!p.long && !p.script && SAFE_VALUE.has(p.name) && !p.part) {
      if (p.from !== undefined) kept.from = p.from;
      if (p.to !== undefined) kept.to = p.to;
    }
    return [kept];
  });
}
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
    const prev = old?.get(e.id);
    const was = prev && nameOf(prev);
    const renamed = Boolean(was && was !== nameOf(e));
    const properties = prev ? propertyDetails(prev, e, renamed ? LABELS[e.tag] : undefined) : [];
    return {
      type: e.type, ...(e.extension && { extension: e.extension }), name: nameOf(e),
      ...(renamed && { was }), ...(properties.length > 0 && { properties }),
    };
  }),
});

/** From `before` to `after`: { added, removed, changed, moved }, each { count, items }, or the two sizes for a very large BIRT. */
export function summarize(before, after) {
  const found = compareElements(before, after);
  if (found.sizes) return found;
  const { old, added, removed, changed, moved } = found;
  return { v: 2, added: shown(added), removed: shown(removed), changed: shown(changed, old), moved: shown(moved) };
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

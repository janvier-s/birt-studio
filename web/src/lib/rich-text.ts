/** The text of a BIRT Text element, for the simple editor: bold, italic, underline, lists and line breaks.
 *
 * A text is read as a list of tokens: one for each character, one for each tag, one for each calculated value. A token keeps the way the file wrote
 * it (`<BR>` and the line end after it, `&eacute;`...), so that what the user does not touch is written back as it was.
 * A value calculated by BIRT (`<VALUE-OF>`) is one token, never opened: the editor shows it as one block.
 * Anything else than the few tags below is refused, with the reason: the user then gets the HTML itself, unchanged. */

export type ContentType = string | null | undefined;

export interface Token {
  /** The character, or the tag in small letters: `<b>`, `</b>`, `<br>`. For a value, `=` and its source. */
  key: string;
  /** As written in the text */
  raw: string;
}

export type RefusalKind = 'birt' | 'script' | 'style' | 'table' | 'image' | 'link' | 'attribute' | 'tag' | 'comment' | 'character' | 'structure';
export interface Refusal {
  kind: RefusalKind;
  /** What was met: a tag, an attribute, a character */
  what: string;
}

export interface RichSource {
  text: string;
  contentType: ContentType;
  /** How BIRT reads it. `auto` is HTML only when the text starts with `<html>`. */
  kind: 'plain' | 'html';
  /** null when the simple editor cannot show the text */
  tokens: Token[] | null;
  /** Spaces before and after the text, that HTML does not show */
  lead: string;
  trail: string;
  refusal: Refusal | null;
}

export interface SavedText {
  text: string;
  contentType: ContentType;
}

/** What the editor shows: a small copy of the page tree, with nothing but these tags. `value` is the source of a `<VALUE-OF>`. */
export type RichNode = { text: string } | { value: string } | { tag: string; children: RichNode[] };

const MARKS = new Set(['b', 'strong', 'i', 'em', 'u']);
const LISTS = new Set(['ul', 'ol']);
const BLOCKS = new Set(['p', 'div', 'ul', 'ol', 'li']);
const NBSP = '\u00a0';

const isTag = (key: string) => key.length > 1 && key[0] === '<';
const isValue = (key: string | undefined) => key !== undefined && key.length > 1 && key[0] === '=';
const tagName = (key: string) => key.replace(/[</>]/g, '');
const isBoundary = (key: string | undefined) => key === undefined || key === '<br>' || (isTag(key) && BLOCKS.has(tagName(key)));

/** BIRT drops the spaces that stand alone between a value and a tag or another value */
const dropsSpace = (before: string | undefined, after: string | undefined) =>
  isValue(before) && after !== undefined && (isTag(after) || isValue(after));

/** From the start of a value to the first `</VALUE-OF>`, where BIRT ends it: the expression may hold `<` and `>` */
const VALUE = /^<value-of(?:\s[^>]*)?>([\s\S]*?)<\/value-of\s*>/i;

/** The expression of a value, and the short name the editor shows */
export function describeValue(source: string): { expression: string; label: string } {
  const expression = VALUE.exec(source)?.[1].trim() ?? '';
  const column = /^(?:row|dataSetRow|params)\[\s*(?:"([^"\\]+)"|'([^'\\]+)')\s*\]\s*;?$/.exec(expression);
  if (column) return { expression, label: column[1] ?? column[2] };
  const letters = [...expression.replace(/\s+/g, ' ')];
  return { expression, label: letters.length > 30 ? `${letters.slice(0, 29).join('')}\u2026` : letters.join('') || '\u2026' };
}

const LATIN1 =
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest ' +
  'Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig ' +
  'agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml';
const ENTITIES = new Map<string, string>([
  ['lt', '<'], ['gt', '>'], ['amp', '&'], ['quot', '"'],
  ['euro', '\u20ac'], ['ndash', '\u2013'], ['mdash', '\u2014'], ['lsquo', '\u2018'], ['rsquo', '\u2019'], ['ldquo', '\u201c'], ['rdquo', '\u201d'],
  ['bull', '\u2022'], ['hellip', '\u2026'], ['trade', '\u2122'], ['oelig', '\u0153'], ['OElig', '\u0152'],
  ...LATIN1.split(' ').map((name, i): [string, string] => [name, String.fromCharCode(160 + i)]),
]);

/** Characters that a page or an XML file does not keep */
const UNSAFE_CHARACTER = /[\u0000-\u0008\u000b\u000e-\u001f\u007f-\u009f\ufffe\uffff]|\p{Surrogate}/u;

class Refused extends Error {
  readonly refusal: Refusal;
  constructor(kind: RefusalKind, what: string) {
    super(kind);
    this.refusal = { kind, what };
  }
}

function refuseTag(name: string): never {
  const what = `<${name}>`;
  if (/^(value-of|viewtime-value-of|image|filter-image|gettext|html)$/.test(name)) throw new Refused(name === 'html' ? 'structure' : 'birt', what);
  if (name === 'script' || name === 'iframe' || name === 'object' || name === 'embed') throw new Refused('script', what);
  if (/^(style|font|center|link|span|h[1-6])$/.test(name)) throw new Refused('style', what);
  if (/^(table|thead|tbody|tfoot|tr|td|th|col|colgroup|caption)$/.test(name)) throw new Refused('table', what);
  if (name === 'img') throw new Refused('image', what);
  if (name === 'a') throw new Refused('link', what);
  throw new Refused('tag', what);
}

/** The character of an entity, such as `&eacute;`. The end of the text is given from the `&`. */
function readEntity(rest: string): Token {
  const m = /^&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);/.exec(rest);
  if (m) {
    const name = m[1];
    let char = ENTITIES.get(name);
    if (name[0] === '#') {
      const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      // Spaces and line ends by their number are left to the HTML view: they do not behave as typed ones
      if (code > 32 && code <= 0x10ffff) char = String.fromCodePoint(code);
    }
    if (char === undefined || UNSAFE_CHARACTER.test(char)) throw new Refused('character', m[0]);
    return { key: char, raw: m[0] };
  }
  // Browsers also read `&copy` without its `;`
  const open = /^&(#|[a-zA-Z][a-zA-Z0-9]*)/.exec(rest);
  if (open && (open[1] === '#' || [...ENTITIES.keys()].some((name) => open[1].startsWith(name)))) throw new Refused('character', open[0]);
  return { key: '&', raw: '&' };
}

/** The tokens of an HTML text. Throws `Refused` when the simple editor cannot show it all. */
function readHtml(html: string): { tokens: Token[]; lead: string; trail: string } {
  const tokens: Token[] = [];
  const open: string[] = [];
  let lead = '';
  let space = '';
  let at = 0;

  const last = () => tokens.at(-1);
  /** Writes the spaces met: a space between two words, nothing next to a line break or a block */
  const flush = (nextKey: string | undefined): string => {
    const met = space;
    space = '';
    if (!met) return '';
    if (tokens.length === 0) { lead += met; return ''; }
    if (isBoundary(last()!.key) || dropsSpace(last()!.key, nextKey)) { last()!.raw += met; return ''; }
    if (isBoundary(nextKey)) return met;
    tokens.push({ key: ' ', raw: met });
    return '';
  };
  const add = (key: string, raw: string) => {
    if (!isTag(key) && LISTS.has(open.at(-1) ?? '')) throw new Refused('structure', `<${open.at(-1)}>`);
    const before = flush(key);
    tokens.push({ key, raw: before + raw });
  };

  while (at < html.length) {
    const rest = html.slice(at, at + 64);
    const spaces = /^[ \t\r\n\f]+/.exec(html.slice(at));
    if (spaces) {
      space += spaces[0];
      at += spaces[0].length;
      continue;
    }
    if (html[at] === '&') {
      const token = readEntity(rest);
      add(token.key, token.raw);
      at += token.raw.length;
      continue;
    }
    if (html[at] !== '<') {
      const char = String.fromCodePoint(html.codePointAt(at)!);
      if (UNSAFE_CHARACTER.test(char)) throw new Refused('character', `U+${char.codePointAt(0)!.toString(16).toUpperCase()}`);
      add(char, char);
      at += char.length;
      continue;
    }

    if (/^<[!?]/.test(rest)) throw new Refused('comment', rest.slice(0, 4));
    const value = /^<value-of[\s>]/i.test(rest) && VALUE.exec(html.slice(at));
    if (value) {
      const [raw, expression] = value;
      const start = raw.slice(0, raw.indexOf('>'));
      // `<value-of/>` and a value in a value: BIRT cannot read the text
      const odd = UNSAFE_CHARACTER.exec(raw);
      if (odd) throw new Refused('character', `U+${odd[0].codePointAt(0)!.toString(16).toUpperCase()}`);
      if (start.endsWith('/') || /<(viewtime-)?value-of/i.test(expression)) throw new Refused('birt', '<value-of>');
      add(`=${raw}`, raw);
      at += raw.length;
      continue;
    }
    const name = /^<\/?([a-zA-Z][^\s/>]*)/.exec(rest)?.[1].toLowerCase();
    if (!name) throw new Refused('character', '<');
    if (name !== 'br' && !MARKS.has(name) && !BLOCKS.has(name)) refuseTag(name);
    const tag = /^<(\/?)[a-zA-Z]+\s*(\/?)>/.exec(html.slice(at));
    if (!tag) {
      const attribute = /^<\/?[a-zA-Z]+[\s/]+([^\s=/>]+)/.exec(html.slice(at));
      throw new Refused(attribute ? (/^(style|class)$/i.test(attribute[1]) ? 'style' : 'attribute') : 'structure', attribute?.[1] ?? `<${name}>`);
    }
    const [raw, slash, selfClosed] = tag;
    const parent = open.at(-1);
    if (name === 'br') {
      if (slash) throw new Refused('structure', raw);
      add('<br>', raw);
    } else if (slash) {
      if (parent !== name) throw new Refused('structure', raw);
      add(`</${name}>`, raw);
      open.pop();
    } else {
      const wrongPlace =
        selfClosed ||
        (LISTS.has(parent ?? '') !== (name === 'li')) ||
        (BLOCKS.has(name) && parent !== undefined && (parent === 'p' || MARKS.has(parent))) ||
        (MARKS.has(name) && open.includes(name));
      if (wrongPlace) throw new Refused('structure', raw);
      add(`<${name}>`, raw);
      open.push(name);
    }
    if (name === 'br' && LISTS.has(parent ?? '')) throw new Refused('structure', raw);
    at += raw.length;
  }
  if (open.length) throw new Refused('structure', `<${open.at(-1)}>`);
  const trail = flush(undefined);
  return { tokens, lead, trail };
}

const PLAIN_TOKEN = /\r\n|[\s\S]/gu;

function readPlain(text: string): Token[] {
  return (text.match(PLAIN_TOKEN) ?? []).map((raw) => ({ key: /^\r?\n$|^\r$/.test(raw) ? '<br>' : raw, raw }));
}

/** Reads the text of an element. Never throws: a text the simple editor cannot show has `tokens: null`. */
export function openText(text: string, contentType: ContentType): RichSource {
  const type = (contentType || 'auto').toLowerCase();
  const kind = type === 'html' || (type === 'auto' && /^\s*<html/i.test(text)) ? 'html' : 'plain';
  const source = { text, contentType, kind, lead: '', trail: '' } as const;
  if (kind === 'plain') {
    // `rtf`, or a type of a newer BIRT: the text is left alone
    if (type !== 'plain' && type !== 'auto') return { ...source, tokens: null, refusal: { kind: 'tag', what: type } };
    const odd = UNSAFE_CHARACTER.exec(text);
    if (odd) return { ...source, tokens: null, refusal: { kind: 'character', what: `U+${odd[0].codePointAt(0)!.toString(16).toUpperCase()}` } };
    return { ...source, tokens: readPlain(text), refusal: null };
  }
  try {
    return { ...source, ...readHtml(text), refusal: null };
  } catch (e) {
    if (e instanceof Refused) return { ...source, tokens: null, refusal: e.refusal };
    throw e;
  }
}

/** True when the text has bold, italic, underline, a list or a value, that a plain text cannot hold */
export const hasFormatting = (tokens: readonly Token[]) =>
  tokens.some(({ key }) => isValue(key) || isTag(key) && !/^<\/?(br|p|div)>$/.test(key));

const sameKeys = (a: readonly Token[], b: readonly Token[]) => a.length === b.length && a.every((token, i) => token.key === b[i].key);

const MOST_CHANGES = 2000;

/** For each new token, the token of the old text it comes from */
function matchTokens(before: readonly Token[], after: readonly Token[]): (Token | null)[] {
  const from: (Token | null)[] = after.map(() => null);
  let start = 0;
  while (start < before.length && start < after.length && before[start].key === after[start].key) {
    from[start] = before[start];
    start += 1;
  }
  let a = before.length;
  let b = after.length;
  while (a > start && b > start && before[a - 1].key === after[b - 1].key) {
    a -= 1;
    b -= 1;
    from[b] = before[a];
  }
  // The shortest list of changes between what is left (Myers). A huge change is written anew.
  const rows = a - start;
  const cols = b - start;
  const limit = Math.min(rows + cols, MOST_CHANGES);
  const reach = new Int32Array(2 * limit + 3);
  const steps: Int32Array[] = [];
  const middle = limit + 1;
  for (let d = 0; d <= limit; d += 1) {
    steps.push(reach.slice(middle - d - 1, middle + d + 2));
    for (let k = -d; k <= d; k += 2) {
      const down = k === -d || (k !== d && reach[middle + k - 1] < reach[middle + k + 1]);
      let x = down ? reach[middle + k + 1] : reach[middle + k - 1] + 1;
      let y = x - k;
      while (x < rows && y < cols && before[start + x].key === after[start + y].key) {
        x += 1;
        y += 1;
      }
      reach[middle + k] = x;
      if (x < rows || y < cols) continue;
      // The end is reached: back to the start, noting what stayed the same
      for (let back = d; back >= 0; back -= 1) {
        const old = (diagonal: number) => steps[back][diagonal + back + 1];
        const diagonal = x - y;
        const wasDown = diagonal === -back || (diagonal !== back && old(diagonal - 1) < old(diagonal + 1));
        const fromX = back === 0 ? 0 : wasDown ? old(diagonal + 1) : old(diagonal - 1) + 1;
        while (x > fromX) {
          x -= 1;
          y -= 1;
          from[start + y] = before[start + x];
        }
        if (wasDown) y -= 1;
        else x -= 1;
      }
      return from;
    }
  }
  return from;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', [NBSP]: '&nbsp;' };

/** The HTML of the tokens. `from` gives the old spelling of those that did not change. */
function writeHtml(tokens: readonly Token[], from: readonly (Token | null)[]): string {
  return tokens
    .map(({ key }, i) => {
      if (key === ' ') {
        // HTML drops a space next to a line break, and the second of two spaces
        const lost = dropsSpace(tokens[i - 1]?.key, tokens[i + 1]?.key) || isBoundary(tokens[i - 1]?.key) || tokens[i - 1]?.key === ' ' || isBoundary(tokens[i + 1]?.key);
        return lost ? '&nbsp;' : (from[i]?.raw ?? ' ');
      }
      return from[i]?.raw ?? ESCAPES[key] ?? (isValue(key) ? key.slice(1) : key);
    })
    .join('');
}

const visible = (tokens: readonly Token[]) => tokens.map(({ key }) => (key === NBSP ? ' ' : key)).join('\u0000');

/** The new HTML reads back as the same tokens */
function readsBack(html: string, tokens: readonly Token[]): boolean {
  try {
    return visible(readHtml(html).tokens) === visible(tokens);
  } catch {
    return false;
  }
}

/** A tab is only a space in HTML: four that stay */
const forHtml = (tokens: readonly Token[]) =>
  tokens.flatMap((token): Token[] => (token.key === '\t' ? Array.from({ length: 4 }, () => ({ key: NBSP, raw: '&nbsp;' })) : [token]));

/** The HTML of what the editor shows, for the HTML view and for a text with formatting */
export function toHtml(source: RichSource, edited: readonly Token[]): string {
  const tokens = forHtml(edited);
  if (source.kind === 'html' && source.tokens) {
    if (sameKeys(source.tokens, tokens)) return source.text;
    const html = source.lead + writeHtml(tokens, matchTokens(source.tokens, tokens)) + source.trail;
    if (readsBack(html, tokens)) return html;
  }
  return writeHtml(tokens, tokens.map(() => null));
}

/** The words, the values and the lines, without any other tag */
function flatten(all: readonly Token[]): Token[] {
  // Bold, italic and underline do not end a line
  const tokens = all.filter(({ key }) => !isTag(key) || !MARKS.has(tagName(key)));
  const flat: Token[] = [];
  let line = false;
  for (const [i, token] of tokens.entries()) {
    if (token.key === '<br>') {
      flat.push(token);
      line = false;
    } else if (isTag(token.key)) {
      // The edge of a paragraph: a new line, unless there is one already. An empty line counts.
      const before = tokens[i - 1]?.key;
      const empty = token.key.startsWith('</') && (before === '<br>' || before === `<${tagName(token.key)}>`);
      if (line || empty) flat.push({ key: '<br>', raw: '\n' });
      line = false;
    } else {
      flat.push(token);
      line = true;
    }
  }
  // The end of the last paragraph is not a new line
  if (tokens.length && !line && tokens.at(-1)!.key.startsWith('</') && flat.at(-1)?.key === '<br>') flat.pop();
  return flat;
}

/** A plain text: each line on its own line, no tag */
function toPlain(source: RichSource, tokens: readonly Token[]): string {
  const flat = flatten(tokens);
  const from = matchTokens(source.tokens ?? [], flat);
  return flat.map(({ key }, i) => from[i]?.raw ?? (key === '<br>' ? '\n' : key)).join('');
}

/** What to save after an edit in the simple editor. A text that did not change comes back byte for byte. */
export function saveTokens(source: RichSource, tokens: readonly Token[]): SavedText {
  if (source.tokens && sameKeys(source.tokens, tokens)) return { text: source.text, contentType: source.contentType };
  if (source.kind === 'html') return { text: toHtml(source, tokens), contentType: source.contentType };
  if (hasFormatting(tokens)) return { text: toHtml(source, tokens), contentType: 'html' };
  const text = toPlain(source, tokens);
  // An `auto` text that starts with `<html>` would become HTML
  const turns = openText(text, source.contentType).kind === 'html';
  return { text, contentType: turns ? 'plain' : source.contentType };
}

/** What to save after an edit in the HTML view. `shown` and `tokens` are what the view started from. */
export function saveHtml(source: RichSource, html: string, shown: string, tokens: readonly Token[] | null): SavedText {
  if (html === shown) return tokens ? saveTokens(source, tokens) : { text: source.text, contentType: source.contentType };
  if (source.kind === 'html') return { text: html, contentType: source.contentType };
  // A plain text the editor could not open is shown, and saved, as it is
  if (!source.tokens) return { text: html, contentType: source.contentType };
  const read = openText(html, 'html');
  if (read.tokens && !hasFormatting(read.tokens)) {
    const spaces = source.tokens.some(({ key }) => key === NBSP);
    return saveTokens(source, spaces ? read.tokens : read.tokens.map((token) => (token.key === NBSP ? { key: ' ', raw: ' ' } : token)));
  }
  return { text: html, contentType: 'html' };
}

// The tree of the editor

type Leaf = { text: string } | { value: string };
/** Words or a value: nothing inside */
const isLeaf = (node: RichNode): node is Leaf => !('tag' in node);

/** The last thing of a block, inside its bold or italic parts too */
function endsWithBreak(children: readonly RichNode[]): boolean {
  const end = children.at(-1);
  if (!end || isLeaf(end)) return false;
  return end.tag === 'br' || (MARKS.has(end.tag) && endsWithBreak(end.children));
}

/** The tree to show. A page does not show a line break at the end of a block, nor an empty block: one more is added,
 * and `fromTree` takes it away. */
export function toTree(tokens: readonly Token[]): RichNode[] {
  const root: RichNode[] = [];
  const stack: { tag: string; children: RichNode[] }[] = [{ tag: '', children: root }];
  const close = (block: { tag: string; children: RichNode[] }) => {
    if (LISTS.has(block.tag) || MARKS.has(block.tag)) return;
    if (!block.children.length || endsWithBreak(block.children)) block.children.push({ tag: 'br', children: [] });
  };
  for (const { key } of tokens) {
    const { children } = stack.at(-1)!;
    if (key === '<br>') children.push({ tag: 'br', children: [] });
    else if (isValue(key)) children.push({ value: key.slice(1) });
    else if (!isTag(key)) {
      const end = children.at(-1);
      if (end && 'text' in end) end.text += key;
      else children.push({ text: key });
    } else if (key.startsWith('</')) close(stack.pop()!);
    else {
      const node = { tag: tagName(key), children: [] };
      children.push(node);
      stack.push(node);
    }
  }
  close(stack[0]);
  return root;
}

const dropLastBreak = (children: readonly RichNode[]): RichNode[] => {
  if (!endsWithBreak(children)) return [...children];
  const end = children.at(-1) as { tag: string; children: RichNode[] };
  return end.tag === 'br' ? children.slice(0, -1) : [...children.slice(0, -1), { ...end, children: dropLastBreak(end.children) }];
};

const isBlock = (node: RichNode) => !isLeaf(node) && BLOCKS.has(node.tag);
const holdsBlock = (node: RichNode): boolean => !isLeaf(node) && (BLOCKS.has(node.tag) || node.children.some(holdsBlock));

/** Puts right what a browser makes while editing: a list inside a paragraph or inside bold, text straight in a list */
function tidy(children: readonly RichNode[], parent: string): RichNode[] {
  const flat = children.flatMap((node): RichNode[] => {
    if (isLeaf(node) || node.tag === 'br') return [node];
    if (MARKS.has(node.tag)) {
      if (!node.children.some(holdsBlock)) return [node];
      // The bold goes inside the blocks
      return tidy(node.children, parent).map((child) => markInside(child, node.tag));
    }
    if (BLOCKS.has(node.tag)) return [node];
    return tidy(node.children, parent);
  });
  if (!LISTS.has(parent)) return flat.map((node) => (!isLeaf(node) && node.tag === 'li' ? { ...node, tag: 'div' } : node));

  const items: { tag: string; children: RichNode[] }[] = [];
  let loose = false;
  for (const node of flat) {
    if (!isLeaf(node) && node.tag === 'li') {
      items.push({ ...node });
      loose = false;
    } else if (!isLeaf(node) && LISTS.has(node.tag) && items.length) {
      items[items.length - 1] = { tag: 'li', children: [...items.at(-1)!.children, node] };
    } else if (loose) items.at(-1)!.children.push(node);
    else {
      items.push({ tag: 'li', children: [node] });
      loose = true;
    }
  }
  return items;
}

function markInside(node: RichNode, tag: string): RichNode {
  if (isLeaf(node) || !holdsBlock(node)) return { tag, children: [node] };
  if (LISTS.has(node.tag)) return { ...node, children: node.children.map((child) => markInside(child, tag)) };
  const children: RichNode[] = [];
  let run: RichNode[] = [];
  const end = () => {
    if (run.length) children.push({ tag, children: run });
    run = [];
  };
  for (const child of node.children) {
    if (holdsBlock(child)) {
      end();
      children.push(markInside(child, tag));
    } else run.push(child);
  }
  end();
  return { ...node, children };
}

/** A browser writes a line break as `<br>` or as a new line in the text: here they are all `<br>` */
const breaksAsTags = (nodes: readonly RichNode[]): RichNode[] =>
  nodes.flatMap((node): RichNode[] => {
    if ('value' in node) return [node];
    if ('tag' in node) return [{ ...node, children: breaksAsTags(node.children) }];
    return node.text
      .split(/\r\n|\r|\n/)
      .flatMap((line, i): RichNode[] => [...(i ? [{ tag: 'br', children: [] }] : []), ...(line ? [{ text: line }] : [])]);
  });

/** The tokens of what the editor shows after an edit */
export function fromTree(nodes: readonly RichNode[]): Token[] {
  const tokens: Token[] = [];
  const add = (key: string) => tokens.push({ key, raw: key });
  const walk = (children: readonly RichNode[], parent: string, marks: readonly string[]) => {
    const inside = LISTS.has(parent) || MARKS.has(parent) ? children : dropLastBreak(children);
    for (const node of tidy(inside, parent)) {
      if ('value' in node) add(`=${node.value}`);
      else if ('text' in node) {
        for (const key of node.text) if (!UNSAFE_CHARACTER.test(key)) add(key);
      } else if (node.tag === 'br') add('<br>');
      else if (MARKS.has(node.tag) && marks.includes(node.tag)) walk(node.children, node.tag, marks);
      else {
        // A paragraph cannot hold a list or another paragraph
        const tag = node.tag === 'p' && node.children.some(holdsBlock) ? 'div' : node.tag;
        add(`<${tag}>`);
        walk(node.children, tag, isBlock(node) ? marks : [...marks, tag]);
        add(`</${tag}>`);
      }
    }
  };
  walk(breaksAsTags(nodes), '', []);
  return tokens;
}

/** A copied part, to paste in the same editor: words, values and line breaks */
export const copiedParts = (nodes: readonly RichNode[]): RichNode[] =>
  flatten(fromTree(nodes)).map(({ key }) => (key === '<br>' ? { tag: 'br', children: [] } : isValue(key) ? { value: key.slice(1) } : { text: key }));

// What the code editor writes beside the XML of a BIRT: the first mistake in words, the names after closing tags, the colours,
// and the texts to spell. Offsets are those of the text given. No access to the editor here.

export interface Hint {
  start: number;
  end: number;
}

const TOKENS = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z_][\w:.-]*)((?:[^<>"']|"[^"<]*"|'[^'<]*')*?)(\/?)>/g;
const attribute = (attributes: string, name: string) => attributes.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`))?.slice(1).find((v) => v !== undefined);

/** Lines are counted from 1 */
function lineCounter(text: string) {
  let at = 0;
  let line = 1;
  return (offset: number) => {
    if (offset < at) [at, line] = [0, 1];
    for (let next = text.indexOf('\n', at); next !== -1 && next < offset; next = text.indexOf('\n', at)) [at, line] = [next + 1, line + 1];
    return line;
  };
}

export type XmlMistake = { offset: number } & (
  | { kind: 'crossed'; name: string; open: string; line: number }
  | { kind: 'unopened' | 'badTag'; name: string }
  | { kind: 'unclosed'; name: string; line: number }
  | { kind: 'ampersand' | 'lessThan' | 'second' }
);

/** The first mistake that the tags show. null: none seen here, the browser may still refuse the text for another reason. */
export function xmlMistake(text: string): XmlMistake | null {
  const lineAt = lineCounter(text);
  const open: { name: string; start: number }[] = [];
  let last = 0;
  let root = false;
  const between = (end: number): XmlMistake | null => {
    const m = /<|&(?!(?:#\d+|#x[\da-f]+|[a-z_][\w.-]*);)/i.exec(text.slice(last, end));
    if (!m) return null;
    const offset = last + m.index;
    if (m[0] === '&') return { offset, kind: 'ampersand' };
    const name = /^<\/?([A-Za-z_][\w:.-]*)/.exec(text.slice(offset, offset + 200))?.[1];
    return name ? { offset, kind: 'badTag', name } : { offset, kind: 'lessThan' };
  };
  TOKENS.lastIndex = 0;
  for (let m = TOKENS.exec(text); m; m = TOKENS.exec(text)) {
    const wrong = between(m.index);
    if (wrong) return wrong;
    last = TOKENS.lastIndex;
    const [, closes, name, attributes, empty] = m;
    if (!name) continue;
    if (closes) {
      const top = open.pop();
      if (!top) return { offset: m.index, kind: 'unopened', name };
      if (top.name !== name) return { offset: m.index, kind: 'crossed', name, open: top.name, line: lineAt(top.start) };
      continue;
    }
    if (/&(?!(?:#\d+|#x[\da-f]+|[a-z_][\w.-]*);)/i.test(attributes)) return { offset: m.index + m[0].search(/&(?!(?:#\d+|#x[\da-f]+|[a-z_][\w.-]*);)/i), kind: 'ampersand' };
    if (!open.length && root) return { offset: m.index, kind: 'second' };
    root = true;
    if (!empty) open.push({ name, start: m.index });
  }
  const wrong = between(text.length);
  if (wrong) return wrong;
  const top = open.pop();
  return top ? { offset: top.start, kind: 'unclosed', name: top.name, line: lineAt(top.start) } : null;
}

/** After the closing tag of a block of at least `lines` lines: the name of its element, or its number */
export function endLabels(text: string, lines = 8): { offset: number; label: string }[] {
  const lineAt = lineCounter(text);
  const open: { name: string; label: string; line: number }[] = [];
  const labels: { offset: number; label: string }[] = [];
  TOKENS.lastIndex = 0;
  for (let m = TOKENS.exec(text); m; m = TOKENS.exec(text)) {
    const [, closes, name, attributes, empty] = m;
    if (!name || empty) continue;
    if (!closes) {
      const id = attribute(attributes, 'id');
      open.push({ name, label: attribute(attributes, 'name') || (id ? `id ${id}` : ''), line: lineAt(m.index) });
      continue;
    }
    const top = open.pop();
    // Mistaken XML: names would land on the wrong tags
    if (top?.name !== name) return labels;
    if (top.label && lineAt(m.index) - top.line >= lines) labels.push({ offset: TOKENS.lastIndex, label: top.label });
  }
  return labels;
}

const NAMED: Record<string, string> = {
  black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', blue: '0000ff', yellow: 'ffff00', gray: '808080', grey: '808080', silver: 'c0c0c0',
  maroon: '800000', purple: '800080', fuchsia: 'ff00ff', lime: '00ff00', olive: '808000', navy: '000080', teal: '008080', aqua: '00ffff', orange: 'ffa500',
};

/** The colours written in a text. `rgb`: from 0 to 255. */
export function colorsIn(text: string): (Hint & { rgb: [number, number, number] })[] {
  const found: (Hint & { rgb: [number, number, number] })[] = [];
  const hex = (value: string): [number, number, number] => {
    const full = value.length === 3 ? [...value].map((c) => c + c).join('') : value;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
  };
  // Three digits and names count only as the value of a colour: "#100" is also a number, "red" also a word
  const all = /(?<![\w&#])#([\da-f]{6})(?![\w#])|(?<=colou?r["']?\s*[>:=]\s*["']?)(?:#([\da-f]{3})|([a-z]+))(?![\w#(.[-])|\brgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)/gi;
  for (const m of text.matchAll(all)) {
    const rgb = m[4] !== undefined ? ([m[4], m[5], m[6]].map((n) => Math.min(255, Number(n))) as [number, number, number]) : hex(m[1] ?? m[2] ?? NAMED[m[3].toLowerCase()] ?? '');
    if (rgb.every((n) => !Number.isNaN(n))) found.push({ start: m.index, end: m.index + m[0].length, rgb });
  }
  return found;
}

/** The properties that hold sentences. `displayName` holds the names of columns. */
const SENTENCES = new Set(['text', 'content', 'heading', 'promptText', 'helpText', 'title', 'caption', 'description', 'subject', 'comments']);
const blank = (s: string) => ' '.repeat(s.length);

/** The words of a plain text that a dictionary can judge */
export function judgedWords(text: string): (Hint & { word: string })[] {
  const words: (Hint & { word: string })[] = [];
  for (const w of text.matchAll(/(?<![\p{L}\d_])\p{L}+(?:['’-]\p{L}+)*(?![\p{L}\d_])/gu)) {
    const word = w[0];
    // Codes and names of columns: PRODUCTNAME, orderDate
    if (word.length < 3 || word === word.toUpperCase() || /\p{Ll}\p{Lu}/u.test(word)) continue;
    words.push({ start: w.index, end: w.index + word.length, word });
  }
  return words;
}

/** The words of the texts of a BIRT that a dictionary can judge */
export function wordsIn(xml: string): (Hint & { word: string })[] {
  const words: (Hint & { word: string })[] = [];
  for (const m of xml.matchAll(/<((?:html-)?text-property)\b[^>]*?\sname="(\w+)"[^>]*?(?<!\/)>([\s\S]*?)<\/\1>/g)) {
    if (!SENTENCES.has(m[2])) continue;
    const start = m.index + m[0].length - m[3].length - m[1].length - 3;
    const text = m[3]
      .replace(/<!\[CDATA\[|\]\]>/g, blank)
      .replace(/<(value-of|script|style)\b[\s\S]*?<\/\1\s*>/gi, blank)
      .replace(/<[^>]*>/g, blank)
      .replace(/&(?:lt|gt|amp|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi, blank)
      // A word written with codes, such as &eacute;, cannot be judged
      .replace(/[\p{L}\d]*(?:&\w+;[\p{L}\d]*)+/gu, blank)
      .replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+|\$\{[^}]*\}|\b(?:row|params|dataSetRow)\[[^\]]*\]/g, blank);
    for (const w of judgedWords(text)) words.push({ start: start + w.start, end: start + w.end, word: w.word });
  }
  return words;
}

/** Words that the script engine of BIRT 4.26 (Rhino 1.9.1) refuses although the editor knows them */
export const NOT_IN_BIRT = new Set(['class', 'async', 'await']);

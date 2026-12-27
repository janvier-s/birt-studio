// The small part of Markdown that the agents use in their answers.
export type Block =
  /** `cut`: its end has not arrived, or never will */
  | { type: 'code'; lang: string; text: string; cut?: true }
  | { type: 'heading'; text: string }
  | { type: 'list'; ordered: boolean; start: number; items: string[] }
  | { type: 'text'; text: string };

const ITEM = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/;

/** Works on an answer that is still arriving: a code block without its end goes to the last line. */
export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.split('\n');
  let text: string[] = [];
  const flush = () => {
    const joined = text.join('\n').replace(/^\n+|\s+$/g, '');
    if (joined) blocks.push({ type: 'text', text: joined });
    text = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const fence = /^(\s*)(`{3,}|~{3,})\s*([\w+#.-]*)[^`]*$/.exec(lines[i]);
    if (fence) {
      flush();
      const [, indent, marks, lang] = fence;
      const code: string[] = [];
      const end = new RegExp(`^\\s*${marks[0]}{${marks.length},}\\s*$`);
      while (++i < lines.length && !end.test(lines[i])) code.push(lines[i].startsWith(indent) ? lines[i].slice(indent.length) : lines[i]);
      blocks.push({ type: 'code', lang: lang.toLowerCase(), text: code.join('\n'), ...(i >= lines.length && { cut: true as const }) });
      continue;
    }
    const heading = /^#{1,6}\s+(.+?)\s*#*$/.exec(lines[i]);
    if (heading) {
      flush();
      blocks.push({ type: 'heading', text: heading[1] });
      continue;
    }
    const item = ITEM.exec(lines[i]);
    if (item) {
      flush();
      const last = blocks.at(-1);
      const ordered = item[1] !== undefined;
      if (last?.type === 'list' && last.ordered === ordered) last.items.push(item[2]);
      else blocks.push({ type: 'list', ordered, start: Number(item[1] ?? 1), items: [item[2]] });
      continue;
    }
    // The rest of a list item, on its own line
    const last = blocks.at(-1);
    if (last?.type === 'list' && text.length === 0 && /^\s{2,}\S/.test(lines[i])) {
      last.items[last.items.length - 1] += `\n${lines[i].trim()}`;
      continue;
    }
    text.push(lines[i]);
  }
  flush();
  return blocks;
}

export type Piece = { type: 'text' | 'code' | 'strong'; text: string } | { type: 'link'; text: string; href: string } | { type: 'ui'; text: string; kind: 'ui' | 'tour' | 'el' };

/** Links go to web pages only, never to a script */
export function parseInline(source: string): Piece[] {
  const pieces: Piece[] = [];
  let at = 0;
  for (const m of source.matchAll(/`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\[\[(ui|tour|el):([a-z0-9-]+)\]\]/g)) {
    if (m.index > at) pieces.push({ type: 'text', text: source.slice(at, m.index) });
    if (m[1] !== undefined) pieces.push({ type: 'code', text: m[1] });
    else if (m[2] !== undefined) pieces.push({ type: 'strong', text: m[2] });
    else if (m[3] !== undefined) pieces.push({ type: 'link', text: m[3], href: m[4] });
    else pieces.push({ type: 'ui', kind: m[5] as 'ui' | 'tour' | 'el', text: m[6] });
    at = m.index + m[0].length;
  }
  if (at < source.length) pieces.push({ type: 'text', text: source.slice(at) });
  return pieces;
}

/** The start of `text`, up to a whole word, with its bold closed */
export function shownPart(text: string, length: number): string {
  if (length >= text.length) return text;
  const cut = text.slice(0, length).replace(/\S*$/, '').trimEnd().replace(/(\n- ?|\*\*)$/, '');
  return cut.split('**').length % 2 ? cut : `${cut}**`;
}

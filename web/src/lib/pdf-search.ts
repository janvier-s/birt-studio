/** A piece of text of a PDF page, as `page.getTextContent()` gives it */
export interface TextPiece {
  str: string;
  hasEOL?: boolean;
}

/** The part of a piece that a match covers */
export interface Span {
  item: number;
  from: number;
  to: number;
}

/** No case, no accents, every kind of space alike */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s/g, ' ');

export function findInPage(pieces: TextPiece[], query: string): Span[][] {
  const wanted = fold(query).replace(/ +/g, ' ').trim();
  if (!wanted) return [];
  let text = '';
  /** Where each character of `text` comes from */
  const at: { item: number; offset: number }[] = [];
  const add = (chars: string, item: number, offset: number) => {
    for (const c of chars) {
      if (c === ' ' && text.endsWith(' ')) continue;
      text += c;
      for (let i = 0; i < c.length; i++) at.push({ item, offset });
    }
  };
  pieces.forEach((piece, item) => {
    for (let offset = 0; offset < piece.str.length; offset++) add(fold(piece.str[offset]), item, offset);
    if (piece.hasEOL) add(' ', item, piece.str.length);
  });
  const matches: Span[][] = [];
  for (let start = text.indexOf(wanted); start >= 0; start = text.indexOf(wanted, start + wanted.length)) {
    const spans: Span[] = [];
    for (const { item, offset } of at.slice(start, start + wanted.length)) {
      if (offset >= pieces[item].str.length) continue;
      const last = spans[spans.length - 1];
      if (last?.item === item) last.to = offset + 1;
      else spans.push({ item, from: offset, to: offset + 1 });
    }
    matches.push(spans);
  }
  return matches;
}

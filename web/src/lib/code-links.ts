// From a name used in the report XML to the place that defines it.

export interface Span {
  start: number;
  end: number;
}

/** The name around the offset: what stands between quotes or tags, on one line. */
export function nameAt(xml: string, offset: number): string | null {
  const edge = /["'<>\r\n]/;
  let start = offset;
  let end = offset;
  while (start > 0 && !edge.test(xml[start - 1])) start--;
  while (end < xml.length && !edge.test(xml[end])) end++;
  const name = xml.slice(start, end).trim();
  // Markup and code are not names
  return name && name.length <= 200 && !/[=;(){}[\]]/.test(name) ? name : null;
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The style, data set, data source, parameter, cube or column with the name at the offset. */
export function definitionAt(xml: string, offset: number): Span | null {
  const name = nameAt(xml, offset);
  if (!name) return null;
  const tag = new RegExp(`<(?:style|[a-z-]*data-set|[a-z-]*data-source|[a-z-]*parameter|[a-z-]*cube)\\s[^<>]*?\\bname="(${escaped(name)})"`).exec(xml);
  if (tag) {
    const start = tag.index + tag[0].length - 1 - tag[1].length;
    return { start, end: start + tag[1].length };
  }
  // A column: the closest definition above, or else the first one
  const columns = [...xml.matchAll(new RegExp(`<property name="name">(${escaped(name)})</property>`, 'g'))].map((m) => {
    const start = m.index + m[0].indexOf('>') + 1;
    return { start, end: start + name.length };
  });
  return columns.filter((c) => c.end < offset).pop() ?? columns[0] ?? null;
}

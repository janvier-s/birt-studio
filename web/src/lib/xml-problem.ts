/** Where a text stops being well-formed XML, from the error a browser writes into the parsed document. */
export function xmlProblemAt(parserError: string): { line: number; column: number } | null {
  const m = parserError.match(/line(?: number)?\s+(\d+)(?:,)?(?:\s+(?:at|and))?\s+column\s+(\d+)/i);
  return m && { line: Number(m[1]), column: Number(m[2]) };
}

/** null: well formed */
export function checkXml(text: string): { line: number; column: number } | null {
  const error = new DOMParser().parseFromString(text, 'application/xml').getElementsByTagName('parsererror')[0];
  return error ? xmlProblemAt(error.textContent || '') ?? { line: 1, column: 1 } : null;
}

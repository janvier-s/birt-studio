/**
 * What an undo step does, in the language of the interface. The names come from the report engine, in English: one that
 * is not known is left out, so the button only says "Undo".
 */
export function undoName(label: string | null | undefined, names: Record<string, string> | null): string {
  label = label?.trim();
  if (!label || !names) return label || '';
  if (names[label]) return names[label];
  const start = Object.keys(names).find((key) => /[ :]$/.test(key) && label.startsWith(key));
  if (!start) return '';
  // After ":" comes the English name of a property
  return start.endsWith(':') ? names[start] : `${names[start]} ${label.slice(start.length)}`;
}

// Settings that BIRT accepts and saves, but that its PDF output ignores (checked by rendering each one).
const NEVER = new Set(['fontVariant', 'backgroundAttachment']);
const MARGINS = new Set(['marginTop', 'marginBottom', 'marginLeft', 'marginRight']);
const PADDINGS = new Set(['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight']);

export function ignoredInPdf(elementType: string, property: string): boolean {
  if (NEVER.has(property)) return true;
  if (MARGINS.has(property)) return elementType === 'Cell' || elementType === 'Row';
  return PADDINGS.has(property) && elementType === 'Row';
}

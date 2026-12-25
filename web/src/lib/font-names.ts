/** What the PDF uses for the general names, and when it cannot print any of the fonts asked for */
const GENERIC: Record<string, string> = { serif: 'Times', 'sans-serif': 'Helvetica', monospace: 'Courier', cursive: 'Times', fantasy: 'Times' };
const DEFAULT_FONT = 'Times';

/** Lower case names of the fonts the PDF can print; null until the server has answered */
let printable: Set<string> | null = null;

export function setPrintable(families: string[] | null) {
  printable = families && new Set(families.map((f) => f.toLowerCase()));
}

const names = (value: string) => value.split(',').map((name) => name.trim().replace(/^(["'])(.*)\1$/, '$2')).filter(Boolean);

/** The font the PDF will use for a `fontFamily` value: the first one of the list that it can print. */
export function printedFont(value: string): string {
  for (const name of names(value)) {
    const generic = GENERIC[name.toLowerCase()];
    if (generic) return generic;
    if (!printable || printable.has(name.toLowerCase())) return name;
  }
  return DEFAULT_FONT;
}

/** The first font asked for, when the PDF cannot print it. */
export function missingFont(value: string): string | null {
  const [first] = names(value);
  return !printable || !first || GENERIC[first.toLowerCase()] || printable.has(first.toLowerCase()) ? null : first;
}

/** The same font on the canvas as in the PDF. */
export const canvasFont = (value: string) => `"${printedFont(value).replace(/["\\]/g, '')}", ${DEFAULT_FONT}, serif`;

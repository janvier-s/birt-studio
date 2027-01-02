/** Font, size, colours, alignment, borders and padding: what "copy formatting" carries. */
const SIDES = ['Top', 'Bottom', 'Left', 'Right'];
export const FORMAT_PROPS = [
  'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'textUnderline', 'color', 'backgroundColor', 'textAlign', 'verticalAlign',
  ...SIDES.flatMap((side) => [`border${side}Style`, `border${side}Width`, `border${side}Color`, `padding${side}`]),
];

export const FONT_SIZES = [7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36].map((n) => `${n}pt`);
export const GENERIC_FONTS = ['serif', 'sans-serif', 'cursive', 'fantasy', 'monospace'];

/** The BIRT colour names, to show and store them as hex by default. */
const COLOR_NAMES: Record<string, string> = {
  aqua: '#00ffff', black: '#000000', blue: '#0000ff', fuchsia: '#ff00ff', gray: '#808080', green: '#008000',
  lime: '#00ff00', maroon: '#800000', navy: '#000080', olive: '#808000', orange: '#ffa500', purple: '#800080',
  red: '#ff0000', silver: '#c0c0c0', teal: '#008080', white: '#ffffff', yellow: '#ffff00',
};

const hexByte = (n: number) => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0');

/** A colour as hex when it has a known name or another CSS form; other values stay as they are. */
export const colorHex = (value: string): string => {
  const text = value.trim();
  const named = COLOR_NAMES[text.toLowerCase()];
  if (named) return named;
  if (/^#[0-9a-f]{3}$/i.test(text)) return `#${text.slice(1).split('').map((c) => c + c).join('')}`;
  if (/^#[0-9a-f]{6}$/i.test(text)) return text;
  const rgb = /^rgba?\(\s*([^)]+)\s*\)$/i.exec(text);
  if (rgb) {
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3);
    if (parts.length === 3) {
      const values = parts.map((part) => (part.endsWith('%') ? Number(part.slice(0, -1)) * 255 / 100 : Number(part)));
      if (values.every(Number.isFinite)) return `#${values.map(hexByte).join('')}`;
    }
  }
  const hex = /^0x([0-9a-f]{6})$/i.exec(text);
  if (hex) return `#${hex[1]}`;
  if (/^\d+$/.test(text)) {
    const number = Number(text);
    if (Number.isFinite(number) && number >= 0 && number <= 0xffffff) return `#${number.toString(16).padStart(6, '0')}`;
  }
  return value;
};

/** Choices of the font family field: BIRT families, fonts of the report, then fonts of this computer. */
export function fontFamilyChoices<T extends { name: string; label: string }>(
  base: T[],
  used: string[],
  installed: string[] | null,
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  const add = (choice: T) => {
    const key = choice.name.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(choice);
  };
  for (const choice of base) add(choice);
  for (const name of used) add({ name, label: name } as T);
  for (const name of [...(installed ?? [])].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))) {
    add({ name, label: name } as T);
  }
  return out;
}

export interface Change {
  name: string;
  value?: string;
  clear?: boolean;
}

/** What one element has: its property names, and those set on it */
export interface Formatting {
  supported: string[];
  local: Record<string, string>;
}

export const isBold = (value: string) => value === 'bold' || value === 'bolder' || Number(value) >= 600;

/** BIRT gives back a font name with spaces between quotes */
export const unquote = (font: string) => font.trim().replace(/^(["'])(.*)\1$/, '$2');

export const fontSizeValue = (text: string) => (/^\d+(\.\d+)?$/.test(text.trim()) ? `${text.trim()}pt` : text.trim());

/** Fonts and colours the report already uses, read from its XML */
export function usedValues(xml: string): { fonts: string[]; colors: string[] } {
  const fonts = new Set<string>();
  const colors = new Set<string>();
  for (const [, name, value] of xml.matchAll(/<property name="(fontFamily|color|backgroundColor|border\w+Color)">([^<]+)<\/property>/g)) {
    const text = value.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
    if (name === 'fontFamily') fonts.add(unquote(text));
    else colors.add(colorHex(text));
  }
  return { fonts: [...fonts], colors: [...colors] };
}

/** `side` is Top, Bottom, Left, Right, "All" or "None" */
export function borderChanges(side: string, style: string, width: string, color: string): Change[] {
  const sides = side === 'All' || side === 'None' ? SIDES : [side];
  return sides.flatMap((s): Change[] =>
    side === 'None'
      ? ['Style', 'Width', 'Color'].map((part) => ({ name: `border${s}${part}`, clear: true }))
      : [
          { name: `border${s}Style`, value: style },
          { name: `border${s}Width`, value: width },
          { name: `border${s}Color`, value: color },
        ],
  );
}

export const clearChanges = (target: Formatting): Change[] =>
  FORMAT_PROPS.filter((name) => name in target.local).map((name) => ({ name, clear: true }));

/** The source's own settings are written, and what only the target has is removed */
export const pasteChanges = (source: Record<string, string>, target: Formatting): Change[] =>
  FORMAT_PROPS.filter((name) => target.supported.includes(name)).flatMap((name): Change[] =>
    name in source
      ? target.local[name] === source[name] ? [] : [{ name, value: source[name] }]
      : name in target.local ? [{ name, clear: true }] : [],
  );

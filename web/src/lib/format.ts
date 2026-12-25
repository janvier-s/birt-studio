/** Font, size, colours, alignment, borders and padding: what "copy formatting" carries. */
const SIDES = ['Top', 'Bottom', 'Left', 'Right'];
export const FORMAT_PROPS = [
  'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'textUnderline', 'color', 'backgroundColor', 'textAlign', 'verticalAlign',
  ...SIDES.flatMap((side) => [`border${side}Style`, `border${side}Width`, `border${side}Color`, `padding${side}`]),
];

export const FONT_SIZES = [7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36].map((n) => `${n}pt`);
export const GENERIC_FONTS = ['serif', 'sans-serif', 'cursive', 'fantasy', 'monospace'];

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
    else colors.add(text);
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

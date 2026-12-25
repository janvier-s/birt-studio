export const CODE_FONT = { min: 10, max: 24, normal: 13 };

/** A text size within the bounds, also from what the browser remembered */
export function codeFontSize(value: string | number | null | undefined): number {
  const size = Math.round(Number(value));
  return value == null || value === '' || !Number.isFinite(size) ? CODE_FONT.normal : Math.min(CODE_FONT.max, Math.max(CODE_FONT.min, size));
}

/** Monaco keeps a fixed line height when one is given: it grows with the text */
export const codeLineHeight = (size: number, ratio = 21 / CODE_FONT.normal) => Math.round(size * ratio);

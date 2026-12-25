/** "27.675416666666667cm" as "27,68 cm". Anything else, or a short size, is left as it is. */
export function shortSize(value: string, lang: string): string {
  const m = value.match(/^(-?\d+\.\d{3,})\s*(in|cm|mm|pt|pc|px|em|ex|%)$/);
  if (!m) return value;
  return `${Number(m[1]).toLocaleString(lang, { maximumFractionDigits: 2, useGrouping: false })} ${m[2]}`;
}

/** Takes off the decimals that only come from the way a computer stores numbers: 3853922.4899999965 is 3853922.49 */
export function cleanNumber(value: unknown): string {
  const text = String(value);
  // A long run of 0 or 9 before the last digits is the mark of it. Real decimals stay whole.
  if (!/^-?\d+\.\d*(0{5,}|9{5,})\d{1,3}$/.test(text)) return text;
  return String(Number(Number(text).toPrecision(14)));
}

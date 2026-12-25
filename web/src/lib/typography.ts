/** French puts a space before ? ! : ; and inside « ». It must not break, or the sign starts the next line. Code between backquotes is left alone. */
const NBSP = '\u00a0';
export const frenchSpaces = (text: string): string =>
  text
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 ? part : part.replace(/([\p{L}\p{N})\]}»”"'’%*_.…`]|^) (?=[?!:;»](?:$|[\s*_)<]))/gu, `$1${NBSP}`).replace(/« /g, `«${NBSP}`)))
    .join('');

/** Every text of a dictionary, and what its functions answer */
export function frenchTexts<T>(value: T): T {
  if (typeof value === 'string') return frenchSpaces(value) as T;
  if (typeof value === 'function') return ((...args: unknown[]) => {
    const answer: unknown = value(...args);
    return typeof answer === 'string' ? frenchSpaces(answer) : answer;
  }) as T;
  if (Array.isArray(value)) return value.map(frenchTexts) as T;
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, frenchTexts(item)])) as T;
  }
  return value;
}

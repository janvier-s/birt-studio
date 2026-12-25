type Rgb = [number, number, number];

const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const format = (rgb: Rgb) => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map((n) => {
    const c = n / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** From 1 (same) to 21 (black on white) */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** `part` from 0 (all `a`) to 1 (all `b`) */
export function mix(a: string, b: string, part: number): string {
  const [from, to] = [parse(a), parse(b)];
  return format(from.map((n, i) => n + (to[i] - n) * part) as Rgb);
}

/** The colour, moved toward `toward` until it can be read on `background`. */
export function readable(color: string, background: string, toward: '#000000' | '#ffffff', least: number): string {
  for (let part = 0; part < 1; part += 0.05) {
    const mixed = mix(color, toward, part);
    if (contrast(mixed, background) >= least) return mixed;
  }
  return toward;
}

/** The variables of index.css that follow the accent colour. `surface`: the background, when a theme changes it. */
export function accentVariables(accent: string, dark: boolean, surface?: string): Record<string, string> {
  if (!accent) return {};
  const background = surface ?? (dark ? '#121212' : '#ffffff');
  const toward = dark ? '#ffffff' : '#000000';
  return {
    '--primary': accent,
    '--primary-foreground': contrast(accent, '#ffffff') >= 4.5 ? '#ffffff' : contrast(accent, '#0a0a0a') >= 4.5 ? '#0a0a0a' : '#ffffff',
    '--ring': readable(accent, background, toward, 3),
    '--link': readable(accent, background, toward, 5),
  };
}

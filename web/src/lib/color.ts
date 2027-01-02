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
export function accentVariables(accent: string, dark: boolean, surface?: string, moreContrast = false, surfaces?: readonly string[]): Record<string, string> {
  if (!accent) return {};
  const background = surface ?? (dark ? '#121212' : '#ffffff');
  const toward = dark ? '#ffffff' : '#000000';
  // High contrast checks every surface a link or a ring may sit on
  const backs = moreContrast && surfaces?.length ? surfaces : [background];
  const readableOn = (least: number) => {
    if (backs.length === 1) return readable(accent, backs[0], toward, least);
    for (let part = 0; part < 1; part += 0.05) {
      const mixed = mix(accent, toward, part);
      if (backs.every((back) => contrast(mixed, back) >= least)) return mixed;
    }
    return toward;
  };
  // The text of a filled control: of white and of the near black, the one that is read best
  const bestOn = (fill: string) => (contrast(fill, '#ffffff') >= contrast(fill, '#0a0a0a') ? '#ffffff' : '#0a0a0a');
  let primary = accent;
  let on = bestOn(primary);
  // High contrast: a filled control reads at 7:1, and its edge is seen on the page (3:1).
  // The accent moves the little it needs to, toward the text of its mode.
  if (moreContrast && (contrast(primary, on) < 7 || backs.some((back) => contrast(primary, back) < 3))) {
    primary = toward;
    on = bestOn(primary);
    for (let part = 0; part <= 1; part += 0.05) {
      const fill = mix(accent, toward, part);
      const text = bestOn(fill);
      if (contrast(fill, text) >= 7 && backs.every((back) => contrast(fill, back) >= 3)) {
        primary = fill;
        on = text;
        break;
      }
    }
  }
  return {
    '--primary': primary,
    '--primary-foreground': on,
    '--ring': readableOn(moreContrast ? 7 : 3),
    '--link': readableOn(moreContrast ? 7 : 5),
  };
}

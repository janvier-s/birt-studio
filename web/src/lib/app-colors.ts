// The colours of the app that the user may replace, for each mode. Idea and rules adapted from Oleafly
// (src/lib/theme-customization.ts, commit fde5a8e), Copyright 2026 Prajwal Murthy and contributors, AGPL-3.0-or-later. Changed for BIRT Studio.
import { accentVariables, contrast, mix } from './color.ts';
import { THEMES, themeVariables, type Mode } from './themes.ts';

/** Names of the variables of index.css, without the dashes */
export const COLOR_NAMES = [
  'background', 'desk', 'raised', 'fill', 'selected', 'border', 'foreground', 'muted-foreground', 'primary', 'link',
  'success', 'warning', 'destructive', 'kind-layout', 'kind-text', 'kind-data', 'kind-media',
] as const;
export type ColorName = (typeof COLOR_NAMES)[number];
export type OwnColors = Readonly<Partial<Record<ColorName, string>>>;

/** The theme of BIRT Studio, as index.css has it */
export const BIRT_COLORS: Record<Mode, Record<ColorName, string>> = {
  light: {
    background: '#ffffff', desk: '#f5f5f5', raised: '#ffffff', fill: '#ececec', selected: '#e8e8e8', border: '#d9d9d9', foreground: '#0a0a0a', 'muted-foreground': '#646464',
    primary: '#195be3', link: '#1650c8', success: '#07703b', warning: '#9a4807', destructive: '#c5221f',
    'kind-layout': '#1650c8', 'kind-text': '#6d28d9', 'kind-data': '#0f766e', 'kind-media': '#a21caf',
  },
  dark: {
    background: '#0d0d0d', desk: '#0d0d0d', raised: '#121212', fill: '#222222', selected: '#2a2a2a', border: '#252525', foreground: '#fafafa', 'muted-foreground': '#9b9b9b',
    primary: '#195be3', link: '#7ea6ff', success: '#3ecf8e', warning: '#f5b352', destructive: '#ff7b72',
    'kind-layout': '#7ea6ff', 'kind-text': '#c4b5fd', 'kind-data': '#5eead4', 'kind-media': '#f0abfc',
  },
};

/** Stored text to colours. Unknown names and anything that is not `#rrggbb` are left out: the values go into CSS. */
export function parseColors<N extends string>(raw: string, names: readonly N[]): Readonly<Partial<Record<N, string>>> | undefined {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    const known = names.flatMap((name) => {
      const color = (value as Record<string, unknown>)[name];
      return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? [[name, color.toLowerCase()]] : [];
    });
    return Object.freeze(Object.fromEntries(known)) as Readonly<Partial<Record<N, string>>>;
  } catch {
    return undefined;
  }
}

/** Every variable to set on the page: the theme, then the accent, then the colours of the user. */
export function lookVariables(id: string, mode: Mode, accent: string, own: OwnColors, moreContrast = false): Record<string, string> {
  const theme = themeVariables(id, mode, moreContrast);
  const dark = mode === 'dark';
  // The theme of index.css has no entry in THEMES: in high contrast it still has its accent
  const base = accent || THEMES[mode][id]?.accent || (moreContrast ? BIRT_COLORS[mode].primary : '');
  // Every surface the accent may be drawn on: those of the theme, or those of index.css
  const surfaces = (['background', 'raised', 'desk', 'fill', 'selected'] as const).map((name) => theme[`--${name}`] ?? BIRT_COLORS[mode][name]);
  const vars: Record<string, string> = { ...theme, ...accentVariables(base, dark, theme['--fill'], moreContrast, surfaces) };
  for (const [name, color] of Object.entries(own)) vars[`--${name}`] = color;
  // What goes with a colour follows it
  if (own.raised) vars['--field'] = own.raised;
  if (own.border) vars['--border-soft'] = mix(vars['--background'] ?? BIRT_COLORS[mode].background, own.border, 0.6);
  if (own.primary) {
    const { '--primary-foreground': on, '--ring': ring } = accentVariables(own.primary, dark, vars['--fill'], moreContrast, surfaces);
    Object.assign(vars, { '--primary-foreground': on, '--ring': ring });
  }
  if (own.destructive) vars['--destructive-foreground'] = contrast(own.destructive, '#ffffff') >= contrast(own.destructive, '#0d0d0d') ? '#ffffff' : '#0d0d0d';
  return vars;
}

/** The colour on screen for a name, with or without what the user changed */
export const shownColor = (name: ColorName, vars: Record<string, string>, mode: Mode) => vars[`--${name}`] ?? BIRT_COLORS[mode][name];

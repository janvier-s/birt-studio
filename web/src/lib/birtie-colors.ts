// The colours of Birtie, the BIRT Studio frog. The user may replace four of them: the others follow.
import { mix } from './color.ts';

export const BIRTIE_NAMES = ['skin', 'eyes', 'ink', 'tongue'] as const;
export type BirtieName = (typeof BIRTIE_NAMES)[number];
export type BirtieColors = Readonly<Partial<Record<BirtieName, string>>>;

export const BIRTIE: Record<BirtieName, string> = { skin: '#2667f4', eyes: '#ffffff', ink: '#0f1a3a', tongue: '#f2708f' };

/** The Birties offered in one click: only the skin changes */
export const BIRTIE_PRESETS = [
  { id: 'blue', skin: BIRTIE.skin }, { id: 'green', skin: '#2f9e44' }, { id: 'purple', skin: '#7c4dff' },
  { id: 'pink', skin: '#e0529c' }, { id: 'orange', skin: '#e8710a' }, { id: 'red', skin: '#d93a3a' }, { id: 'grey', skin: '#64748b' },
] as const;
export type BirtiePreset = (typeof BIRTIE_PRESETS)[number]['id'];

/** Every colour of the drawing. Those of the approved Birtie are not computed. */
export function birtiePaint(own: BirtieColors) {
  const { skin, eyes, ink, tongue } = { ...BIRTIE, ...own };
  const shades = skin === BIRTIE.skin
    ? { dark: '#1552d6', light: '#508fff', feet: '#1342a0', throatIn: '#a3c6ff', throatOut: '#5f9aff' }
    : { dark: mix(skin, '#000000', 0.2), light: mix(skin, '#ffffff', 0.22), feet: mix(skin, '#000000', 0.42), throatIn: mix(skin, '#ffffff', 0.6), throatOut: mix(skin, '#ffffff', 0.3) };
  return { skin, eyes, ink, tongue, crease: tongue === BIRTIE.tongue ? '#c94a6b' : mix(tongue, '#000000', 0.2), ...shades };
}

/** What the canvas of mascot-draw.ts uses now. Changed by look.ts, which then sends BIRTIE_CHANGED. */
export const PAINT = birtiePaint({});
export const BIRTIE_CHANGED = 'birtie-changed';

/** For the splash and the icon, drawn with CSS: --birtie-skin and so on. None for the usual Birtie. */
export function paintBirtie(own: BirtieColors): Record<string, string> {
  const next = birtiePaint(own);
  if (JSON.stringify(next) !== JSON.stringify(PAINT)) {
    Object.assign(PAINT, next);
    globalThis.window?.dispatchEvent(new Event(BIRTIE_CHANGED));
  }
  return Object.keys(own).length ? Object.fromEntries(Object.entries(next).map(([name, color]) => [`--birtie-${name}`, color])) : {};
}

/** The page also runs in the tests, where there is no browser */
const platform = typeof navigator === 'undefined' ? '' : navigator.platform;
export const IS_MAC = /^(Mac|iP)/.test(platform);

const GLYPH: Record<string, string> = { Cmd: '⌘', Shift: '⇧', Alt: '⌥', Ctrl: '⌃', Enter: '↵', Delete: '⌫', Plus: '+' };

/** "Cmd+Shift+J" as this computer writes it: "⌘⇧J" on a Mac, "Ctrl+Shift+J" elsewhere */
export const keysText = (keys: string, mac = IS_MAC) =>
  keys.split(' ').map((chord) => (mac ? chord.split('+').map((key) => GLYPH[key] ?? key).join('') : chord.replace('Cmd', 'Ctrl').replace('Plus', '+'))).join(' ');

type Pressed = Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'> & { getModifierState?: (key: string) => boolean; isComposing?: boolean };

const NAMED: Record<string, string> = { Backspace: 'Delete', ' ': 'Space', '+': 'Plus' };
const LONE = ['Meta', 'Control', 'Alt', 'Shift', 'AltGraph', 'CapsLock', 'Fn', 'Dead', 'Process', 'Unidentified'];

/** What was pressed, written as "Cmd+Shift+J" on every computer: "Cmd" is Ctrl on Windows and Linux. Null for a modifier alone or a text being composed. */
export function chordOf(e: Pressed, mac = IS_MAC): string | null {
  // AltGr writes characters: Windows says Ctrl+Alt for it
  if (e.isComposing || e.getModifierState?.('AltGraph')) return null;
  const place = /^(?:Key([A-Z])|Digit(\d))$/.exec(e.code ?? '');
  // The letter written on the key, except where Alt or another alphabet gives something else. A digit is its key: a French keyboard needs Shift for it.
  const letter = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : place?.[1] && (e.altKey || /^\p{L}$/u.test(e.key)) ? place[1] : undefined;
  const digit = place?.[2];
  if (!letter && !digit && LONE.includes(e.key)) return null;
  const key = letter ?? digit ?? NAMED[e.key] ?? e.key;
  // Some keyboards need Shift for a sign such as "/"
  const sign = !letter && !digit && e.key.length === 1 && e.key !== ' ';
  return [
    (mac ? e.metaKey : e.ctrlKey) && 'Cmd',
    mac && e.ctrlKey && 'Ctrl',
    !mac && e.metaKey && 'Meta',
    e.altKey && 'Alt',
    e.shiftKey && !sign && 'Shift',
    key,
  ].filter(Boolean).join('+');
}

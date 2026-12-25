/** The page also runs in the tests, where there is no browser */
const platform = typeof navigator === 'undefined' ? '' : navigator.platform;
export const IS_MAC = /^(Mac|iP)/.test(platform);

const GLYPH: Record<string, string> = { Cmd: '⌘', Shift: '⇧', Alt: '⌥', Ctrl: '⌃', Enter: '↵', Delete: '⌫' };

/** "Cmd+Shift+J" as this computer writes it: "⌘⇧J" on a Mac, "Ctrl+Shift+J" elsewhere */
export const keysText = (keys: string, mac = IS_MAC) =>
  keys.split(' ').map((chord) => (mac ? chord.split('+').map((key) => GLYPH[key] ?? key).join('') : chord.replace('Cmd', 'Ctrl'))).join(' ');

import type { Messages } from '../i18n';
import { extraText } from './extra-text.ts';
import { chordOf, IS_MAC, keysText } from './keys.ts';
import { getSetting, useSetting } from './settings.ts';
import { workspaceFilesText } from './workspace-files-text.ts';

export type ShortcutPlace = 'everywhere' | 'visual' | 'code' | 'preview' | 'chat';
export const SHORTCUT_PLACES: ShortcutPlace[] = ['everywhere', 'visual', 'code', 'preview', 'chat'];

/** The keys the user can change, as BIRT Studio comes */
export const DEFAULT_KEYS = {
  save: ['everywhere', 'Cmd+S'],
  render: ['everywhere', 'Cmd+Enter'],
  undo: ['everywhere', 'Cmd+Z'],
  redo: ['everywhere', 'Cmd+Shift+Z'],
  searchAll: ['everywhere', 'Cmd+Shift+F'],
  copy: ['visual', 'Cmd+C'],
  cut: ['visual', 'Cmd+X'],
  paste: ['visual', 'Cmd+V'],
  duplicate: ['visual', 'Cmd+D'],
  rename: ['visual', 'F2'],
  remove: ['visual', 'Delete'],
  bold: ['visual', 'Cmd+B'],
  italic: ['visual', 'Cmd+I'],
  underline: ['visual', 'Cmd+U'],
  codeApply: ['code', 'Cmd+Enter'],
  codeFind: ['code', 'Cmd+F'],
  codeReplace: ['code', 'Cmd+Alt+F'],
  codeChangeAll: ['code', 'Cmd+F2'],
  codeRename: ['code', 'F2'],
  codeDefinition: ['code', 'F12'],
  codeUses: ['code', 'Shift+F12'],
  codeShowPreview: ['code', 'Cmd+Shift+J'],
  codeComment: ['code', 'Cmd+/'],
  codeUnfoldAll: ['code', 'Cmd+K Cmd+J'],
  sendToAi: ['code', 'Cmd+L'],
  searchPdf: ['preview', 'Cmd+F'],
  print: ['preview', 'Cmd+P'],
} as const satisfies Record<string, readonly [ShortcutPlace, string]>;

export type ShortcutId = keyof typeof DEFAULT_KEYS;
export const SHORTCUT_IDS = Object.keys(DEFAULT_KEYS) as ShortcutId[];
export type ChangedKeys = Readonly<Record<string, string>>;

const SIGNS = /^(?:Cmd\+|Ctrl\+|Meta\+|Alt\+|Shift\+)*(?:[^\s+]|F\d{1,2}|[A-Z][A-Za-z]+)$/;

export const defaultKeys = (id: ShortcutId): string => DEFAULT_KEYS[id][1];
/** The keys of an action now; empty when it has none */
export function keysOf(id: ShortcutId, changed: ChangedKeys = getSetting('shortcuts')): string {
  const own = Object.hasOwn(changed, id) ? changed[id] : undefined;
  return own === '' || (own !== undefined && SIGNS.test(own)) ? own : defaultKeys(id);
}

/** The code editor keeps the keys it is given: it passes these actions on to the page with this event */
export const PAGE_ACTION = 'birt-page-action';

/** The same, for a component: it is drawn again when the user changes them */
export function useKeys(): (id: ShortcutId) => string {
  const [changed] = useSetting('shortcuts');
  return (id) => keysOf(id, changed);
}

/** The action of these keys in a place: its own ones first, then those of everywhere */
export function actionFor(e: Parameters<typeof chordOf>[0], place: ShortcutPlace, changed: ChangedKeys = getSetting('shortcuts'), mac = IS_MAC): ShortcutId | null {
  const chord = chordOf(e, mac);
  if (!chord) return null;
  const at = (where: ShortcutPlace) => SHORTCUT_IDS.find((id) => DEFAULT_KEYS[id][0] === where && keysOf(id, changed) === chord);
  return at(place) ?? at('everywhere') ?? (chord === 'Cmd+Y' && keysOf('redo', changed) === defaultKeys('redo') ? 'redo' : null);
}

/** These keys did something in the code editor until the user moved them: it must not do it any more */
export function isFreedInCode(e: Parameters<typeof chordOf>[0], changed: ChangedKeys = getSetting('shortcuts'), mac = IS_MAC): boolean {
  const chord = chordOf(e, mac);
  return !!chord && SHORTCUT_IDS.some((id) => DEFAULT_KEYS[id][0] === 'code' && id !== 'codeApply' && keysOf(id, changed) !== defaultKeys(id) && defaultKeys(id).split(' ')[0] === chord)
    && !SHORTCUT_IDS.some((id) => DEFAULT_KEYS[id][0] === 'code' && keysOf(id, changed).split(' ')[0] === chord);
}

/** The browser or the computer keeps these for itself */
const SYSTEM = ['Cmd+W', 'Cmd+T', 'Cmd+N', 'Cmd+Q', 'Cmd+Shift+W', 'Cmd+Shift+T', 'Cmd+Shift+N', 'Cmd+Tab', 'Cmd+Space', 'Cmd+R', 'Cmd+0', 'Cmd+Plus', 'Cmd+-', 'Cmd+=', 'Alt+F4', 'F5', 'F11'];
const SYSTEM_MAC = ['Cmd+H', 'Cmd+M', 'Cmd+Alt+Escape'];
/** What the text of the code editor always needs */
const TEXT = ['Cmd+Enter', 'Cmd+A', 'Cmd+C', 'Cmd+X', 'Cmd+V', 'Cmd+Z', 'Cmd+Shift+Z'];

export type KeyProblem = { kind: 'plain' | 'system' | 'text' } | { kind: 'used'; by: ShortcutId[] };

/** Why these keys cannot be given to an action, or which other ones have them */
export function keyProblem(id: ShortcutId, keys: string, changed: ChangedKeys = getSetting('shortcuts'), mac = IS_MAC): KeyProblem | null {
  if (keys === defaultKeys(id) && SHORTCUT_IDS.every((other) => other === id || keysOf(other, changed) !== keys || defaultKeys(other) === keys)) return null;
  const place = DEFAULT_KEYS[id][0];
  const parts = keys.split('+');
  const key = parts.at(-1)!;
  const strong = parts.some((p) => p === 'Cmd' || p === 'Ctrl') || (parts.includes('Alt') && key.length > 1);
  if (parts.includes('Meta') || /^(Escape|Tab)$/.test(key) || !(strong || /^F\d{1,2}$/.test(key) || (keys === 'Delete' && place === 'visual'))) return { kind: 'plain' };
  if (SYSTEM.includes(keys) || (mac && SYSTEM_MAC.includes(keys))) return { kind: 'system' };
  if (place === 'code' && TEXT.includes(keys)) return { kind: 'text' };
  const by = SHORTCUT_IDS.filter((other) => {
    if (other === id) return false;
    const where = DEFAULT_KEYS[other][0];
    // "Cmd+K Cmd+J" starts with Cmd+K
    return (where === place || where === 'everywhere' || place === 'everywhere') && keysOf(other, changed).split(' ')[0] === keys;
  });
  return by.length ? { kind: 'used', by } : null;
}

/** Gives keys to an action, and takes them from those that had them */
export function giveKeys(id: ShortcutId, keys: string, from: readonly ShortcutId[] = [], changed: ChangedKeys = getSetting('shortcuts')): ChangedKeys {
  const next: Record<string, string> = { ...changed, [id]: keys };
  for (const other of from) next[other] = '';
  for (const one of SHORTCUT_IDS) if (next[one] === defaultKeys(one)) delete next[one];
  return next;
}

export interface ShortcutRow {
  place: ShortcutPlace;
  label: string;
  keys: string;
  /** Absent where the keys cannot be changed */
  id?: ShortcutId;
}

/** The names the menus and buttons of the app give to its actions */
export function shortcutLabels(t: Messages): Record<ShortcutId, string> {
  const own = t.shortcuts;
  return {
    save: t.save, render: t.render, undo: t.undo, redo: t.redo, searchAll: workspaceFilesText().searchAll,
    copy: t.copy, cut: extraText().cut, paste: t.paste, duplicate: t.duplicate, rename: t.rename, remove: own.remove, bold: t.fmt.bold, italic: t.fmt.italic, underline: t.fmt.underline,
    codeApply: t.codeApply, codeFind: t.codeFind, codeReplace: t.replace, codeChangeAll: t.codeChangeAll, codeRename: t.codeRename, codeDefinition: t.codeDefinition, codeUses: t.codeUses,
    codeShowPreview: t.codeShowPreview, codeComment: t.codeComment, codeUnfoldAll: t.codeUnfoldAll, sendToAi: t.sendToAi,
    searchPdf: own.searchPdf, print: t.pdfPrint,
  };
}

/** The keys of the app, as they are now */
export function shortcutList(t: Messages, changed: ChangedKeys = getSetting('shortcuts')): ShortcutRow[] {
  const own = t.shortcuts;
  const labels = shortcutLabels(t);
  const chat: [string, string][] = [[own.send, 'Enter'], [own.newLine, 'Shift+Enter'], [own.commands, '/']];
  return [
    ...SHORTCUT_IDS.map((id) => ({ id, place: DEFAULT_KEYS[id][0], label: labels[id], keys: keysOf(id, changed) })),
    ...chat.map(([label, keys]) => ({ place: 'chat' as const, label, keys })),
  ];
}

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** By action or by key, written "Cmd+S", "Ctrl+S" or as on the screen */
export function searchShortcuts<R extends { label: string; keys: string }>(rows: R[], query: string): R[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    const text = plain(`${r.label} ${r.keys} ${r.keys.replace(/Cmd/g, 'Ctrl')} ${keysText(r.keys)}`);
    return words.every((w) => text.includes(w));
  });
}

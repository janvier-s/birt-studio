import type { Messages } from '../i18n';
import { keysText } from './keys.ts';

export type ShortcutPlace = 'everywhere' | 'visual' | 'code' | 'preview' | 'chat';
export const SHORTCUT_PLACES: ShortcutPlace[] = ['everywhere', 'visual', 'code', 'preview', 'chat'];

/** The keys of the app, with the names its own menus and buttons give them */
export function shortcutList(t: Messages): { place: ShortcutPlace; label: string; keys: string }[] {
  const at = (place: ShortcutPlace, ...rows: [string, string][]) => rows.map(([label, keys]) => ({ place, label, keys }));
  const own = t.shortcuts;
  return [
    ...at('everywhere', [t.save, 'Cmd+S'], [t.render, 'Cmd+Enter'], [t.undo, 'Cmd+Z'], [t.redo, 'Cmd+Shift+Z']),
    ...at('visual', [t.copy, 'Cmd+C'], [t.paste, 'Cmd+V'], [t.duplicate, 'Cmd+D'], [t.rename, 'F2'], [own.remove, 'Delete'], [t.fmt.bold, 'Cmd+B'], [t.fmt.italic, 'Cmd+I'], [t.fmt.underline, 'Cmd+U']),
    ...at('code', [t.codeApply, 'Cmd+Enter'], [t.codeFind, 'Cmd+F'], [t.replace, 'Cmd+Alt+F'], [t.codeChangeAll, 'Cmd+F2'], [t.codeRename, 'F2'], [t.codeDefinition, 'F12'], [t.codeUses, 'Shift+F12'], [t.codeShowPreview, 'Cmd+Shift+J'], [t.codeComment, 'Cmd+/'], [t.codeUnfoldAll, 'Cmd+K Cmd+J'], [t.sendToAi, 'Cmd+L']),
    ...at('preview', [own.searchPdf, 'Cmd+F'], [t.pdfPrint, 'Cmd+P']),
    ...at('chat', [own.send, 'Enter'], [own.newLine, 'Shift+Enter'], [own.commands, '/']),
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

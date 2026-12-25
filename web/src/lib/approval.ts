import type { Approval, PermissionNote } from '../types';

// Characters that show nothing or turn the text around: a command could hide behind them
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]|[\u{e0000}-\u{e007f}]/gu;

export const visible = (text: string) =>
  text.replace(/\r\n/g, '\n').replace(HIDDEN, (c) => `[U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}]`);

/** One question can have several reasons: each is shown, the first gives the title. */
export const askKind = (a: Approval) => a.reasons[0]?.kind ?? 'change';

/** What must be agreed to each time cannot be part of "all of them". */
export const canAllowAll = (a: Approval) => a.reasons.length === 0;

export const targetText = (target: Approval['target']) =>
  target ? `${target.type} #${target.id}${target.name ? ` · ${visible(target.name)}` : ''}` : '';

/** The same action on the same element is one line, with a count. */
export function countNotes(notes: PermissionNote[]) {
  const lines = new Map<string, PermissionNote & { count: number }>();
  for (const n of notes) {
    const key = `${n.tool} ${n.target?.id ?? ''}`;
    const line = lines.get(key);
    if (line) line.count++;
    else lines.set(key, { ...n, count: 1 });
  }
  return [...lines.values()];
}

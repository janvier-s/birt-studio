// Commands typed at the start of a chat message. Chat commands are done by BIRT Studio itself; the others are requests
// written in advance (`aiRequests` in i18n) and sent to the agent.

interface Command {
  id: string;
  group: 'read' | 'change' | 'chat';
  /** Typed names, by language. Both work, whatever the language of the app */
  fr: string;
  en: string;
}

export const COMMANDS = [
  { id: 'explain', group: 'read', fr: 'expliquer', en: 'explain' },
  { id: 'check', group: 'read', fr: 'vérifier', en: 'check' },
  { id: 'axelor', group: 'read', fr: 'axelor', en: 'axelor' },
  { id: 'rename', group: 'change', fr: 'renommer', en: 'rename' },
  { id: 'formats', group: 'change', fr: 'formats', en: 'formats' },
  { id: 'translate', group: 'change', fr: 'traduire', en: 'translate' },
  { id: 'total', group: 'change', fr: 'total', en: 'total' },
  { id: 'style', group: 'change', fr: 'style', en: 'style' },
  { id: 'fix', group: 'change', fr: 'corriger', en: 'fix' },
  { id: 'ideas', group: 'chat', fr: 'idées', en: 'ideas' },
  { id: 'new', group: 'chat', fr: 'nouveau', en: 'new' },
  { id: 'clear', group: 'chat', fr: 'effacer', en: 'clear' },
  { id: 'history', group: 'chat', fr: 'historique', en: 'history' },
  { id: 'model', group: 'chat', fr: 'modèle', en: 'model' },
  { id: 'mode', group: 'chat', fr: 'mode', en: 'mode' },
  { id: 'help', group: 'chat', fr: 'aide', en: 'help' },
] as const satisfies readonly Command[];

export type CommandId = (typeof COMMANDS)[number]['id'];
export type RequestId = Extract<(typeof COMMANDS)[number], { group: 'read' | 'change' }>['id'];
export type ChatCommandId = Extract<(typeof COMMANDS)[number], { group: 'chat' }>['id'];
export type ChatMode = 'report' | 'help' | 'app';

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/**
 * Requests are about the report: not in Developer mode, and in Help mode only those that change nothing.
 * The ideas are about the report too.
 * `axelor`: off for a report that is not made for it.
 */
export const commandsFor = (mode: ChatMode, axelor = true) =>
  COMMANDS.filter((c) => (axelor || c.id !== 'axelor') && (mode !== 'app' || c.id !== 'ideas') && (c.group === 'chat' || mode === 'report' || (mode === 'help' && c.group === 'read')));

/** The command a message starts with and the text after it, or null for a normal message. */
export function parseCommand(text: string, mode: ChatMode = 'report', axelor = true): { id: CommandId; rest: string } | null {
  const [, typed, rest] = /^\/(\S+)\s*([\s\S]*)$/.exec(text.trim()) ?? [];
  if (!typed) return null;
  const name = plain(typed);
  const command = commandsFor(mode, axelor).find((c) => plain(c.fr) === name || c.en === name);
  // A chat command stands alone: "/new table" is a sentence for the agent
  return command && (command.group !== 'chat' || !rest) ? { id: command.id, rest: rest.trim() } : null;
}

/** The commands to list while a name is being typed at the start of the message. */
export function matchCommands(text: string, lang: 'fr' | 'en', mode: ChatMode = 'report', axelor = true) {
  const typed = /^\/(\S*)$/.exec(text)?.[1];
  if (typed === undefined) return [];
  const name = plain(typed);
  return commandsFor(mode, axelor).filter((c) => plain(c[lang]).startsWith(name));
}

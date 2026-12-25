/** Commands done by BIRT Studio itself: nothing is sent to the agent. A new one goes here, in `i18n` and in the panel. */
export const CHAT_COMMANDS = ['clear'] as const;

export type ChatCommand = (typeof CHAT_COMMANDS)[number];

/** The command a whole message stands for, or null for a normal message. */
export function parseCommand(text: string): ChatCommand | null {
  const typed = text.trim().toLowerCase();
  return CHAT_COMMANDS.find((c) => typed === `/${c}`) ?? null;
}

/** The commands to list while a name is being typed at the start of the message. */
export function matchCommands(text: string): ChatCommand[] {
  const typed = /^\/(\S*)$/.exec(text)?.[1].toLowerCase();
  return typed === undefined ? [] : CHAT_COMMANDS.filter((c) => c.startsWith(typed));
}

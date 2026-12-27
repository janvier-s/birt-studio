// What may be typed in the terminal for the user, and whether Enter follows.

export interface PendingCommand {
  command: string;
  /** Only a sign-in or an installation, asked for with its own button. Never a command of the AI or an example. */
  enter: boolean;
}

export const keysOf = ({ command, enter }: PendingCommand) => (enter ? `${command}\r` : command);

const SHELLS = new Set(['bash', 'sh', 'zsh', 'shell']);
/** A line break acts as Enter, and an invisible character hides what the command does */
const HIDDEN = /[\p{Cc}\p{Cf}]/u;

/** The command to type, or null when it can only be copied. Windows runs PowerShell, and the AI writes for the others. */
export function typeable(lang: string, code: string, windows: boolean): string | null {
  const command = code.trim();
  if (windows || !SHELLS.has(lang) || !command || command.endsWith('\\') || HIDDEN.test(command)) return null;
  return command;
}

/** zsh, fish and a recent bash turn on "bracketed paste" when they start to wait for a command */
export const atPrompt = (output: string) => output.includes('\x1b[?2004h');

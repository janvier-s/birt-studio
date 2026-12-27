// A sign-in or an installation runs in the terminal of BIRT Studio when it is on, else in the computer's.
// A command of the AI or an example is only typed there: the user presses Enter.
import { api } from '../api';
import type { PendingCommand } from './terminal-command';

export const RUN_EVENT = 'birt-run-command';
let pending: PendingCommand | null = null;

export const hasCommand = () => pending !== null;
export function takeCommand(): PendingCommand | null {
  const command = pending;
  pending = null;
  return command;
}

function queue(command: PendingCommand) {
  pending = command;
  window.dispatchEvent(new Event(RUN_EVENT));
}

export const onWindows = () => navigator.userAgent.includes('Windows');

export const typeInTerminal = (command: string) => queue({ command, enter: false });

export async function openForAgent(provider: string, action: 'login' | 'install' = 'login') {
  // Windows keeps its own window: the commands are written for its scripts, not for PowerShell
  const inApp = !onWindows() && (await api.terminal().then((x) => x.on, () => false));
  const res = await api.chatOpenTerminal(provider, action, inApp);
  if (!inApp) return res;
  queue({ command: res.command, enter: true });
  return { ...res, opened: true };
}

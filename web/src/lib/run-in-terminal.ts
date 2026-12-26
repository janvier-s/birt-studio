// A sign-in or an installation runs in the terminal of BIRT Studio when it is on, else in the computer's.
import { api } from '../api';

export const RUN_EVENT = 'birt-run-command';
let pending: string | null = null;

export const hasCommand = () => pending !== null;
export function takeCommand(): string | null {
  const command = pending;
  pending = null;
  return command;
}

export async function openForAgent(provider: string, action: 'login' | 'install' = 'login') {
  // Windows keeps its own window: the commands are written for its scripts, not for PowerShell
  const inApp = !navigator.userAgent.includes('Windows') && (await api.terminal().then((x) => x.on, () => false));
  const res = await api.chatOpenTerminal(provider, action, inApp);
  if (!inApp) return res;
  pending = res.command;
  window.dispatchEvent(new Event(RUN_EVENT));
  return { ...res, opened: true };
}

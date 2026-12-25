import { useSyncExternalStore } from 'react';

export type LogLevel = 'info' | 'warning' | 'error';
export interface LogEntry { id: number; at: number; level: LogLevel; text: string; detail?: string }

/** What happened since the page was opened. Kept in memory only: it may name files, queries or values of the BIRT. */
const MAX = 300;
let entries: readonly LogEntry[] = [];
let last = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export function logEvent(level: LogLevel, text: string, detail?: string) {
  // A server that is down answers the same thing every few seconds: one line, with the latest time
  if (entries[0]?.level === level && entries[0].text === text && entries[0].detail === detail) entries = entries.slice(1);
  entries = [{ id: ++last, at: Date.now(), level, text: text.slice(0, 2000), detail: detail?.slice(0, 4000) }, ...entries].slice(0, MAX);
  tell();
}
export const logEntries = () => entries;
export function clearLog() {
  entries = [];
  tell();
}
export const useLog = () => useSyncExternalStore((listener) => { listeners.add(listener); return () => void listeners.delete(listener); }, logEntries);

/** Without what belongs to the user: addresses, paths, quoted texts, queries, e-mails and long numbers */
export function maskLog(text: string): string {
  return text
    .replace(/\b(select|insert|update|delete|with|create|alter|drop)\s[\s\S]*/gi, '[SQL]')
    .replace(/\b[a-z][a-z0-9+.-]*:(?:[a-z0-9]+:)*\/\/\S+|\bjdbc:\S+/gi, '[address]')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[e-mail]')
    .replace(/"[^"\n]*"|'[^'\n]*'|«[^»\n]*»|“[^”\n]*”/g, '[text]')
    .replace(/(?:[a-z]:\\|~?\/)[^\n:,;()]*/gi, '[path]')
    .replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '[address]')
    .replace(/\d{5,}/g, '[number]');
}

export const logText = (list: readonly LogEntry[]) =>
  list.map((e) => `${new Date(e.at).toISOString()} ${e.level} ${maskLog(e.text)}${e.detail ? `\n  ${maskLog(e.detail)}` : ''}`).join('\n');

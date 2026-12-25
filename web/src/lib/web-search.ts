// The web for one message of the chat. The server decides what the agent then sees (server/ai-web.mjs): here, only what
// the page shows and asks.
import type { ChatMessage } from '../types';

export type WebChoice = 'yes' | 'structure' | 'no' | 'unknown' | 'other';
export interface WebAnswer {
  answer: WebChoice;
  rule: string;
}
export const WEB_CHOICES: WebChoice[] = ['yes', 'structure', 'no', 'unknown', 'other'];

/** What the agent sees while it searches */
export const shareOf = (choice: WebChoice) => (choice === 'no' ? 'all' : choice === 'structure' ? 'structure' : 'question');

/** The request to send again with the web: the AI has just asked for the globe, and nothing else is being written. */
export function requestToRepeat(messages: ChatMessage[], input: string, pointedAt: number): ChatMessage | null {
  if (messages.at(-1)?.webMark !== 'wanted' || input.trim() || pointedAt > 0) return null;
  return messages.filter((m) => m.role === 'user').at(-1) ?? null;
}

/** For the links of what was opened: the address without what comes before the site. */
export function pageName(url: string): string {
  try {
    const { hostname, pathname } = new URL(url);
    return `${hostname}${pathname === '/' ? '' : pathname}`;
  } catch {
    return url;
  }
}

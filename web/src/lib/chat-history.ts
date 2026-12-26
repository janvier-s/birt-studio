// Earlier conversations of the AI chat, kept in this browser only.
import type { ChatMessage } from '../types';
import type { ChatMode } from './slash-commands';

export interface Conversation {
  id: string;
  title: string;
  /** Name of the report that was open */
  report: string;
  /** Chat, Help or Developer */
  mode?: ChatMode;
  /** Last message, in ms */
  updated: number;
  pinned?: boolean;
  messages: ChatMessage[];
}

const KEY = 'birt-studio-ai-history';
const MAX_CONVERSATIONS = 60;
const MAX_MESSAGES = 60;
/** The browser gives about 5 million characters to the whole app */
const MAX_SIZE = 2_000_000;

const byDate = (a: Conversation, b: Conversation) => b.updated - a.updated;

/** Drops the oldest until the list fits; the pinned ones go last. */
export function prune(list: readonly Conversation[], maxSize = MAX_SIZE): Conversation[] {
  const ranked = [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || byDate(a, b)).slice(0, MAX_CONVERSATIONS);
  let size = 0;
  return ranked.filter((c) => (size += JSON.stringify(c).length) <= maxSize).sort(byDate);
}

/** Adds the conversation, or replaces what it was. An empty one is not kept. */
export function remember(list: readonly Conversation[], now: Omit<Conversation, 'title' | 'pinned'>): Conversation[] {
  const first = now.messages.find((m) => m.role === 'user');
  if (!first) return [...list];
  const old = list.find((c) => c.id === now.id);
  const messages = now.messages.slice(-MAX_MESSAGES).map(({ status, approvals, phase, ...m }) => m);
  const title = old?.title ?? first.content.replace(/\s+/g, ' ').slice(0, 80);
  // Opening an old conversation does not make it a recent one
  const same = old && old.messages.length === messages.length && old.messages.at(-1)?.id === messages.at(-1)?.id;
  const next = { ...now, messages, title, report: old?.report || now.report, updated: same ? old.updated : now.updated, ...(old?.pinned && { pinned: true }) };
  return prune([next, ...list.filter((c) => c.id !== now.id)]);
}

export const togglePin = (list: readonly Conversation[], id: string) => list.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c));
export const forget = (list: readonly Conversation[], id: string) => list.filter((c) => c.id !== id);

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Every word in the title, the report or a message */
export function searchHistory(list: readonly Conversation[], query: string): Conversation[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...list];
  return list.filter((c) => {
    const text = plain([c.title, c.report, ...c.messages.map((m) => m.content)].join(' '));
    return words.every((w) => text.includes(w));
  });
}

export type Period = 'pinned' | 'today' | 'yesterday' | 'older';

export function byPeriod(list: readonly Conversation[], now = new Date()): [Period, Conversation[]][] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const periodOf = (c: Conversation): Period => (c.pinned ? 'pinned' : c.updated >= today ? 'today' : c.updated >= yesterday ? 'yesterday' : 'older');
  return (['pinned', 'today', 'yesterday', 'older'] as const)
    .map((p): [Period, Conversation[]] => [p, list.filter((c) => periodOf(c) === p).sort(byDate)])
    .filter(([, found]) => found.length > 0);
}

export function loadHistory(): Conversation[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((c) => typeof c?.id === 'string' && typeof c.title === 'string' && Array.isArray(c.messages)) : [];
  } catch {
    return [];
  }
}

export function saveHistory(list: readonly Conversation[]): void {
  // A full storage: fewer conversations, rather than none
  for (const size of [MAX_SIZE, MAX_SIZE / 4, MAX_SIZE / 20]) {
    try {
      return localStorage.setItem(KEY, JSON.stringify(prune(list, size)));
    } catch {
      // Tried again, smaller
    }
  }
}

export const HISTORY_CLEARED = 'birt-studio-history-cleared';

/** Every conversation, the one on screen included. */
export function clearHistory() {
  saveHistory([]);
  for (const key of Object.keys(sessionStorage)) if (key.startsWith('birt-studio-ai-messages')) sessionStorage.removeItem(key);
  window.dispatchEvent(new Event(HISTORY_CLEARED));
}

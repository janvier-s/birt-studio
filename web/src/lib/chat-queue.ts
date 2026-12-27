// Messages written while the AI answers: they wait, one list per tab, and leave one by one after each answer.
import { useSyncExternalStore } from 'react';
import type { ReadyFile } from './chat-files';
import type { ChatRef } from './chat-refs';

export interface QueuedMessage {
  id: string;
  text: string;
  refs: ChatRef[];
  files: ReadyFile[];
  /** Asked with the web on */
  web?: boolean;
}

export interface ChatQueue {
  items: readonly QueuedMessage[];
  /** Nothing leaves by itself: the user stopped the answer, or it failed */
  paused: boolean;
}

export type ChatQueues = Readonly<Record<string, ChatQueue>>;

export const EMPTY_QUEUE: ChatQueue = { items: [], paused: false };

export const queueOf = (all: ChatQueues, tab: string): ChatQueue => all[tab] ?? EMPTY_QUEUE;

/** An empty queue is forgotten, its pause with it */
function put(all: ChatQueues, tab: string, queue: ChatQueue): ChatQueues {
  if (queue.items.length) return { ...all, [tab]: queue };
  const { [tab]: _, ...rest } = all;
  return rest;
}

export function enqueue(all: ChatQueues, tab: string, message: QueuedMessage): ChatQueues {
  const { items, paused } = queueOf(all, tab);
  return put(all, tab, { items: [...items, message], paused });
}

/** The next message to send. While the queue is paused there is none. */
export function dequeue(all: ChatQueues, tab: string): { next: QueuedMessage | null; all: ChatQueues } {
  const { items, paused } = queueOf(all, tab);
  if (paused || !items.length) return { next: null, all };
  return { next: items[0], all: put(all, tab, { items: items.slice(1), paused }) };
}

/** Takes one message out */
export function take(all: ChatQueues, tab: string, id: string): { taken: QueuedMessage | null; all: ChatQueues } {
  const { items, paused } = queueOf(all, tab);
  const taken = items.find((m) => m.id === id) ?? null;
  return { taken, all: taken ? put(all, tab, { items: items.filter((m) => m !== taken), paused }) : all };
}

/** Other words for a message that waits, in its place. Its references and files stay. */
export function reword(all: ChatQueues, tab: string, id: string, text: string): ChatQueues {
  const { items, paused } = queueOf(all, tab);
  const said = text.trim();
  if (!said || !items.some((m) => m.id === id && m.text !== said)) return all;
  return put(all, tab, { items: items.map((m) => (m.id === id ? { ...m, text: said } : m)), paused });
}

export const cancel = (all: ChatQueues, tab: string, id: string): ChatQueues => take(all, tab, id).all;

/** A message that could not leave goes back to the front, and nothing follows it */
export function putBack(all: ChatQueues, tab: string, message: QueuedMessage): ChatQueues {
  return put(all, tab, { items: [message, ...queueOf(all, tab).items], paused: true });
}

export function move(all: ChatQueues, tab: string, id: string, by: 1 | -1): ChatQueues {
  const { items, paused } = queueOf(all, tab);
  const from = items.findIndex((m) => m.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= items.length) return all;
  const next = [...items];
  [next[from], next[to]] = [next[to], next[from]];
  return put(all, tab, { items: next, paused });
}

/** The user stopped the answer: the messages stay, and wait for them */
export const pause = (all: ChatQueues, tab: string): ChatQueues => put(all, tab, { ...queueOf(all, tab), paused: true });
export const resume = (all: ChatQueues, tab: string): ChatQueues => put(all, tab, { ...queueOf(all, tab), paused: false });
export const clearQueue = (all: ChatQueues, tab: string): ChatQueues => put(all, tab, EMPTY_QUEUE);

// ---- The queues of this page. Read at once by the end of an answer, before React draws again. ----

const KEY = 'birt-studio-ai-queues';
const listeners = new Set<() => void>();
let queues: ChatQueues | null = null;

/** After a reload nothing leaves by itself: the answer it was waiting for is gone. The files are too large to be kept. */
export function readQueues(saved: string | null): ChatQueues {
  try {
    const all = JSON.parse(saved || '{}') as Record<string, { items?: Partial<QueuedMessage>[] }>;
    return Object.entries(all).reduce<ChatQueues>((kept, [tab, queue]) => put(kept, tab, {
      items: (queue.items ?? []).flatMap((m) => (typeof m.id === 'string' && typeof m.text === 'string' ? [{ id: m.id, text: m.text, refs: Array.isArray(m.refs) ? m.refs : [], files: [], ...(m.web && { web: true }) }] : [])),
      paused: true,
    }), {});
  } catch {
    return {};
  }
}

export const writeQueues = (all: ChatQueues): string => JSON.stringify(all, (key, value) => (key === 'files' || key === 'picture' ? undefined : value));

export function chatQueues(): ChatQueues {
  return (queues ??= readQueues(globalThis.sessionStorage?.getItem(KEY) ?? null));
}

export function setQueues(next: ChatQueues) {
  if (next === chatQueues()) return;
  queues = next;
  try {
    sessionStorage.setItem(KEY, writeQueues(next));
  } catch {
    // No room: the queue lives until the page is closed
  }
  for (const told of listeners) told();
}

function subscribe(changed: () => void) {
  listeners.add(changed);
  return () => void listeners.delete(changed);
}

export const useChatQueue = (tab: string): ChatQueue => useSyncExternalStore(subscribe, () => queueOf(chatQueues(), tab));

// The tabs of the AI panel. What each holds stays in this window, so that a reload finds it again.
import type { Conversation } from './chat-history';
import type { ChatMode } from './slash-commands';

export interface ChatTab {
  id: string;
  mode: ChatMode;
}
export interface ChatTabs {
  tabs: ChatTab[];
  active: string;
}
/** The latest messages of a tab, for the others */
export interface TabNews {
  title: string;
  busy: boolean;
  chatId: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
}
export type OtherChat = { title: string; mode: ChatMode; messages: TabNews['messages'] };

export const MAX_TABS = 6;
const KEY = 'birt-studio-ai-tabs';
const MODES: readonly string[] = ['report', 'help', 'app'];
type Kept = 'messages' | 'input' | 'refs' | 'conversation';
const KEPT: Kept[] = ['messages', 'input', 'refs', 'conversation'];

/** The first tab uses the names from before the tabs */
const FIRST = 'first';
export const tabKey = (what: Kept, tab: string) => `birt-studio-ai-${what}${tab === FIRST ? '' : `:${tab}`}`;

export function readTabs(): ChatTabs {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null') as ChatTabs | null;
    const tabs = saved?.tabs.filter((x) => typeof x.id === 'string' && MODES.includes(x.mode)).slice(0, MAX_TABS) ?? [];
    if (tabs.length) return { tabs, active: tabs.some((x) => x.id === saved!.active) ? saved!.active : tabs[0].id };
  } catch {
    // Nothing kept, or not readable
  }
  return { tabs: [{ id: FIRST, mode: 'report' }], active: FIRST };
}

export const saveTabs = (state: ChatTabs) => sessionStorage.setItem(KEY, JSON.stringify(state));

/** The next one takes its place. There is always one tab. */
export function closeTab({ tabs, active }: ChatTabs, id: string): ChatTabs {
  const at = tabs.findIndex((x) => x.id === id);
  if (at < 0) return { tabs, active };
  for (const what of KEPT) sessionStorage.removeItem(tabKey(what, id));
  const left = tabs.filter((x) => x.id !== id);
  if (!left.length) left.push({ id: crypto.randomUUID(), mode: 'report' });
  return { tabs: left, active: active === id ? left[Math.min(at, left.length - 1)].id : active };
}

/** The same name twice gets a number: "Chat", "Chat 2" */
export function numbered(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return n === 1 ? name : `${name} ${n}`;
  });
}

/** An earlier conversation, for a new tab */
export function seedTab(id: string, c: Conversation) {
  sessionStorage.setItem(tabKey('messages', id), JSON.stringify(c.messages));
  sessionStorage.setItem(tabKey('conversation', id), c.id);
}

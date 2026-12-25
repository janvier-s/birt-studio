// Pure helpers for the agent / model selectors of the AI panel.
import type { ChatModelOption, ChatProvider, ChatSource } from '../types';

const PROVIDER_NAMES: Record<string, string> = {
  'opencode-go': 'OpenCode Go',
  opencode: 'OpenCode',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
  mistral: 'Mistral',
  mistralai: 'Mistral',
  anthropic: 'Anthropic',
  google: 'Google',
  deepseek: 'DeepSeek',
};

const providerName = (group: string) => PROVIDER_NAMES[group] || group;

/** Name stored with an answer, so that a later model change does not rename it. */
export function answerAuthor(prov: ChatProvider | null, providerId: string, model: string): string {
  const id = model || prov?.defaultModel || '';
  const modelLabel = prov?.models.find((m) => m.id === id)?.label || id;
  return [prov?.label || providerId, modelLabel].filter(Boolean).join(' · ');
}

export function filterModels(
  models: ChatModelOption[],
  { source, query = '', selected }: { source?: ChatSource; query?: string; selected?: string },
): ChatModelOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return models.filter((m) => {
    if (source && m.source !== source) return false;
    if (m.id === selected) return true;
    const text = `${m.label} ${m.id} ${m.group || ''}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export function groupModels(models: ChatModelOption[]) {
  const groups = new Map<string, ChatModelOption[]>();
  const ungrouped: ChatModelOption[] = [];
  for (const m of models) {
    if (!m.group) {
      ungrouped.push(m);
      continue;
    }
    const name = providerName(m.group);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(m);
  }
  return { ungrouped, groups: Array.from(groups.entries()) };
}

export function sourceOf(models: ChatModelOption[], id: string): ChatSource | undefined {
  if (!id) return undefined;
  return models.find((m) => m.id === id)?.source || (id.startsWith('opencode-go/') ? 'go' : 'api');
}

/** Agents in the user's order; those not listed keep their place after them. */
export function orderAgents<T extends { id: string }>(agents: readonly T[], order: readonly string[]): T[] {
  const rank = (a: T) => {
    const i = order.indexOf(a.id);
    return i < 0 ? order.length : i;
  };
  return [...agents].sort((a, b) => rank(a) - rank(b));
}

/** For the settings cards: the installed agents first, each part in the user's order. */
export function installedFirst<T extends { available: boolean }>(agents: readonly T[]): T[] {
  return [...agents].sort((a, b) => Number(b.available) - Number(a.available));
}

/** Agents of the chat menu. The one in use is never hidden. */
export function visibleAgents<T extends { id: string }>(agents: readonly T[], hidden: readonly string[], current?: string): T[] {
  return agents.filter((a) => a.id === current || !hidden.includes(a.id));
}

/** The new hidden list after the "Afficher dans le chat" switch. */
export function setAgentShown(hidden: readonly string[], id: string, shown: boolean, current?: string): string[] {
  const rest = hidden.filter((x) => x !== id);
  return shown || id === current ? rest : [...rest, id];
}

/** What is stored for a star: two agents may offer a model with the same id. */
export const favoriteKey = (agent: string, model: string) => `${agent}:${model}`;

export function toggleFavorite(favorites: readonly string[], agent: string, model: string): string[] {
  const key = favoriteKey(agent, model);
  return favorites.includes(key) ? favorites.filter((f) => f !== key) : [...favorites, key];
}

/** Starred models apart from the others. A star on a model no longer offered shows nothing and is kept. */
export function splitFavorites(models: readonly ChatModelOption[], agent: string, favorites: readonly string[]) {
  const starred = new Set(favorites);
  const isStarred = (m: ChatModelOption) => starred.has(favoriteKey(agent, m.id));
  return { favorites: models.filter(isStarred), others: models.filter((m) => !isStarred(m)) };
}

/** `recommended` is the order sent by the server. */
export function sortModels(models: readonly ChatModelOption[], sort: 'recommended' | 'name'): ChatModelOption[] {
  if (sort !== 'name') return [...models];
  return [...models].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));
}

/** An agent that can answer inside the panel, free of charge if possible. */
export function inlineAlternative(providers: ChatProvider[]): { provider: string; model: string } | null {
  const usable = providers.filter((p) => p.available && !p.terminalOnly && !p.hidden);
  const sources = usable.find((p) => p.id === 'opencode')?.sources;
  const model = sources?.free.defaultModel || sources?.go.defaultModel;
  if (model) return { provider: 'opencode', model };
  const other = usable.find((p) => p.id !== 'opencode');
  return other ? { provider: other.id, model: '' } : null;
}

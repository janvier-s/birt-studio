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

/** An agent that can answer inside the panel, free of charge if possible. */
export function inlineAlternative(providers: ChatProvider[]): { provider: string; model: string } | null {
  const usable = providers.filter((p) => p.available && !p.terminalOnly);
  const sources = usable.find((p) => p.id === 'opencode')?.sources;
  const model = sources?.free.defaultModel || sources?.go.defaultModel;
  if (model) return { provider: 'opencode', model };
  const other = usable.find((p) => p.id !== 'opencode');
  return other ? { provider: other.id, model: '' } : null;
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Cpu, RefreshCw, Send, Sparkles, Square, Terminal, Trash2, Wand2 } from 'lucide-react';
import { api } from '../api';
import type { ChatMessage, ChatModelOption, ChatProvider, ElementInspector } from '../types';
import type { Lang, Messages } from '../i18n';

interface Props {
  inspector: ElementInspector | null;
  lang: Lang;
  t: Messages;
}

export function AiChatPanel({ inspector, lang, t }: Props) {
  const [providers, setProviders] = useState<ChatProvider[]>([]);
  const [provider, setProvider] = useState<string>('claude');
  const [model, setModel] = useState<string>('');
  const [customModelMode, setCustomModelMode] = useState(false);
  const [effort, setEffort] = useState<string>('');
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [mcpCmd, setMcpCmd] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeProvider = providers.find((p) => p.id === provider) || null;
  const activeModelObj = activeProvider?.models.find((m) => m.id === model) || null;

  // Dynamic efforts: if the selected model specifies its own valid efforts (e.g. Antigravity), use those;
  // otherwise fall back to the provider-level effort levels.
  const availableEfforts = useMemo(() => {
    if (!activeProvider) return [];
    if (activeModelObj && Array.isArray(activeModelObj.efforts)) {
      return activeModelObj.efforts;
    }
    return activeProvider.efforts || [];
  }, [activeProvider, activeModelObj]);

  // Group models by provider prefix when `group` is present (OpenCode, Kilo Code)
  const groupedModels = useMemo(() => {
    const models = activeProvider?.models || [];
    const hasGroups = models.some((m) => m.group);
    if (!hasGroups) return { ungrouped: models, groups: [] as [string, ChatModelOption[]][] };
    const map = new Map<string, ChatModelOption[]>();
    const ungrouped: ChatModelOption[] = [];
    for (const m of models) {
      if (m.group) {
        if (!map.has(m.group)) map.set(m.group, []);
        map.get(m.group)!.push(m);
      } else {
        ungrouped.push(m);
      }
    }
    return { ungrouped, groups: Array.from(map.entries()) };
  }, [activeProvider]);

  function loadProviderPrefs(id: string, list: ChatProvider[]) {
    const prov = list.find((p) => p.id === id);
    const stored = localStorage.getItem(`birt-studio-ai-model:${id}`);
    const savedModel = stored || (prov?.defaultModel || '');
    const savedEffort = localStorage.getItem(`birt-studio-ai-effort:${id}`) || '';
    const matchModel = prov?.models.find((m) => m.id === savedModel);
    setModel(savedModel);
    setCustomModelMode(Boolean(savedModel && prov && prov.models.length > 0 && !matchModel));
    const validEfforts = matchModel?.efforts ?? prov?.efforts ?? [];
    setEffort(validEfforts.includes(savedEffort) ? savedEffort : '');
  }

  async function fetchProviders(refresh = false) {
    if (refresh) setRefreshingModels(true);
    try {
      const res = await api.chatProviders(refresh);
      setProviders(res.providers);
      setMcpCmd(res.mcpCommand);
      if (!refresh) {
        const saved = localStorage.getItem('birt-studio-ai-provider');
        const match = res.providers.find((p) => p.id === saved && p.available);
        const avail = match || res.providers.find((p) => p.available);
        const chosen = avail?.id || 'claude';
        setProvider(chosen);
        loadProviderPrefs(chosen, res.providers);
      } else {
        loadProviderPrefs(provider, res.providers);
      }
    } catch {
      // ignore
    } finally {
      if (refresh) setRefreshingModels(false);
    }
  }

  useEffect(() => {
    fetchProviders(false);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function changeProvider(id: string) {
    setProvider(id);
    localStorage.setItem('birt-studio-ai-provider', id);
    loadProviderPrefs(id, providers);
  }

  function changeModel(val: string) {
    setModel(val);
    localStorage.setItem(`birt-studio-ai-model:${provider}`, val);
    const nextModelObj = activeProvider?.models.find((m) => m.id === val);
    const nextEfforts = nextModelObj?.efforts ?? activeProvider?.efforts ?? [];
    if (effort && !nextEfforts.includes(effort)) {
      setEffort('');
      localStorage.setItem(`birt-studio-ai-effort:${provider}`, '');
    }
  }

  function changeEffort(val: string) {
    setEffort(val);
    localStorage.setItem(`birt-studio-ai-effort:${provider}`, val);
  }

  async function send(textOverride?: string) {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || streaming) return;
    setInput('');

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: prompt };
    const assistantId = crypto.randomUUID();
    const activeLabel = activeProvider?.label || provider;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      status: `${activeLabel}...`,
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantMsg]);
    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          provider,
          model: model.trim() || undefined,
          effort: availableEfforts.length > 0 && effort ? effort : undefined,
          lang,
          message: prompt,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!res.body) throw new Error('No response stream');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split('\n\n');
        buf = events.pop() || '';
        for (const rawEvent of events) {
          const lines = rawEvent.split('\n');
          const evType = lines.find((l) => l.startsWith('event:'))?.slice(6).trim();
          const dataStr = lines.find((l) => l.startsWith('data:'))?.slice(5).trim();
          if (!dataStr) continue;
          const payload = JSON.parse(dataStr);
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantId) return m;
              if (evType === 'status') return { ...m, status: payload.text };
              if (evType === 'chunk') return { ...m, status: undefined, content: m.content + payload.text };
              if (evType === 'error') return { ...m, status: undefined, error: payload.message };
              if (evType === 'done') return { ...m, status: undefined };
              return m;
            }),
          );
        }
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, status: undefined } : m)),
        );
      } else {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, status: undefined, error: e.message } : m)),
        );
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  }

  function stopStreaming() {
    abortRef.current?.abort();
  }

  function clearChat() {
    abortRef.current?.abort();
    setMessages([]);
  }

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-950 min-w-0">
      {/* Header */}
      <div className="flex items-center justify-between px-2.5 h-9 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 shrink-0 gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
          {t.aiChat}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => fetchProviders(true)}
            disabled={refreshingModels}
            className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 shrink-0"
            title={t.aiRefreshModels}
          >
            <RefreshCw className={`w-3 h-3 ${refreshingModels ? 'animate-spin' : ''}`} />
          </button>
          {messages.length > 0 && (
            <button
              onClick={clearChat}
              className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 shrink-0"
              title={t.aiClear}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Unified Agent / Model / Effort Selector Bar */}
      <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-900/50 shrink-0">
        {/* Agent */}
        <select
          value={provider}
          onChange={(e) => changeProvider(e.target.value)}
          title={t.aiAgent}
          className="px-2 py-0.5 text-[11px] font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 max-w-[140px]"
        >
          {providers.map((p) => (
            <option key={p.id} value={p.id} disabled={!p.available}>
              {p.label} {p.available ? '' : t.notInstalled}
            </option>
          ))}
        </select>

        {/* Model */}
        {activeProvider && activeProvider.id !== 'freebuff' && (
          customModelMode || activeProvider.models.length === 0 ? (
            <div className="flex items-center gap-1 flex-1 min-w-[110px]">
              <input
                type="text"
                value={model}
                onChange={(e) => changeModel(e.target.value)}
                placeholder={t.aiModelDefault}
                title={t.aiModel}
                className="flex-1 min-w-0 px-2 py-0.5 text-[11px] font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 placeholder:text-slate-400"
              />
              {activeProvider.models.length > 0 && (
                <button
                  onClick={() => {
                    setCustomModelMode(false);
                    if (!activeProvider.models.some((m) => m.id === model)) changeModel('');
                  }}
                  className="px-1.5 py-0.5 text-[10px] rounded border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 shrink-0"
                  title={t.aiModel}
                >
                  ▾
                </button>
              )}
            </div>
          ) : (
            <select
              value={model}
              onChange={(e) => {
                if (e.target.value === '__custom__') {
                  setCustomModelMode(true);
                  changeModel('');
                } else {
                  changeModel(e.target.value);
                }
              }}
              title={t.aiModel}
              className="flex-1 min-w-[115px] px-2 py-0.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 truncate"
            >
              <option value="">{t.aiModelDefault}</option>
              {groupedModels.ungrouped.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
              {groupedModels.groups.map(([grp, items]) => (
                <optgroup key={grp} label={grp}>
                  {items.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
              ))}
              <option value="__custom__">{t.aiModelCustom}</option>
            </select>
          )
        )}

        {/* Effort */}
        {availableEfforts.length > 0 && (
          <select
            value={effort}
            onChange={(e) => changeEffort(e.target.value)}
            title={t.aiEffort}
            className="px-2 py-0.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 shrink-0 max-w-[105px]"
          >
            <option value="">{t.aiEffortDefault}</option>
            {availableEfforts.map((ef) => (
              <option key={ef} value={ef}>
                {ef}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Context + Auto-rename quick button */}
      <div className="flex items-center justify-between px-2.5 py-1 text-[11px] border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/30 text-slate-500 dark:text-slate-400 shrink-0 gap-2">
        <span className="truncate">
          {t.context}:{' '}
          <strong className="text-slate-800 dark:text-slate-200">
            {inspector
              ? `${inspector.type}${inspector.displayLabel || inspector.name ? ` · ${inspector.displayLabel || inspector.name}` : ''} #${inspector.id}`
              : t.reportRoot}
          </strong>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => send(t.aiQuick2)}
            disabled={streaming}
            className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border border-violet-300 dark:border-violet-700/70 bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/60 disabled:opacity-40 transition"
            title={t.aiQuick2}
          >
            <Wand2 className="w-2.5 h-2.5" />
            {t.aiAutoRenameBtn}
          </button>
          <span
            className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"
            title={`MCP: ${mcpCmd}`}
          >
            <Cpu className="w-3 h-3" />
            {t.mcpLive}
          </span>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {messages.length === 0 && (
          <div className="space-y-2.5 text-slate-600 dark:text-slate-400 pt-2">
            <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-300 font-medium">
              <Terminal className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              {t.aiIntroTitle}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">{t.aiIntroDesc}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[t.aiQuick1, t.aiQuick2, t.aiQuick3, t.aiQuick4].map((q) => (
                <button
                  key={q}
                  onClick={() => send(q)}
                  className="text-left px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-violet-500/50 hover:text-slate-900 dark:hover:text-slate-200 transition"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg px-2.5 py-2 ${
              m.role === 'user'
                ? 'bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/30 text-slate-900 dark:text-slate-100 ml-4'
                : 'bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 mr-2'
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 mb-1">
              {m.role === 'assistant' && <Bot className="w-3 h-3 text-violet-600 dark:text-violet-400" />}
              <span>{m.role === 'user' ? t.you : activeProvider?.label || provider}</span>
            </div>
            {m.status && <div className="text-[11px] text-violet-600 dark:text-violet-300 animate-pulse">{m.status}</div>}
            {m.content && <div className="whitespace-pre-wrap leading-relaxed break-words">{m.content}</div>}
            {m.error && (
              <div className="mt-1 text-[11px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 p-1.5 rounded border border-red-200 dark:border-red-800/60">
                {m.error}
              </div>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <div className="p-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 shrink-0">
        <div className="flex items-end gap-1.5">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={t.aiPlaceholder}
            className="flex-1 resize-none px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
          />
          {streaming ? (
            <button
              onClick={stopStreaming}
              className="p-2 rounded bg-red-600 hover:bg-red-500 text-white"
              title={t.aiStop}
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              onClick={() => send()}
              disabled={!input.trim()}
              className="p-2 rounded bg-violet-600 hover:bg-violet-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 text-white"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

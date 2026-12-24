import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Cpu,
  FileText,
  HelpCircle,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Undo2,
  Wand2,
  Wifi,
  Wrench,
} from 'lucide-react';
import { api } from '../api';
import { answerAuthor, filterModels, groupModels, inlineAlternative, sourceOf } from '../lib/ai-models';
import type {
  AppChanges,
  ChatMessage,
  ChatProvider,
  ChatSource,
  ChatTestResult,
  ElementInspector,
} from '../types';
import type { Lang, Messages } from '../i18n';

interface Props {
  inspector: ElementInspector | null;
  lang: Lang;
  t: Messages;
  /** Text to add to the message box; `id` tells two identical requests apart */
  insert: { id: number; text: string } | null;
  onInserted: () => void;
}

type AiChatMode = 'report' | 'help' | 'app';

function getInitialAiMode(): AiChatMode {
  try {
    const saved = localStorage.getItem('birt-studio-ai-mode');
    if (saved === 'report' || saved === 'help' || saved === 'app') return saved;
  } catch {
    // ignore
  }
  return 'report';
}

const SOURCES: ChatSource[] = ['go', 'free', 'api'];
// Above this many models, a text filter is shown
const FILTER_FROM = 40;

const STATUS_BUTTON =
  'flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-violet-500';

const MESSAGES_KEY = 'birt-studio-ai-messages';
// The unsent message survives closing the panel
const INPUT_KEY = 'birt-studio-ai-input';

// Editing BIRT Studio itself can reload the page, so the conversation survives a reload
function getInitialMessages(): ChatMessage[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(MESSAGES_KEY) || '[]');
    return Array.isArray(saved) ? saved.map((m: ChatMessage) => ({ ...m, status: undefined })) : [];
  } catch {
    return [];
  }
}

export function AiChatPanel({ inspector, lang, t, insert, onInserted }: Props) {
  const [mode, setMode] = useState<AiChatMode>(getInitialAiMode);
  const [providers, setProviders] = useState<ChatProvider[]>([]);
  const [provider, setProvider] = useState<string>('claude');
  const [model, setModel] = useState<string>('');
  const [source, setSource] = useState<ChatSource>('go');
  const [modelQuery, setModelQuery] = useState('');
  const [terminal, setTerminal] = useState<{ action: 'chat' | 'login'; opened: boolean; command: string } | null>(null);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [effort, setEffort] = useState<string>('');
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [mcpCmd, setMcpCmd] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>(getInitialMessages);
  const [input, setInput] = useState(() => sessionStorage.getItem(INPUT_KEY) || '');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const insertedRef = useRef(0);
  const [streaming, setStreaming] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const turnIdRef = useRef<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ChatTestResult | null>(null);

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

  const sourceInfo = activeProvider?.sources?.[source];
  const sourceModels = useMemo(
    () => filterModels(activeProvider?.models || [], { source: activeProvider?.sources && source }),
    [activeProvider, source],
  );
  const groupedModels = useMemo(
    () => groupModels(filterModels(sourceModels, { query: modelQuery, selected: model })),
    [sourceModels, modelQuery, model],
  );
  const setupHint = activeProvider?.sources ? sourceInfo?.hint : activeProvider?.setupHint;
  // Never let OpenCode choose by itself: it could pick a billed model
  const canSend = Boolean(activeProvider && !activeProvider.terminalOnly && (!activeProvider.sources || model.trim()));
  const offerSignIn =
    (setupHint && source !== 'free') || (testResult && !testResult.ok && ['auth', 'other'].includes(testResult.kind || ''));
  const alternative = activeProvider?.terminalOnly ? inlineAlternative(providers) : null;
  const alternativeProvider = providers.find((p) => p.id === alternative?.provider) || null;

  function loadProviderPrefs(id: string, list: ChatProvider[], wantedSource?: ChatSource) {
    const prov = list.find((p) => p.id === id);
    let savedModel = localStorage.getItem(`birt-studio-ai-model:${id}`) || prov?.defaultModel || '';
    if (prov?.sources) {
      const last = sourceOf(prov.models, savedModel);
      const next = wantedSource || (localStorage.getItem('birt-studio-ai-source') as ChatSource | null) || last || 'go';
      const candidates = [last === next ? savedModel : '', localStorage.getItem(`birt-studio-ai-model:${id}:${next}`) || ''];
      savedModel =
        candidates.find((c) => prov.models.some((m) => m.id === c && m.source === next)) || prov.sources[next].defaultModel;
      setSource(next);
    }
    setModelQuery('');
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
    sessionStorage.setItem(MESSAGES_KEY, JSON.stringify(messages.slice(-40)));
  }, [messages]);

  useEffect(() => {
    sessionStorage.setItem(INPUT_KEY, input);
  }, [input]);

  useEffect(() => {
    if (!insert || insertedRef.current === insert.id) return;
    insertedRef.current = insert.id;
    setInput((typed) => `${typed}${typed && !/\s$/.test(typed) ? ' ' : ''}${insert.text} `);
    onInserted();
    // Once the new text is in the box, so that typing goes on after it
    requestAnimationFrame(() => {
      const box = inputRef.current;
      box?.focus();
      box?.setSelectionRange(box.value.length, box.value.length);
    });
  }, [insert, onInserted]);

  function patchMessage(id: string, patch: (m: ChatMessage) => Partial<ChatMessage>) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)));
  }

  // The page reloaded during an "Edit App" turn: collect its result once the agent is done
  useEffect(() => {
    for (const m of messages) {
      if (!m.awaitingChanges || !m.turnId) continue;
      patchMessage(m.id, () => ({ status: '...' }));
      api
        .chatAppChanges(m.turnId)
        .then((changes) => patchMessage(m.id, () => ({ changes, awaitingChanges: false, status: undefined })))
        .catch(() => patchMessage(m.id, () => ({ awaitingChanges: false, status: undefined })));
    }
  }, []);

  async function testConnection() {
    setTesting(true);
    clearStatus();
    try {
      const res = await api.chatTest({ provider, model: model.trim() || undefined, effort: effort || undefined, lang });
      setTestResult(res);
    } catch (e: any) {
      setTestResult({ ok: false, error: e.message });
    } finally {
      setTesting(false);
    }
  }

  async function rollback(m: ChatMessage) {
    if (!m.changes) return;
    try {
      const res = await api.chatAppRollback(m.changes.turnId);
      patchMessage(m.id, () => ({ rollback: res, error: undefined }));
    } catch (e: any) {
      patchMessage(m.id, () => ({ error: e.message }));
    }
  }

  function changeMode(next: AiChatMode) {
    setMode(next);
    localStorage.setItem('birt-studio-ai-mode', next);
  }

  function clearStatus() {
    setTestResult(null);
    setTerminal(null);
  }

  function changeProvider(id: string) {
    clearStatus();
    setProvider(id);
    localStorage.setItem('birt-studio-ai-provider', id);
    loadProviderPrefs(id, providers);
  }

  function changeSource(next: ChatSource) {
    clearStatus();
    localStorage.setItem('birt-studio-ai-source', next);
    loadProviderPrefs(provider, providers, next);
  }

  // From a terminal-only agent to one that answers in this panel
  function switchToAlternative() {
    if (!alternative || !alternativeProvider) return;
    const next = sourceOf(alternativeProvider.models, alternative.model);
    if (alternativeProvider.sources && next) {
      localStorage.setItem('birt-studio-ai-source', next);
      localStorage.setItem(`birt-studio-ai-model:${alternative.provider}`, alternative.model);
    }
    changeProvider(alternative.provider);
  }

  async function openTerminal(action: 'chat' | 'login') {
    try {
      const res = await api.chatOpenTerminal(provider, action);
      setTestResult(null);
      setTerminal({ action, opened: res.opened, command: res.command });
    } catch (e: any) {
      setTestResult({ ok: false, error: e.message });
    }
  }

  function changeModel(val: string) {
    clearStatus();
    setModel(val);
    localStorage.setItem(`birt-studio-ai-model:${provider}`, val);
    if (activeProvider?.sources) localStorage.setItem(`birt-studio-ai-model:${provider}:${source}`, val);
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
    if (!prompt || streaming || !canSend) return;
    setInput('');

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: prompt };
    const assistantId = crypto.randomUUID();
    const author = answerAuthor(activeProvider, provider, model.trim());
    const turnId = crypto.randomUUID();
    turnIdRef.current = turnId;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      turnId,
      awaitingChanges: mode === 'app',
      role: 'assistant',
      author,
      content: '',
      status: `${author}...`,
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantMsg]);
    setStreaming(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          turnId,
          provider,
          model: model.trim() || undefined,
          effort: availableEfforts.length > 0 && effort ? effort : undefined,
          lang,
          mode,
          message: prompt,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `HTTP ${res.status}`);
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
          patchMessage(assistantId, (m) => {
            if (evType === 'status') return { status: payload.text };
            if (evType === 'chunk') return { status: undefined, content: m.content + payload.text };
            if (evType === 'error') return { status: undefined, error: payload.message };
            if (evType === 'app-changes') return { changes: payload, awaitingChanges: false };
            if (evType === 'done') return { status: undefined };
            return {};
          });
        }
      }
    } catch (e: any) {
      patchMessage(assistantId, () => ({ status: undefined, error: e.message, awaitingChanges: false }));
    } finally {
      turnIdRef.current = null;
      setStreaming(false);
    }
  }

  // The server ends the stream itself once the CLI has exited
  async function stopStreaming() {
    if (turnIdRef.current) await api.chatStop(turnIdRef.current).catch(() => {});
  }

  function clearChat() {
    stopStreaming();
    setMessages([]);
  }

  const modeIntroTitle =
    mode === 'help' ? t.aiHelpIntroTitle : mode === 'app' ? t.aiAppIntroTitle : t.aiIntroTitle;
  const modeIntroDesc =
    mode === 'help' ? t.aiHelpIntroDesc : mode === 'app' ? t.aiAppIntroDesc : t.aiIntroDesc;
  const modePlaceholder =
    mode === 'help' ? t.aiHelpPlaceholder : mode === 'app' ? t.aiAppPlaceholder : t.aiPlaceholder;
  const modeQuickPrompts =
    mode === 'help'
      ? [t.aiHelpQuick1, t.aiHelpQuick2, t.aiHelpQuick3, t.aiHelpQuick4]
      : mode === 'app'
        ? [t.aiAppQuick1, t.aiAppQuick2, t.aiAppQuick3, t.aiAppQuick4]
        : [t.aiQuick1, t.aiQuick2, t.aiQuick3, t.aiQuick4];

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-950 min-w-0">
      {/* Header */}
      <div className="flex items-center justify-between px-2.5 h-9 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 shrink-0 gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
          {t.aiChat}
          {mode === 'app' && (
            <span className="px-1.5 py-0.2 text-[10px] font-semibold rounded bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
              {t.aiModeApp}
            </span>
          )}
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

      {/* 3-Mode Segmented Control: Report | Help | Edit App */}
      <div className="px-2.5 py-1.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/60 shrink-0">
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'report', label: t.aiModeReport, icon: FileText },
              { id: 'help', label: t.aiModeHelp, icon: HelpCircle },
              { id: 'app', label: t.aiModeApp, icon: Wrench },
            ] as { id: AiChatMode; label: string; icon: typeof FileText }[]
          ).map(({ id, label, icon: Icon }) => {
            const active = mode === id;
            const activeClass =
              id === 'app'
                ? 'bg-amber-100 dark:bg-amber-950/90 text-amber-900 dark:text-amber-200 font-semibold shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-sm';
            return (
              <button
                key={id}
                type="button"
                onClick={() => changeMode(id)}
                className={`flex items-center justify-center gap-1 py-1 px-1.5 text-[11px] rounded-md transition truncate ${
                  active
                    ? activeClass
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`w-3 h-3 shrink-0 ${
                    id === 'app' && active
                      ? 'text-amber-600 dark:text-amber-400'
                      : id === 'help' && active
                        ? 'text-sky-600 dark:text-sky-400'
                        : active
                          ? 'text-violet-600 dark:text-violet-400'
                          : ''
                  }`}
                />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* App Self-Edit Mode Warning Banner */}
      {mode === 'app' && (
        <div className="flex items-start gap-1.5 px-2.5 py-1.5 text-[11px] bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="leading-snug">
            <strong className="mr-1">{t.aiModeAppBadge}:</strong>
            <span>{t.aiModeAppDesc}</span>
          </div>
        </div>
      )}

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

        {/* OpenCode source */}
        {activeProvider?.sources && (
          <select
            value={source}
            onChange={(e) => changeSource(e.target.value as ChatSource)}
            title={source === 'api' ? t.aiSourceApiTitle : t.aiSource}
            className="px-2 py-0.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 max-w-[235px]"
          >
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {{ go: t.aiSourceGo, free: t.aiSourceFree, api: t.aiSourceApi }[s]} · {activeProvider.sources![s].count}
              </option>
            ))}
          </select>
        )}

        {/* Model */}
        {!customModelMode && sourceModels.length > FILTER_FROM && (
          <input
            type="search"
            value={modelQuery}
            onChange={(e) => setModelQuery(e.target.value)}
            placeholder={t.aiFilterModels.replace('{n}', String(sourceModels.length))}
            aria-label={t.aiFilterModels.replace('{n}', String(sourceModels.length))}
            className="w-[125px] px-2 py-0.5 text-[11px] bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 placeholder:text-slate-400"
          />
        )}
        {setupHint ? (
          <span className="flex-1 min-w-[115px] px-2 py-0.5 text-[11px] italic text-slate-500">{t.aiNoModels}</span>
        ) : activeProvider && !activeProvider.terminalOnly && (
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
                    if (!sourceModels.some((m) => m.id === model)) changeModel(sourceInfo?.defaultModel || '');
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
              <option value="" disabled={Boolean(activeProvider.sources)} hidden={Boolean(activeProvider.sources && model)}>
                {activeProvider.sources ? t.aiPickModel : t.aiModelDefault}
              </option>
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

        {activeProvider?.available && !activeProvider.terminalOnly && (
          <button
            type="button"
            onClick={testConnection}
            disabled={testing || streaming || !canSend}
            title={t.aiTestTitle}
            className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-violet-500 disabled:opacity-50 shrink-0"
          >
            <Wifi className={`w-3 h-3 ${testing ? 'animate-pulse' : ''}`} />
            {testing ? t.aiTesting : t.aiTest}
          </button>
        )}
      </div>

      {/* Connection status: setup hint or last test result */}
      {(setupHint || testResult || terminal || activeProvider?.terminalOnly) && (
        <div
          role="status"
          className={`px-2.5 py-1.5 text-[11px] leading-snug border-b shrink-0 whitespace-pre-wrap ${
            testResult?.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
          }`}
        >
          {testResult?.ok
            ? t.aiTestOk
                .replace('{model}', activeModelObj?.label || model || activeProvider?.label || provider)
                .replace('{s}', ((testResult.ms || 0) / 1000).toFixed(1))
            : [
                activeProvider?.terminalOnly && t.aiTerminalOnly.replace('{agent}', activeProvider.label),
                testResult && `${t.aiTestFailed} : ${testResult.error || ''}`,
                (testResult?.setupHint || setupHint)?.[lang],
                terminal &&
                  (!terminal.opened
                    ? `${t.aiRunCommand}\n${terminal.command}`
                    : terminal.action === 'login'
                      ? t.aiOpenedLogin
                      : t.aiOpenedChat.replace('{agent}', activeProvider?.label || provider)),
              ]
                .filter(Boolean)
                .join('\n')}
          <div className="flex flex-wrap gap-1.5 mt-1 empty:hidden">
            {activeProvider?.terminalOnly && (
              <button type="button" onClick={() => openTerminal('chat')} className={STATUS_BUTTON}>
                <Terminal className="w-3 h-3" />
                {t.aiOpenInTerminal.replace('{agent}', activeProvider.label)}
              </button>
            )}
            {alternative && (
              <button type="button" onClick={switchToAlternative} className={STATUS_BUTTON}>
                <Bot className="w-3 h-3" />
                {t.aiAnswerHereWith.replace(
                  '{agent}',
                  answerAuthor(alternativeProvider, alternative.provider, alternative.model),
                )}
              </button>
            )}
            {offerSignIn && (
              <button type="button" onClick={() => openTerminal('login')} className={STATUS_BUTTON}>
                <Terminal className="w-3 h-3" />
                {t.aiSignIn}
              </button>
            )}
          </div>
        </div>
      )}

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
          {mode === 'report' && (
            <button
              onClick={() => send(t.aiQuick2)}
              disabled={streaming || !canSend}
              className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded border border-violet-300 dark:border-violet-700/70 bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/60 disabled:opacity-40 transition"
              title={t.aiQuick2}
            >
              <Wand2 className="w-2.5 h-2.5" />
              {t.aiAutoRenameBtn}
            </button>
          )}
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
              <Terminal
                className={`w-3.5 h-3.5 ${
                  mode === 'app'
                    ? 'text-amber-600 dark:text-amber-400'
                    : mode === 'help'
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-violet-600 dark:text-violet-400'
                }`}
              />
              {modeIntroTitle}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">{modeIntroDesc}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {modeQuickPrompts.map((q) => (
                <button
                  key={q}
                  onClick={() => send(q)}
                  disabled={!canSend}
                  className="disabled:opacity-50 text-left px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-violet-500/50 hover:text-slate-900 dark:hover:text-slate-200 transition"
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
              <span>{m.role === 'user' ? t.you : m.author || t.aiAssistant}</span>
            </div>
            {m.status && <div className="text-[11px] text-violet-600 dark:text-violet-300 animate-pulse">{m.status}</div>}
            {m.content && <div className="whitespace-pre-wrap leading-relaxed break-words">{m.content}</div>}
            {m.error && (
              <div className="mt-1 text-[11px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 p-1.5 rounded border border-red-200 dark:border-red-800/60">
                {m.error}
              </div>
            )}
            {m.changes && <AppChangesCard message={m} changes={m.changes} t={t} onRollback={() => rollback(m)} />}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <div className="p-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 shrink-0">
        <div className="flex items-end gap-1.5">
          <textarea
            ref={inputRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={modePlaceholder}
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
              disabled={!input.trim() || !canSend}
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

function AppChangesCard({
  message,
  changes,
  t,
  onRollback,
}: {
  message: ChatMessage;
  changes: AppChanges;
  t: Messages;
  onRollback: () => void;
}) {
  if (changes.error) return <div className="mt-1.5 text-[11px] text-red-700 dark:text-red-300">{changes.error}</div>;
  if (changes.files.length === 0) {
    return <div className="mt-1.5 text-[11px] text-slate-500">{t.aiChangesNone}</div>;
  }
  const { rollback } = message;
  return (
    <div className="mt-2 rounded border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-950 text-[11px]">
      <div className="flex items-center justify-between gap-2 px-2 py-1 border-b border-amber-200 dark:border-amber-900">
        <strong>{t.aiChangesTitle.replace('{n}', String(changes.files.length))}</strong>
        {!rollback && (
          <button
            type="button"
            onClick={onRollback}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 hover:border-red-500 hover:text-red-600"
          >
            <Undo2 className="w-3 h-3" />
            {t.aiRollback}
          </button>
        )}
      </div>
      <ul className="px-2 py-1 font-mono text-[10px] max-h-40 overflow-y-auto">
        {changes.files.map((f) => (
          <li key={f.path} className="flex gap-2">
            <span className="w-2 shrink-0">{f.status}</span>
            <span className="truncate" title={f.path}>
              {f.path}
            </span>
            <span className="ml-auto shrink-0">
              <span className="text-emerald-600">+{f.additions || 0}</span>{' '}
              <span className="text-red-600">-{f.deletions || 0}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="px-2 py-1 border-t border-amber-200 dark:border-amber-900 space-y-0.5 text-slate-600 dark:text-slate-400">
        {rollback ? (
          <>
            <div>{t.aiRollbackDone.replace('{n}', String(rollback.restored.length))}</div>
            {rollback.conflicts.length > 0 && (
              <div className="text-amber-700 dark:text-amber-300">
                {t.aiRollbackConflicts} {rollback.conflicts.join(', ')}
              </div>
            )}
          </>
        ) : (
          <>
            {changes.areas.web && <div>{t.aiChangesWeb}</div>}
            {changes.areas.server && <div>{t.aiChangesServer}</div>}
            {changes.areas.daemon && <div>{t.aiChangesDaemon}</div>}
          </>
        )}
      </div>
    </div>
  );
}

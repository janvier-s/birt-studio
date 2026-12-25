import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { Menu, type MenuEntry } from './ui/menu';
import { cn, FOCUS_RING } from '../lib/cn';
import {
  AlertTriangle,
  ArrowUp,
  Bot,
  CheckCircle2,
  ChevronDown,
  Code,
  Cpu,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Tag,
  Terminal,
  Eraser,
  Undo2,
  Compass,
  Gauge,
  Shield,
  SlidersHorizontal,
  Wand2,
  X,
  Wifi,
} from 'lucide-react';
import { api } from '../api';
import { answerAuthor, filterModels, groupModels, inlineAlternative, sourceOf } from '../lib/ai-models';
import { ApprovalCard, PermissionList } from './ApprovalCard';
import type {
  AiLevel,
  AiSettings,
  AppChanges,
  ApprovalDecision,
  ChatMessage,
  ChatProvider,
  ChatSource,
  ChatTestResult,
  ElementInspector,
} from '../types';
import type { Lang, Messages } from '../i18n';
import { addRef, readRefs, withRefs, type ChatRef } from '../lib/chat-refs';
import { matchCommands, parseCommand, type ChatCommand } from '../lib/slash-commands';

interface Props {
  /** The selected element was taken out of the chat */
  whole: boolean;
  /** Takes it out; absent when no element is selected */
  onWhole?: () => void;
  inspector: ElementInspector | null;
  lang: Lang;
  t: Messages;
  /** What to point the next message at; `id` tells two identical requests apart */
  insert: { id: number; ref: ChatRef } | null;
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

const LEVELS: AiLevel[] = ['read', 'ask', 'apply'];
// Until the bridge has answered: the least
const NO_SETTINGS: AiSettings = { reportLevel: 'read', externalLevel: 'read', appMode: false };

const SOURCES: ChatSource[] = ['go', 'free', 'api'];
// Above this many models, a text filter is shown
const FILTER_FROM = 40;

const INPUT =
  'h-7 min-w-0 rounded-control border border-border bg-field px-2 text-dense text-foreground placeholder:text-muted-foreground';

/** A picker of the message box: a button that says what it holds, and a menu that opens upward. */
function PickMenu({ icon, label, title, entries, className }: {
  icon?: ReactNode;
  label: string;
  title: string;
  entries: MenuEntry[];
  className?: string;
}) {
  return (
    <Menu
      side="top"
      align="start"
      entries={entries}
      trigger={
        <Button variant="ghost" size="sm" title={title} aria-label={title} className={cn('min-w-0 shrink gap-1 px-1.5', className)}>
          {icon}
          <span className="truncate">{label}</span>
        </Button>
      }
    />
  );
}

const MESSAGES_KEY = 'birt-studio-ai-messages';
// The unsent message survives closing the panel
const INPUT_KEY = 'birt-studio-ai-input';
const REFS_KEY = 'birt-studio-ai-refs';

// Editing BIRT Studio itself can reload the page, so the conversation survives a reload
function getInitialMessages(): ChatMessage[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(MESSAGES_KEY) || '[]');
    return Array.isArray(saved) ? saved.map((m: ChatMessage) => ({ ...m, status: undefined, approvals: undefined })) : [];
  } catch {
    return [];
  }
}

/** What a message points at. Without `onRemove`, it is already sent. */
function RefTags({ refs, t, onRemove }: { refs: ChatRef[]; t: Messages; onRemove?: (ref: ChatRef) => void }) {
  return (
    <ul aria-label={t.aiRefs} className="flex flex-wrap gap-1.5">
      {refs.map((ref) => (
        <li key={ref.text} title={ref.text} className={cn('flex h-7 min-w-0 items-center gap-1.5 rounded-card bg-fill pl-2 text-dense text-foreground', onRemove ? 'pr-0.5' : 'pr-2')}>
          {ref.kind === 'code' ? <Code aria-hidden className="size-3.5 shrink-0 text-link" /> : <Tag aria-hidden className="size-3.5 shrink-0 text-link" />}
          <span className="truncate">{ref.label}</span>
          {onRemove && (
            <IconButton label={`${t.aiRefRemove} ${ref.label}`} className="size-6 shrink-0" onClick={() => onRemove(ref)}>
              <X aria-hidden />
            </IconButton>
          )}
        </li>
      ))}
    </ul>
  );
}

export function AiChatPanel({ whole, onWhole, inspector, lang, t, insert, onInserted }: Props) {
  const [chosenMode, setMode] = useState<AiChatMode>(getInitialAiMode);
  const [settings, setSettings] = useState<AiSettings>(NO_SETTINGS);
  // Developer mode is off until it is turned on in the menu
  const mode: AiChatMode = chosenMode === 'app' && !settings.appMode ? 'report' : chosenMode;
  const [providers, setProviders] = useState<ChatProvider[]>([]);
  const [provider, setProvider] = useState<string>('claude');
  const [model, setModel] = useState<string>('');
  const [source, setSource] = useState<ChatSource>('go');
  const [modelQuery, setModelQuery] = useState('');
  const [terminal, setTerminal] = useState<{ opened: boolean; command: string } | null>(null);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [effort, setEffort] = useState<string>('');
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [mcpCmd, setMcpCmd] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>(getInitialMessages);
  const [input, setInput] = useState(() => sessionStorage.getItem(INPUT_KEY) || '');
  const [refs, setRefs] = useState<ChatRef[]>(() => readRefs(sessionStorage.getItem(REFS_KEY)));
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [picked, setPicked] = useState(0);
  const [listClosed, setListClosed] = useState(false);
  const commands = listClosed ? [] : matchCommands(input);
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
  const wrongAgent = mode === 'app' && activeProvider != null && !activeProvider.appMode;
  const hiddenReason = activeProvider?.available ? activeProvider.hidden?.[lang] : undefined;
  const canSend = Boolean(
    activeProvider?.available && !hiddenReason && !wrongAgent && !activeProvider.terminalOnly && (!activeProvider.sources || model.trim()),
  );
  const offerSignIn =
    (setupHint && source !== 'free') || (testResult && !testResult.ok && ['auth', 'other'].includes(testResult.kind || ''));
  const alternative = hiddenReason || activeProvider?.terminalOnly ? inlineAlternative(providers) : null;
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
        const match = res.providers.find((p) => p.id === saved && p.available && !p.hidden);
        const avail = match || res.providers.find((p) => p.available && !p.hidden);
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
    api.aiSettings().then(setSettings).catch(() => {});
  }, []);

  async function saveSettings(change: Partial<Omit<AiSettings, 'problem'>>) {
    try {
      setSettings(await api.saveAiSettings(change));
    } catch (e: any) {
      setTestResult({ ok: false, error: e.message });
    }
  }

  function answerApproval(messageId: string, id: string, decision: ApprovalDecision) {
    // The answer of the bridge removes the card; a question already gone is removed here
    api.chatApprove(id, decision).catch(() => {}).finally(() => dropApproval(messageId, id));
  }

  const dropApproval = (messageId: string, id: string) =>
    patchMessage(messageId, (m) => ({ approvals: m.approvals?.filter((a) => a.id !== id) }));

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
    sessionStorage.setItem(MESSAGES_KEY, JSON.stringify(messages.slice(-40)));
  }, [messages]);

  useEffect(() => {
    sessionStorage.setItem(INPUT_KEY, input);
  }, [input]);

  useEffect(() => {
    sessionStorage.setItem(REFS_KEY, JSON.stringify(refs));
  }, [refs]);

  useEffect(() => {
    if (!insert || insertedRef.current === insert.id) return;
    insertedRef.current = insert.id;
    setRefs((prev) => addRef(prev, insert.ref));
    onInserted();
    requestAnimationFrame(() => {
      const box = inputRef.current;
      box?.focus();
      box?.setSelectionRange(box.value.length, box.value.length);
    });
  }, [insert, onInserted]);

  function patchMessage(id: string, patch: (m: ChatMessage) => Partial<ChatMessage>) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)));
  }

  // The page reloaded during a Developer turn: collect its result once the agent is done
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

  async function openTerminal() {
    try {
      const res = await api.chatOpenTerminal(provider);
      setTestResult(null);
      setTerminal({ opened: res.opened, command: res.command });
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

  // A chat command is done here, also while an answer is coming: nothing goes to the agent
  function runCommand(command: ChatCommand) {
    setInput('');
    const run: Record<ChatCommand, () => void> = {
      clear: () => {
        clearChat();
        clearStatus();
      },
    };
    run[command]();
  }

  async function send(textOverride?: string) {
    const prompt = (textOverride ?? input).trim();
    const command = parseCommand(prompt);
    if (command) return runCommand(command);
    if (!prompt || streaming || !canSend) return;
    // A ready-made request leaves what is being written alone
    const sentRefs = textOverride === undefined ? refs : [];
    setInput('');
    if (sentRefs.length) setRefs([]);

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: prompt, ...(sentRefs.length && { refs: sentRefs }) };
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
          message: withRefs(prompt, sentRefs),
          history: nextHistory.map((m) => ({ role: m.role, content: withRefs(m.content, m.refs) })),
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
            if (evType === 'approval') return { approvals: [...(m.approvals || []), payload] };
            if (evType === 'approval-done') return { approvals: m.approvals?.filter((a) => a.id !== payload.id) };
            if (evType === 'permissions') return { permissions: payload };
            if (evType === 'done') return { status: undefined, approvals: undefined };
            return {};
          });
        }
      }
    } catch (e: any) {
      patchMessage(assistantId, () => ({ status: undefined, approvals: undefined, error: e.message, awaitingChanges: false }));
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

  const commandHelp: Record<ChatCommand, string> = { clear: t.aiCmdClear };
  const accentAt = t.aiWelcome.lastIndexOf(t.aiWelcomeAccent);
  const modePlaceholder =
    mode === 'help' ? t.aiHelpPlaceholder : mode === 'app' ? t.aiAppPlaceholder : t.aiPlaceholder;
  const modeQuickPrompts =
    mode === 'help'
      ? [t.aiHelpQuick1, t.aiHelpQuick2, t.aiHelpQuick3, t.aiHelpQuick4]
      : mode === 'app'
        ? [t.aiAppQuick1, t.aiAppQuick2, t.aiAppQuick3, t.aiAppQuick4]
        : [t.aiQuick1, t.aiQuick2, t.aiQuick3];

  const title = messages.find((m) => m.role === 'user')?.content || t.aiChat;
  const context = whole
    ? t.aiWholeReport
    : inspector
    ? `${(t.canvasTypes as Record<string, string>)[inspector.type] || inspector.type}${inspector.displayLabel || inspector.name ? ` · ${inspector.displayLabel || inspector.name}` : ''} #${inspector.id}`
    : t.reportRoot;
  const modeHints = { report: t.aiIntroDesc, help: t.aiHelpIntroDesc, app: t.aiAppIntroDesc };
  const modeNames = { report: t.aiModeReport, help: t.aiModeHelp, app: t.aiModeApp };
  const agentLabel = activeProvider?.label ?? t.aiAgent;
  const modelLabel = sourceModels.find((m) => m.id === model)?.label || model || t.aiModelDefault;
  const headed = (group: string, entries: MenuEntry[]) => entries.map((e, i) => (i ? e : { ...e, group }));
  const modelEntry = (id: string, label: string): MenuEntry => ({ id: `model:${id}`, label, checked: model === id && !customModelMode, onSelect: () => changeModel(id) });
  const modelEntries: MenuEntry[] = [];
  if (setupHint) {
    modelEntries.push({ id: 'no-model', label: t.aiNoModels, disabled: true, onSelect: () => {} });
  } else if (activeProvider && !activeProvider.terminalOnly && !customModelMode && activeProvider.models.length > 0) {
    if (!activeProvider.sources) modelEntries.push(modelEntry('', t.aiModelDefault));
    modelEntries.push(...groupedModels.ungrouped.map((m) => modelEntry(m.id, m.label)));
    for (const [group, items] of groupedModels.groups) modelEntries.push(...headed(group, items.map((m) => modelEntry(m.id, m.label))));
    modelEntries.push({
      id: 'model-custom',
      label: t.aiModelCustom,
      onSelect: () => {
        setCustomModelMode(true);
        changeModel('');
      },
    });
  }
  const sourceNames = { go: t.aiSourceGo, free: t.aiSourceFree, api: t.aiSourceApi };
  const sourceEntries: MenuEntry[] = activeProvider?.sources
    ? SOURCES.map((s) => ({ id: `source:${s}`, label: `${sourceNames[s]} · ${activeProvider.sources![s].count}`, checked: source === s, onSelect: () => changeSource(s) }))
    : [];
  const agentEntries: MenuEntry[] = [
    ...headed(
      t.aiAgent,
      providers.map((p) => ({
        id: `agent:${p.id}`,
        label: `${p.label}${p.available ? '' : ` ${t.notInstalled}`}`,
        hint: p.available && p.hidden ? `${t.aiHidden} : ${p.hidden[lang]}` : undefined,
        checked: provider === p.id,
        disabled: !p.available || Boolean(p.hidden) || (mode === 'app' && !p.appMode),
        onSelect: () => changeProvider(p.id),
      })),
    ),
    ...headed(t.aiSource, sourceEntries),
    ...headed(t.aiModel, modelEntries),
  ];
  const effortEntries = headed(
    t.aiEffort,
    availableEfforts.length > 0
      ? ['', ...availableEfforts].map((ef) => ({ id: `effort:${ef}`, label: ef || t.aiEffortDefault, checked: effort === ef, onSelect: () => changeEffort(ef) }))
      : [],
  );
  const modeEntries = headed(
    t.aiMode,
    (['report', 'help', ...(settings.appMode ? ['app'] : [])] as AiChatMode[]).map((m) => ({ id: `mode:${m}`, label: modeNames[m], hint: modeHints[m], checked: mode === m, onSelect: () => changeMode(m) })),
  );
  const levelNames = { read: t.aiLevelRead, ask: t.aiLevelAsk, apply: t.aiLevelApply };
  const levelHints = { read: t.aiLevelReadHint, ask: t.aiLevelAskHint, apply: t.aiLevelApplyHint };
  const levelShort = { read: t.aiLevelRead, ask: t.aiLevelAskShort, apply: t.aiLevelApplyShort };
  // Help never changes anything; Developer mode never touches the report
  const level: AiLevel = mode === 'help' ? 'read' : settings.reportLevel;
  const levelEntries: MenuEntry[] =
    mode === 'app'
      ? []
      : headed(
          t.aiLevel,
          LEVELS.map((l) => ({
            id: `level:${l}`, label: levelNames[l], hint: levelHints[l], checked: level === l, disabled: mode === 'help' && l !== 'read',
            onSelect: () => { if (mode === 'report') void saveSettings({ reportLevel: l }); },
          })),
        );
  const canTest = Boolean(activeProvider?.available && !activeProvider.terminalOnly);
  const moreEntries: MenuEntry[] = [
    {
      id: 'refresh',
      label: t.aiRefreshModels,
      icon: <RefreshCw aria-hidden />,
      disabled: refreshingModels,
      onSelect: () => fetchProviders(true),
    },
    ...(canTest
      ? [{ id: 'test', label: t.aiTest, icon: <Wifi aria-hidden />, disabled: testing || streaming || !canSend, onSelect: testConnection }]
      : []),
    ...(activeProvider?.available
      ? [{ id: 'login', label: t.aiSignIn, icon: <Terminal aria-hidden />, onSelect: () => void openTerminal() }]
      : []),
    ...(mcpCmd
      ? [{ id: 'mcp', label: t.aiCopyMcp, icon: <Cpu aria-hidden />, onSelect: () => void navigator.clipboard.writeText(mcpCmd) }]
      : []),
    ...headed(
      t.aiExternal,
      LEVELS.map((l): MenuEntry => ({ id: `external:${l}`, label: levelNames[l], checked: settings.externalLevel === l, onSelect: () => void saveSettings({ externalLevel: l }) })),
    ),
    {
      id: 'app-mode',
      label: t.aiModeAppBadge,
      hint: t.aiModeAppDesc,
      dividerBefore: true,
      checked: settings.appMode,
      onSelect: () => void saveSettings({ appMode: !settings.appMode }),
    },
  ];
  const statusOk = testResult?.ok && !testing;

  return (
    <div className="@container flex h-full min-w-0 flex-col bg-background">
      {/* Conversation bar */}
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border px-2">
        <div className="flex h-full min-w-0 items-center">
          <span className="relative flex h-7 min-w-0 items-center gap-1.5 px-1.5 text-dense text-foreground after:absolute after:inset-x-0 after:-bottom-1 after:h-[3px] after:rounded-full after:bg-primary">
            <Sparkles aria-hidden className="size-3.5 shrink-0 text-primary" />
            <span className="max-w-52 truncate" title={title}>{title}</span>
          </span>
        </div>
        <IconButton label={t.aiNewChat} disabled={messages.length === 0} onClick={clearChat}>
          <Plus aria-hidden />
        </IconButton>
        <span className="flex-1" />
        <Button variant="ghost" size="sm" title={`${t.aiClear} (/clear)`} disabled={messages.length === 0} onClick={clearChat} className="shrink-0 gap-1 px-1.5 text-muted-foreground">
          <Eraser aria-hidden />
          {t.aiClear}
        </Button>
        {(refreshingModels || testing) && (
          <RefreshCw role="img" aria-label={testing ? t.aiTesting : t.aiRefreshModels} className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
        )}
        <Menu
          entries={modeQuickPrompts.map((prompt, i) => ({ id: String(i), label: prompt, disabled: streaming || !canSend, onSelect: () => void send(prompt) }))}
          trigger={
            <IconButton label={t.aiQuickActions}>
              <Wand2 aria-hidden />
            </IconButton>
          }
        />
        <Menu
          entries={moreEntries}
          trigger={
            <IconButton label={t.aiMore}>
              <MoreHorizontal aria-hidden />
            </IconButton>
          }
        />
      </div>

      {/* Messages */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 text-[13.5px] leading-relaxed">
        {messages.length === 0 && (
          // Centred in the empty conversation, and scrollable when the panel is short
          <div className="flex min-h-full flex-col justify-center gap-3">
            <div className="space-y-1.5 text-center">
              <h2 className="text-balance text-2xl font-semibold leading-tight tracking-tight text-foreground">
                {t.aiWelcome.slice(0, accentAt)}
                <span className="bg-gradient-to-r from-foreground/70 via-primary to-primary bg-clip-text text-transparent">{t.aiWelcomeAccent}</span>
              </h2>
              <p className="text-dense text-muted-foreground">{modeHints[mode]}</p>
            </div>
            <div className="divide-y divide-border-soft overflow-hidden rounded-card border border-border">
              {modeQuickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => send(q)}
                  disabled={!canSend}
                  className={cn(
                    'block w-full cursor-pointer px-3 py-2 text-left text-dense text-foreground hover:bg-fill disabled:cursor-default disabled:opacity-50',
                    FOCUS_RING,
                    'focus-visible:-outline-offset-2',
                  )}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} aria-label={t.you} role="group" className="ml-12 space-y-1.5">
              {m.refs && <RefTags refs={m.refs} t={t} />}
              <div className="whitespace-pre-wrap break-words rounded-[14px] rounded-br-[4px] bg-primary px-3 py-2 text-primary-foreground">
                {m.content}
              </div>
            </div>
          ) : (
            <div key={m.id} className="space-y-2 text-foreground">
              <div className="flex items-center gap-1.5 text-detail text-muted-foreground">
                <Bot aria-hidden className="size-3.5" />
                {m.author || t.aiAssistant}
              </div>
              {m.status && <div className="animate-pulse text-dense text-muted-foreground">{m.status}</div>}
              {m.content && <div className="whitespace-pre-wrap break-words">{m.content}</div>}
              {m.error && (
                <div role="alert" className="rounded-card border border-border bg-destructive/10 px-3 py-2 text-dense text-destructive">
                  {m.error}
                </div>
              )}
              {m.approvals?.map((a) => <ApprovalCard key={a.id} approval={a} t={t} onAnswer={(decision) => answerApproval(m.id, a.id, decision)} />)}
              {m.permissions && <PermissionList {...m.permissions} t={t} />}
              {m.changes && <AppChangesCard message={m} changes={m.changes} t={t} onRollback={() => rollback(m)} />}
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>

      <div className="max-h-[60%] shrink-0 overflow-y-auto">
        {/* App Self-Edit Mode Warning */}
        {mode === 'app' && (
          <div className="mx-3 mb-2 flex items-start gap-2 rounded-card bg-warning/10 px-3 py-2 text-detail leading-snug text-warning">
            <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <div>
              <strong className="mr-1">{t.aiModeAppBadge}:</strong>
              <span>{t.aiModeAppDesc}</span>
            </div>
          </div>
        )}

        {/* Connection status: setup hint or last test result */}
        {(setupHint || testResult || terminal || hiddenReason || wrongAgent || settings.problem) && (
          <div
            role="status"
            className={cn(
              'mx-3 mb-2 whitespace-pre-wrap break-words rounded-card border border-border px-3 py-2 text-detail leading-snug',
              statusOk ? 'text-success' : 'text-warning',
            )}
          >
            {testResult?.ok ? (
              <span className="flex items-center gap-1.5">
                <CheckCircle2 aria-hidden className="size-3.5 shrink-0" />
                {t.aiTestOk
                  .replace('{model}', activeModelObj?.label || model || activeProvider?.label || provider)
                  .replace('{s}', ((testResult.ms || 0) / 1000).toFixed(1))}
              </span>
            ) : (
              [
                settings.problem && t.aiSettingsProblem,
                hiddenReason && `${activeProvider?.label} · ${t.aiHidden} : ${hiddenReason}`,
                wrongAgent && t.aiAppNeedsAgent,
                testResult && `${t.aiTestFailed} : ${testResult.error || ''}`,
                (testResult?.setupHint || setupHint)?.[lang],
                terminal &&
                  (!terminal.opened
                    ? `${t.aiRunCommand}\n${terminal.command}`
                    : t.aiOpenedLogin),
              ]
                .filter(Boolean)
                .join('\n')
            )}
            <div className="mt-2 flex flex-wrap gap-1.5 whitespace-normal empty:hidden">
              {alternative && (
                <Button variant="outline" size="sm" className="h-auto min-h-7 whitespace-normal py-1" onClick={switchToAlternative}>
                  <Bot aria-hidden />
                  {t.aiAnswerHereWith.replace('{agent}', answerAuthor(alternativeProvider, alternative.provider, alternative.model))}
                </Button>
              )}
              {offerSignIn && (
                <Button variant="outline" size="sm" onClick={() => openTerminal()}>
                  <Terminal aria-hidden />
                  {t.aiSignIn}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Message box */}
      <div className="mx-3 shrink-0 rounded-dialog border border-border bg-raised p-2 shadow-sm focus-within:border-ring">
        {commands.length > 0 && (
          <div role="listbox" aria-label={t.aiCommands} className="mb-1 border-b border-border pb-1">
            {commands.map((c, i) => (
              <button
                key={c}
                type="button"
                role="option"
                aria-selected={i === picked}
                // The box keeps the focus
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runCommand(c)}
                className={cn('flex w-full cursor-pointer items-baseline gap-2 rounded-control px-1.5 py-1 text-left text-dense', i === picked ? 'bg-selected' : 'hover:bg-fill')}
              >
                <span className="font-mono text-foreground">/{c}</span>
                <span className="truncate text-muted-foreground">{commandHelp[c]}</span>
              </button>
            ))}
          </div>
        )}
        {refs.length > 0 && (
          <div className="max-h-24 overflow-y-auto px-1 pb-1 pt-0.5">
            <RefTags
              refs={refs}
              t={t}
              onRemove={(ref) => {
                setRefs((prev) => prev.filter((r) => r !== ref));
                inputRef.current?.focus();
              }}
            />
          </div>
        )}
        <textarea
          ref={inputRef}
          rows={2}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setPicked(0);
            setListClosed(false);
          }}
          onKeyDown={(e) => {
            if (commands.length > 0) {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setPicked((i) => (i + (e.key === 'ArrowDown' ? 1 : commands.length - 1)) % commands.length);
                return;
              }
              if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
                e.preventDefault();
                runCommand(commands[picked] ?? commands[0]);
                return;
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setListClosed(true);
                return;
              }
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={modePlaceholder}
          aria-label={modePlaceholder}
          className="block max-h-40 min-h-12 w-full resize-none bg-transparent px-1.5 py-1 text-ui text-foreground outline-none [field-sizing:content] placeholder:text-muted-foreground"
        />

        {((!customModelMode && sourceModels.length > FILTER_FROM) ||
          (activeProvider && !activeProvider.terminalOnly && !setupHint && (customModelMode || activeProvider.models.length === 0))) && (
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            {!customModelMode && sourceModels.length > FILTER_FROM && (
              <input
                type="search"
                value={modelQuery}
                onChange={(e) => setModelQuery(e.target.value)}
                placeholder={t.aiFilterModels.replace('{n}', String(sourceModels.length))}
                aria-label={t.aiFilterModels.replace('{n}', String(sourceModels.length))}
                className={cn(INPUT, FOCUS_RING, 'flex-1')}
              />
            )}
            {activeProvider && !activeProvider.terminalOnly && !setupHint && (customModelMode || activeProvider.models.length === 0) && (
              <>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => changeModel(e.target.value)}
                  placeholder={t.aiModelDefault}
                  aria-label={t.aiModel}
                  title={t.aiModel}
                  className={cn(INPUT, FOCUS_RING, 'flex-1 font-mono')}
                />
                {activeProvider.models.length > 0 && (
                  <IconButton
                    label={t.aiModelList}
                    onClick={() => {
                      setCustomModelMode(false);
                      if (!sourceModels.some((m) => m.id === model)) changeModel(sourceInfo?.defaultModel || '');
                    }}
                  >
                    <ChevronDown aria-hidden />
                  </IconButton>
                )}
              </>
            )}
          </div>
        )}

        <div className="@container">
        <div className="flex items-end gap-1">
          <div className="flex min-w-0 flex-1 items-center">
            <div className="hidden min-w-0 items-center @[22rem]:flex">
              <PickMenu label={agentLabel} title={`${t.aiAgent} · ${t.aiModel} : ${modelLabel}`} entries={agentEntries} />
              {effortEntries.length > 0 && (
                <PickMenu
                  className="shrink-0"
                  icon={<Gauge aria-hidden />}
                  label={`${t.aiEffort} : ${effort || t.aiEffortDefault}`}
                  title={`${t.aiEffort} : ${effort || t.aiEffortDefault}`}
                  entries={effortEntries}
                />
              )}
              <PickMenu
                className={cn('shrink-0', mode === 'app' && 'font-semibold text-warning')}
                icon={<Compass aria-hidden />}
                label={`${t.aiMode} : ${modeNames[mode]}`}
                title={`${t.aiMode} : ${modeNames[mode]}. ${modeHints[mode]}`}
                entries={modeEntries}
              />
            </div>
            {/* A narrow panel has one button for all of them */}
            <div className="flex min-w-0 @[22rem]:hidden">
              <PickMenu
                className={cn(mode === 'app' && 'text-warning')}
                icon={<SlidersHorizontal aria-hidden />}
                label={agentLabel}
                title={[t.aiAgent, t.aiModel, t.aiEffort, t.aiMode].join(' · ')}
                entries={[...agentEntries, ...effortEntries.map((e, i) => (i ? e : { ...e, dividerBefore: true })), ...modeEntries.map((e, i) => (i ? e : { ...e, dividerBefore: true }))]}
              />
            </div>
            {/* Always in sight, whatever the width */}
            {levelEntries.length > 0 && (
              <PickMenu
                className="shrink-0"
                icon={<Shield aria-hidden />}
                label={levelShort[level]}
                title={`${t.aiLevel} : ${levelNames[level]}. ${levelHints[level]}`}
                entries={levelEntries}
              />
            )}
          </div>

          {mode === 'report' && (
            <IconButton label={t.aiAutoRenameBtn} side="top" disabled={streaming || !canSend} onClick={() => send(t.aiQuick2)}>
              <Wand2 aria-hidden />
            </IconButton>
          )}
          {streaming ? (
            <Button variant="destructive" size="icon" className="size-8 rounded-full" onClick={stopStreaming} aria-label={t.aiStop} title={t.aiStop}>
              <Square aria-hidden />
            </Button>
          ) : (
            <Button
              variant="primary"
              size="icon"
              className="size-8 rounded-full"
              onClick={() => send()}
              disabled={!input.trim() || (!canSend && !parseCommand(input))}
              aria-label={t.aiSend}
              title={t.aiSend}
            >
              <ArrowUp aria-hidden />
            </Button>
          )}
        </div>
        </div>
      </div>

      {/* What the message is about */}
      <div className="mx-[26px] mb-3 flex shrink-0 items-center gap-2 rounded-b-[14px] border border-t-0 border-border px-3 py-1.5 text-[12.5px] text-muted-foreground">
        <Tag aria-hidden className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate" title={context}>
          {t.context}: {context}
        </span>
        {onWhole && !whole && (
          <IconButton label={t.aiTalkWhole} className="-my-1 size-5 shrink-0" onClick={onWhole}>
            <X aria-hidden />
          </IconButton>
        )}
        <span className="flex shrink-0 items-center gap-1 text-detail" title={`MCP: ${mcpCmd}`}>
          <Cpu aria-hidden className="size-3.5 text-success" />
          <span className="hidden @xs:inline">{t.mcpLive}</span>
        </span>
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
  if (changes.error) return <div className="text-dense text-destructive">{changes.error}</div>;
  if (changes.files.length === 0) {
    return <div className="text-dense text-muted-foreground">{t.aiChangesNone}</div>;
  }
  const { rollback } = message;
  return (
    <div className="space-y-2">
      <div className="divide-y divide-border-soft overflow-hidden rounded-card border border-border text-dense">
        <div className="px-3 py-1.5 font-medium">{t.aiChangesTitle.replace('{n}', String(changes.files.length))}</div>
        <ul className="max-h-40 divide-y divide-border-soft overflow-y-auto">
          {changes.files.map((f) => (
            <li key={f.path} className="flex items-center gap-2 px-3 py-1.5">
              <span className="w-3 shrink-0 font-mono text-detail text-muted-foreground">{f.status}</span>
              <span className="truncate font-mono text-detail" title={f.path}>
                {f.path}
              </span>
              <span className="ml-auto shrink-0 font-mono text-detail">
                <span className="text-success">+{f.additions || 0}</span>{' '}
                <span className="text-destructive">-{f.deletions || 0}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="space-y-0.5 px-3 py-1.5 text-muted-foreground">
          {rollback ? (
            <>
              <div>{t.aiRollbackDone.replace('{n}', String(rollback.restored.length))}</div>
              {rollback.conflicts.length > 0 && (
                <div className="text-warning">
                  {t.aiRollbackConflicts} {rollback.conflicts.join(', ')}
                </div>
              )}
            </>
          ) : (
            <>
              {changes.permissions && <div className="font-medium text-warning">{t.aiChangesPermissions}</div>}
              {changes.areas.web && <div>{t.aiChangesWeb}</div>}
              {changes.areas.server && <div>{t.aiChangesServer}</div>}
              {changes.areas.daemon && <div>{t.aiChangesDaemon}</div>}
            </>
          )}
        </div>
      </div>
      {!rollback && (
        <Button variant="outline" size="sm" onClick={onRollback}>
          <Undo2 aria-hidden />
          {t.aiRollback}
        </Button>
      )}
    </div>
  );
}

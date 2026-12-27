import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';
import { Menu, type MenuEntry } from './ui/menu';
import { apiFetch } from '../lib/page-key';
import { cn, FOCUS_RING } from '../lib/cn';
import {
  AlertTriangle,
  ArrowUp,
  Bot,
  Building2,
  ClipboardCheck,
  Check,
  CheckCircle2,
  CircleHelp,
  Code,
  Eraser,
  FileText,
  History,
  Lightbulb,
  MessageSquareShare,
  MessagesSquare, MessageSquareText,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShieldOff,
  ShieldQuestion,
  Sparkles,
  Square,
  Tag,
  Terminal,
  Undo2,
  Wrench,
  X,
  Wifi,
} from 'lucide-react';
import { extraText } from '../lib/extra-text';
import { tellDone } from '../lib/notify-done';
import { EditRequest, RequestTools } from './EditRequest';
import { api } from '../api';
import { answerAuthor, inlineAlternative, sourceOf } from '../lib/ai-models';
import { markSent } from '../lib/notes-store';
import { ChatText } from './ChatText';
import { AgentLogo } from './AgentLogo';
import { AgentActivity, TurnWork } from './TurnWork';
import { TurnChangesCard } from './TurnChangesCard';
import { foldedTurn } from '../lib/turn-work';
import { blobOf } from '../lib/versions';
import { TypedText } from './TypedText';
import { QuotaMeter } from './QuotaMeter';
import { SegmentedControl } from './ui/segmented-control';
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
} from '../types';
import type { Lang, Messages } from '../i18n';
import { addRef, keepRefs, MAX_CODE, readRefs, withRefs, type ChatRef } from '../lib/chat-refs';
import { axelorText } from '../lib/axelor-mode';
import { COMMANDS, matchCommands, parseCommand, type ChatCommandId, type ChatMode, type CommandId, type RequestId } from '../lib/slash-commands';
import { saveAiSettings, useAiSettings } from '../lib/ai-settings';
import { useSetting } from '../lib/settings';
import { forget, HISTORY_CLEARED, loadHistory, remember, saveHistory, togglePin, type Conversation } from '../lib/chat-history';
import { closeTab, MAX_TABS, readTabs, saveTabs, seedTab, tabKey, type ChatTab, type ChatTabs, type OtherChat, type TabNews, numbered } from '../lib/chat-tabs';
import { AgentPicker } from './AgentPicker';
import { AiSetup } from './AiSetup';
import { Mascot } from './Mascot';
import { ChatHistory } from './ChatHistory';
import { requestToRepeat, type WebAnswer } from '../lib/web-search';
import { WebGlobe, WebQuestion, WebStatus, WebTrace } from './WebSearch';
import { browserId, pastedFiles, type ChatFile } from '../lib/chat-files';
import { insertText } from '../lib/voice';
import { useVoice, VoiceBar, VoiceButton, VoiceNotice } from './Voice';
import { cancel, chatQueues, clearQueue, dequeue, enqueue, move, pause, putBack, resume, setQueues, take, useChatQueue, type QueuedMessage } from '../lib/chat-queue';
import { previewExtrasText } from '../lib/preview-extras-text';
import { ChatQueue } from './ChatQueue';
import { AttachButton, DropHere, FileChips, FileNotes, fileProblem, useFileDrop, useMessageFiles } from './ChatFiles';
import { openForAgent } from '../lib/run-in-terminal';

interface Props {
  onSettings: (tab?: 'assistant' | 'usage' | 'voice') => void;
  /** Name of the open report, kept with each conversation */
  reportName: string;
  reportPath: string;
  reportXml: string;
  /** Takes back what an answer changed */
  onRevertTurn: (turnId: string) => Promise<void>;
  /** The selected element: its name, and the text that points the agent at it */
  selection: ChatRef | null;
  /** What is only for Axelor is shown: its command and its audit */
  axelor: boolean;
  lang: Lang;
  t: Messages;
  /** What to point the next message at; `id` tells two identical requests apart */
  insert: Insert | null;
  onInserted: () => void;
}

/** `request`: sent at once with its `refs`, without touching what is being written */
type Insert = { id: number; refs: ChatRef[]; request?: string };

/** What the shell of the tabs gives to each conversation */
interface ViewProps extends Omit<Props, 'reportXml'> {
  /** The name Git gives to the text of the report, to know which answers can still be taken back */
  reportBlob: string;
  tab: ChatTab;
  active: boolean;
  /** The tabs, shown at the top of the open conversation */
  bar: ReactNode;
  /** The other conversations with messages, as the agent and the user see them */
  others: OtherChat[];
  onMode: (mode: ChatMode) => void;
  onNews: (news: TabNews) => void;
  onNewTab: () => void;
  /** An earlier conversation: false when this empty tab may take it */
  onOpen: (c: Conversation) => boolean;
  tabCount: number;
  /** An empty Chat: one that is open, or a new tab */
  onChat: () => void;
  onContinue: (mode: ChatMode, ref: ChatRef) => void;
}

const LEVELS: AiLevel[] = ['read', 'ask', 'apply'];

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

// Editing BIRT Studio itself can reload the page, so the conversation survives a reload
function savedMessages(tab: string): ChatMessage[] {
  try {
    const saved = JSON.parse(sessionStorage.getItem(tabKey('messages', tab)) || '[]');
    return Array.isArray(saved) ? saved.map((m: ChatMessage) => ({ ...m, status: undefined, approvals: undefined, phase: undefined, steps: m.steps?.filter((s) => s.state !== 'running') })) : [];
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
          {ref.kind === 'code' ? <Code aria-hidden className="size-3.5 shrink-0 text-link" /> : ref.kind === 'note' ? <MessageSquareText aria-hidden className="size-3.5 shrink-0 text-link" /> : ref.kind === 'chat' ? <MessagesSquare aria-hidden className="size-3.5 shrink-0 text-link" /> : <Tag aria-hidden className="size-3.5 shrink-0 text-link" />}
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

const MODE_LOOKS = {
  report: { icon: <Sparkles aria-hidden />, chosenClass: 'bg-success/15 text-success', text: 'text-success' },
  help: { icon: <CircleHelp aria-hidden />, chosenClass: 'bg-kind-text/15 text-kind-text', text: 'text-kind-text' },
  app: { icon: <Code aria-hidden />, chosenClass: 'bg-warning/15 text-warning', text: 'text-warning' },
};

/** What the card of the changes does not say */
const NOT_IN_CARD = ['birt_save', 'birt_preview_data', 'birt_render_preview'];

const canAnswer = (p: ChatProvider) => p.available && !p.hidden && !p.terminalOnly;

/** The conversations of the AI, one per tab. Each goes on by itself while another is on screen. */
export function AiChatPanel({ insert, onInserted, reportXml, ...props }: Props) {
  const [reportBlob, setReportBlob] = useState('');
  useEffect(() => {
    let mine = true;
    void blobOf(reportXml).then((blob) => mine && setReportBlob(blob));
    return () => void (mine = false);
  }, [reportXml]);
  const { lang, t } = props;
  const settings = useAiSettings();
  const share = useSetting('aiShareChats')[0] === 'on';
  const [{ tabs, active }, setTabs] = useState<ChatTabs>(readTabs);
  const [news, setNews] = useState<Record<string, TabNews>>({});
  const [passed, setPassed] = useState<(Insert & { tab: string }) | null>(null);
  useEffect(() => saveTabs({ tabs, active }), [tabs, active]);
  const keepHistory = useSetting('aiKeepHistory')[0] === 'on';
  // The files of conversations that are gone, once per page
  useEffect(() => {
    const open = tabs.map((x) => sessionStorage.getItem(tabKey('conversation', x.id)) ?? '');
    api.sweepChatFiles({ browser: browserId(), keep: [...loadHistory().map((c) => c.id), ...open] }).catch(() => {});
  }, []);

  const modeOf = (tab: ChatTab): ChatMode => (tab.mode === 'app' && !settings.appMode ? 'report' : tab.mode);
  const modeNames = { report: t.aiModeReport, help: t.aiModeHelp, app: t.aiModeApp };
  const titles = numbered(tabs.map((tab) => news[tab.id]?.title || modeNames[modeOf(tab)]));
  const titleOf = (tab: ChatTab) => titles[tabs.indexOf(tab)];

  function add(mode: ChatMode, seed?: Conversation): string {
    const tab = { id: crypto.randomUUID(), mode };
    if (seed) seedTab(tab.id, seed);
    setTabs((old) => ({ tabs: [...old.tabs, tab], active: tab.id }));
    return tab.id;
  }
  function close(id: string) {
    const chat = news[id]?.chatId;
    // Kept nowhere else: its files go with it
    if (chat && !keepHistory && !loadHistory().some((c) => c.id === chat)) api.removeChatFiles(chat).catch(() => {});
    setQueues(clearQueue(chatQueues(), id));
    setTabs((old) => closeTab(old, id));
    setNews(({ [id]: _, ...rest }) => rest);
  }
  const full = tabs.length >= MAX_TABS;
  /** An empty Chat: one that is open, or a new tab. With all tabs in use, the first Chat. */
  function chatTab(): string | undefined {
    const chats = tabs.filter((x) => modeOf(x) === 'report');
    return (chats.find((x) => !news[x.id]?.messages.length) ?? (full ? chats[0] : undefined))?.id ?? (full ? undefined : add('report'));
  }
  // Annotations and errors ask for changes: Aide would only talk about them. A request also needs a chat that is not busy.
  useEffect(() => {
    if (!insert || (!insert.request && (!insert.refs.some((ref) => ref.note) || modeOf(tabs.find((x) => x.id === active)!) === 'report'))) return;
    const there = chatTab();
    if (!there) return;
    setTabs((old) => ({ ...old, active: there }));
    setPassed({ ...insert, tab: there });
    onInserted();
  }, [insert]);

  const bar = (
    <div className="flex h-full min-w-0 flex-1 items-center gap-0.5">
      <div role="tablist" aria-label={t.aiChats} className="flex h-full min-w-0 items-center gap-0.5 overflow-hidden">
        {tabs.map((tab) => {
          const chosen = tab.id === active;
          const look = MODE_LOOKS[modeOf(tab)];
          return (
            <div key={tab.id} className={cn('group/tab relative flex h-7 min-w-0 items-center rounded-control', chosen ? 'text-foreground after:absolute after:inset-x-0 after:-bottom-1 after:h-[3px] after:rounded-full after:bg-primary' : 'text-muted-foreground hover:bg-fill hover:text-foreground')}>
              <button
                type="button"
                aria-label={`${t.aiCloseTab} : ${titleOf(tab)}`}
                title={t.aiCloseTab}
                onClick={() => close(tab.id)}
                className={cn('grid size-6 shrink-0 cursor-pointer place-items-center rounded-control [&_svg]:size-3.5', look.text, FOCUS_RING)}
              >
                <span className={cn('group-hover/tab:hidden', news[tab.id]?.busy && 'animate-pulse')}>{look.icon}</span>
                <X aria-hidden className="hidden text-foreground group-hover/tab:block" />
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={chosen}
                title={titleOf(tab)}
                onClick={() => setTabs((old) => ({ ...old, active: tab.id }))}
                onAuxClick={(e) => e.button === 1 && close(tab.id)}
                className={cn('min-w-0 max-w-36 cursor-pointer truncate rounded-control pr-1.5 text-dense', FOCUS_RING)}
              >
                {titleOf(tab)}
              </button>
            </div>
          );
        })}
      </div>
      <IconButton label={full ? t.aiTabsFull : t.aiNewTab} disabled={full} className="shrink-0" onClick={() => add(modeOf(tabs.find((x) => x.id === active)!))}>
        <Plus aria-hidden />
      </IconButton>
    </div>
  );

  return tabs.map((tab) => (
    <div key={tab.id} className={tab.id === active ? 'h-full' : 'hidden'}>
      <ChatView
        {...props}
        reportBlob={reportBlob}
        tab={{ ...tab, mode: modeOf(tab) }}
        active={tab.id === active}
        bar={bar}
        insert={passed?.tab === tab.id ? passed : tab.id === active ? insert : null}
        onInserted={passed?.tab === tab.id ? () => setPassed(null) : onInserted}
        others={share ? tabs.filter((x) => x.id !== tab.id && news[x.id]?.messages.length).map((x) => ({ title: titleOf(x), mode: modeOf(x), chat: news[x.id].chatId, messages: news[x.id].messages })) : []}
        onMode={(mode) => setTabs((old) => ({ ...old, tabs: old.tabs.map((x) => (x.id === tab.id ? { ...x, mode } : x)) }))}
        onNews={(one) => setNews((old) => ({ ...old, [tab.id]: one }))}
        onNewTab={() => !full && add(modeOf(tab))}
        onOpen={(c) => {
          const there = tabs.find((x) => news[x.id]?.chatId === c.id);
          if (there) setTabs((old) => ({ ...old, active: there.id }));
          else if (!full && news[tab.id]?.messages.length) add(c.mode ?? 'report', c);
          else return false;
          return true;
        }}
        tabCount={tabs.length}
        onChat={() => {
          const there = chatTab();
          if (there) setTabs((old) => ({ ...old, active: there }));
        }}
        onContinue={(mode, ref) => {
          const there = tabs.find((x) => x.id !== tab.id && modeOf(x) === mode);
          if (!there && full) return;
          if (there) setTabs((old) => ({ ...old, active: there.id }));
          setPassed({ id: Date.now(), refs: [ref], tab: there?.id ?? add(mode) });
        }}
        lang={lang}
        t={t}
      />
    </div>
  ));
}

function ChatView({ onSettings, reportName, reportPath, reportBlob, onRevertTurn, selection, axelor, lang, t, insert, onInserted, tab, active, bar, others, onMode, onNews, onNewTab, onOpen, onChat, onContinue, tabCount }: ViewProps) {
  const mode = tab.mode;
  const settings = useAiSettings();
  const [keepHistory] = useSetting('aiKeepHistory');
  const [eclipseTerms] = useSetting('eclipseTerms');
  const sharing = useSetting('aiShareChats')[0] === 'on';
  const [typing, setTyping] = useState('');
  /** The request being corrected, in its place in the conversation */
  const [editing, setEditing] = useState<string | null>(null);
  const joining = useSetting('aiJoinSelection')[0] === 'on';
  const [providers, setProviders] = useState<ChatProvider[]>([]);
  const [provider, setProvider] = useState<string>('claude');
  const [model, setModel] = useState<string>('');
  const [source, setSource] = useState<ChatSource>('go');
  const [terminal, setTerminal] = useState<{ opened: boolean; command: string } | null>(null);
  const [picking, setPicking] = useState(false);
  const [effort, setEffort] = useState<string>('');
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => savedMessages(tab.id));
  const [input, setInput] = useState(() => sessionStorage.getItem(tabKey('input', tab.id)) || '');
  const [refs, setRefs] = useState<ChatRef[]>(() => readRefs(sessionStorage.getItem(tabKey('refs', tab.id))));
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Below the messages, and not one of them: the agent never reads the ideas
  const [ideasOpen, setIdeasOpen] = useState(false);
  const ideasRef = useRef<HTMLElement>(null);
  const showsIdeas = ideasOpen && mode !== 'app';
  const ideaList = mode === 'help' ? t.aiAbilities.ideas.helpList : t.aiAbilities.ideas.reportList;
  useEffect(() => {
    if (showsIdeas) ideasRef.current?.scrollIntoView({ block: 'start' });
  }, [showsIdeas]);
  const [picked, setPicked] = useState(0);
  const [listClosed, setListClosed] = useState(false);
  const commands = listClosed ? [] : matchCommands(input, lang, mode, axelor);
  const [chatId, setChatId] = useState(() => sessionStorage.getItem(tabKey('conversation', tab.id)) || crypto.randomUUID());
  const [history, setHistory] = useState(loadHistory);
  const [showHistory, setShowHistory] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const insertedRef = useRef(0);
  const [streaming, setStreaming] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const turnIdRef = useRef<string | null>(null);
  // The web: on for the next message only
  const [webOn, setWebOn] = useState(false);
  const [webAnswer, setWebAnswer] = useState<WebAnswer | null>(null);
  /** The question is open; `then`: what to do with the answer */
  const [webAsk, setWebAsk] = useState<{ then: 'on' | 'send' | ChatMessage } | null>(null);
  const checkingWeb = useRef(false);
  /** The last request with its pictures, which the messages do not keep */
  const sentRef = useRef<{ id: string; refs: ChatRef[] } | null>(null);
  /** The search is done and the AI needs the report: the same request goes on by itself */
  const goesOnRef = useRef<ChatMessage | null>(null);
  const attached = useMessageFiles(t, lang);
  const savingFiles = useRef(false);
  const addFiles = (files: File[]) => {
    setShowHistory(false);
    if (mode === 'app') return files.length > 0 && attached.setProblems([t.files.app]);
    void attached.add(files);
    inputRef.current?.focus();
  };
  const drop = useFileDrop(addFiles);
  /** In the box, where the caret was. Never sent by itself */
  const voice = useVoice({
    lang,
    active,
    onText: (text) => {
      const box = inputRef.current!;
      const { value, caret } = insertText(box.value, box.selectionStart, box.selectionEnd, text);
      setInput(value);
      requestAnimationFrame(() => {
        box.focus();
        box.setSelectionRange(caret, caret);
      });
    },
  });
  const wasTalking = useRef(false);
  useEffect(() => {
    // The bar had the focus: after "Cancel", the box takes it back
    if (wasTalking.current && voice.phase === 'idle' && !voice.problem) inputRef.current?.focus();
    wasTalking.current = voice.phase !== 'idle';
  }, [voice.phase]);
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
  const setupHint = activeProvider?.sources ? sourceInfo?.hint : activeProvider?.setupHint;
  // Never let OpenCode choose by itself: it could pick a billed model
  const wrongAgent = mode === 'app' && activeProvider != null && !activeProvider.appMode;
  // Nobody can answer yet: the chat helps to install someone
  const needsSetup = providers.length > 0 && !providers.some(canAnswer);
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
    const savedEffort = localStorage.getItem(`birt-studio-ai-effort:${id}`) || '';
    const matchModel = prov?.models.find((m) => m.id === savedModel);
    setModel(savedModel);
    const validEfforts = matchModel?.efforts ?? prov?.efforts ?? [];
    setEffort(validEfforts.includes(savedEffort) ? savedEffort : '');
  }

  async function fetchProviders(refresh = false) {
    if (refresh) setRefreshingModels(true);
    try {
      const res = await api.chatProviders(refresh);
      setProviders(res.providers);
      if (!refresh) {
        const saved = localStorage.getItem('birt-studio-ai-provider');
        const match = res.providers.find((p) => p.id === saved && canAnswer(p));
        const avail = match || res.providers.find(canAnswer);
        const chosen = avail?.id || 'claude';
        setProvider(chosen);
        loadProviderPrefs(chosen, res.providers);
      } else {
        loadProviderPrefs(provider, res.providers);
      }
      return res.providers.some(canAnswer);
    } catch {
      return false;
    } finally {
      if (refresh) setRefreshingModels(false);
    }
  }

  useEffect(() => {
    fetchProviders(false);
  }, []);

  async function saveSettings(change: Partial<Omit<AiSettings, 'problem'>>) {
    try {
      await saveAiSettings(change);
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
    // What the AI can do is read from its first line, and the welcome from the frog
    if (messages.length && !messages.at(-1)?.suggestions) endRef.current?.scrollIntoView({ behavior: 'smooth' });
    sessionStorage.setItem(tabKey('messages', tab.id), keepRefs(messages.slice(-40)));
  }, [messages]);

  useEffect(() => sessionStorage.setItem(tabKey('conversation', tab.id), chatId), [chatId]);

  /** Another window may have changed the history: it is read again before each change */
  function changeHistory(change: (list: Conversation[]) => Conversation[]) {
    const next = change(loadHistory());
    saveHistory(next);
    setHistory(next);
  }
  const keep = () => {
    if (keepHistory === 'on') changeHistory((list) => remember(list, { id: chatId, mode, report: reportName, updated: Date.now(), messages }));
  };
  useEffect(() => {
    const onCleared = () => {
      stopStreaming();
      setQueues(clearQueue(chatQueues(), tab.id));
      setHistory([]);
      setChatId(crypto.randomUUID());
      setMessages([]);
    };
    window.addEventListener(HISTORY_CLEARED, onCleared);
    return () => window.removeEventListener(HISTORY_CLEARED, onCleared);
  }, []);
  // A closed tab: its answer stops, and what it said is kept
  const latest = useRef({ streaming, keep });
  latest.current = { streaming, keep };
  useEffect(() => () => {
    if (latest.current.streaming) latest.current.keep();
    void stopStreaming();
  }, []);
  const lastRequest = [...messages].reverse().find((m) => m.role === 'user');
  const title = (messages.find((m) => m.role === 'user')?.content ?? '').replace(/\s+/g, ' ').slice(0, 60);
  // The other tabs and the bar need it, at each complete message
  useEffect(() => {
    onNews({ title, busy: streaming, chatId, messages: messages.filter((m) => m.content && !m.suggestions).slice(-4).map((m) => ({ role: m.role, content: m.content.slice(0, 1500) })) });
  }, [title, streaming, chatId, messages.length]);
  // Written once the answer is complete
  useEffect(() => {
    if (!streaming && messages.length) keep();
  }, [messages, streaming]);

  useEffect(() => {
    sessionStorage.setItem(tabKey('input', tab.id), input);
  }, [input]);

  useEffect(() => {
    sessionStorage.setItem(tabKey('refs', tab.id), keepRefs(refs));
  }, [refs]);

  useEffect(() => {
    if (!insert || insertedRef.current === insert.id) return;
    insertedRef.current = insert.id;
    if (insert.request) {
      setRequested(insert);
      onInserted();
      return;
    }
    setRefs((prev) => insert.refs.reduce(addRef, prev));
    setShowHistory(false);
    onInserted();
    requestAnimationFrame(() => {
      const box = inputRef.current;
      box?.focus();
      box?.setSelectionRange(box.value.length, box.value.length);
    });
  }, [insert, onInserted]);

  // The list of agents may still be loading when the panel has just opened
  const [requested, setRequested] = useState<Insert | null>(null);
  const ready = canSend && !streaming;
  useEffect(() => {
    if (!requested) return;
    if (ready) {
      setRequested(null);
      void send(requested.request, { web: false, with: requested.refs });
      return;
    }
    // Nobody can answer: the request waits in the message box
    const wait = window.setTimeout(() => {
      setRequested(null);
      setInput((old) => old || requested.request!);
      setRefs((old) => requested.refs.reduce(addRef, old));
      inputRef.current?.focus();
    }, 4000);
    return () => window.clearTimeout(wait);
  }, [requested, ready]);

  function patchMessage(id: string, patch: (m: ChatMessage) => Partial<ChatMessage>) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)));
  }

  const markReverted = (id: string, reverted: boolean) => patchMessage(id, (m) => ({ reportChanges: m.reportChanges && { ...m.reportChanges, reverted } }));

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

  const changeMode = onMode;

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
      const res = await openForAgent(provider);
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

  function chatCommand(id: ChatCommandId) {
    setInput('');
    const run: Record<ChatCommandId, () => void> = {
      ideas: showIdeas,
      new: onNewTab,
      clear: clearChat,
      history: () => setShowHistory(true),
      model: () => setPicking(true),
      mode: () => changeMode(modes[(modes.indexOf(mode) + 1) % modes.length]),
      help: () => {
        setInput('/');
        setListClosed(false);
        inputRef.current?.focus();
      },
    };
    run[id]();
  }

  /** From the list: a request goes in the box, so that details can be added before sending */
  function pickCommand(id: CommandId) {
    if (id in t.aiRequests) {
      setInput(`/${matchCommands('/', lang, mode).find((c) => c.id === id)![lang]} `);
      inputRef.current?.focus();
    } else chatCommand(id as ChatCommandId);
  }

  const canWeb = mode !== 'app' && Boolean(activeProvider?.web);
  const usedWeb = messages.some((m) => m.web);
  const toRepeat = canWeb && !streaming ? requestToRepeat(messages, input, refs.length) : null;
  useEffect(() => {
    if (canWeb || !activeProvider) return;
    setWebOn(false);
    setWebAsk(null);
  }, [canWeb, activeProvider]);

  /** The answer already given for this conversation and this report, if it still holds */
  async function currentAnswer(): Promise<WebAnswer | null> {
    const { answer } = await api.chatWeb(chatId);
    setWebAnswer(answer);
    return answer;
  }

  async function clickGlobe() {
    if (webOn || webAsk) {
      setWebOn(false);
      setWebAsk(null);
      return;
    }
    if (checkingWeb.current) return;
    checkingWeb.current = true;
    try {
      if (!(await currentAnswer())) setWebAsk({ then: toRepeat ?? 'on' });
      else if (toRepeat) void send(undefined, { again: toRepeat, web: true, checked: true });
      else setWebOn(true);
    } catch (e: any) {
      setTestResult({ ok: false, error: e.message });
    } finally {
      checkingWeb.current = false;
    }
  }

  async function answerWeb(given: WebAnswer) {
    const { answer } = await api.chatWeb(chatId, given);
    setWebAnswer(answer);
    const then = webAsk?.then;
    setWebAsk(null);
    if (then === 'send') void send(undefined, { web: true, checked: true });
    else if (then && then !== 'on') void send(undefined, { again: then, web: true, checked: true });
    else setWebOn(true);
    inputRef.current?.focus();
  }

  /** `again`: a request already in the conversation, with the web on, or with the report after a search (`afterWeb`) */
  /** Replaces the last request: the messages from it on leave the conversation */
  function sendAgain(old: ChatMessage, typed: string) {
    const at = messages.indexOf(old);
    const text = typed.trim();
    if (at < 0 || !text || streaming || !canSend) return;
    const command = parseCommand(text, mode, axelor);
    // A command of the chat itself, such as /clear, is not a request
    if (command && !(command.id in t.aiRequests)) return void send(text);
    const { request: _, ...kept } = old;
    const again: ChatMessage = { ...kept, id: crypto.randomUUID(), content: text, ...(command && { request: [t.aiRequests[command.id as RequestId], command.rest].filter(Boolean).join('\n') }) };
    // The pictures of the notes are kept only for the last message sent
    if (sentRef.current?.id === old.id) sentRef.current = { ...sentRef.current, id: again.id };
    setEditing(null);
    void send(undefined, { again, base: messages.slice(0, at), web: canWeb && !!messages[at + 1]?.web });
  }

  /** The box with what is around it, as one message for the queue */
  function fromBox(prompt: string): QueuedMessage {
    const files = mode === 'app' ? [] : attached.files;
    const message: QueuedMessage = {
      id: crypto.randomUUID(),
      text: prompt,
      refs: joining && selection && mode !== 'app' ? addRef(refs, selection) : refs,
      files,
      ...(webOn && canWeb && { web: true }),
    };
    setInput('');
    setRefs([]);
    setWebOn(false);
    attached.clear(files);
    return message;
  }

  /** Back in the box, before what is written there */
  function toBox({ text, refs, files, web }: QueuedMessage) {
    setInput((old) => [text, old].filter((x) => x.trim()).join('\n\n'));
    setRefs((old) => refs.reduce(addRef, old));
    attached.restore(files);
    if (web && canWeb) setWebOn(true);
    inputRef.current?.focus();
  }

  /** From the message box. While an answer is coming, the message waits for its end. */
  function submit() {
    if (!streaming && !leaving.current) return void send();
    const prompt = input.trim() || (refs.some((r) => r.note) ? t.notes.request : '');
    const command = parseCommand(prompt, mode, axelor);
    if (command && !(command.id in t.aiRequests)) return chatCommand(command.id as ChatCommandId);
    if (!prompt || attached.reading.length || savingFiles.current) return;
    setQueues(enqueue(chatQueues(), tab.id, fromBox(prompt)));
  }

  async function send(textOverride?: string, { again, base, web = webOn && canWeb, afterWeb, checked, with: own, queued, onStart }: { /** From the queue, with its own files. `onStart`: it left, or it is back in the box */ queued?: QueuedMessage; onStart?: () => void; again?: ChatMessage; /** With `again`: what stays of the conversation before it */ base?: ChatMessage[]; web?: boolean; afterWeb?: boolean; checked?: boolean; with?: ChatRef[] } = {}) {
    const before = base ?? messages;
    // Annotations say it all: the message can stay empty
    const prompt = again ? again.content : (textOverride ?? input).trim() || (refs.some((r) => r.note) ? t.notes.request : '');
    const command = again ? null : parseCommand(prompt, mode, axelor);
    // A chat command is done here, also while an answer is coming: nothing goes to the agent
    if (command && !(command.id in t.aiRequests)) return chatCommand(command.id as ChatCommandId);
    if (!prompt || streaming || !canSend || (leaving.current && !queued)) return;
    // The report or its connection may have changed since the answer: the server would refuse
    if (web && !checked) {
      if (checkingWeb.current) return;
      checkingWeb.current = true;
      const known = await currentAnswer().catch(() => null).finally(() => { checkingWeb.current = false; });
      if (!known) {
        // The question is about the message in the box
        if (queued) {
          onStart?.();
          leaving.current = false;
          toBox(queued);
          return setWebAsk({ then: 'send' });
        }
        if (textOverride !== undefined) setInput(prompt);
        return setWebAsk({ then: 'send' });
      }
    }
    let files: ChatFile[] = again?.files ?? [];
    // A ready-made request leaves the files where they are, as the text being written
    const withFiles = queued ? queued.files : !again && textOverride === undefined && mode !== 'app' ? attached.files : [];
    if (!again && textOverride === undefined && (attached.reading.length || savingFiles.current)) return;
    if (withFiles.length) {
      // Kept before the message leaves its box: after a refusal, nothing is lost
      savingFiles.current = true;
      let name = '';
      try {
        for (const file of withFiles) {
          name = file.name;
          files = [...files, await api.addChatFile(chatId, file)];
        }
      } catch (e) {
        return attached.setProblems([fileProblem(t, lang, name, e)]);
      } finally {
        savingFiles.current = false;
      }
      if (!queued) attached.clear(withFiles);
    }
    // What is being written keeps its globe
    if (!queued) setWebOn(false);
    const sentRefs = again ? (sentRef.current?.id === again.id ? sentRef.current.refs : again.refs ?? []) : own ?? (joining && selection && mode !== 'app' ? addRef(refs, selection) : refs);
    // A ready-made request leaves what is being written alone
    if (textOverride === undefined && !again) setInput('');
    if (sentRefs.length && !again && !own) setRefs([]);
    setShowHistory(false);
    // The agent reads the whole request, the conversation shows what was typed
    const full = again ? again.request ?? again.content : command ? [t.aiRequests[command.id as RequestId], command.rest].filter(Boolean).join('\n') : prompt;

    const userMsg: ChatMessage = again ?? { id: crypto.randomUUID(), role: 'user', content: prompt, ...(command && { request: full }), ...(sentRefs.length && { refs: sentRefs.map(({ picture: _, ...ref }) => ref) }), ...(files.length && { files }) };
    sentRef.current = { id: userMsg.id, refs: sentRefs };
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
      agent: { id: provider, label: activeProvider?.label ?? provider },
      phase: 'starting',
      ...(web && { web: { words: [], pages: [] } }),
    };

    const nextHistory = again && !base ? messages : [...before, userMsg];
    setIdeasOpen(false);
    setMessages([...nextHistory, assistantMsg]);
    setStreaming(true);
    onStart?.();
    const since = Date.now();

    try {
      const res = await apiFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          turnId,
          provider,
          model: model.trim() || undefined,
          effort: availableEfforts.length > 0 && effort ? effort : undefined,
          lang,
          eclipseTerms: eclipseTerms === 'on',
          mode,
          chat: chatId,
          from: sentRefs.filter((r) => r.kind === 'chat').map((r) => r.chat ?? null),
          // With the web, what is pointed at goes apart: the server keeps out what the user did not agree to
          ...(web ? { web: true, message: full, refs: sentRefs.map((r) => ({ kind: r.kind, text: r.text })) } : { message: withRefs(full, sentRefs) }),
          ...(afterWeb && { afterWeb: true }),
          pictures: sentRefs.flatMap((r) => (r.picture && r.note ? [{ label: `Annotation ${r.note.n}`, data: r.picture }] : [])),
          files: files.map((f) => f.id),
          others,
          history: before.map((m) => ({ role: m.role, content: withRefs(m.request ?? m.content, m.refs), ...(m.web && { web: true }), ...(m.files && { files: m.files.map((f) => f.id) }) })),
        }),
      });
      if (!res.ok) {
        const refusal = await res.json().catch(() => null);
        // The globe lights up: a click asks the question, then sends this again
        if (refusal?.webQuestion) patchMessage(assistantId, () => ({ web: undefined, webMark: 'wanted' }));
        throw new Error(refusal?.code === 'gone' ? t.files.problems.gone : refusal?.error || `HTTP ${res.status}`);
      }
      if (!res.body) throw new Error('No response stream');
      markSent(sentRefs);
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
          if (evType === 'web-mark' && payload.mark === 'next') goesOnRef.current = userMsg;
          patchMessage(assistantId, (m) => {
            if (evType === 'started') return { phase: 'working' };
            if (evType === 'step') return { phase: 'working', steps: [...(m.steps || []), { ...payload, at: m.content.length, state: 'running' }] };
            if (evType === 'step-done') return { steps: m.steps?.map((s) => (s.id === payload.id ? { ...s, state: payload.state } : s)) };
            if (evType === 'report-changes') return { reportChanges: payload };
            if (evType === 'chunk') return { phase: 'working', content: m.content + payload.text };
            if (evType === 'error') return { status: undefined, error: payload.message, errorKind: payload.kind };
            if (evType === 'web') return { web: payload };
            if (evType === 'web-mark') return { webMark: payload.mark };
            if (evType === 'app-changes') return { changes: payload, awaitingChanges: false };
            if (evType === 'approval') return { approvals: [...(m.approvals || []), payload] };
            if (evType === 'approval-done') return { approvals: m.approvals?.filter((a) => a.id !== payload.id) };
            if (evType === 'permissions') return { permissions: payload };
            if (evType === 'done') return { approvals: undefined, ms: payload.ms };
            return {};
          });
        }
      }
    } catch (e: any) {
      patchMessage(assistantId, () => ({ status: undefined, approvals: undefined, error: e.message, awaitingChanges: false }));
    } finally {
      patchMessage(assistantId, () => ({ phase: undefined }));
      tellDone(extraText().settings.answerDone, since, prompt.slice(0, 80));
      turnIdRef.current = null;
      setStreaming(false);
    }
  }

  useEffect(() => {
    const request = goesOnRef.current;
    if (streaming || !request) return;
    goesOnRef.current = null;
    if (!messages.at(-1)?.error) void send(undefined, { again: request, web: false, afterWeb: true });
  }, [streaming]);

  const queue = useChatQueue(tab.id);
  /** A message of the queue is on its way: its files are being kept, or its answer has not started */
  const leaving = useRef(false);
  const answering = useRef(false);
  // After each complete answer, the next message leaves. Must stay after the effect above: the same request goes on first.
  useEffect(() => {
    if (streaming) {
      leaving.current = false;
      answering.current = true;
      return;
    }
    if (answering.current) {
      answering.current = false;
      const last = messages.at(-1);
      // The next one would most likely fail too, or go against what the user has just stopped
      if (last?.error || last?.stopped) setQueues(pause(chatQueues(), tab.id));
    }
    if (leaving.current || turnIdRef.current || !canSend || requested || webAsk) return;
    const { next, all } = dequeue(chatQueues(), tab.id);
    if (!next) return;
    leaving.current = true;
    setQueues(all);
    let started = false;
    void send(next.text, { queued: next, with: next.refs, web: canWeb && Boolean(next.web), onStart: () => { started = true; } }).finally(() => {
      if (started) return;
      leaving.current = false;
      setQueues(putBack(chatQueues(), tab.id, next));
    });
  }, [streaming, queue, canSend, requested, webAsk]);

  // The server ends the stream itself once the CLI has exited
  async function stopStreaming() {
    goesOnRef.current = null;
    // The messages that wait stay, but only the user sends them now
    setQueues(pause(chatQueues(), tab.id));
    if (!turnIdRef.current) return;
    const turn = turnIdRef.current;
    setMessages((list) => list.map((m, i) => (i === list.length - 1 && m.role === 'assistant' ? { ...m, stopped: true } : m)));
    await api.chatStop(turn).catch(() => {});
  }

  /** The conversation stays in the history */
  function clearChat() {
    leaveChat();
    setIdeasOpen(false);
    setChatId(crypto.randomUUID());
    setMessages([]);
    inputRef.current?.focus();
  }

  function openChat(c: Conversation) {
    setShowHistory(false);
    if (c.id === chatId || onOpen(c)) return;
    leaveChat();
    setIdeasOpen(false);
    if (c.mode) onMode(c.mode);
    setChatId(c.id);
    setMessages(c.messages);
  }

  /** An answer on its way stops, and what it said so far is kept */
  function leaveChat() {
    setWebOn(false);
    setWebAsk(null);
    setWebAnswer(null);
    if (streaming) keep();
    stopStreaming();
    // Not in the history: nothing will show its files again
    if (messages.some((m) => m.files) && !loadHistory().some((c) => c.id === chatId)) api.removeChatFiles(chatId).catch(() => {});
    clearStatus();
    setShowHistory(false);
  }

  /** Written by BIRT Studio: no agent is asked */
  function showAbilities() {
    const text = t.aiAbilities[mode === 'help' ? 'help' : 'report'];
    const id = crypto.randomUUID();
    setTyping(id);
    setMessages([{ id, role: 'assistant', author: 'BIRT Studio', content: text.text.replace('{level}', levelHints[level]).replace('{tabs}', sharing ? `\n\n${t.aiAbilities.tabs}` : ''), suggestions: [...text.next] }]);
  }

  function showIdeas() {
    setShowHistory(false);
    setIdeasOpen(true);
    ideasRef.current?.scrollIntoView({ block: 'start' });
  }

  /** Not sent: the idea is an example to adapt. It replaces another idea, never what the user wrote. */
  function writeIdea(prompt: string) {
    setInput((old) => (!old.trim() || ideaList.some((i) => i.prompt === old) ? prompt : `${old.trimEnd()}\n\n${prompt}`));
    requestAnimationFrame(() => {
      const box = inputRef.current;
      box?.focus();
      box?.setSelectionRange(box.value.length, box.value.length);
    });
  }

  /** The last answer goes to the other kind of chat, as a starting point */
  const otherMode: ChatMode = mode === 'help' ? 'report' : 'help';
  function continueThere(m: ChatMessage) {
    const text = m.content.length > MAX_CODE ? `${m.content.slice(0, MAX_CODE)}\n[cut]` : m.content;
    onContinue(otherMode, { kind: 'chat', chat: chatId, label: title || modeNames[mode], text: `[Answer from the other chat "${title || modeNames[mode]}"]\n${text}\n[End of that answer]` });
  }

  const modePlaceholder =
    mode === 'help' ? t.aiHelpPlaceholder : mode === 'app' ? t.aiAppPlaceholder : t.aiPlaceholder;
  const modeQuickPrompts =
    mode === 'help'
      ? [t.aiHelpQuick1, t.aiHelpQuick2, t.aiHelpQuick3, t.aiHelpQuick4]
      : mode === 'app'
        ? [t.aiAppQuick1, t.aiAppQuick2, t.aiAppQuick3, t.aiAppQuick4]
        : [];

  const selectionAdded = selection !== null && (joining || refs.some((r) => r.text === selection.text));
  const modeHints = { report: t.aiIntroDesc, help: t.aiHelpIntroDesc, app: t.aiAppIntroDesc };
  const modeNames = { report: t.aiModeReport, help: t.aiModeHelp, app: t.aiModeApp };
  const headed = (group: string, entries: MenuEntry[]) => entries.map((e, i) => (i ? e : { ...e, group }));
  const levelNames = { read: t.aiLevelRead, ask: t.aiLevelAsk, apply: t.aiLevelApply };
  const levelHints = { read: t.aiLevelReadHint, ask: t.aiLevelAskHint, apply: t.aiLevelApplyHint };
  // Help never changes anything; Developer mode never touches the report
  const level: AiLevel = mode === 'help' ? 'read' : settings.reportLevel;
  // Closed, with a question, or open: the shield tells the choice without words
  const LevelIcon = { read: ShieldOff, ask: ShieldQuestion, apply: ShieldCheck }[level];
  const modes: ChatMode[] = ['report', 'help', ...(settings.appMode ? (['app'] as const) : [])];
  /** What the AI may do to the report. The other modes leave no choice. */
  const levelEntries: MenuEntry[] = headed(t.aiLevel, LEVELS.map((l) => ({ id: `level:${l}`, label: levelNames[l], hint: levelHints[l], checked: level === l, onSelect: () => void saveSettings({ reportLevel: l }) })));
  const welcome = mode === 'help' ? t.aiWelcomeHelp : t.aiWelcome;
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
    { id: 'settings', label: t.settings.openAi, icon: <Settings aria-hidden />, dividerBefore: true, onSelect: () => onSettings() },
  ];
  const statusOk = testResult?.ok && !testing;
  const { audit } = axelorText(lang);
  const typedCommand = parseCommand(input, mode, axelor);
  const matchesChatCommand = typedCommand !== null && !(typedCommand.id in t.aiRequests);

  // The choice made with the arrows stays in view
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [picked]);

  return (
    <div className="@container relative flex h-full min-w-0 flex-col bg-background" {...drop.handlers}>
      {drop.over && <DropHere t={t} />}
      {/* The conversations, then what this one is for */}
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border px-1.5">
        {bar}
        {(refreshingModels || testing) && (
          <RefreshCw role="img" aria-label={testing ? t.aiTesting : t.aiRefreshModels} className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
        )}
        <IconButton
          label={t.aiHistory}
          pressed={showHistory}
          onClick={() => {
            setHistory(loadHistory());
            setShowHistory(!showHistory);
          }}
        >
          <History aria-hidden />
        </IconButton>
        <Menu
          entries={moreEntries}
          trigger={
            <IconButton label={t.aiMore}>
              <MoreHorizontal aria-hidden />
            </IconButton>
          }
        />
      </div>
      <div className="grid h-10 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-2">
        <div className="min-w-0">
          {others.length > 0 && (
            <span className="flex min-w-0 items-center gap-1.5 pl-1 text-detail text-muted-foreground" title={t.aiSeesChats(others.map((o) => o.title).join(', '))}>
              <MessagesSquare aria-hidden className="size-3.5 shrink-0 text-link" />
              <span aria-hidden>{others.length}</span>
              <span className="sr-only">{t.aiSeesChats(others.map((o) => o.title).join(', '))}</span>
            </span>
          )}
        </div>
        <SegmentedControl
          compact
          label={t.aiMode}
          value={mode}
          onValueChange={changeMode}
          options={modes.map((m) => ({ value: m, label: modeNames[m], tooltip: modeHints[m], icon: MODE_LOOKS[m].icon, chosenClass: MODE_LOOKS[m].chosenClass }))}
          className="border border-border bg-transparent"
        />
        <div className="flex justify-end">
          {messages.length > 0 && (
            <IconButton label={`${keepHistory === 'on' ? t.aiClearKept : t.aiClear} (/${lang === 'fr' ? 'effacer' : 'clear'})`} onClick={clearChat}>
              <Eraser aria-hidden />
            </IconButton>
          )}
        </div>
      </div>

      {showHistory && (
        <div className="min-h-0 flex-1 overflow-y-auto p-3" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setShowHistory(false); } }}>
          <ChatHistory
            list={history}
            current={chatId}
            onOpen={openChat}
            onPin={(id) => changeHistory((list) => togglePin(list, id))}
            onDelete={(id) => {
              changeHistory((list) => forget(list, id));
              api.removeChatFiles(id).catch(() => {});
              if (id !== chatId) return;
              stopStreaming();
              setChatId(crypto.randomUUID());
              setMessages([]);
            }}
            lang={lang}
            t={t}
          />
        </div>
      )}

      {/* Messages */}
      <div hidden={showHistory} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 text-chat leading-relaxed">
        {needsSetup && (
          <AiSetup
            lang={lang}
            onReady={async (search) => (!search || (await fetchProviders(true))) && fetchProviders()}
          />
        )}
        {!needsSetup && messages.length === 0 && !showsIdeas && (
          // Centred in the empty conversation, and scrollable when the panel is short
          <div className="flex min-h-full flex-col justify-center gap-3">
            <div className="space-y-1.5 text-center">
              <Mascot className="mx-auto mb-3 w-[90px] [@media(max-height:700px)]:w-16" />
              <h2 className="text-balance text-2xl font-semibold leading-tight tracking-tight text-foreground">
                {welcome.start}{' '}
                <span className="bg-gradient-to-r from-foreground via-link to-link bg-clip-text text-transparent">{welcome.accent}</span>
              </h2>
              <p className="mx-auto max-w-80 text-balance text-dense text-muted-foreground">{mode === 'app' ? modeHints[mode] : mode === 'help' ? t.aiWelcomeHelpHint : t.aiWelcomeHint}</p>
              {mode !== 'app' && sharing && tabCount > 1 && (
                <p className="mx-auto max-w-80 text-balance text-dense text-muted-foreground">{t.aiTabsTalk}</p>
              )}
            </div>
            {mode === 'help' && (
              <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-kind-text/25 bg-kind-text/10 px-2.5 py-1 text-detail font-medium text-kind-text">
                <ShieldOff aria-hidden className="size-3.5 shrink-0" />
                <span>{t.aiWelcomeHelpBadge}</span>
              </div>
            )}
            {mode !== 'app' && (
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="outline" size="sm" className="rounded-full px-3" onClick={showAbilities}>
                  <Sparkles aria-hidden className="text-link" />
                  {t.aiAbilities.button}
                </Button>
                <Button variant="outline" size="sm" className="rounded-full px-3" onClick={showIdeas}>
                  <Lightbulb aria-hidden className="text-link" />
                  {t.aiAbilities.ideas.button}
                </Button>
              </div>
            )}
            {mode !== 'app' ? (
              <div className="space-y-2.5" data-tour="ai-welcome">
                <div className="divide-y divide-border-soft overflow-hidden rounded-card border border-border bg-surface/60">
                  {(mode === 'report'
                    ? ([
                        ['explain', refs.length ? t.aiWelcomeCards.explainThisTitle : t.aiWelcomeCards.explainTitle, t.aiWelcomeCards.explainHint, Search, () => send(`/${COMMANDS.find((c) => c.id === 'explain')![lang]}`), t.aiRequests.explain],
                        ['rename', t.aiWelcomeCards.bulkTitle, t.aiWelcomeCards.bulkHint, Pencil, () => send(`/${COMMANDS.find((c) => c.id === 'rename')![lang]}`), t.aiRequests.rename],
                        ['fix', t.aiWelcomeCards.fixTitle, t.aiWelcomeCards.fixHint, Wrench, () => send(`/${COMMANDS.find((c) => c.id === 'fix')![lang]}`), t.aiRequests.fix],
                      ] as const)
                    : ([
                        ['explain', refs.length ? t.aiWelcomeCards.helpExplainThisTitle : t.aiWelcomeCards.helpExplainTitle, t.aiWelcomeCards.helpExplainHint, Search, () => send(`/${COMMANDS.find((c) => c.id === 'explain')![lang]}`), t.aiRequests.explain],
                        axelor
                          ? ['axelor', t.aiWelcomeCards.helpAxelorTitle, t.aiWelcomeCards.helpAxelorHint, Building2, () => send(`/${COMMANDS.find((c) => c.id === 'axelor')![lang]}`), t.aiRequests.axelor] as const
                          : ['audit', audit.title, audit.hint, ClipboardCheck, () => send(audit.request), audit.request] as const,
                        ['how', t.aiWelcomeCards.helpHowTitle, t.aiWelcomeCards.helpHowHint, CircleHelp, () => send(t.aiHelpQuick4), t.aiHelpQuick4],
                      ] as const)
                  ).map(([id, label, hint, Icon, run, tooltip]) => (
                    <button
                      key={id}
                      type="button"
                      title={tooltip}
                      onClick={run}
                      disabled={!canSend}
                      className={cn(
                        'flex w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left hover:bg-fill disabled:cursor-default disabled:opacity-50',
                        FOCUS_RING,
                        'focus-visible:-outline-offset-2',
                      )}
                    >
                      <Icon aria-hidden className={cn('mt-0.5 size-4 shrink-0', mode === 'help' ? 'text-kind-text' : 'text-link')} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-dense font-medium text-foreground">{label}</span>
                        <span className="mt-0.5 block text-detail leading-snug text-muted-foreground">{hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {(mode === 'report'
                    ? ([
                        ['total', t.aiWelcomeCards.chipTotal, () => send(`/${COMMANDS.find((c) => c.id === 'total')![lang]}`), t.aiRequests.total],
                        ['formats', t.aiWelcomeCards.chipFormats, () => send(`/${COMMANDS.find((c) => c.id === 'formats')![lang]}`), t.aiRequests.formats],
                        axelor
                          ? ['axelor', t.aiWelcomeCards.chipAxelor, () => send(`/${COMMANDS.find((c) => c.id === 'axelor')![lang]}`), t.aiRequests.axelor] as const
                          : ['audit', audit.chip, () => send(audit.request), audit.request] as const,
                      ] as const)
                    : ([
                        ['check', t.aiWelcomeCards.helpChipCheck, () => send(`/${COMMANDS.find((c) => c.id === 'check')![lang]}`), t.aiRequests.check],
                        ['data', t.aiWelcomeCards.helpChipData, () => send(t.aiHelpQuick2), t.aiHelpQuick2],
                      ] as const)
                  ).map(([id, label, run, tooltip]) => (
                    <button
                      key={id}
                      type="button"
                      title={tooltip}
                      onClick={run}
                      disabled={!canSend}
                      className={cn(
                        'cursor-pointer rounded-full border border-border bg-background px-2.5 py-1 text-detail font-medium text-foreground hover:bg-fill disabled:cursor-default disabled:opacity-50',
                        FOCUS_RING,
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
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
            )}
          </div>
        )}

        {messages.map((m) => {
          const live = streaming && messages.at(-1) === m;
          const notes = m.permissions && m.reportChanges ? { ...m.permissions, applied: m.permissions.applied.filter((p) => NOT_IN_CARD.includes(p.tool)) } : m.permissions;
          const turn = foldedTurn(m.content, m.steps ?? [], live);
          return m.role === 'user' ? (
            <div key={m.id} aria-label={t.you} role="group" className="ml-12 space-y-1.5">
              {m.refs && <RefTags refs={m.refs} t={t} />}
              {m.files && <FileChips files={m.files} lang={lang} t={t} />}
              {editing === m.id && m.id === lastRequest?.id ? (
                <EditRequest message={m} changed={!!messages[messages.indexOf(m) + 1]?.reportChanges} disabled={streaming || !canSend} onSend={(text) => sendAgain(m, text)} onCancel={() => setEditing(null)} t={t} />
              ) : (
                <div className="whitespace-pre-wrap break-words rounded-[14px] rounded-br-[4px] bg-primary px-3 py-2 text-primary-foreground">
                  {m.content}
                </div>
              )}
              {m.id === lastRequest?.id && editing !== m.id && !streaming && (
                <RequestTools disabled={!canSend} onEdit={() => setEditing(m.id)} onAgain={() => sendAgain(m, m.content)} />
              )}
            </div>
          ) : (
            <div key={m.id} className="space-y-2 text-foreground">
              {!(live && m.phase === 'starting') && (
                <div className="flex items-center gap-1.5 text-detail text-muted-foreground">
                  {m.agent ? <AgentLogo id={m.agent.id} label={m.agent.label} className="size-3.5" /> : <Bot aria-hidden className="size-3.5" />}
                  {m.author || t.aiAssistant}
                </div>
              )}
              <TurnWork message={m} rows={turn.work} live={live} t={t} />
              {live && m.phase && m.agent && !turn.answer && !m.approvals?.length && m.steps?.at(-1)?.state !== 'running' && <AgentActivity agent={m.agent} phase={m.phase} t={t} />}
              {m.status && <div className="animate-pulse text-dense text-muted-foreground">{m.status}</div>}
              {turn.answer && (typing === m.id ? <TypedText text={m.content} onDone={() => setTyping('')} t={t} /> : <ChatText text={turn.answer} t={t} />)}
              {m.web && !m.error && <WebTrace web={m.web} busy={streaming && messages.at(-1) === m} t={t} />}
              {m.webMark && messages.at(-1) === m && !streaming && canWeb && m.webMark === 'wanted' && !m.error && (
                <p className="text-dense text-link">{t.webSearch.wanted}</p>
              )}
              {m.webMark === 'next' && <p className="text-detail text-muted-foreground">{t.webSearch.goesOn}</p>}
              {m.stopped && !m.error && m.ms === undefined && <div className="text-dense text-muted-foreground">{t.aiStopped}</div>}
              {m.error && m.errorKind === 'free-limit' && (
                // Nothing is broken: the free use is over for today
                <div role="alert" className="space-y-2 rounded-card border border-border bg-muted px-3 py-2 text-dense text-foreground">
                  <p>{m.error}</p>
                  {provider === 'opencode' && messages.at(-1) === m && (
                    <Button variant="outline" size="sm" onClick={() => void openTerminal()}><Terminal aria-hidden />{t.aiConnectOpenCode}</Button>
                  )}
                </div>
              )}
              {m.error && m.errorKind !== 'free-limit' && (
                <div role="alert" className="rounded-card border border-border bg-destructive/10 px-3 py-2 text-dense text-destructive">
                  {m.error}
                </div>
              )}
              {m.approvals?.map((a) => <ApprovalCard key={a.id} approval={a} t={t} onAnswer={(decision) => answerApproval(m.id, a.id, decision)} />)}
              {notes && notes.applied.length + notes.refused.length > 0 && <PermissionList {...notes} t={t} />}
              {m.reportChanges && (
                <TurnChangesCard
                  changes={m.reportChanges}
                  path={reportPath}
                  current={reportBlob}
                  busy={streaming}
                  latest={messages.at(-1) === m}
                  onRevert={async () => {
                    await onRevertTurn(m.reportChanges!.turnId);
                    markReverted(m.id, true);
                  }}
                  onBack={() => markReverted(m.id, false)}
                  lang={lang}
                  t={t}
                />
              )}
              {m.changes && <AppChangesCard message={m} changes={m.changes} t={t} onRollback={() => rollback(m)} />}
              {m.suggestions && typing !== m.id && messages.at(-1) === m && (
                <div className="flex flex-col items-start gap-1.5 pt-1">
                  {m.suggestions.map((q) => (
                    <Button key={q} variant="outline" size="sm" className="h-auto min-h-7 whitespace-normal rounded-full px-3 py-1 text-left" disabled={!canSend} onClick={() => send(q)}>{q}</Button>
                  ))}
                  {!showsIdeas && (
                    <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={showIdeas}>
                      <Lightbulb aria-hidden />
                      {t.aiAbilities.ideas.button}
                    </Button>
                  )}
                  {mode === 'help' && (
                    <Button variant="primary" size="sm" className="mt-1.5" onClick={onChat}>
                      <Sparkles aria-hidden />
                      {t.aiAbilities.openChat}
                    </Button>
                  )}
                </div>
              )}
              {mode !== 'app' && !m.suggestions && m.content && !streaming && messages.at(-1) === m && (
                <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" title={t.aiContinueHint} onClick={() => continueThere(m)}>
                  <MessageSquareShare aria-hidden />
                  {t.aiContinue(modeNames[otherMode])}
                </Button>
              )}
            </div>
          );
        })}
        {!needsSetup && showsIdeas && (
          <section ref={ideasRef} aria-label={t.aiAbilities.ideas.button} className="space-y-2">
            <div className="flex items-center gap-2">
              <Lightbulb aria-hidden className="size-4 shrink-0 text-link" />
              <h3 className="flex-1 font-medium text-foreground">{t.aiAbilities.ideas.button}</h3>
              <IconButton label={t.aiAbilities.ideas.close} onClick={() => { setIdeasOpen(false); inputRef.current?.focus(); }}>
                <X aria-hidden />
              </IconButton>
            </div>
            <ChatText text={mode === 'help' ? t.aiAbilities.ideas.help : t.aiAbilities.ideas.report} t={t} />
            {ideaList.map(({ title: name, prompt }) => (
              <button
                key={name}
                type="button"
                className={cn('w-full cursor-pointer rounded-card border border-border bg-surface/60 px-3 py-2 text-left hover:bg-fill', FOCUS_RING)}
                onClick={() => writeIdea(prompt)}
              >
                <span className="block text-dense font-medium text-foreground">{name}</span>
                <span className="block text-detail text-muted-foreground">{prompt}</span>
              </button>
            ))}
          </section>
        )}
        <div ref={endRef} />
      </div>

      <div hidden={needsSetup} className="max-h-[60%] shrink-0 overflow-y-auto">
        {/* App Self-Edit Mode Warning */}
        {mode === 'app' && (
          <div className="mx-3 mb-2 flex items-start gap-2 rounded-card bg-warning/10 px-3 py-2 text-detail leading-snug text-warning">
            <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <div>
              <strong className="mr-1">{t.aiModeAppBadge}:</strong>
              <span>{settings.appFolder ? previewExtrasText().developer.scope(settings.appFolder) : previewExtrasText().developer.scopeShort}</span>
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

      {webAsk && (
        <div className="max-h-[70%] shrink-0 overflow-y-auto">
          <WebQuestion key={chatId} given={webAnswer} sends={webAsk.then !== 'on'} onAnswer={answerWeb} onCancel={() => setWebAsk(null)} lang={lang} t={t} />
        </div>
      )}

      <ChatQueue
        queue={queue}
        canResume={canSend && !streaming}
        onResume={() => setQueues(resume(chatQueues(), tab.id))}
        onEdit={(id) => {
          const { taken, all } = take(chatQueues(), tab.id, id);
          setQueues(all);
          if (taken) toBox(taken);
        }}
        onRemove={(id) => setQueues(cancel(chatQueues(), tab.id, id))}
        onMove={(id, by) => setQueues(move(chatQueues(), tab.id, id, by))}
      />

      {/* Message box */}
      <div hidden={needsSetup} className="relative mx-3 shrink-0 rounded-dialog border border-border bg-raised p-2 shadow-sm focus-within:border-ring">
        {commands.length > 0 && (
          <div
            ref={listRef}
            role="listbox"
            aria-label={t.aiCommands}
            className="absolute inset-x-0 bottom-full z-20 mb-1.5 max-h-80 overflow-y-auto rounded-card border border-border bg-raised p-1.5 shadow-float"
          >
            {commands.map((c, i) => (
              <div key={c.id}>
                {commands[i - 1]?.group !== c.group && <div className="px-2 pb-0.5 pt-1.5 text-detail text-muted-foreground">{t.aiCommandGroups[c.group]}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === picked}
                  // The box keeps the focus
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pickCommand(c.id)}
                  className={cn('block w-full cursor-pointer rounded-control px-2 py-1 text-left', i === picked ? 'bg-selected' : 'hover:bg-fill')}
                >
                  <span className="block font-mono text-dense font-medium text-foreground">/{c[lang]}</span>
                  <span className="block truncate text-detail text-muted-foreground">{t.aiCommandHelp[c.id]}</span>
                </button>
              </div>
            ))}
          </div>
        )}
        {webOn && webAnswer && !webAsk && <WebStatus answer={webAnswer} onChange={() => setWebAsk({ then: 'on' })} t={t} />}
        {!webOn && usedWeb && mode === 'report' && level === 'apply' && <p className="px-1.5 pb-1 pt-0.5 text-detail text-muted-foreground">{t.webSearch.careful}</p>}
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
            {refs.some((r) => r.picture) && activeProvider && !activeProvider.pictures && <p className="pt-1 text-detail text-muted-foreground">{t.notes.noPicture(activeProvider.label)}</p>}
          </div>
        )}
        {(attached.files.length > 0 || attached.reading.length > 0) && (
          <div className="max-h-32 overflow-y-auto px-1 pb-1 pt-0.5">
            <FileChips files={attached.files} reading={attached.reading} lang={lang} t={t} onRemove={(file) => { attached.remove(file); inputRef.current?.focus(); }} />
          </div>
        )}
        <FileNotes
          files={attached.files}
          problems={attached.problems}
          agent={(activeModelObj?.pictures === false && activeModelObj.label) || activeProvider?.label || t.aiAssistant}
          seesPictures={!activeProvider || (Boolean(activeProvider.pictures) && activeModelObj?.pictures !== false)}
          web={webOn}
          app={mode === 'app'}
          lang={lang}
          t={t}
        />
        <textarea
          ref={inputRef}
          rows={2}
          value={input}
          onPaste={(e) => {
            const files = pastedFiles(e.clipboardData);
            if (!files.length) return;
            e.preventDefault();
            addFiles(files);
          }}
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
                pickCommand((commands[picked] ?? commands[0]).id);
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
              submit();
            }
          }}
          placeholder={modePlaceholder}
          aria-label={modePlaceholder}
          className="block max-h-40 min-h-12 w-full resize-none bg-transparent px-1.5 py-1 text-ui text-foreground outline-none [field-sizing:content] placeholder:text-muted-foreground"
        />

        <VoiceNotice voice={voice} onSettings={() => onSettings('voice')} t={t} />
        {voice.phase !== 'idle' && <VoiceBar voice={voice} t={t} />}
        <div hidden={voice.phase !== 'idle'} className={cn('flex items-center', voice.phase !== 'idle' && 'hidden')}>
          <div className="flex min-w-0 flex-1 items-center">
            <AgentPicker
              open={picking}
              onOpenChange={setPicking}
              agents={providers}
              agent={activeProvider}
              onAgent={changeProvider}
              source={source}
              onSource={changeSource}
              model={model}
              onModel={changeModel}
              efforts={availableEfforts}
              effort={effort}
              onEffort={changeEffort}
              appMode={mode === 'app'}
              lang={lang}
              t={t}
            />
            {mode !== 'app' && <AttachButton onFiles={addFiles} t={t} />}
            {canWeb && <WebGlobe on={webOn} wanted={Boolean(toRepeat)} disabled={!canSend} onClick={() => void clickGlobe()} t={t} />}
            {/* Always in sight, whatever the width */}
            {mode === 'report' && (
              <PickMenu className="h-8 shrink-0 px-2 [&_svg]:size-4 @max-[22rem]:[&>span]:hidden" icon={<LevelIcon aria-hidden className={cn(level === 'apply' && 'text-warning')} />} label={t.aiLevel} title={`${t.aiLevel} : ${levelNames[level]}. ${levelHints[level]}`} entries={levelEntries} />
            )}
          </div>

          <VoiceButton voice={voice} t={t} />
          {streaming && (input.trim() || refs.some((r) => r.note)) && (
            <Button variant="primary" size="icon" className="mr-1 size-8 rounded-full" onClick={submit} disabled={attached.reading.length > 0} aria-label={previewExtrasText().queue.add} title={previewExtrasText().queue.add}>
              <ArrowUp aria-hidden />
            </Button>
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
              onClick={submit}
              disabled={(!input.trim() && !refs.some((r) => r.note)) || attached.reading.length > 0 || (!canSend && !matchesChatCommand)}
              aria-label={t.aiSend}
              title={t.aiSend}
            >
              <ArrowUp aria-hidden />
            </Button>
          )}
        </div>
      </div>

      {/* What the message is about: the whole report, and what the user adds */}
      <div hidden={needsSetup} className="mx-[22px] mb-3 flex h-9 shrink-0 items-center gap-1.5 rounded-b-[14px] border border-t-0 border-border pl-3 pr-1.5 text-[12.5px] text-muted-foreground">
        <span className="flex shrink-0 items-center gap-1.5" title={t.aiSeesReport}>
          <FileText aria-hidden className="size-3.5" />
          {t.aiWholeReport}
        </span>
        <QuotaMeter agent={active ? activeProvider?.id : undefined} model={model} busy={streaming} onOpen={() => onSettings('usage')} lang={lang} t={t} />
        {mode !== 'app' &&
          (selectionAdded ? (
            <span className="ml-auto flex min-w-0 items-center gap-1 pr-1.5 text-success">
              <Check aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">{t.aiSelectionAdded}</span>
            </span>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto min-w-0 shrink gap-1 px-2 text-link"
              disabled={!selection}
              title={selection ? `${t.aiAddSelection} (${selection.label})` : t.aiAddSelectionNone}
              onClick={() => {
                if (selection) setRefs((prev) => addRef(prev, selection));
                inputRef.current?.focus();
              }}
            >
              <Plus aria-hidden />
              <span className="truncate">{selection ? t.aiAddNamed(selection.label) : t.aiAddSelection}</span>
            </Button>
          ))}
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
  const made = changes.generated?.count ?? 0;
  const s = previewExtrasText().developer;
  if (changes.files.length === 0 && !made) {
    return <div className="text-dense text-muted-foreground">{t.aiChangesNone}</div>;
  }
  const { rollback } = message;
  return (
    <div className="space-y-2">
      <div className="divide-y divide-border-soft overflow-hidden rounded-card border border-border text-dense">
        <div className="px-3 py-1.5 font-medium">{changes.files.length ? t.aiChangesTitle.replace('{n}', String(changes.files.length)) : s.onlyBuilt}</div>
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
        {made > 0 && <div className="px-3 py-1.5 text-detail text-muted-foreground" title={changes.generated!.folders.join('\n')}>{s.built(made)}</div>}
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

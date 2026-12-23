import { useEffect, useRef, useState } from 'react';
import { Bot, Cpu, Send, Sparkles, Terminal } from 'lucide-react';
import { api } from '../api';
import type { ChatMessage, ChatProvider, ElementInspector } from '../types';
import type { Lang, Messages } from '../i18n';

interface Props {
  inspector: ElementInspector | null;
  lang: Lang;
  t: Messages;
}

export function AiChatPanel({ inspector, lang, t }: Props) {
  const [providers, setProviders] = useState<ChatProvider[]>([]);
  const [provider, setProvider] = useState<string>('claude');
  const [mcpCmd, setMcpCmd] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .chatProviders()
      .then((res) => {
        setProviders(res.providers);
        setMcpCmd(res.mcpCommand);
        const saved = localStorage.getItem('birt-studio-ai-provider');
        const match = res.providers.find((p) => p.id === saved && p.available);
        const avail = match || res.providers.find((p) => p.available);
        if (avail) setProvider(avail.id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function changeProvider(id: string) {
    setProvider(id);
    localStorage.setItem('birt-studio-ai-provider', id);
  }

  async function send(textOverride?: string) {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || streaming) return;
    setInput('');

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: prompt };
    const assistantId = crypto.randomUUID();
    const activeLabel = providers.find((p) => p.id === provider)?.label || provider;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      status: `${activeLabel}...`,
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantMsg]);
    setStreaming(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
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
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, status: undefined, error: e.message } : m)),
      );
    } finally {
      setStreaming(false);
    }
  }

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-950 min-w-0">
      <div className="flex items-center justify-between px-2.5 h-9 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/70 shrink-0 gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
          {t.aiChat}
        </div>

        <select
          value={provider}
          onChange={(e) => changeProvider(e.target.value)}
          className="px-2 py-0.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-200 max-w-[175px]"
        >
          {providers.map((p) => (
            <option key={p.id} value={p.id} disabled={!p.available}>
              {p.label} {p.available ? '' : t.notInstalled}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between px-2.5 py-1 text-[11px] border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/30 text-slate-500 dark:text-slate-400 shrink-0">
        <span className="truncate">
          {t.context}:{' '}
          <strong className="text-slate-800 dark:text-slate-200">
            {inspector ? `${inspector.type} #${inspector.id}` : t.reportRoot}
          </strong>
        </span>
        <span
          className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 shrink-0"
          title={`MCP: ${mcpCmd}`}
        >
          <Cpu className="w-3 h-3" />
          {t.mcpLive}
        </span>
      </div>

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
              <span>{m.role === 'user' ? t.you : providers.find((p) => p.id === provider)?.label || provider}</span>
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
          <button
            onClick={() => send()}
            disabled={streaming || !input.trim()}
            className="p-2 rounded bg-violet-600 hover:bg-violet-500 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 text-white"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

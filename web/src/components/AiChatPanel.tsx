import { useEffect, useRef, useState } from 'react';
import { Bot, Cpu, Send, Sparkles, Terminal } from 'lucide-react';
import { api } from '../api';
import type { ChatMessage, ChatProvider, ElementInspector } from '../types';

interface Props {
  inspector: ElementInspector | null;
}

export function AiChatPanel({ inspector }: Props) {
  const [providers, setProviders] = useState<ChatProvider[]>([]);
  const [provider, setProvider] = useState<string>('claude');
  const [mcpCmd, setMcpCmd] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.chatProviders().then((res) => {
      setProviders(res.providers);
      setMcpCmd(res.mcpCommand);
      const avail = res.providers.find((p) => p.available);
      if (avail) setProvider(avail.id);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function send(textOverride?: string) {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || streaming) return;
    setInput('');

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: prompt };
    const assistantId = crypto.randomUUID();
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      status: `Starting ${provider} CLI...`,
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
    <div className="flex flex-col h-full bg-slate-950 min-w-0">
      {/* Header */}
      <div className="flex items-center justify-between px-2.5 h-9 border-b border-slate-800 bg-slate-900/70 shrink-0 gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
          <Sparkles className="w-3.5 h-3.5 text-violet-400" />
          AI Chat
        </div>

        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          className="px-2 py-0.5 text-[11px] bg-slate-900 border border-slate-700 rounded text-slate-200 max-w-[190px]"
        >
          {providers.map((p) => (
            <option key={p.id} value={p.id} disabled={!p.available}>
              {p.label} {p.available ? '' : '(not installed)'}
            </option>
          ))}
        </select>
      </div>

      {/* Live Context & MCP indicator */}
      <div className="flex items-center justify-between px-2.5 py-1 text-[11px] border-b border-slate-800/80 bg-slate-900/30 text-slate-400 shrink-0">
        <span className="truncate">
          Context:{' '}
          <strong className="text-slate-200">
            {inspector ? `${inspector.type} #${inspector.id}` : 'Report'}
          </strong>
        </span>
        <span
          className="flex items-center gap-1 text-emerald-400 shrink-0"
          title={`MCP tools attached automatically: ${mcpCmd}`}
        >
          <Cpu className="w-3 h-3" />
          MCP live
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {messages.length === 0 && (
          <div className="space-y-2.5 text-slate-400 pt-2">
            <div className="flex items-center gap-1.5 text-slate-300 font-medium">
              <Terminal className="w-3.5 h-3.5 text-violet-400" />
              Subscription CLI + Live BIRT MCP
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Runs your local Claude or Codex subscription CLI wired to BIRT Studio&apos;s live{' '}
              <code className="text-slate-300">IDesignEngine</code> MCP tools. Changes appear immediately in Visual, Code, and Preview with Ctrl+Z undo.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                'Inspect the selected element and summarize its styling',
                'Make the selected element bold and navy (#1e3a8a)',
                'Check if the report renders cleanly to PDF',
              ].map((q) => (
                <button
                  key={q}
                  onClick={() => send(q)}
                  className="text-left px-2 py-1 text-[11px] rounded border border-slate-800 bg-slate-900/60 hover:border-violet-500/50 hover:text-slate-200 transition"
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
                ? 'bg-blue-600/20 border border-blue-500/30 text-slate-100 ml-4'
                : 'bg-slate-900 border border-slate-800 text-slate-200 mr-2'
            }`}
          >
            <div className="flex items-center gap-1 text-[10px] text-slate-400 mb-1">
              {m.role === 'assistant' && <Bot className="w-3 h-3 text-violet-400" />}
              <span>{m.role === 'user' ? 'You' : provider}</span>
            </div>
            {m.status && <div className="text-[11px] text-violet-300 animate-pulse">{m.status}</div>}
            {m.content && <div className="whitespace-pre-wrap leading-relaxed break-words">{m.content}</div>}
            {m.error && (
              <div className="mt-1 text-[11px] text-red-300 bg-red-950/60 p-1.5 rounded border border-red-800/60">
                {m.error}
              </div>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <div className="p-2 border-t border-slate-800 bg-slate-900/40 shrink-0">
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
            placeholder="Ask Claude/Codex to edit this report..."
            className="flex-1 resize-none px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
          />
          <button
            onClick={() => send()}
            disabled={streaming || !input.trim()}
            className="p-2 rounded bg-violet-600 hover:bg-violet-500 disabled:bg-slate-800 disabled:text-slate-500 text-white"
            title="Send (Enter)"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

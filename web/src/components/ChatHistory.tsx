import { useState } from 'react';
import { MessageSquare, Pin, Search, Trash2 } from 'lucide-react';
import { byPeriod, searchHistory, type Conversation } from '../lib/chat-history';
import { cn, FOCUS_RING } from '../lib/cn';
import type { Lang, Messages } from '../i18n';
import { Button } from './ui/button';
import { EmptyState } from './ui/empty';
import { IconButton } from './ui/icon-button';

interface Props {
  list: Conversation[];
  /** The one on screen */
  current: string;
  onOpen: (conversation: Conversation) => void;
  onPin: (id: string) => void;
  onDelete: (id: string) => void;
  lang: Lang;
  t: Messages;
}

export function ChatHistory({ list, current, onOpen, onPin, onDelete, lang, t }: Props) {
  const [query, setQuery] = useState('');
  // The first click on the bin asks, the second deletes
  const [asked, setAsked] = useState<string | null>(null);
  const periods = byPeriod(searchHistory(list, query));

  if (list.length === 0) return <EmptyState compact icon={<MessageSquare />} title={t.aiHistoryEmpty} />;
  return (
    <div>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-2 top-2 size-3.5 text-muted-foreground" />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.aiHistoryFind}
          aria-label={t.aiHistoryFind}
          className={cn('h-[30px] w-full rounded-control border border-border bg-field pl-7 pr-2 text-dense placeholder:text-muted-foreground', FOCUS_RING)}
        />
      </div>
      {periods.length === 0 && <p className="px-2 py-3 text-dense text-muted-foreground">{t.aiHistoryNone}</p>}
      {periods.map(([period, found]) => (
        <section key={period} aria-label={t.aiPeriods[period]}>
          <h3 className="px-2 pb-1 pt-3 text-detail text-muted-foreground">{t.aiPeriods[period]}</h3>
          {found.map((c) => {
            const when = new Date(c.updated);
            const date = period === 'today' || period === 'yesterday' ? when.toLocaleTimeString(lang, { timeStyle: 'short' }) : when.toLocaleDateString(lang, { dateStyle: 'medium' });
            return (
              <div key={c.id} onMouseLeave={() => setAsked(null)} className={cn('group flex items-center gap-0.5 rounded-control pr-1 hover:bg-fill focus-within:bg-fill', c.id === current && 'bg-selected')}>
                <button type="button" aria-current={c.id === current || undefined} onClick={() => onOpen(c)} className={cn('min-w-0 flex-1 cursor-pointer rounded-control px-2 py-1.5 text-left', FOCUS_RING, 'focus-visible:-outline-offset-2')}>
                  <span className="block truncate text-dense font-medium text-foreground">{c.title}</span>
                  <span className="block truncate text-detail text-muted-foreground">{[c.report, date].filter(Boolean).join(', ')}</span>
                </button>
                {asked === c.id ? (
                  <Button variant="destructive" size="sm" autoFocus onClick={() => onDelete(c.id)}>{t.aiHistoryDelete}</Button>
                ) : (
                  <span className="flex opacity-0 focus-within:opacity-100 group-hover:opacity-100 has-[[aria-pressed=true]]:opacity-100">
                    <IconButton label={c.pinned ? t.aiHistoryUnpin : t.aiHistoryPin} pressed={!!c.pinned} onClick={() => onPin(c.id)}>
                      <Pin aria-hidden />
                    </IconButton>
                    <IconButton label={t.aiHistoryDelete} onClick={() => setAsked(c.id)}>
                      <Trash2 aria-hidden />
                    </IconButton>
                  </span>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

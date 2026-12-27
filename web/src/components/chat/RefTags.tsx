import { IconButton } from '../ui/icon-button';
import { cn } from '../../lib/cn';
import { Code, MessagesSquare, MessageSquareText, Tag, X } from 'lucide-react';
import type { Messages } from '../../i18n';
import { type ChatRef } from '../../lib/chat-refs';

/** What a message points at. Without `onRemove`, it is already sent. */
export function RefTags({ refs, t, onRemove }: { refs: ChatRef[]; t: Messages; onRemove?: (ref: ChatRef) => void }) {
  return (
    <ul aria-label={t.aiRefs} className="flex flex-wrap gap-1.5">
      {refs.map((ref) => (
        <li key={ref.text} title={ref.text} className={cn('flex h-7 min-w-0 max-w-full items-center gap-1.5 rounded-card bg-fill pl-2 text-dense text-foreground', onRemove ? 'pr-0.5' : 'pr-2')}>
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

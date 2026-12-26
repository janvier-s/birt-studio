import { useState } from 'react';
import { Pencil, RefreshCw } from 'lucide-react';
import type { Messages } from '../i18n';
import { extraText } from '../lib/extra-text';
import type { ChatMessage } from '../types';
import { Button } from './ui/button';
import { IconButton } from './ui/icon-button';

/** Under the last request: correct it, or ask the same again */
export function RequestTools({ disabled, onEdit, onAgain }: { disabled: boolean; onEdit: () => void; onAgain: () => void }) {
  const text = extraText().chat;
  return (
    <div className="flex justify-end gap-0.5 text-muted-foreground">
      <IconButton label={text.edit} disabled={disabled} onClick={onEdit}><Pencil aria-hidden /></IconButton>
      <IconButton label={text.again} disabled={disabled} onClick={onAgain}><RefreshCw aria-hidden /></IconButton>
    </div>
  );
}

export function EditRequest({ message, changed, disabled, onSend, onCancel, t }: {
  message: ChatMessage;
  /** The answer changed the report: sending again does not take that back */
  changed: boolean;
  disabled: boolean;
  onSend: (text: string) => void;
  onCancel: () => void;
  t: Messages;
}) {
  const text = extraText().chat;
  const [draft, setDraft] = useState(message.content);
  const ready = !disabled && draft.trim() !== '';
  return (
    <div className="space-y-2 rounded-card border border-border bg-background p-2.5">
      <textarea
        autoFocus
        aria-label={text.edit}
        rows={Math.min(10, Math.max(2, draft.split('\n').length))}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape') onCancel();
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (ready) onSend(draft);
          }
        }}
        className="w-full resize-none rounded-control border border-border bg-field px-2 py-1.5 text-foreground focus:outline-none"
      />
      <p className="text-detail text-muted-foreground">{text.replaces}{changed && ` ${text.changes}`}</p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>{t.cancel}</Button>
        <Button variant="primary" size="sm" disabled={!ready} onClick={() => onSend(draft)}>{text.send}</Button>
      </div>
    </div>
  );
}

// The two small bars over the canvas: several elements selected, and where something is used
import { ChevronLeft, ChevronRight, Compass, Sparkles, Trash2, X } from 'lucide-react';
import type { Messages } from '../../i18n';
import { multiText } from '../../lib/multi-annot-text';
import type { Usage, UsageTarget } from '../../lib/where-used';
import { cn } from '../../lib/cn';
import { Button } from '../ui/button';
import { IconButton } from '../ui/icon-button';

const BAR = 'pointer-events-auto flex min-w-0 max-w-full items-center gap-1 rounded-full border border-border bg-raised py-0.5 pl-3 pr-1 text-dense text-foreground shadow-float';

export function SelectionBar({ count, canDelete, onSend, onDelete, onCollapse, t }: {
  count: number;
  canDelete: boolean;
  onSend: () => void;
  onDelete: () => void;
  onCollapse: () => void;
  t: Messages;
}) {
  const s = multiText().select;
  return (
    <div role="toolbar" aria-label={s.count(count)} data-testid="selection-bar" className={BAR}>
      <span role="status" className="truncate font-medium">{s.count(count)}</span>
      <Button variant="ghost" size="sm" className="rounded-full" onClick={onSend}><Sparkles aria-hidden />{t.sendToAi}</Button>
      <Button variant="ghost" size="sm" className="rounded-full text-destructive" disabled={!canDelete} onClick={onDelete}><Trash2 aria-hidden />{s.remove}</Button>
      <IconButton label={s.collapse} className="size-6 rounded-full" onClick={onCollapse}><X aria-hidden /></IconButton>
    </div>
  );
}

export function UsageBar({ target, usages, at, onStep, onClose, t }: {
  target: UsageTarget;
  usages: Usage[];
  /** The one shown, from 0; -1 before the first */
  at: number;
  onStep: (direction: -1 | 1) => void;
  onClose: () => void;
  t: Messages;
}) {
  const s = multiText().used;
  const shown = usages[at];
  return (
    <div role="toolbar" aria-label={s.find} data-testid="usage-bar" className={cn(BAR, 'border-warning')}>
      <Compass aria-hidden className="size-4 shrink-0 text-warning" />
      <span role="status" className="min-w-0 truncate" title={`${s.kinds[target.kind]} ${target.name}`}>
        <strong className="font-medium">{target.name}</strong> · {s.count(usages.length)}
        {shown && <span className="text-muted-foreground"> · {s.position(at + 1, usages.length)}: {shown.elementName} {s.reasons[shown.reason]}</span>}
      </span>
      <IconButton label={s.previous} className="size-6 rounded-full" disabled={!usages.length} onClick={() => onStep(-1)}><ChevronLeft aria-hidden /></IconButton>
      <IconButton label={s.next} className="size-6 rounded-full" disabled={!usages.length} onClick={() => onStep(1)}><ChevronRight aria-hidden /></IconButton>
      <IconButton label={t.closeDialog} className="size-6 rounded-full" onClick={onClose}><X aria-hidden /></IconButton>
    </div>
  );
}

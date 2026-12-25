import { useEffect, useRef } from 'react';
import { ShieldQuestion } from 'lucide-react';
import { Button } from './ui/button';
import type { Messages } from '../i18n';
import { askKind, canAllowAll, countNotes, targetText, visible } from '../lib/approval';
import type { Approval, ApprovalDecision, PermissionNote } from '../types';

const VALUE = 'max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-control bg-fill px-2 py-1 font-mono text-detail';

/** The question BIRT Studio asks before an action of the AI. All its text comes from the action, never from the AI. */
export function ApprovalCard({ approval, t, onAnswer }: { approval: Approval; t: Messages; onAnswer: (decision: ApprovalDecision) => void }) {
  const refuse = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Someone who is typing keeps the text box
    const at = document.activeElement as HTMLInputElement | null;
    if (!at?.value && !at?.isContentEditable) refuse.current?.focus();
  }, []);
  const target = targetText(approval.target);
  return (
    <div role="group" aria-label={t.aiAsk[askKind(approval)]} className="space-y-2 rounded-card border border-warning/60 bg-raised px-3 py-2.5 text-dense text-foreground">
      <div className="flex items-start gap-2 font-semibold">
        <ShieldQuestion aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
        <span>{t.aiAsk[askKind(approval)]}</span>
      </div>
      {approval.again && <p className="text-warning">{t.aiAskAgain}</p>}
      {target && <p className="break-words text-muted-foreground">{target}</p>}
      {approval.reasons.map((r, i) => (
        <div key={i} className="space-y-1">
          {i > 0 && <div className="font-medium">{t.aiAsk[r.kind]}</div>}
          {r.source && <div className="break-words text-muted-foreground">{visible(r.source)}</div>}
          {r.text && <pre className={VALUE}>{visible(r.text)}</pre>}
          {r.computed && <div className="text-warning">{t.aiAskComputed}</div>}
          {r.force && <div className="text-warning">{t.aiAskForce}</div>}
        </div>
      ))}
      {approval.changes.length > 0 && (
        <dl className="max-h-60 space-y-1.5 overflow-y-auto">
          {approval.changes.map((c, i) => (
            <div key={i}>
              <dt className="font-mono text-detail text-muted-foreground">{visible(c.field)}</dt>
              <dd className="space-y-0.5">
                {c.before && <pre className={`${VALUE} text-muted-foreground line-through`}>{visible(c.before)}</pre>}
                <pre className={VALUE}>{c.after ? visible(c.after) : t.aiAskEmpty}</pre>
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex flex-wrap gap-1.5">
        <Button ref={refuse} variant="outline" size="sm" onClick={() => onAnswer('refuse')}>
          {t.aiAskRefuse}
        </Button>
        <Button variant="primary" size="sm" onClick={() => onAnswer('allow')}>
          {t.aiAskAllow}
        </Button>
        {canAllowAll(approval) && (
          <Button variant="ghost" size="sm" className="h-auto min-h-7 whitespace-normal py-1 text-left" onClick={() => onAnswer('allow-all')}>
            {t.aiAskAllowAll}
          </Button>
        )}
      </div>
    </div>
  );
}

/** At the end of an answer: what the AI did, and what was refused. */
export function PermissionList({ applied, refused, t }: { applied: PermissionNote[]; refused: PermissionNote[]; t: Messages }) {
  const list = (title: string, notes: PermissionNote[]) =>
    notes.length > 0 && (
      <div className="px-3 py-1.5">
        <div className="font-medium">{title}</div>
        <ul className="max-h-32 overflow-y-auto text-muted-foreground">
          {countNotes(notes).map((n, i) => (
            <li key={i} className="truncate">
              {(t.aiTools as Record<string, string>)[n.tool] || n.tool}
              {n.target && ` · ${targetText(n.target)}`}
              {n.count > 1 && ` (${n.count})`}
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <div className="divide-y divide-border-soft overflow-hidden rounded-card border border-border text-detail">
      {list(t.aiApplied, applied)}
      {list(t.aiRefused, refused)}
    </div>
  );
}

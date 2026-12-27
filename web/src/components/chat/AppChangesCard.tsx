import { Button } from '../ui/button';
import { Undo2 } from 'lucide-react';
import type { AppChanges, ChatMessage } from '../../types';
import type { Messages } from '../../i18n';
import { previewExtrasText } from '../../lib/preview-extras-text';

export function AppChangesCard({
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

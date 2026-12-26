import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, GitCompareArrows, X } from 'lucide-react';
import { api, type ApiError } from '../api';
import type { Messages } from '../i18n';
import type { TurnChanges } from '../types';
import { useCodeOptions } from '../lib/code-options';
import { useCodeTheme } from '../lib/look';
import { CodeDiff } from './CodeDiff';
import { Modal } from './Modal';
import { LoadingState } from './ui/empty';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';

/** The text of the BIRT before and after an answer of the AI. */
export default function TurnDiff({ changes, t, onClose }: { changes: TurnChanges; t: Messages; onClose: () => void }) {
  const theme = useCodeTheme();
  const options = useCodeOptions();
  const [runs, setRuns] = useState<{ before: string; after: string }[] | null>(null);
  const [failed, setFailed] = useState('');
  const [part, setPart] = useState(0);
  useEffect(() => {
    let mine = true;
    api.turnComparison(changes.turnId).then(
      (seen) => mine && setRuns(seen.runs),
      (e: ApiError) => mine && setFailed((e.code && t.turn.problems[e.code]) || e.message),
    );
    return () => void (mine = false);
  }, [changes.turnId]);
  const run = runs?.[part];
  return (
    <Modal label={t.turn.compareTitle} onClose={onClose}>
      <div className="flex h-[min(44rem,100%)] w-full max-w-5xl flex-col overflow-hidden rounded-dialog border border-border bg-raised text-dense text-foreground shadow-float">
        <header className="flex shrink-0 items-center gap-2.5 border-b border-border py-2.5 pl-3 pr-2">
          <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-card bg-primary/10 text-link"><GitCompareArrows className="size-4" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-ui font-semibold">{t.turn.compareTitle}</h2>
            <p className="truncate text-detail text-muted-foreground" title={changes.path}>{changes.path.split(/[\\/]/).pop()}</p>
          </div>
          {runs && runs.length > 1 && (
            <div className="flex items-center gap-1">
              <IconButton label={t.turn.part(part, runs.length)} disabled={part === 0} onClick={() => setPart(part - 1)}><ChevronLeft aria-hidden /></IconButton>
              <span className="tabular-nums">{t.turn.part(part + 1, runs.length)}</span>
              <IconButton label={t.turn.part(part + 2, runs.length)} disabled={part === runs.length - 1} onClick={() => setPart(part + 1)}><ChevronRight aria-hidden /></IconButton>
            </div>
          )}
          <IconButton label={t.closeDialog} autoFocus onClick={onClose}><X aria-hidden /></IconButton>
        </header>
        {runs && runs.length > 1 && <p className="shrink-0 border-b border-border px-4 py-2 text-muted-foreground">{t.turn.partsHint}</p>}
        {failed ? <InlineAlert className="m-3" title={failed} /> : run ? (
          <CodeDiff original={run.before} modified={run.after} language="xml" theme={theme} options={options} folded={t.versions.folded} />
        ) : <LoadingState label={t.versions.comparing} />}
      </div>
    </Modal>
  );
}

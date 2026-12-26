import { useReducer } from 'react';
import { LayoutTemplate } from 'lucide-react';
import { PracticeChoice, PracticeDialog, type PracticeProps } from './PracticeDialog';
import { cn } from '../lib/cn';
import { euros } from '../lib/practice';
import { freshVersionsPractice, versionsExercises, versionsPracticeStep, versionsView, type VersionId } from '../lib/versions-practice';

const LINES = [['CH-120', 500], ['ET-210', 120]] as const;
const FORMATS = { pdf: 'PDF', word: 'Word (.docx)', excel: 'Excel (.xlsx)' } as const;
const TIMES: Record<VersionId, string> = { before: '11:20', preview: '10:45', sent: '09:30' };

/** An invoice that loses its total, and the versions that bring it back. Then a template and a download. */
export function VersionsPractice({ t, onClose, onFinish }: PracticeProps) {
  const [state, act] = useReducer(versionsPracticeStep, freshVersionsPractice);
  const copy = t.tour.versionsPractice;
  const step = versionsExercises[state.index];
  const waiting = !state.done;
  const { total, versions, diff } = versionsView(state);

  return (
    <PracticeDialog title={copy.title} steps={versionsExercises} state={state} copy={copy} act={act} t={t} onClose={onClose} onFinish={onFinish}>
      {(step === 'save' || step === 'template' || step === 'export') && (
        <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-border pb-3">
          {step === 'save' && <PracticeChoice waiting={waiting} kept={state.saved} onClick={() => act('save')}>{t.versions.save}</PracticeChoice>}
          {step === 'template' && (
            <>
              <PracticeChoice waiting={waiting} onClick={() => act('template:copy')}>{t.saveAs}</PracticeChoice>
              <PracticeChoice waiting={waiting} kept={state.template} onClick={() => act('template:save')}>{t.templates.saveOpen}</PracticeChoice>
            </>
          )}
          {step === 'export' && (
            <>
              <span className="text-detail text-muted-foreground">{t.download}</span>
              {(['pdf', 'word', 'excel'] as const).map((id) => (
                <PracticeChoice key={id} waiting={waiting} kept={state.format === id} onClick={() => act(`export:${id}`)}>{FORMATS[id]}</PracticeChoice>
              ))}
            </>
          )}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-[13rem_1fr]">
        <div>
          <p className="mb-1 text-detail font-medium text-muted-foreground">{copy.page}</p>
          {/* The page is white paper in both themes, as in the app */}
          <div className="rounded-control border border-border bg-white p-2 text-black">
            <p className="mb-1 text-ui font-semibold">{copy.invoice}</p>
            <table className="w-full text-dense [&_td]:py-0.5">
              <tbody>{LINES.map(([name, amount]) => <tr key={name}><td>{name}</td><td className="text-right font-mono">{euros(amount)}</td></tr>)}</tbody>
              {total && <tfoot><tr className="border-t border-black/30 font-semibold"><td>Total</td><td className="text-right font-mono">{euros(620)}</td></tr></tfoot>}
            </table>
          </div>
        </div>
        <div className="min-w-0">
          {step === 'template' || step === 'export' ? (
            <>
              <p className="mb-1 text-detail font-medium text-muted-foreground">{t.templates.newBirt} · {t.templates.ownTitle}</p>
              <div className={cn('flex min-h-10 items-center gap-2 rounded-control border border-border-soft px-2.5 py-1.5 text-dense', !state.template && 'border-dashed')}>
                {state.template && <><LayoutTemplate aria-hidden className="size-4 text-primary" />{copy.invoice}</>}
              </div>
            </>
          ) : (
            <>
              <p className="mb-1 text-detail font-medium text-muted-foreground">{t.versions.local}</p>
              <ul className="space-y-1 text-dense">
                {!versions.length && <li className="rounded-control border border-dashed border-border-soft px-2.5 py-2 text-muted-foreground">{copy.none}</li>}
                {versions.map((id) => (
                  <li key={id} className="flex min-h-10 flex-wrap items-center gap-2 rounded-control border border-border-soft px-2.5 py-1">
                    <span className="font-mono text-muted-foreground">{TIMES[id]}</span>
                    <span className="min-w-0 flex-1">{copy.versions[id]}</span>
                    {step === 'compare' && id !== 'before' && <PracticeChoice waiting={waiting} kept={state.compared === id} onClick={() => act(`compare:${id}`)}>{t.versions.compare}</PracticeChoice>}
                    {step === 'restore' && id !== 'before' && <PracticeChoice waiting={waiting} kept={state.restored && id === 'sent'} onClick={() => act(`restore:${id}`)}>{t.versions.restore}</PracticeChoice>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      {step === 'compare' && state.compared === 'preview' && <p className="mt-3 text-dense text-muted-foreground">{t.versions.compareSame}</p>}
      {diff.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-dense"><span className="font-medium text-success">{t.versions.wouldAdd}</span> · Label « Total »</p>
          <pre className="overflow-x-auto rounded-control border border-border bg-fill py-1 font-mono text-detail">
            {diff.map((line, i) => (
              <span key={i} className={cn('block w-max min-w-full px-2', line.sign === '+' && 'bg-success/15', line.sign === '-' && 'bg-destructive/15')}>{line.sign} {line.text}</span>
            ))}
          </pre>
        </div>
      )}
    </PracticeDialog>
  );
}

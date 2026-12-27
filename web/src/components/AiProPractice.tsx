import { useReducer } from 'react';
import { AlertTriangle, Check, ClipboardCheck, Sparkles, Wrench } from 'lucide-react';
import { TourText } from './TourText';
import type { Messages } from '../i18n';
import { cn } from '../lib/cn';
import { fill } from '../lib/data-text';
import { aiProExercises, aiProStep, freshAiPro } from '../lib/ai-pro-practice';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';

export function AiProPractice({ t, onClose, onFinish }: { t: Messages; onClose: () => void; onFinish: () => void }) {
  const [state, act] = useReducer(aiProStep, freshAiPro);
  const copy = t.tour.aiProPractice;
  const step = aiProExercises[state.index];
  const last = step === 'axelor';
  const active = 'ring-2 ring-primary';

  const statusText = state.done
    ? copy[`${step}Done`]
    : state.nudge === 'vaguePrompt'
      ? copy.retryPrompt
      : state.nudge === 'wrongCmd'
        ? copy.retryCmd
        : copy[step];

  return (
    <Dialog
      title={copy.title}
      className="max-w-2xl"
      closeLabel={t.closeDialog}
      closeOnBackdrop={false}
      onClose={onClose}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <span className="mr-auto text-detail text-muted-foreground">
            {fill(t.tour.step, { n: String(state.index + 1), total: String(aiProExercises.length) })}
          </span>
          {!state.done && (
            <>
              <Button size="sm" variant="ghost" onClick={() => (last ? onClose() : act('skip'))}>
                {t.tour.practice.skip}
              </Button>
              <Button size="sm" variant="outline" onClick={() => act('show')}>
                {t.tour.practice.show}
              </Button>
            </>
          )}
          <Button size="sm" variant="primary" disabled={!state.done} onClick={() => (last ? onFinish() : act('next'))}>
            {last ? t.tour.finish : t.tour.next}
          </Button>
        </div>
      }
    >
      <p className="text-muted-foreground">{t.tour.aiExplorePractice.safe}</p>
      <p role="status" className={cn('my-3 font-medium', state.done && 'text-success')}>
        {state.done && <Check aria-hidden className="mr-2 inline size-4" />}
        <TourText>{statusText}</TourText>
      </p>

      <div className="space-y-3 rounded-card border border-border bg-background p-3 text-dense">
        {step === 'fix' && (
          <>
            <div className="flex items-start gap-2 rounded-control border border-destructive/40 bg-destructive/10 p-2.5 text-detail">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div>
                <p className="font-semibold text-destructive">{copy.errorTitle}</p>
                <p className="font-mono text-muted-foreground">Column binding &quot;montant_ht&quot; not found in Table #14</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={state.done}
                className="font-mono"
                onClick={() => act('wrongCmd')}
              >
                {copy.otherCmd}
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={state.done}
                className={cn('font-mono', !state.done && active)}
                onClick={() => act('cmdFix')}
              >
                <Wrench aria-hidden />
                {copy.fixCmd}
              </Button>
            </div>
            {state.fixed && (
              <div className="flex flex-wrap items-center gap-2 rounded-control border border-success/40 bg-success/10 px-2.5 py-2 text-detail text-success">
                <Check aria-hidden className="size-4 shrink-0" />
                <span>{copy.fixTrace}</span>
              </div>
            )}
          </>
        )}

        {step === 'prompt' && (
          <div className="space-y-2">
            <button
              type="button"
              disabled={state.done}
              onClick={() => act('vaguePrompt')}
              className="block w-full cursor-pointer rounded-control border border-border bg-raised px-3 py-2 text-left hover:bg-fill disabled:cursor-default disabled:opacity-60"
            >
              <span className="block text-detail font-medium text-muted-foreground">{copy.optionA}</span>
              <span>{copy.vagueText}</span>
            </button>
            <button
              type="button"
              disabled={state.done}
              onClick={() => act('sharpPrompt')}
              className={cn(
                'block w-full cursor-pointer rounded-control border border-border bg-raised px-3 py-2 text-left hover:bg-fill disabled:cursor-default',
                !state.done && active,
                state.prompted && 'border-success bg-success/10',
              )}
            >
              <span className="flex items-center gap-1.5 text-detail font-medium text-link">
                <Sparkles aria-hidden className="size-3.5" />
                {copy.optionB}
              </span>
              <span>{copy.sharpText}</span>
            </button>
          </div>
        )}

        {step === 'axelor' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{copy.axelorHeading}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={state.done} className="font-mono" onClick={() => act('wrongCmd')}>
                  {copy.otherCmd}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={state.done}
                  className={cn('font-mono', !state.done && active)}
                  onClick={() => act('cmdAxelor')}
                >
                  <ClipboardCheck aria-hidden />
                  {copy.auditCmd}
                </Button>
              </div>
            </div>
            {state.audited && (
              <div className="space-y-1 rounded-control border border-border-soft bg-raised p-2.5 text-detail">
                <div className="flex items-center gap-2"><Badge tone="warning">{copy.auditBadge1}</Badge><span>{copy.auditItem1}</span></div>
                <div className="flex items-center gap-2"><Badge tone="warning">{copy.auditBadge2}</Badge><span>{copy.auditItem2}</span></div>
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

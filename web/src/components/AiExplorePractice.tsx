import { useReducer } from 'react';
import { ArrowRight, Check, ShieldCheck, ShieldQuestion, Sparkles } from 'lucide-react';
import { TourText } from './TourText';
import type { Messages } from '../i18n';
import { cn } from '../lib/cn';
import { fill } from '../lib/data-text';
import { aiExploreExercises, aiExploreStep, freshAiExplore } from '../lib/ai-explore-practice';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';

export function AiExplorePractice({ t, onClose, onFinish }: { t: Messages; onClose: () => void; onFinish: () => void }) {
  const [state, act] = useReducer(aiExploreStep, freshAiExplore);
  const copy = t.tour.aiExplorePractice;
  const step = aiExploreExercises[state.index];
  const last = step === 'continue';
  const active = 'ring-2 ring-primary';

  const statusText = state.done
    ? copy[`${step}Done`]
    : state.nudge === 'wrongMode'
      ? copy.retryMode
      : state.nudge === 'wrongPerm'
        ? copy.retryPerm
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
            {fill(t.tour.step, { n: String(state.index + 1), total: String(aiExploreExercises.length) })}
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
      <p className="text-muted-foreground">{copy.safe}</p>
      <p role="status" className={cn('my-3 font-medium', state.done && 'text-success')}>
        {state.done && <Check aria-hidden className="mr-2 inline size-4" />}
        <TourText>{statusText}</TourText>
      </p>

      <div className="space-y-3 rounded-card border border-border bg-background p-3">
        {/* Step 1: Mode switcher Agir / Comprendre */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
          <div className="flex items-center gap-1.5">
            <Sparkles aria-hidden className="size-4 text-link" />
            <span className="text-dense font-semibold">{copy.barTitle}</span>
          </div>
          <div className="inline-flex items-center gap-1 rounded-control bg-fill p-0.5">
            <Button
              size="sm"
              variant={state.mode === 'act' ? 'secondary' : 'ghost'}
              disabled={step !== 'understand' || state.done}
              onClick={() => act('modeAct')}
            >
              {t.aiModeReport}
            </Button>
            <Button
              size="sm"
              variant={state.mode === 'understand' ? 'primary' : 'ghost'}
              disabled={step !== 'understand' || state.done}
              className={cn(step === 'understand' && !state.done && active)}
              onClick={() => act('modeUnderstand')}
            >
              {t.aiModeHelp}
            </Button>
          </div>
        </div>

        {/* Simulated read-only answer + Continue in Act button */}
        <div className="space-y-2 rounded-control border border-border-soft bg-raised p-3 text-dense">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-foreground">{copy.answerHeading}</span>
            <Badge tone={state.mode === 'understand' ? 'success' : 'neutral'}>
              {state.mode === 'understand' ? copy.readOnlyBadge : t.aiModeReport}
            </Badge>
          </div>
          <p className="text-muted-foreground"><TourText>{copy.answerBody}</TourText></p>
          {step === 'continue' && (
            <Button
              size="sm"
              variant="outline"
              disabled={state.done}
              className={cn(!state.done && active)}
              onClick={() => act('continueAct')}
            >
              <ArrowRight aria-hidden />
              {t.aiContinue(t.aiModeReport)}
            </Button>
          )}
        </div>

        {/* Step 2: Permission picker */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
          <span className="text-detail font-medium text-muted-foreground">{t.aiLevel}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant={state.permission === 'ask' ? 'primary' : 'outline'}
              disabled={step !== 'permission' || state.done}
              className={cn(step === 'permission' && !state.done && active)}
              onClick={() => act('permAsk')}
            >
              <ShieldQuestion aria-hidden />
              {t.aiLevelAskShort}
            </Button>
            <Button
              size="sm"
              variant={state.permission === 'apply' ? 'secondary' : 'outline'}
              disabled={step !== 'permission' || state.done}
              onClick={() => act('permApply')}
            >
              <ShieldCheck aria-hidden />
              {t.aiLevelApplyShort}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

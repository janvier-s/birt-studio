import { useReducer } from 'react';
import { Check, MessageSquareText, Pencil, Sparkles, Wand2 } from 'lucide-react';
import { TourText } from './TourText';
import type { Messages } from '../i18n';
import { cn } from '../lib/cn';
import { fill } from '../lib/data-text';
import { aiBulkExercises, aiBulkStep, freshAiBulk } from '../lib/ai-bulk-practice';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';

export function AiBulkPractice({ t, onClose, onFinish }: { t: Messages; onClose: () => void; onFinish: () => void }) {
  const [state, act] = useReducer(aiBulkStep, freshAiBulk);
  const copy = t.tour.aiBulkPractice;
  const step = aiBulkExercises[state.index];
  const last = step === 'notes';
  const active = 'ring-2 ring-primary';

  const statusText = state.done ? copy[`${step}Done`] : state.wrongCmd ? copy.retryCmd : copy[step];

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
            {fill(t.tour.step, { n: String(state.index + 1), total: String(aiBulkExercises.length) })}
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

      <div className="grid gap-3 sm:grid-cols-[13.5rem_1fr]">
        {/* Left: Slash commands + PDF notes actions */}
        <div className="space-y-2 rounded-card border border-border bg-background p-2.5">
          <p className="text-detail font-semibold uppercase tracking-wide text-muted-foreground">{copy.commandsTitle}</p>
          <Button
            size="sm"
            variant={state.renamed ? 'secondary' : 'outline'}
            disabled={step === 'notes' || state.done}
            className={cn('w-full justify-start font-mono', step === 'rename' && !state.done && active)}
            onClick={() => act(step === 'rename' ? 'cmdRename' : 'wrongCmd')}
          >
            <Pencil aria-hidden />
            {copy.renameCmd}
          </Button>
          <Button
            size="sm"
            variant={state.formatted ? 'secondary' : 'outline'}
            disabled={step === 'notes' || state.done}
            className={cn('w-full justify-start font-mono', step === 'formats' && !state.done && active)}
            onClick={() => act(step === 'formats' ? 'cmdFormats' : 'wrongCmd')}
          >
            <Wand2 aria-hidden />
            {copy.formatsCmd}
          </Button>
          <div className="border-t border-border pt-2">
            <p className="mb-1.5 text-detail font-semibold uppercase tracking-wide text-muted-foreground">{t.notes.title}</p>
            <ul className="mb-2 space-y-1 text-detail text-muted-foreground">
              <li>1. {copy.note1}</li>
              <li>2. {copy.note2}</li>
            </ul>
            <Button
              size="sm"
              variant={state.notesSent ? 'secondary' : 'primary'}
              disabled={step !== 'notes' || state.done}
              className={cn('w-full justify-start', step === 'notes' && !state.done && active)}
              onClick={() => act('sendNotes')}
            >
              <MessageSquareText aria-hidden />
              {t.notes.send(2)}
            </Button>
          </div>
        </div>

        {/* Right: Live simulated messy -> clean invoice preview */}
        <div className="space-y-2.5 rounded-card border border-border bg-background p-3 text-dense">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{copy.previewTitle}</span>
            {state.notesSent && <Badge tone="success"><Sparkles aria-hidden className="mr-1 inline size-3" />{copy.undoReady}</Badge>}
          </div>
          <div className="space-y-1 rounded-control border border-border-soft bg-raised p-2 font-mono text-detail">
            <div className={cn(state.renamed && 'text-success')}>
              {state.renamed ? copy.cleanNames[0] : 'Grid #12'}
            </div>
            <div className={cn(state.renamed && 'text-success')}>
              {state.renamed ? copy.cleanNames[1] : 'Row #15'}
            </div>
            <div className={cn(state.renamed && 'text-success', state.notesSent && 'font-bold')}>
              {state.renamed ? copy.cleanNames[2] : 'Label #19'}
            </div>
          </div>
          <table className="w-full table-fixed text-left text-detail [&_td]:px-2 [&_td]:py-1 [&_th]:px-2 [&_th]:py-1">
            <thead className="bg-fill">
              <tr>
                <th>{copy.colDate}</th>
                <th className="text-right">{copy.colAmount}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-border-soft">
                <td className={cn(state.formatted && 'text-success')}>{state.formatted ? '27/12/2026' : '2026-12-27'}</td>
                <td className={cn('text-right font-mono', state.formatted && 'text-success')}>{state.formatted ? '480,50 €' : '480.5'}</td>
              </tr>
              <tr className={cn('border-b border-border-soft', state.notesSent && 'italic text-muted-foreground line-through')}>
                <td>{copy.discountRow}</td>
                <td className="text-right font-mono">{state.formatted ? '0,00 €' : '0'}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </Dialog>
  );
}

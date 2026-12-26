import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { TourText } from './TourText';
import type { Messages } from '../i18n';
import { cn } from '../lib/cn';
import { fill } from '../lib/data-text';
import type { PracticeMove, PracticeState } from '../lib/practice';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';

export interface PracticeProps { t: Messages; onClose: () => void; onFinish: () => void }

/** Rings the control a step waits for */
export const PRACTICE_ACTIVE = 'ring-2 ring-primary';

/** The window around a practice exercise: what to do, then Skip, Show me and Next */
export function PracticeDialog({ title, steps, state, copy, act, t, onClose, onFinish, children }: PracticeProps & {
  title: string;
  steps: readonly string[];
  state: PracticeState;
  /** `{step}`: what to do. `{step}Done`: what was learnt. `hints`: why a try was not the right one. */
  copy: Record<string, unknown> & { hints: Record<string, string> };
  act: (move: PracticeMove) => void;
  children: ReactNode;
}) {
  const { index, done, hint } = state;
  const last = index === steps.length - 1;
  const text = done ? copy[`${steps[index]}Done`] : copy.hints[hint] ?? copy[steps[index]];
  return (
    <Dialog
      title={title}
      className="max-w-2xl"
      closeLabel={t.closeDialog}
      closeOnBackdrop={false}
      onClose={onClose}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <span className="mr-auto text-detail text-muted-foreground">{fill(t.tour.step, { n: String(index + 1), total: String(steps.length) })}</span>
          {!done && (
            <>
              <Button size="sm" variant="ghost" onClick={() => (last ? onClose() : act('skip'))}>{t.tour.practice.skip}</Button>
              <Button size="sm" variant="outline" onClick={() => act('show')}>{t.tour.practice.show}</Button>
            </>
          )}
          <Button size="sm" variant="primary" disabled={!done} onClick={() => (last ? onFinish() : act('next'))}>{last ? t.tour.finish : t.tour.next}</Button>
        </div>
      }
    >
      <p className="text-muted-foreground">{t.tour.practice.safe}</p>
      <p role="status" className={cn('my-3 font-medium', done && 'text-success')}>
        {done && <Check aria-hidden className="mr-2 inline size-4" />}
        <TourText>{String(text)}</TourText>
      </p>
      <div className="rounded-card border border-border bg-background p-3">{children}</div>
    </Dialog>
  );
}

/** A choice of a step: ringed while it waits, lit once it is the one kept */
export function PracticeChoice({ waiting, kept, onClick, code, children }: { waiting: boolean; kept?: boolean; onClick: () => void; code?: boolean; children: ReactNode }) {
  return (
    <Button
      size="sm"
      variant="outline"
      aria-pressed={!!kept}
      disabled={!waiting}
      className={cn('h-auto min-h-7 whitespace-normal text-left', code && 'font-mono', waiting && PRACTICE_ACTIVE, kept && 'bg-selected text-foreground disabled:opacity-100')}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

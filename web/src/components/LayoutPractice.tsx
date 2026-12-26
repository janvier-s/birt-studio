import { useReducer } from 'react';
import { AlignRight, Bold, Check, Grid2x2Plus } from 'lucide-react';
import { TourText } from './TourText';
import type { Messages } from '../i18n';
import { cn } from '../lib/cn';
import { fill } from '../lib/data-text';
import { freshLayoutPractice, layoutExercises, layoutInvoiceRows, layoutPracticeStep } from '../lib/layout-practice';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { IconButton } from './ui/icon-button';

export function LayoutPractice({ t, onClose, onFinish }: { t: Messages; onClose: () => void; onFinish: () => void }) {
  const [state, act] = useReducer(layoutPracticeStep, freshLayoutPractice);
  const copy = t.tour.layoutPractice;
  const step = layoutExercises[state.index];
  const last = step === 'border';
  const active = 'ring-2 ring-primary';

  const statusText = state.done
    ? copy[`${step}Done`]
    : state.wrongPlace
      ? copy.retryBody
      : step === 'total' && state.bold && !state.alignRight
        ? copy.totalNeedAlign
        : step === 'total' && state.alignRight && !state.bold
          ? copy.totalNeedBold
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
            {fill(t.tour.step, { n: String(state.index + 1), total: String(layoutExercises.length) })}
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
      <p className="text-muted-foreground">{t.tour.practice.safe}</p>
      <p role="status" className={cn('my-3 font-medium', state.done && 'text-success')}>
        {state.done && <Check aria-hidden className="mr-2 inline size-4" />}
        <TourText>{statusText}</TourText>
      </p>

      <div className="rounded-card border border-border bg-background p-3">
        {/* Mini Visual formatting bar for steps 2 and 3 */}
        <div className="mb-3 flex flex-wrap items-center gap-1.5 border-b border-border pb-2">
          <span className="mr-1 text-detail font-medium text-muted-foreground">{t.fmt.group}</span>
          <IconButton
            label={t.fmt.bold}
            pressed={state.bold}
            disabled={step !== 'total' || state.done}
            className={cn(step === 'total' && !state.bold && active)}
            onClick={() => act('bold')}
          >
            <Bold aria-hidden />
          </IconButton>
          <IconButton
            label={t.fmt.right}
            pressed={state.alignRight}
            disabled={step !== 'total' || state.done}
            className={cn(step === 'total' && !state.alignRight && active)}
            onClick={() => act('alignRight')}
          >
            <AlignRight aria-hidden />
          </IconButton>
          <span aria-hidden className="mx-1 h-4 w-px bg-border" />
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={state.headerBorder}
            disabled={step !== 'border' || state.done}
            className={cn(state.headerBorder && 'bg-selected text-foreground', step === 'border' && !state.done && active)}
            onClick={() => act('headerBorder')}
          >
            <Grid2x2Plus aria-hidden />
            {copy.bottomBorder}
          </Button>
        </div>

        {/* Mini invoice page: Body + Master Page Footer */}
        <div
          onClick={() => step === 'pageNum' && act('bodyClick')}
          className={cn(
            'rounded-control border border-border-soft p-3',
            step === 'pageNum' && !state.done && 'cursor-pointer',
          )}
        >
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <div>
              <p className="text-detail font-semibold uppercase tracking-wide text-muted-foreground">{t.canvasBands.body || 'Body'}</p>
              <h3 className="text-ui font-semibold">F-2026-0142</h3>
            </div>
            <span className="text-detail text-muted-foreground">Atelier Lumière · Lyon</span>
          </div>

          <table className="w-full table-fixed text-left text-dense [&_td]:px-2 [&_td]:py-1.5 [&_th]:px-2 [&_th]:py-1.5">
            <thead>
              <tr
                className={cn(
                  'bg-fill',
                  step === 'border' && !state.done && 'outline-2 outline-primary',
                  state.headerBorder && 'border-b-2 border-foreground',
                )}
              >
                <th>{copy.colItem}</th>
                <th className="w-32 text-right">{copy.colAmount}</th>
              </tr>
            </thead>
            <tbody>
              {layoutInvoiceRows.map((row) => (
                <tr key={row.item} className="border-b border-border-soft">
                  <td>{row.item}</td>
                  <td className="text-right font-mono">{row.amount}</td>
                </tr>
              ))}
              <tr
                className={cn(
                  step === 'total' && !state.done && 'bg-primary/10 outline-2 outline-primary',
                  state.bold && 'font-bold',
                )}
              >
                <td className={cn(state.alignRight && 'text-right')}>{copy.totalLabel}</td>
                <td className={cn('font-mono', state.alignRight ? 'text-right' : 'text-left')}>1 240,00 €</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div
          className={cn(
            'mt-3 flex items-center justify-between rounded-control border border-dashed border-border px-2.5 py-1.5 text-detail text-muted-foreground',
            step === 'pageNum' && !state.done && active,
          )}
        >
          <span>{t.pageFooter}</span>
          {state.pageNum ? (
            <span className="font-mono font-medium text-foreground">Page 1 / 1</span>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={step !== 'pageNum'}
              onClick={() => act('footerPageNum')}
            >
              {t.addPageNum}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}

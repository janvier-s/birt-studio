import { useReducer } from 'react';
import { Zap } from 'lucide-react';
import { PRACTICE_ACTIVE, PracticeChoice, PracticeDialog, type PracticeProps } from './PracticeDialog';
import { cn } from '../lib/cn';
import { codeColors, codeExercises, codePracticeStep, codeTexts, codeView, freshCodePractice, type CodeElement } from '../lib/code-practice';
import { fill } from '../lib/data-text';

/** The page beside its code: find the lines, follow a name, change a color, repair a mistake, apply */
export function CodePractice({ t, onClose, onFinish }: PracticeProps) {
  const [state, act] = useReducer(codePracticeStep, freshCodePractice);
  const copy = t.tour.codePractice;
  const step = codeExercises[state.index];
  const waiting = !state.done;
  const { lines, page } = codeView(state);
  const element = (id: CodeElement, text: string, className: string, color?: string) => (
    <button
      type="button"
      aria-pressed={state.selected === id}
      disabled={step !== 'sync' || !waiting}
      style={{ color }}
      className={cn('block w-full rounded-control px-2 py-1 text-left', className, step === 'sync' && state.selected === id && 'outline-2 outline-primary outline-solid', step === 'sync' && waiting && id === 'title' && PRACTICE_ACTIVE)}
      onClick={() => act(`select:${id}`)}
    >
      {text}
    </button>
  );

  return (
    <PracticeDialog title={copy.title} steps={codeExercises} state={state} copy={copy} act={act} t={t} onClose={onClose} onFinish={onFinish}>
      <div className="flex min-h-10 flex-wrap items-center gap-2 border-b border-border pb-3">
        {step === 'definition' && (
          <>
            <PracticeChoice waiting={waiting} onClick={() => act('go:uses')}>{t.codeUses}</PracticeChoice>
            <PracticeChoice waiting={waiting} kept={state.found === 'definition'} onClick={() => act('go:definition')}>{t.codeDefinition}</PracticeChoice>
          </>
        )}
        {step === 'color' && state.palette && (['red', 'green'] as const).map((color) => (
          <PracticeChoice key={color} waiting={waiting} kept={state.color === color} onClick={() => act(`color:${color}`)}>
            <span aria-hidden className="size-3 rounded-sm" style={{ background: codeColors[color] }} />{copy.colors[color]}
          </PracticeChoice>
        ))}
        {step === 'error' && (['quotes', 'amp'] as const).map((id) => (
          <PracticeChoice key={id} code waiting={waiting} kept={state.done && id === 'amp'} onClick={() => act(`fix:${id}`)}>{codeTexts[id]}</PracticeChoice>
        ))}
        {step === 'apply' && (
          <>
            <PracticeChoice waiting={waiting} kept={state.auto} onClick={() => act('apply:auto')}><Zap aria-hidden />{t.codeAutoApply}</PracticeChoice>
            <PracticeChoice waiting={waiting} onClick={() => act('apply:once')}>{t.codeApply}</PracticeChoice>
          </>
        )}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[8rem_1fr]">
        <div>
          <p className="mb-1 text-detail font-medium text-muted-foreground">{copy.page}</p>
          {/* The page is white paper in both themes, as in the app */}
          <div className="min-h-32 space-y-2 rounded-control border border-border bg-white p-2 text-black">
            {element('title', 'Facture', 'text-ui font-semibold', page.color)}
            {element('client', page.client, 'text-dense')}
          </div>
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-detail font-medium text-muted-foreground">{t.panelCode} · XML</p>
          <ol className="overflow-x-auto rounded-control border border-border bg-fill py-1 font-mono text-detail">
            {lines.map((line, i) => (
              <li key={i} data-lit={line.lit || undefined} className={cn('flex w-max min-w-full items-center px-2 py-0.5 whitespace-pre', line.lit && 'bg-selected', line.mistake && 'bg-destructive/10')}>
                <span aria-hidden className="mr-2 w-4 shrink-0 text-right text-muted-foreground">{i + 1}</span>
                {line.swatch ? (
                  <>
                    {line.text.slice(0, line.text.indexOf(line.swatch))}
                    <button
                      type="button"
                      aria-label={fill(copy.swatch, { color: line.swatch })}
                      aria-expanded={step === 'color' && state.palette}
                      disabled={step !== 'color' || !waiting}
                      className={cn('mr-1 size-3.5 shrink-0 rounded-sm border border-border', step === 'color' && waiting && !state.palette && PRACTICE_ACTIVE)}
                      style={{ background: line.swatch }}
                      onClick={() => act('swatch')}
                    />
                    {line.text.slice(line.text.indexOf(line.swatch))}
                  </>
                ) : <span className={cn(line.mistake && 'underline decoration-destructive decoration-wavy')}>{line.text}</span>}
              </li>
            ))}
          </ol>
          {lines.some((line) => line.mistake) && <p className="mt-1 text-detail text-destructive">{t.codeHints.ampersand}</p>}
        </div>
      </div>
    </PracticeDialog>
  );
}

import { useReducer } from 'react';
import { PracticeChoice, PracticeDialog, type PracticeProps } from './PracticeDialog';
import { cn } from '../lib/cn';
import { freshScriptsPractice, scriptEvents, scriptsExercises, scriptsFormulas, scriptsPracticeStep, scriptsView } from '../lib/scripts-practice';

const SCRIPT = 'if (this.getValue() > 500)\n  this.getStyle().color = "red";';
const FORMULAS = { total: ['total:add', 'total:multiply'], date: ['date:plus', 'date:addDay'], text: ['text:trim', 'text:upper'] } as const;
/** Mixed up on purpose: the exercise is to find their order */
const SHUFFLED = ['onCreate', 'beforeOpen', 'onRender', 'onFetch'] as const;

/** Three formulas with their results, then the events of a script */
export function ScriptsPractice({ t, onClose, onFinish }: PracticeProps) {
  const [state, act] = useReducer(scriptsPracticeStep, freshScriptsPractice);
  const copy = t.tour.scriptsPractice;
  const step = scriptsExercises[state.index];
  const waiting = !state.done;

  return (
    <PracticeDialog title={copy.title} steps={scriptsExercises} state={state} copy={copy} act={act} t={t} onClose={onClose} onFinish={onFinish}>
      <p className="mb-2 text-detail font-medium text-muted-foreground">{step === 'order' ? t.scriptEvents : step === 'script' ? `${t.panelCode} · ${t.scripts}` : t.exprTitle}</p>
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        {step === 'order'
          ? SHUFFLED.map((event) => (
            <PracticeChoice key={event} code waiting={waiting && !state.order.includes(event)} kept={state.order.includes(event)} onClick={() => act(`event:${event}`)}>{event}</PracticeChoice>
          ))
          : step === 'script'
            ? scriptEvents.slice(0, 3).map((event) => (
              <PracticeChoice key={event} code waiting={waiting} kept={state.coloured && event === 'onCreate'} onClick={() => act(`script:${event}`)}>{event}</PracticeChoice>
            ))
            : FORMULAS[step].map((id) => (
              <PracticeChoice key={id} code waiting={waiting} kept={state[step] === id} onClick={() => act(id)}>{scriptsFormulas[id]}</PracticeChoice>
            ))}
      </div>

      {step === 'order' ? (
        <ol className="mt-3 space-y-1 text-dense">
          {scriptEvents.map((_, i) => {
            const event = state.order[i];
            return (
              <li key={i} className={cn('flex min-h-8 items-center gap-3 rounded-control border border-border-soft px-2.5 py-1', !event && 'border-dashed text-muted-foreground')}>
                <span className="font-mono">{i + 1}</span>
                {event && <><code className="w-24 shrink-0 font-mono font-medium">{event}</code><span className="text-muted-foreground">{copy.notes[event]}</span></>}
              </li>
            );
          })}
        </ol>
      ) : (
        <>
          {step === 'script' && <pre className="mt-3 rounded-control bg-fill p-2.5 font-mono text-dense">{SCRIPT}</pre>}
          <table className="mt-3 w-full table-fixed text-left text-dense [&_td]:px-2 [&_td]:py-1.5 [&_th]:px-2 [&_th]:py-1.5">
            <thead className="bg-fill"><tr><th>client</th><th className="w-20 text-right">quantite</th><th className="w-16 text-right">prix</th><th className="w-20 text-right">{copy.colTotal}</th><th className="w-44">{copy.colDue}</th></tr></thead>
            <tbody>
              {scriptsView(state).map((row) => (
                <tr key={row.price} className="border-b border-border-soft">
                  <td>{row.client}</td>
                  <td className="text-right font-mono">{row.quantity}</td>
                  <td className="text-right font-mono">{row.price}</td>
                  <td className={cn('text-right font-mono', row.red && 'font-semibold text-destructive')}>{row.total}</td>
                  <td className="font-mono">{row.due}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </PracticeDialog>
  );
}

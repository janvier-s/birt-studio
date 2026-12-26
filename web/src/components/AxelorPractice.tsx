import { useReducer } from 'react';
import { Check } from 'lucide-react';
import { PracticeChoice, PracticeDialog, type PracticeProps } from './PracticeDialog';
import { TourText } from './TourText';
import { cn } from '../lib/cn';
import { axelorConnection, axelorExercises, axelorParameters, axelorPracticeStep, axelorView, freshAxelorPractice, type AxelorAction, type AxelorExercise } from '../lib/axelor-practice';

/** An invoice on its way to Axelor: its connection, its language, its font, then a made-up answer of the `/axelor` check */
export function AxelorPractice({ t, onClose, onFinish }: PracticeProps) {
  const [state, act] = useReducer(axelorPracticeStep, freshAxelorPractice);
  const copy = t.tour.axelorPractice;
  const step = axelorExercises[state.index];
  const view = axelorView(state);
  const choice = (of: AxelorExercise, action: AxelorAction, label: string, kept = false, code = true) => (
    <PracticeChoice key={action} code={code} waiting={step === of && !state.done} kept={kept} onClick={() => act(action)}>{label}</PracticeChoice>
  );
  const choices = {
    connect: axelorParameters.map((name) => choice('connect', `param:${name}`, name, axelorConnection.slice(0, state.linked).some(([, linked]) => linked === name))),
    key: [choice('key', 'title:fixed', copy.fixedText, false, false), choice('key', 'title:key', copy.translationKey, state.translated, false)],
    locale: [choice('locale', 'locale:fr', '__locale = fr'), choice('locale', 'locale:timezone', 'Timezone = Europe/London'), choice('locale', 'locale:en', '__locale = en', state.locale === 'en')],
    font: [choice('font', 'font:mac', 'Helvetica Neue', false, false), choice('font', 'font:server', 'Liberation Sans', state.font === 'server', false)],
    check: [choice('check', 'command:explain', copy.explainCommand), choice('check', 'command:axelor', '/axelor', state.checked)],
  };

  return (
    <PracticeDialog title={copy.title} steps={axelorExercises} state={state} copy={copy} act={act} t={t} onClose={onClose} onFinish={onFinish}>
      <p className="mb-2 text-detail font-medium text-muted-foreground">{copy.labels[step]}</p>
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">{choices[step]}</div>

      {step === 'connect' ? (
        <table className="mt-3 w-full table-fixed text-left text-dense [&_td]:px-2 [&_td]:py-1.5">
          <tbody>
            {axelorConnection.map(([property, parameter], i) => (
              <tr key={property} className={cn('border-b border-border-soft', i === state.linked && !state.done && 'bg-primary/10 outline-2 -outline-offset-2 outline-primary')}>
                <td><span className="block font-mono">{property}</span><span className="text-detail text-muted-foreground">{copy.properties[property]}</span></td>
                <td className="w-1/2 font-mono break-words">{i < state.linked ? `params["${parameter}"].value` : '?'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : step === 'check' ? (
        <div className="mt-3 min-h-40 rounded-control border border-border-soft p-3 text-dense">
          {state.checked ? (
            <>
              <p className="mb-2 text-detail text-muted-foreground">{copy.madeUp}</p>
              <ul className="space-y-1.5">
                {copy.findings.map((line) => (
                  <li key={line} className="flex gap-2"><Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" /><span><TourText>{line}</TourText></span></li>
                ))}
              </ul>
            </>
          ) : <p className="text-muted-foreground">{copy.waiting}</p>}
        </div>
      ) : (
        <div className="mt-3 rounded-control border border-border-soft p-3">
          <p className="mb-2 text-detail text-muted-foreground">{copy.printed}</p>
          <h3 className="text-lg font-semibold" style={{ fontFamily: view.font === 'Times' ? 'Times, "Times New Roman", serif' : '"Liberation Sans", Arial, sans-serif' }}>{view.title} F-2026-0142</h3>
          {step === 'font' && <p className="mt-2 text-detail text-muted-foreground">{copy.serverFonts}</p>}
        </div>
      )}
    </PracticeDialog>
  );
}

import { Sparkles } from 'lucide-react';
import type { Messages } from '../i18n';
import type { ElementNode } from '../types';
import { cn, FOCUS_RING } from '../lib/cn';
import { errorRef, type ChatRef } from '../lib/chat-refs';
import { explainProblem, failedDataSet, type RenderProblem } from '../lib/render-problems';
import { renderText } from '../lib/render-text';

interface Props {
  problems: RenderProblem[];
  dataSets: ElementNode[];
  nameOf: (id: number) => string | null;
  referenceOf: (id: number) => string | null;
  onSelect: (id: number) => void;
  onOpenScript: (id: number, place: { name: string; line: number }) => void;
  /** Sends the errors to the AI, which corrects them */
  onFix: (refs: ChatRef[], request: string) => void;
  t: Messages;
}

/** The element to correct: the mistake of a query is in its data set, not in the table that shows it */
const placeOf = (problem: RenderProblem, dataSets: ElementNode[]) => dataSets.find((d) => d.name === failedDataSet(problem.message))?.id ?? problem.elementId;

/** The errors of a render, one per line: why, the way to the faulty element, and the AI */
export function RenderProblems({ problems, dataSets, nameOf, referenceOf, onSelect, onOpenScript, onFix, t }: Props) {
  const words = renderText();
  const refOf = (problem: RenderProblem) => {
    const id = placeOf(problem, dataSets);
    return errorRef(problem, words.errorTag.replace('{text}', explainProblem(problem.message, t.renderCauses)), id == null ? null : referenceOf(id));
  };
  const link = cn('cursor-pointer rounded text-link underline underline-offset-2', FOCUS_RING);
  const show = (id: number) => {
    const name = nameOf(id);
    return name && <button key={id} type="button" onClick={() => onSelect(id)} className={link}>{t.renderShowElement.replace('{name}', name)}</button>;
  };
  return (
    <>
      <ul className="flex flex-col gap-1.5">
        {problems.map((problem, i) => {
          const id = placeOf(problem, dataSets);
          return (
            <li key={i}>
              {explainProblem(problem.message, t.renderCauses)}
              {problem.count > 1 && ` (× ${problem.count})`}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                {id != null && show(id)}
                {id != null && problem.script && (
                  <button type="button" onClick={() => onOpenScript(id, { name: problem.script!, line: problem.line ?? 1 })} className={link}>
                    {words.showScript.replace('{name}', problem.script).replace('{line}', String(problem.line))}
                  </button>
                )}
                {id == null && problem.places?.some(nameOf) && <>{words.maybe}{problem.places.map(show)}</>}
                <button type="button" onClick={() => onFix([refOf(problem)], words.request)} className={cn(link, 'inline-flex items-center gap-1 whitespace-nowrap')}>
                  <Sparkles aria-hidden className="size-3.5" />
                  {words.askAi}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {problems.length > 1 && (
        <button type="button" onClick={() => onFix(problems.map(refOf), words.requestAll)} className={cn(link, 'mt-1.5 inline-flex items-center gap-1')}>
          <Sparkles aria-hidden className="size-3.5" />
          {words.askAll}
        </button>
      )}
    </>
  );
}

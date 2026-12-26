import { useState } from 'react';
import type { Messages } from '../i18n';
import { plainProblem } from '../lib/render-problems';

/** An error in one sentence of the interface's language, with the technical words one click away */
export function ProblemText({ message, t }: { message: string; t: Messages }) {
  const [open, setOpen] = useState(false);
  const { text, detail } = plainProblem(message, t.renderCauses);
  return (
    <>
      {text}
      {detail && (
        <>
          <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="ml-1.5 cursor-pointer underline underline-offset-2">
            {open ? t.hideDetail : t.showDetail}
          </button>
          {open && <span className="block whitespace-pre-wrap font-mono text-detail">{detail}</span>}
        </>
      )}
    </>
  );
}

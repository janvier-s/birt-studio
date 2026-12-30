import { useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleX, TriangleAlert } from 'lucide-react';
import { api } from '../api';
import type { Messages } from '../i18n';
import { dangers, matchesTrustContext, onTrustAsked, type TrustQuestion } from '../lib/trust';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';

/** Asks before the Java code of a report runs, and says what it could do */
export function TrustDialog({
  t,
  reportPath,
  reportRevision,
  visit,
}: {
  t: Messages;
  reportPath?: string;
  reportRevision?: string;
  visit?: number;
}) {
  const s = t.trust;
  const [question, setQuestion] = useState<TrustQuestion | null>(null);
  const [error, setError] = useState('');
  const currentRef = useRef({ reportPath, revision: reportRevision, visit });
  currentRef.current = { reportPath, revision: reportRevision, visit };

  useEffect(() => onTrustAsked((asked) => {
    if (!matchesTrustContext(asked, currentRef.current)) return;
    setError('');
    setQuestion(asked);
  }), []);

  // Dismiss any prompt whose originating report, visit, or revision is no longer active
  useEffect(() => {
    setError('');
    setQuestion(null);
  }, [reportPath, reportRevision, visit]);

  if (!question || !matchesTrustContext(question, { reportPath, revision: reportRevision })) return null;
  const { uses, then } = question;
  const close = () => setQuestion(null);
  async function accept() {
    const active = question;
    if (!active || !matchesTrustContext(active, currentRef.current)) {
      close();
      return;
    }
    const startVisit = currentRef.current.visit;
    try {
      await api.trustReport(active.reportPath, active.revision);
      close();
      if (currentRef.current.visit === startVisit && matchesTrustContext(active, currentRef.current)) {
        then();
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Dialog
      title={s.title}
      closeLabel={t.closeDialog}
      onClose={close}
      closeOnBackdrop={false}
      className="max-w-xl"
      footer={
        <>
          <Button variant="primary" size="sm" autoFocus onClick={close}>{s.refuse}</Button>
          <Button variant="outline" size="sm" onClick={() => void accept()}>{s.accept}</Button>
        </>
      }
    >
      <p>{s.what}</p>
      <h3 className="mt-4 font-medium">{s.asks}</h3>
      <ul className="mt-1.5 space-y-2">
        {dangers(uses).map(([danger, names]) => (
          <li key={danger} className="flex gap-2">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            <span className="min-w-0">
              <span className="block">{s[danger]}</span>
              <span className="block break-words font-mono text-detail text-muted-foreground">{names.join(', ')}</span>
            </span>
          </li>
        ))}
      </ul>
      <h3 className="mt-4 font-medium">{s.doubt}</h3>
      <ul className="mt-1.5 space-y-1.5">
        <li className="flex gap-2"><CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />{s.yes}</li>
        <li className="flex gap-2"><CircleX aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />{s.no}</li>
      </ul>
      <p className="mt-4 text-dense text-muted-foreground">{s.safe}</p>
      {error && <p role="alert" className="mt-2 text-dense text-destructive">{error}</p>}
    </Dialog>
  );
}

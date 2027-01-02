import { createContext, lazy, Suspense, useContext, useRef, useState, type ReactNode } from 'react';
import type { Messages } from '../i18n';
import type { ExpressionRequest } from '../lib/expression-request';
import { trackFeature } from '../lib/usage';

const ExpressionDialog = lazy(() => import('./ExpressionDialog').then((m) => ({ default: m.ExpressionDialog })));

const OpenBuilder = createContext<(request: ExpressionRequest) => void>(() => {});

export const useExpressionBuilder = () => useContext(OpenBuilder);

const OpenReport = createContext('');
/** The report on screen, for a field that asks what an expression can use */
export const useOpenReport = () => useContext(OpenReport);

/** Holds the dialog above the panels: a field may disappear while its expression is being typed. */
export function ExpressionBuilder({ report, axelor, t, children }: { report: string; /** The open report is one of Axelor */ axelor: boolean; t: Messages; children: ReactNode }) {
  const [request, setRequest] = useState<(ExpressionRequest & { report: string }) | null>(null);
  const reportRef = useRef(report);
  reportRef.current = report;
  const open = useRef((next: ExpressionRequest) => {
    trackFeature('edit.expression');
    setRequest({ ...next, report: reportRef.current });
  }).current;

  return (
    <OpenBuilder.Provider value={open}>
      <OpenReport.Provider value={report}>{children}</OpenReport.Provider>
      {request && (
        <Suspense fallback={null}>
          <ExpressionDialog {...request} axelor={axelor} t={t} onClose={() => setRequest(null)} />
        </Suspense>
      )}
    </OpenBuilder.Provider>
  );
}

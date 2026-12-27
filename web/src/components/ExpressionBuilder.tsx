import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import type { Messages } from '../i18n';
import type { ExpressionEdit, ExpressionPlace } from '../types';
import { ExpressionDialog } from './ExpressionDialog';

export interface ExpressionRequest {
  value: string;
  place: ExpressionPlace;
  label: string;
  /** Result of the builder. A rejected promise keeps it open and shows the error. */
  onApply: (edit: ExpressionEdit) => Promise<void> | void;
  /** Hides the constant / JavaScript choice where BIRT only takes JavaScript */
  javascriptOnly?: boolean;
}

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
  const open = useRef((next: ExpressionRequest) => setRequest({ ...next, report: reportRef.current })).current;

  return (
    <OpenBuilder.Provider value={open}>
      <OpenReport.Provider value={report}>{children}</OpenReport.Provider>
      {request && <ExpressionDialog {...request} axelor={axelor} t={t} onClose={() => setRequest(null)} />}
    </OpenBuilder.Provider>
  );
}

import type { ExpressionEdit, ExpressionPlace } from '../types';

/** What a field asks of the expression builder */
export interface ExpressionRequest {
  value: string;
  place: ExpressionPlace;
  label: string;
  /** Result of the builder. A rejected promise keeps it open and shows the error. */
  onApply: (edit: ExpressionEdit) => Promise<void> | void;
  /** Hides the constant / JavaScript choice where BIRT only takes JavaScript */
  javascriptOnly?: boolean;
}

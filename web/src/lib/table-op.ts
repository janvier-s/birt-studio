/** One change to the rows, columns or cells of a table */
export type TableOpPayload = {
  op: 'insertRow' | 'deleteRow' | 'insertColumn' | 'deleteColumn' | 'mergeCells' | 'splitCell';
  slotName?: string;
  direction?: string;
  rowIndex?: number;
  colIndex?: number;
  cellId?: number;
};

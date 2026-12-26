import type { RomProperty } from '../types';

/** Which texts explain the events of an element: the same event name means different things on a data set and on a table. */
export type ScriptOwner = 'dataSet' | 'dataSource' | 'report' | 'page' | 'parameter' | 'item';

/** `type` is the name BIRT gives the element: OdaDataSet, SimpleMasterPage... */
export function scriptOwner(type: string): ScriptOwner {
  if (type.endsWith('DataSet')) return 'dataSet';
  if (type.endsWith('DataSource')) return 'dataSource';
  if (type === 'ReportDesign') return 'report';
  if (type.endsWith('MasterPage')) return 'page';
  if (type.endsWith('Parameter')) return 'parameter';
  return 'item';
}

export const hasCode = (script: RomProperty) => String(script.value ?? '').trim() !== '';

/** The events that hold code come first; the others keep the order of BIRT. */
export const codeFirst = (scripts: RomProperty[]) => [...scripts.filter(hasCode), ...scripts.filter((s) => !hasCode(s))];

/** The first line that says something */
export const firstLine = (code: string) => code.split('\n').map((line) => line.trim()).find(Boolean) ?? '';

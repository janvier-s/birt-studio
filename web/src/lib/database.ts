// Which reports read a database, and whether the user agreed to open it.
import type { ElementNode, ReportSnapshot } from '../types';

type Source = Pick<ElementNode, 'extensionId' | 'odaURL' | 'hasPropertyBindings'>;

/** Files, the sample database of BIRT and scripts connect to nothing. Anything unknown counts as a database. */
export function isDatabase(source: Source): boolean {
  if (/flatfile|\.xml\b|excel|sampledb|^script$/i.test(source.extensionId || '')) return false;
  // An address worked out at run time may be any other one
  return source.hasPropertyBindings || !/^jdbc:classicmodels:sampledb/i.test(source.odaURL || '');
}

/** A source whose tables can be listed */
export const isJdbc = (source: Pick<ElementNode, 'extensionId'>) => source.extensionId === 'org.eclipse.birt.report.data.oda.jdbc';

/** The databases the data sets read, as `name address`. A source kept in a library is not known here: it counts. */
export function databasesOf(report: Pick<ReportSnapshot, 'dataSets' | 'dataSources'>): string[] {
  const names = new Set(report.dataSets.map((d) => d.dataSource).filter((name): name is string => !!name));
  return [...names]
    .map((name) => ({ name, source: report.dataSources.find((s) => s.name === name) }))
    .filter(({ source }) => !source || isDatabase(source))
    .map(({ name, source }) => `${name} ${source?.odaURL || ''}`.trim());
}

/** Does showing the rows of this data set open a database? A joint data set reads others: any of the report counts. */
export function readsDatabase(report: Pick<ReportSnapshot, 'dataSets' | 'dataSources'>, dataSet: ElementNode): boolean {
  return databasesOf(dataSet.dataSource ? { ...report, dataSets: [dataSet] } : report).length > 0;
}

/** Until the page is reloaded: the user asked to render this report with these databases */
const agreed = new Set<string>();
const key = (path: string, databases: string[]) => [path, ...databases].join('\n');
export const agreeToConnect = (path: string, databases: string[]) => void agreed.add(key(path, databases));
export const mayConnect = (path: string, databases: string[]) => databases.length === 0 || agreed.has(key(path, databases));

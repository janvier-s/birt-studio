// A one-line "link" to a report element, to paste in any AI chat.
import type { ElementNode, ReportSnapshot } from '../types';

type Tree = Pick<ReportSnapshot, 'path' | 'body'> & Partial<ReportSnapshot>;

function pathTo(nodes: ElementNode[] | undefined, id: number): ElementNode[] | null {
  for (const node of nodes || []) {
    if (node.id === id) return [node];
    for (const slot of node.slots || []) {
      const rest = pathTo(slot.children, id);
      if (rest) return [node, ...rest];
    }
  }
  return null;
}

export function findElementPath(report: Tree, id: number): ElementNode[] | null {
  for (const list of [report.body, report.masterPages, report.dataSets, report.dataSources, report.cubes, report.parameters, report.styles]) {
    const path = pathTo(list, id);
    if (path) return path;
  }
  return null;
}

function describe(node: ElementNode): string {
  const label = (node.displayLabel || node.name || node.resultSetColumn || node.text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const short = label.length > 40 ? `${label.slice(0, 40)}...` : label;
  return `${node.type} #${node.id}${short ? ` "${short}"` : ''}`;
}

/** The ID is the `id="..."` of the element in the file and the ID used by the BIRT Studio tools. */
export function elementReference(report: Tree, id: number): string | null {
  // The report itself is not inside its tree, but its properties can be shown and sent to the AI
  if (id === report.id) {
    const title = (report.title || '').replace(/\s+/g, ' ').trim();
    const short = title.length > 40 ? `${title.slice(0, 40)}...` : title;
    return `[BIRT ReportDesign #${id}${short ? ` "${short}"` : ''} | id="${id}" in ${report.path}]`;
  }
  const path = findElementPath(report, id);
  if (!path) return null;
  const parents = path.slice(0, -1).map((n) => `${n.type} #${n.id}`);
  return `[BIRT ${describe(path[path.length - 1])}${parents.length ? ` in ${parents.join(' > ')}` : ''} | id="${id}" in ${report.path}]`;
}

/** Report element behind a clicked spot of the HTML preview (BIRT instance ID, e.g. `/2.33/0.45`: position.ID). */
export function elementIdFromInstance(iid: string | null | undefined): number | null {
  const last = (iid || '').replace(/\([^)]*\)/g, '').split(/[/.]/).pop() || '';
  return /^\d+$/.test(last) ? Number(last) : null;
}

/** The preview carries technical attributes that a downloaded file does not need. */
export function stripInstanceIds(html: string): string {
  return html.replace(/ (?:iid|element_type)="[^"]*"/g, '');
}

/** BIRT embeds each chart as a separate document, which keeps the clicks for itself and whose script fails: show a picture. */
export function chartsAsPictures(html: string): string {
  return html.replace(/<embed (?=[^>]*src="data:image\/)/g, '<img ');
}

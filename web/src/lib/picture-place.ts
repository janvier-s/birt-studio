// Where a pasted or dropped picture goes in the report. No page and no React here, so that it can be tested on its own.
import type { DropIndicator } from '../components/visual/drop-indicator';
import type { ElementNode, ReportSnapshot } from '../types';
import { canMove, findParentContext, findPath } from './report-tree.ts';

/** Into an image that is there, or a new image. Without a position: at the end. */
export type PicturePlace = { replace: number } | { parentId: number; slotName?: string; position?: number };
export interface PictureDrop {
  place: PicturePlace;
  mark: DropIndicator;
}

/** The engine looks at the content: this only keeps other files from being read */
export const isPictureFile = (file: Pick<File, 'name' | 'type'>) => (file.type ? file.type.startsWith('image/') : /\.(png|jpe?g|gif|svg|bmp)$/i.test(file.name));

/**
 * The files of a paste. Word and Excel put a picture beside the text they copy: the text is what was copied.
 * The Finder puts the names of the files beside them: these are not a text.
 */
export function copiedFiles(data: Pick<DataTransfer, 'files' | 'getData'>): File[] {
  const files = [...data.files];
  const lines = data.getData('text/plain').split(/[\r\n]+/).filter(Boolean);
  return lines.every((line) => files.some((file) => line.split(/[\\/]/).at(-1) === file.name)) ? files : [];
}

const pathTo = (report: ReportSnapshot, id: number): ElementNode[] => findPath(report.body, id) ?? findPath(report.masterPages, id) ?? [];

/** After this item, or after the first thing around it that has neighbours: a crosstab takes nothing inside */
export function afterItem(report: ReportSnapshot, id: number): { parentId: number; slotName?: string; position?: number } {
  const item = pathTo(report, id).reverse().find(canMove);
  const spot = item && findParentContext(report, item.id);
  return spot ? { parentId: spot.parentId, slotName: spot.slotName, position: spot.index + 1 } : { parentId: report.id };
}

/** Pasted: into the selected image, inside the selected container, or after the selected item */
export function pastePlace(report: ReportSnapshot, selectedId: number | null): PicturePlace {
  const node = selectedId == null ? undefined : pathTo(report, selectedId).at(-1);
  if (!node) return { parentId: report.id };
  if (node.type === 'Image') return { replace: node.id };
  if (!node.fixed && ['Cell', 'SimpleMasterPage', 'List', 'ListGroup'].includes(node.type)) return { parentId: node.id };
  return afterItem(report, node.id);
}

export const inBand = (parentId: number, slotName: string): PictureDrop => ({
  place: { parentId, slotName },
  mark: { targetId: parentId, mode: 'inside', slotName },
});

/** Dropped on this element of the page, or beside them all. `below`: the pointer is in the lower half of an element. */
export function dropPlace(report: ReportSnapshot, id: number | null, below: (id: number) => boolean): PictureDrop {
  const path = id == null ? [] : pathTo(report, id);
  const over = path.at(-1);
  if (over?.type === 'Image') return { place: { replace: over.id }, mark: { targetId: over.id, mode: 'inside' } };
  const target = [...path].reverse().find((node) => canMove(node) || (node.type === 'Cell' && !node.fixed));
  if (target?.type === 'Cell') return inBand(target.id, 'content');
  const spot = target && findParentContext(report, target.id);
  if (target && spot) {
    // The header and the footer hold one item: the engine puts the next one beside it
    if (report.masterPages.some((page) => page.id === spot.parentId)) return inBand(spot.parentId, spot.slotName);
    const after = below(target.id);
    return {
      place: { parentId: spot.parentId, slotName: spot.slotName, position: spot.index + Number(after) },
      mark: { targetId: target.id, mode: after ? 'after' : 'before' },
    };
  }
  const last = report.body.at(-1);
  return { place: { parentId: report.id }, mark: last ? { targetId: last.id, mode: 'after' } : { targetId: report.id, mode: 'inside' } };
}

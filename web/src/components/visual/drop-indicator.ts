/** Where a dragged element would land */
export interface DropIndicator {
  targetId: number;
  mode: 'before' | 'after' | 'inside';
  slotName?: string;
}

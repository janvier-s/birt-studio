// The element under the pointer, shared by the outline, the canvas and the preview. Kept out of the state of the app:
// only what draws the element is drawn again when the pointer moves.
import { useSyncExternalStore } from 'react';

export type HoverPlace = 'outline' | 'canvas';
interface Hover {
  id: number;
  from: HoverPlace;
}

let hovered: Hover | null = null;
const listeners = new Set<() => void>();

export function setHovered(id: number | null, from: HoverPlace) {
  if (id === null ? hovered?.from !== from : hovered?.id === id && hovered.from === from) return;
  hovered = id === null ? null : { id, from };
  listeners.forEach((tell) => tell());
}

export function onHover(tell: () => void) {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

export const hoveredFrom = (from: HoverPlace) => (hovered?.from === from ? hovered.id : null);

/** The element under the pointer in the other place */
export const useHovered = (from: HoverPlace) => useSyncExternalStore(onHover, () => hoveredFrom(from));
/** For a row: drawn again only when the pointer reaches or leaves its own element */
export const useIsHovered = (id: number, from: HoverPlace) => useSyncExternalStore(onHover, () => hoveredFrom(from) === id);

/** The element drawn at this place of a page */
export function elementIdOf(target: EventTarget | null): number | null {
  const id = (target as Element | null)?.closest?.('[data-element-id]')?.getAttribute('data-element-id');
  return id ? Number(id) : null;
}

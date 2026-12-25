import type { PointerEvent } from 'react';

/**
 * Follows a divider drag. The pointer capture keeps the moves coming over iframes
 * and outside the window, and ends the drag even when the button is released there.
 */
export function startDrag(e: PointerEvent<HTMLElement>, onMove: (dx: number, dy: number) => void, onEnd?: () => void) {
  if (e.button !== 0) return;
  e.preventDefault();
  const handle = e.currentTarget;
  const { clientX, clientY, pointerId } = e;
  const move = (ev: globalThis.PointerEvent) => onMove(ev.clientX - clientX, ev.clientY - clientY);
  const end = () => {
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('lostpointercapture', end);
    onEnd?.();
  };
  handle.setPointerCapture(pointerId);
  handle.addEventListener('pointermove', move);
  handle.addEventListener('lostpointercapture', end);
}

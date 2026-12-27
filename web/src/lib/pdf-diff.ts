// Which pixels of two pictures of a page differ.

/** Under this difference on a channel (0 to 255), it is only the smoothing of the letters */
const VISIBLE = 48;
/** A changed pixel also marks those around it: one digit must be seen on a whole page */
const AROUND = 2;
const COLOR = [225, 0, 120, 110] as const;

/** `overlay`: RGBA, transparent where nothing changed. `changed`: the number of pixels that differ. */
export function diffPixels(before: ArrayLike<number>, after: ArrayLike<number>, width: number, height: number): { overlay: Uint8ClampedArray<ArrayBuffer>; changed: number } {
  const overlay = new Uint8ClampedArray(width * height * 4);
  // One number per pixel, in the byte order of this computer
  const pixels = new Uint32Array(overlay.buffer);
  const color = new Uint32Array(new Uint8Array(COLOR).buffer)[0];
  let changed = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (Math.abs(before[at] - after[at]) < VISIBLE && Math.abs(before[at + 1] - after[at + 1]) < VISIBLE && Math.abs(before[at + 2] - after[at + 2]) < VISIBLE) continue;
      changed++;
      for (let j = Math.max(0, y - AROUND); j <= Math.min(height - 1, y + AROUND); j++) {
        for (let i = Math.max(0, x - AROUND); i <= Math.min(width - 1, x + AROUND); i++) pixels[j * width + i] = color;
      }
    }
  }
  return { overlay, changed };
}

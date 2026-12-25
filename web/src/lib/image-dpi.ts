/** Pixels per inch written in a JPEG (JFIF) or PNG file, or null when the file does not say. */
export function imageDpi(data: Uint8Array): number | null {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const text = (at: number, length: number) => String.fromCharCode(...data.subarray(at, at + length));
  let dpi = 0;
  if (data.length > 18 && view.getUint16(0) === 0xffd8) {
    for (let at = 2; at + 16 < data.length && data[at] === 0xff && data[at + 1] !== 0xda; at += 2 + view.getUint16(at + 2)) {
      if (data[at + 1] !== 0xe0 || text(at + 4, 4) !== 'JFIF') continue;
      const unit = data[at + 11];
      dpi = view.getUint16(at + 12) * (unit === 1 ? 1 : unit === 2 ? 2.54 : 0);
      break;
    }
  } else if (data.length > 33 && text(1, 3) === 'PNG') {
    for (let at = 8; at + 17 <= data.length; at += 12 + view.getUint32(at)) {
      const type = text(at + 4, 4);
      if (type === 'IDAT') break;
      // Unit 1: pixels per metre
      if (type === 'pHYs' && data[at + 16] === 1) dpi = view.getUint32(at + 8) * 0.0254;
    }
  }
  return dpi >= 1 ? dpi : null;
}

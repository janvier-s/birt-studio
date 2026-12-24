// Where each report element is drawn in the PDF preview (from /api/render-map), in points from the top left of the page.
export type PdfArea = [page: number, id: number, x: number, y: number, width: number, height: number];

/** The most precise element under a spot: the smallest box, and the innermost one when sizes are equal. */
export function elementAt(areas: PdfArea[], page: number, x: number, y: number): number | null {
  let best: PdfArea | null = null;
  for (const area of areas) {
    const [p, , ax, ay, w, h] = area;
    if (p !== page || x < ax || y < ay || x > ax + w || y > ay + h) continue;
    if (!best || w * h <= best[4] * best[5]) best = area;
  }
  return best ? best[1] : null;
}

/** An element can be drawn many times: once per data row, and once per page. */
export function boxesOf(areas: PdfArea[], id: number | null): PdfArea[] {
  return id == null ? [] : areas.filter((area) => area[1] === id);
}

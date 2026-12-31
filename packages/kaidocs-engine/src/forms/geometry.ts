/** CropBox geometry adapted from KaiDocs Pro src/lib/annotations/coords.ts. */
export type PageBox = { x: number; y: number; width: number; height: number };
export function pdfPointToCanonical(x: number, y: number, box: PageBox) {
  if (![x, y, box.x, box.y, box.width, box.height].every(Number.isFinite) || box.width <= 0 || box.height <= 0) {
    throw new Error('Invalid PDF page geometry.');
  }
  return {
    x: Math.max(0, Math.min(1, (x - box.x) / box.width)),
    y: Math.max(0, Math.min(1, (y - box.y) / box.height)),
  };
}

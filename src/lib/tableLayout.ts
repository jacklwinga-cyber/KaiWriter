/**
 * Table column widths and row heights as stored by the editor (CSS px at
 * 96 dpi, from TableNode colWidths / TableRowNode height), converted for the
 * PDF and Word exporters.
 */

/** CSS px → PDF points. */
export const PX_TO_PT = 0.75;
/** CSS px → Word twips (1/1440 in). */
export const PX_TO_TWIPS = 15;

/** Stored column widths if they are usable for a table with `columns` columns, else null. */
export function storedColumnWidths(colWidths: unknown, columns: number): number[] | null {
  if (!Array.isArray(colWidths) || colWidths.length !== columns || columns === 0) return null;
  const widths = colWidths.map(Number);
  return widths.every((w) => Number.isFinite(w) && w > 0) ? widths : null;
}

/**
 * Column widths in points for a page area `maxWidthPt` wide; scaled down if the
 * table would be wider than the page. Null means "share the width equally".
 */
export function pdfColumnWidths(colWidths: unknown, columns: number, maxWidthPt: number): number[] | null {
  const px = storedColumnWidths(colWidths, columns);
  if (!px) return null;
  const pt = px.map((w) => w * PX_TO_PT);
  const total = pt.reduce((a, b) => a + b, 0);
  const scale = total > maxWidthPt ? maxWidthPt / total : 1;
  return pt.map((w) => Math.round(w * scale * 100) / 100);
}

/** Column widths in twips for Word, or null when the table has no stored widths. */
export function docxColumnWidths(colWidths: unknown, columns: number): number[] | null {
  const px = storedColumnWidths(colWidths, columns);
  return px ? px.map((w) => Math.round(w * PX_TO_TWIPS)) : null;
}

/** A stored row height (px) if set. */
export function storedRowHeight(height: unknown): number | null {
  const h = Number(height);
  return Number.isFinite(h) && h > 0 ? h : null;
}

/** Narrowest column and shortest row a drag can produce (CSS px). */
export const MIN_COLUMN_WIDTH = 24;
export const MIN_ROW_HEIGHT = 20;

/**
 * New column widths after dragging the right border of column `index` by `delta` px.
 * An inner border trades width with the next column; the last border changes the table width.
 */
export function resizeColumns(widths: number[], index: number, delta: number, maxTotal = Infinity): number[] {
  const next = widths.slice();
  if (index < 0 || index >= next.length) return next;
  if (index < next.length - 1) {
    const pair = next[index] + next[index + 1];
    const left = Math.min(Math.max(next[index] + delta, MIN_COLUMN_WIDTH), pair - MIN_COLUMN_WIDTH);
    next[index] = Math.round(left);
    next[index + 1] = Math.round(pair - left);
  } else {
    const others = next.slice(0, -1).reduce((a, b) => a + b, 0);
    const max = Math.max(MIN_COLUMN_WIDTH, maxTotal - others);
    next[index] = Math.round(Math.min(Math.max(next[index] + delta, MIN_COLUMN_WIDTH), max));
  }
  return next;
}

/**
 * Column widths and row heights after dragging a table's bottom-right corner
 * (as in Word): everything scales by the same factors, widths never total more
 * than `maxTotal`, and nothing goes below the minimum sizes.
 */
export function scaleTable(
  widths: number[],
  heights: number[],
  scaleX: number,
  scaleY: number,
  maxTotal = Infinity,
): { widths: number[]; heights: number[] } {
  const total = widths.reduce((a, b) => a + b, 0);
  let sx = Math.max(scaleX, 0.05);
  if (total * sx > maxTotal) sx = maxTotal / total;
  const sy = Math.max(scaleY, 0.05);
  return {
    widths: widths.map((w) => Math.max(MIN_COLUMN_WIDTH, Math.round(w * sx))),
    heights: heights.map((h) => Math.max(MIN_ROW_HEIGHT, Math.round(h * sy))),
  };
}

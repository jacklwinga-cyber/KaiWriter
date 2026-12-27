/**
 * Measuring and styling tables in the page (DOM side). Kept separate from the
 * editor-state operations in tableActions.ts.
 */
import {
  $computeTableMap,
  $isTableCellNode,
  $isTableNode,
  $isTableRowNode,
  TableCellHeaderStates,
  type TableCellNode,
  type TableNode,
} from '@lexical/table';
import type { LexicalEditor } from 'lexical';
import { $getCellBorders, $getCellTextDir, $getTableDesign, $getTableMargins, borderCss, cellLook, contrastText, diagonalCss } from './tableDesign';

/** The <table> element for a table node (the node's DOM may be a scroll wrapper). */
export function tableElementFor(editor: LexicalEditor, table: TableNode): HTMLTableElement | null {
  const el = editor.getElementByKey(table.getKey());
  if (!el) return null;
  return el instanceof HTMLTableElement ? el : el.querySelector('table');
}

/** Current rendered width of every column, in unscaled CSS px. */
export function $measureColumnWidths(editor: LexicalEditor, table: TableNode): number[] {
  const columnCount = table.getColumnCount();
  const stored = table.getColWidths();
  if (stored && stored.length === columnCount && stored.every((w) => w > 0)) return stored.slice();
  const first = table.getFirstDescendant();
  let cell: TableCellNode | null = null;
  for (let n = first; n; n = n.getParent()) if ($isTableCellNode(n)) { cell = n; break; }
  const tableWidth = tableElementFor(editor, table)?.offsetWidth ?? 600;
  if (!cell) return Array(columnCount).fill(tableWidth / Math.max(1, columnCount));
  const [map] = $computeTableMap(table, cell, cell);
  const widths: number[] = [];
  for (let col = 0; col < columnCount; col += 1) {
    let width = 0;
    for (const row of map) {
      const entry = row[col];
      if (entry && entry.cell.getColSpan() === 1) {
        width = editor.getElementByKey(entry.cell.getKey())?.offsetWidth ?? 0;
        if (width) break;
      }
    }
    widths.push(Math.round(width || tableWidth / columnCount));
  }
  return widths;
}

/** Row heights (px), by row key. */
export function $measureRowHeights(editor: LexicalEditor, table: TableNode): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of table.getChildren()) {
    if (!$isTableRowNode(row)) continue;
    out.set(row.getKey(), editor.getElementByKey(row.getKey())?.offsetHeight ?? 0);
  }
  return out;
}

/**
 * AutoFit to contents: lay a copy of the table out at its natural width and
 * read each column's width, scaled down to fit the page if needed.
 */
export function measureContentWidths(tableEl: HTMLTableElement, maxTotal: number): number[] | null {
  const copy = tableEl.cloneNode(true) as HTMLTableElement;
  copy.querySelector('colgroup')?.remove();
  Object.assign(copy.style, { position: 'absolute', visibility: 'hidden', left: '-10000px', top: '0', width: 'auto', tableLayout: 'auto' });
  copy.querySelectorAll<HTMLElement>('td, th').forEach((c) => { c.style.width = ''; c.style.minWidth = '0'; });
  (tableEl.parentElement ?? document.body).appendChild(copy);
  try {
    const firstRow = copy.rows[0];
    if (!firstRow) return null;
    // Columns from cells that span one column; fall back to the first row.
    const cols = Array.from(firstRow.cells).reduce((n, c) => n + c.colSpan, 0);
    const widths = Array<number>(cols).fill(0);
    for (const row of Array.from(copy.rows)) {
      let col = 0;
      for (const cell of Array.from(row.cells)) {
        if (cell.colSpan === 1 && col < cols) widths[col] = Math.max(widths[col], cell.offsetWidth);
        col += cell.colSpan;
      }
    }
    const filled = widths.map((w) => Math.max(40, Math.round(w || 60)));
    const total = filled.reduce((a, b) => a + b, 0);
    const scale = total > maxTotal && maxTotal > 0 ? maxTotal / total : 1;
    return filled.map((w) => Math.max(24, Math.round(w * scale)));
  } finally {
    copy.remove();
  }
}

/** Apply each cell's computed look (table style, shading, borders) to the page. */
export function $paintTable(editor: LexicalEditor, table: TableNode): void {
  const tableEl = tableElementFor(editor, table);
  if (!tableEl) return;
  const design = $getTableDesign(table);
  const first = table.getFirstDescendant();
  let anchor: TableCellNode | null = null;
  for (let n = first; n; n = n.getParent()) if ($isTableCellNode(n)) { anchor = n; break; }
  if (!anchor) return;
  const [map] = $computeTableMap(table, anchor, anchor);
  const rows = map.length;
  const cols = map[0]?.length ?? 0;
  tableEl.style.border = 'none';
  tableEl.setAttribute('data-kw-table-style', design?.style ?? 'grid');
  // PDF and print repeat the header row on each page, as Word does, when the table asks for it.
  if (design ? design.headerRow && design.repeatHeader : (map[0] ?? []).length > 0 && (map[0] ?? []).every((entry) => entry && entry.cell.getHeaderStyles() & TableCellHeaderStates.ROW)) tableEl.setAttribute('data-kw-repeat-header', 'true'); else tableEl.removeAttribute('data-kw-repeat-header');
  const margins = $getTableMargins(table);
  const colWidths = table.getColWidths() ?? [];
  const seen = new Set<string>();
  map.forEach((row) => row.forEach((entry) => {
    if (!entry || seen.has(entry.cell.getKey())) return;
    seen.add(entry.cell.getKey());
    const cell = entry.cell;
    const el = editor.getElementByKey(cell.getKey());
    if (!el) return;
    const look = cellLook(design, {
      row: entry.startRow, col: entry.startColumn, rowSpan: cell.getRowSpan(), colSpan: cell.getColSpan(), rows, cols,
    }, { backgroundColor: cell.getBackgroundColor(), borders: $getCellBorders(cell), isHeader: cell.hasHeader() });
    el.style.backgroundColor = look.fill ?? (design ? 'transparent' : '');
    // Text on a filled cell must stay readable in dark mode too.
    const fill = look.fill && /^#/.test(look.fill) ? look.fill : null;
    el.style.color = look.color ?? (fill ? contrastText(fill) : '');
    el.style.fontWeight = look.bold ? '600' : design ? 'normal' : '';
    el.style.borderTop = borderCss(look.borders.top);
    el.style.borderRight = borderCss(look.borders.right);
    el.style.borderBottom = borderCss(look.borders.bottom);
    el.style.borderLeft = borderCss(look.borders.left);
    el.style.backgroundImage = diagonalCss($getCellBorders(cell));
    el.style.padding = `${margins.top}px ${margins.right}px ${margins.bottom}px ${margins.left}px`;
    // The width of the text inside the cell: on a phone a wide table keeps its columns and scrolls on its own.
    const span = colWidths.slice(entry.startColumn, entry.startColumn + cell.getColSpan());
    const inner = span.length === cell.getColSpan() ? span.reduce((a, b) => a + b, 0) - margins.left - margins.right : 0;
    if (inner > 0) el.style.setProperty('--kw-cell-inner', `${Math.round(inner)}px`);
    else el.style.removeProperty('--kw-cell-inner');
    const dir = $getCellTextDir(cell);
    // Word's top-to-bottom reads down the cell; bottom-to-top reads up it.
    el.style.writingMode = dir === 'tbrl' ? 'vertical-rl' : dir === 'btlr' ? 'sideways-lr' : '';
    // Sides with no border get View ▸ Gridlines (dashed, on screen only).
    const open = (['top', 'right', 'bottom', 'left'] as const).filter((side) => borderCss(look.borders[side]) === 'none').map((side) => side[0]).join(' ');
    if (open) el.setAttribute('data-kw-gridlines', open);
    else el.removeAttribute('data-kw-gridlines');
  }));
}

export { $isTableNode };

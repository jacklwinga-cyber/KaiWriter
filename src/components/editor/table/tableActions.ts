/**
 * Table editing operations (run inside editor.update(); each call is one undo
 * step). They act on the cell containing the cursor, or on the selected
 * cells when several are selected.
 */
import {
  $computeTableMap,
  $createTableSelectionFrom,
  $createTableNode,
  $createTableNodeWithDimensions,
  $deleteTableColumnAtSelection,
  $deleteTableRowAtSelection,
  $insertTableColumnAtSelection,
  $insertTableRowAtSelection,
  $isTableCellNode,
  $isTableNode,
  $isTableRowNode,
  $isTableSelection,
  $mergeCells,
  getTableObserverFromTableElement,
  $unmergeCell,
  TableCellHeaderStates,
  type TableCellNode,
  type TableMapType,
  type TableNode,
} from '@lexical/table';
import { $findMatchingParent } from '@lexical/utils';
import {
  $createParagraphNode,
  $createTabNode,
  $createTextNode,
  $getEditor,
  $getRoot,
  $getSelection,
  $setSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  $parseSerializedNode,
  type LexicalNode,
  type SerializedLexicalNode,
} from 'lexical';
import {
  $getCellBorders,
  $getTableDesign,
  $setCellBorders,
  $setTableDesign,
  type BorderSide,
  type CellBorders,
  type TableDesign,
  $getCellTextDir,
  $setCellTextDir,
} from './tableDesign';
import { evaluateFormula, formatResult } from './tableFormula';
import { $createFormulaText, normalizeFormulaField } from './formulaField';

// ── Finding the table and cells ───────────────────────────────────────────

export function $cellFromNode(node: LexicalNode | null | undefined): TableCellNode | null {
  return node ? ($findMatchingParent(node, $isTableCellNode) as TableCellNode | null) : null;
}

/** The table, and the cells the action applies to (selected cells, or the cursor's cell). */
export function $tableContext(): { table: TableNode; cells: TableCellNode[]; anchor: TableCellNode } | null {
  const selection = $getSelection();
  if ($isTableSelection(selection)) {
    const cells = selection.getNodes().filter($isTableCellNode);
    const table = cells[0] ? ($findMatchingParent(cells[0], $isTableNode) as TableNode | null) : null;
    return table && cells.length ? { table, cells, anchor: cells[0] } : null;
  }
  if ($isRangeSelection(selection)) {
    const cell = $cellFromNode(selection.anchor.getNode());
    const table = cell ? ($findMatchingParent(cell, $isTableNode) as TableNode | null) : null;
    return cell && table ? { table, cells: [cell], anchor: cell } : null;
  }
  return null;
}

/** The grid: map[row][col] → { cell, startRow, startColumn }. */
export function $tableMap(table: TableNode): TableMapType {
  const first = table.getFirstDescendant();
  const cell = $cellFromNode(first);
  if (!cell) return [];
  return $computeTableMap(table, cell, cell)[0];
}

interface Rect { top: number; left: number; bottom: number; right: number }

/** The rectangle of grid rows/columns the cells cover. */
function rectOf(map: TableMapType, cells: TableCellNode[]): Rect | null {
  const keys = new Set(cells.map((c) => c.getKey()));
  let top = Infinity, left = Infinity, bottom = -1, right = -1;
  map.forEach((row, r) => row.forEach((entry, c) => {
    if (entry && keys.has(entry.cell.getKey())) {
      top = Math.min(top, r); left = Math.min(left, c); bottom = Math.max(bottom, r); right = Math.max(right, c);
    }
  }));
  return bottom < 0 ? null : { top, left, bottom, right };
}

// ── Rows and columns ──────────────────────────────────────────────────────

export function $insertRow(after: boolean): void {
  $insertTableRowAtSelection(after);
}

export function $insertColumn(after: boolean): void {
  const ctx = $tableContext();
  const widths = ctx?.table.getColWidths();
  $insertTableColumnAtSelection(after);
  // Keep resized tables consistent: the new column gets the average width.
  if (ctx && widths) {
    const map = $tableMap(ctx.table);
    const rect = rectOf(map, [ctx.anchor]);
    const at = rect ? (after ? rect.right + 1 : rect.left) : widths.length;
    const avg = Math.round(widths.reduce((a, b) => a + b, 0) / widths.length);
    const next = widths.slice();
    next.splice(at, 0, avg);
    const total = widths.reduce((a, b) => a + b, 0);
    const scale = total / next.reduce((a, b) => a + b, 0);
    ctx.table.setColWidths(next.map((w) => Math.max(24, Math.round(w * scale))));
  }
}

export function $deleteRows(): void {
  $deleteTableRowAtSelection();
}

export function $deleteColumns(): void {
  const ctx = $tableContext();
  const widths = ctx?.table.getColWidths();
  const rect = ctx ? rectOf($tableMap(ctx.table), ctx.cells) : null;
  $deleteTableColumnAtSelection();
  if (ctx?.table.isAttached() && widths && rect) {
    const next = widths.filter((_, i) => i < rect.left || i > rect.right);
    ctx.table.setColWidths(next.length ? next : undefined);
  }
}

export function $deleteTable(): void {
  const ctx = $tableContext();
  if (!ctx) return;
  $removeTable(ctx.table);
}

/**
 * Removes a table and leaves the caret where Word does: at the start of the
 * paragraph after it, else at the end of the one before, else in a new empty
 * paragraph (so the document never ends up with nowhere to type).
 */
export function $removeTable(table: TableNode): void {
  const next = table.getNextSibling();
  const previous = table.getPreviousSibling();
  table.remove();
  if ($isElementNode(next) && !$isTableNode(next)) next.selectStart();
  else if ($isElementNode(previous) && !$isTableNode(previous)) previous.selectEnd();
  else {
    const paragraph = $createParagraphNode();
    if (next) next.insertBefore(paragraph);
    else if (previous) previous.insertAfter(paragraph);
    else $getRoot().append(paragraph);
    paragraph.select();
  }
}

/**
 * Backspace or Delete with every cell of a table selected removes the table,
 * as in Word. A partial cell selection is left to Lexical, which clears the
 * cells' text. Returns whether the table was removed.
 */
export function $deleteFullySelectedTable(): boolean {
  const selection = $getSelection();
  if (!$isTableSelection(selection)) return false;
  const selected = new Set(selection.getNodes().filter($isTableCellNode).map((c) => c.getKey()));
  const first = selection.getNodes().find($isTableCellNode);
  const table = first ? ($findMatchingParent(first, $isTableNode) as TableNode | null) : null;
  if (!table) return false;
  const all = table.getChildren().flatMap((row) => ($isElementNode(row) ? row.getChildren() : [])).filter($isTableCellNode);
  if (!all.length || all.some((c) => !selected.has(c.getKey()))) return false;
  $removeTable(table);
  return true;
}

/**
 * Clear the text (and pictures) from the selected cells, or the cursor's cell, as Word's Delete
 * does on selected cells: the table, its rows, columns, sizes, shading and lines stay. Each cell
 * keeps one empty line with the alignment its first paragraph had. Returns how many cells were cleared.
 */
export function $clearCellText(): number {
  const ctx = $tableContext();
  if (!ctx) return 0;
  for (const cell of ctx.cells) {
    const first = cell.getFirstChild();
    const line = $createParagraphNode();
    if ($isElementNode(first)) {
      line.setFormat(first.getFormatType());
      line.setIndent(first.getIndent());
    }
    cell.clear();
    cell.append(line);
  }
  ctx.anchor.selectStart();
  return ctx.cells.length;
}

// ── Merge and split ───────────────────────────────────────────────────────

export function $mergeSelectedCells(): boolean {
  const ctx = $tableContext();
  if (!ctx || ctx.cells.length < 2) return false;
  const merged = $mergeCells(ctx.cells);
  merged?.selectStart(); // keep the cursor in the merged cell
  return merged !== null;
}

/** Split a merged cell back into single cells. */
export function $splitSelectedCell(): boolean {
  const ctx = $tableContext();
  if (!ctx) return false;
  let split = false;
  for (const cell of ctx.cells) {
    if (cell.getColSpan() > 1 || cell.getRowSpan() > 1) {
      cell.selectStart();
      $unmergeCell();
      if (cell.isAttached()) cell.selectStart(); // the top-left cell keeps the cursor
      split = true;
    }
  }
  return split;
}

// ── Split table and convert to text ───────────────────────────────────────

/**
 * A fresh copy of a node and everything in it. Rows and text are copied out of a
 * table rather than moved: the table library keeps watching a table's page
 * elements and fails if nodes move between tables (for example on Undo).
 */
function $deepCopy<T extends LexicalNode>(node: T): T {
  const serialize = (n: LexicalNode): SerializedLexicalNode => ({
    ...n.exportJSON(),
    ...($isElementNode(n) ? { children: n.getChildren().map(serialize) } : {}),
  } as SerializedLexicalNode);
  return $parseSerializedNode(serialize(node)) as T;
}

/**
 * Word's Split Table: the cursor's row and the rows below it become a second
 * table, with an empty paragraph between the two. Refused when a merged cell
 * spans the split.
 */
export function $splitTable(): 'ok' | 'first-row' | 'merged' | 'none' {
  const ctx = $tableContext();
  if (!ctx) return 'none';
  const { table, anchor } = ctx;
  const rows = table.getChildren().filter($isTableRowNode);
  const [map, cellMap] = $computeTableMap(table, anchor, anchor);
  const at = cellMap.startRow;
  if (at === 0) return 'first-row';
  // A cell above the split may not reach into or below it.
  for (const row of map.slice(0, at)) for (const entry of row) if (entry && entry.startRow + entry.cell.getRowSpan() > at) return 'merged';
  const second = $createTableNode();
  const widths = table.getColWidths();
  if (widths) second.setColWidths([...widths]);
  second.setFormat(table.getFormatType());
  const design = $getTableDesign(table);
  if (design) $setTableDesign(second, design);
  for (const row of rows.slice(at)) { second.append($deepCopy(row)); row.remove(); }
  const gap = $createParagraphNode();
  table.insertAfter(gap);
  gap.insertAfter(second);
  gap.select();
  return 'ok';
}

/** Word's Convert Table to Text: each row becomes a paragraph, its cells separated by tabs. */
export function $convertTableToText(): boolean {
  const ctx = $tableContext();
  if (!ctx) return false;
  const paragraphs = ctx.table.getChildren().filter($isTableRowNode).map((row) => {
    const paragraph = $createParagraphNode();
    row.getChildren().filter($isTableCellNode).forEach((cell, i) => {
      if (i) paragraph.append($createTabNode());
      cell.getChildren().forEach((block, j) => {
        if (j) paragraph.append($createTextNode(' '));
        if ($isElementNode(block)) paragraph.append(...block.getChildren().map($deepCopy));
      });
    });
    return paragraph;
  });
  let last: LexicalNode = ctx.table;
  for (const paragraph of paragraphs) { last.insertAfter(paragraph); last = paragraph; }
  ctx.table.remove();
  (paragraphs[0] ?? null)?.selectStart();
  return paragraphs.length > 0;
}

// ── Size ──────────────────────────────────────────────────────────────────

/** Give every column the same width (keeping the table's total width). */
export function $distributeColumns(currentWidths: number[]): void {
  const ctx = $tableContext();
  if (!ctx || !currentWidths.length) return;
  const total = currentWidths.reduce((a, b) => a + b, 0);
  const each = Math.round(total / currentWidths.length);
  ctx.table.setColWidths(currentWidths.map(() => each));
}

/** Give the rows in the selection (or all rows) the same height: the tallest one's. */
export function $distributeRows(heights: Map<string, number>): void {
  const ctx = $tableContext();
  if (!ctx) return;
  const rows = ctx.table.getChildren().filter($isTableRowNode);
  const max = Math.max(0, ...rows.map((r) => heights.get(r.getKey()) ?? 0));
  if (!max) return;
  for (const row of rows) row.setHeight(max);
}

/** AutoFit to window: columns share the page width. */
export function $autofitWindow(): void {
  const ctx = $tableContext();
  if (!ctx) return;
  ctx.table.setColWidths(undefined);
}

export function $setColumnWidths(widths: number[] | undefined): void {
  const ctx = $tableContext();
  if (ctx) ctx.table.setColWidths(widths);
}

/** Set the width of the selected columns, and the height of the selected rows. */
export function $setCellSize(currentWidths: number[], widthPx: number | null, heightPx: number | null): void {
  const ctx = $tableContext();
  if (!ctx) return;
  const map = $tableMap(ctx.table);
  const rect = rectOf(map, ctx.cells);
  if (!rect) return;
  if (widthPx && widthPx >= 24 && currentWidths.length) {
    const next = currentWidths.slice();
    for (let c = rect.left; c <= rect.right; c += 1) next[c] = Math.round(widthPx);
    ctx.table.setColWidths(next);
  }
  if (heightPx && heightPx >= 20) {
    const rows = ctx.table.getChildren().filter($isTableRowNode);
    for (let r = rect.top; r <= rect.bottom; r += 1) rows[r]?.setHeight(Math.round(heightPx));
  }
}

// ── Formatting ────────────────────────────────────────────────────────────

export function $setShading(color: string | null): void {
  const ctx = $tableContext();
  if (!ctx) return;
  for (const cell of ctx.cells) cell.setBackgroundColor(color);
}

export function $setVerticalAlign(align: 'top' | 'middle' | 'bottom'): void {
  const ctx = $tableContext();
  if (!ctx) return;
  for (const cell of ctx.cells) cell.setVerticalAlign(align);
}

export type BorderPreset = 'all' | 'outside' | 'inside' | 'insideH' | 'insideV' | 'top' | 'bottom' | 'left' | 'right' | 'diagDown' | 'diagUp' | 'none';

/**
 * Apply a border to the selected cells, as Word's Borders menu does: "all",
 * "outside" (around the selection), "inside" (between selected cells), one
 * side, or "none" (back to the table style).
 */
export function $applyBorders(preset: BorderPreset, side: BorderSide): void {
  const ctx = $tableContext();
  if (!ctx) return;
  const map = $tableMap(ctx.table);
  const rect = rectOf(map, ctx.cells);
  if (!rect) return;
  const diagonalOn = { diagDown: ctx.cells.every((c) => Boolean($getCellBorders(c).diagDown)), diagUp: ctx.cells.every((c) => Boolean($getCellBorders(c).diagUp)) };
  const seen = new Set<string>();
  for (let r = rect.top; r <= rect.bottom; r += 1) {
    for (let c = rect.left; c <= rect.right; c += 1) {
      const entry = map[r]?.[c];
      if (!entry || seen.has(entry.cell.getKey())) continue;
      seen.add(entry.cell.getKey());
      const cell = entry.cell;
      const cellTop = entry.startRow;
      const cellLeft = entry.startColumn;
      const cellBottom = cellTop + cell.getRowSpan() - 1;
      const cellRight = cellLeft + cell.getColSpan() - 1;
      const edge = { top: cellTop === rect.top, bottom: cellBottom === rect.bottom, left: cellLeft === rect.left, right: cellRight === rect.right };
      const borders: CellBorders = preset === 'none' ? {} : { ...$getCellBorders(cell) };
      const set = (s: keyof CellBorders) => { borders[s] = { ...side }; };
      switch (preset) {
        case 'all': (['top', 'right', 'bottom', 'left'] as const).forEach(set); break;
        case 'outside': (['top', 'right', 'bottom', 'left'] as const).forEach((s) => { if (edge[s]) set(s); }); break;
        case 'inside': (['top', 'right', 'bottom', 'left'] as const).forEach((s) => { if (!edge[s]) set(s); }); break;
        case 'insideH': (['top', 'bottom'] as const).forEach((s) => { if (!edge[s]) set(s); }); break;
        case 'insideV': (['left', 'right'] as const).forEach((s) => { if (!edge[s]) set(s); }); break;
        case 'top': case 'bottom': case 'left': case 'right': if (edge[preset]) set(preset); break;
        // A diagonal goes across every selected cell; choosing it again takes it away.
        case 'diagDown': case 'diagUp': if (diagonalOn[preset]) delete borders[preset]; else set(preset); break;
        case 'none': break;
      }
      $setCellBorders(cell, borders);
    }
  }
}

export function $setDesign(design: Partial<TableDesign>): void {
  const ctx = $tableContext();
  if (!ctx) return;
  $setTableDesign(ctx.table, design);
  if (design.headerRow !== undefined) $markHeaderRow(ctx.table, design.headerRow);
}

/** Give a table a header row (its first row's cells become header cells). */
export function $giveTableHeaderRow(table: TableNode): void {
  $setTableDesign(table, { headerRow: true });
  $markHeaderRow(table, true);
}

/** Keep the first row's cells marked as header cells (th) when the header row option changes. */
function $markHeaderRow(table: TableNode, on: boolean): void {
  const first = table.getFirstChild();
  if (!$isTableRowNode(first)) return;
  for (const cell of first.getChildren()) {
    if (!$isTableCellNode(cell)) continue;
    const state = cell.getHeaderStyles();
    cell.setHeaderStyles(on ? state | TableCellHeaderStates.ROW : state & ~TableCellHeaderStates.ROW, TableCellHeaderStates.ROW);
  }
}

export function $designOf(table: TableNode): TableDesign | null {
  return $getTableDesign(table);
}

// ── Sort ──────────────────────────────────────────────────────────────────

/** Compare cell texts as numbers, dates or text (case-insensitive). */
export function compareCellText(a: string, b: string): number {
  const num = (s: string) => {
    const t = s.trim().replace(/[£$€¥,\s%]/g, '');
    return t !== '' && /^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(t) ? Number(t) : null;
  };
  const na = num(a);
  const nb = num(b);
  if (na !== null && nb !== null) return na - nb;
  const date = (s: string) => (/\d/.test(s) && /[-/.\s]/.test(s.trim()) ? Date.parse(s) : NaN);
  const da = date(a);
  const db = date(b);
  if (!Number.isNaN(da) && !Number.isNaN(db)) return da - db;
  if (na !== null && nb === null) return -1;
  if (na === null && nb !== null) return 1;
  return a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'base', numeric: true });
}

/**
 * Sort the table's body rows by the cursor's column. The header row (if the
 * table has one) stays on top, and a total row (if set) at the bottom.
 * Refused for tables with merged cells, as in Word.
 */
export function $sortByColumn(descending: boolean): 'ok' | 'merged' | 'none' {
  const ctx = $tableContext();
  if (!ctx) return 'none';
  const map = $tableMap(ctx.table);
  const rows = ctx.table.getChildren().filter($isTableRowNode);
  const hasMerged = rows.some((r) => r.getChildren().some((c) => $isTableCellNode(c) && (c.getColSpan() > 1 || c.getRowSpan() > 1)));
  if (hasMerged) return 'merged';
  const rect = rectOf(map, [ctx.anchor]);
  if (!rect) return 'none';
  const col = rect.left;
  const design = $getTableDesign(ctx.table);
  const headerFirst = design ? design.headerRow : rows[0]?.getChildren().some((c) => $isTableCellNode(c) && c.hasHeader());
  const start = headerFirst ? 1 : 0;
  const end = design?.totalRow && rows.length - start > 1 ? rows.length - 1 : rows.length;
  const body = rows.slice(start, end);
  const text = (row: (typeof rows)[number]) => row.getChildren()[col]?.getTextContent() ?? '';
  const sorted = body.slice().sort((a, b) => compareCellText(text(a), text(b)) * (descending ? -1 : 1));
  if (sorted.every((r, i) => r === body[i])) return 'ok';
  const anchor = start > 0 ? rows[start - 1] : null;
  for (const row of sorted) row.remove();
  let prev = anchor;
  for (const row of sorted) {
    if (prev) prev.insertAfter(row);
    else ctx.table.getFirstChildOrThrow().insertBefore(row);
    prev = row;
  }
  // Keep the cursor in the cell it was in (it moved with its row).
  if (ctx.anchor.isAttached()) ctx.anchor.selectStart();
  return 'ok';
}

// ── Creating tables ───────────────────────────────────────────────────────

/** A new table with the default design (Table Grid, header row). */
export function $createDesignedTable(rows: number, cols: number, headerRow = true): TableNode {
  const table = $createTableNodeWithDimensions(rows, cols, headerRow ? { rows: true, columns: false } : false);
  $setTableDesign(table, { headerRow });
  return table;
}

/**
 * Turn selected paragraphs into a table: one row per paragraph, cells split
 * at tabs (or, if there are no tabs, commas). Returns false if nothing to convert.
 */
export function $convertTextToTable(): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const blocks: LexicalNode[] = [];
  for (const node of selection.getNodes()) {
    const block = $findMatchingParent(node, (n) => $isElementNode(n) && !n.isInline() && n.getParent()?.getKey() === 'root');
    if (block && !blocks.some((b) => b.is(block))) blocks.push(block);
  }
  if (!blocks.length || blocks.some((b) => $isTableNode(b))) return false;
  const lines = blocks.map((b) => b.getTextContent());
  const sep = lines.some((l) => l.includes('\t')) ? '\t' : ',';
  const cellsPerRow = lines.map((l) => l.split(sep).map((c) => c.trim()));
  const cols = Math.max(...cellsPerRow.map((r) => r.length));
  if (cols < 2 && lines.length < 2) return false;
  const table = $createDesignedTable(lines.length, cols, false);
  const rows = table.getChildren().filter($isTableRowNode);
  rows.forEach((row, r) => {
    row.getChildren().forEach((cellNode, c) => {
      if (!$isTableCellNode(cellNode)) return;
      const paragraph = $createParagraphNode();
      const value = cellsPerRow[r][c] ?? '';
      if (value) paragraph.append($createTextNode(value));
      cellNode.clear();
      cellNode.append(paragraph);
    });
  });
  blocks[0].insertBefore(table);
  for (const b of blocks) b.remove();
  table.selectStart();
  return true;
}

/**
 * Fill cells from tab-separated text (pasted from a spreadsheet or text
 * editor), starting at the cursor's cell and adding rows as needed.
 */
export function $pasteGrid(text: string): boolean {
  const ctx = $tableContext();
  if (!ctx) return false;
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
  if (lines.length < 2 && !lines[0]?.includes('\t')) return false;
  const grid = lines.map((l) => l.split('\t'));
  let map = $tableMap(ctx.table);
  const rect = rectOf(map, [ctx.anchor]);
  if (!rect) return false;
  // Add rows at the end if needed.
  const needed = rect.top + grid.length - map.length;
  for (let i = 0; i < needed; i += 1) {
    const lastRow = ctx.table.getLastChild();
    if (!$isTableRowNode(lastRow)) break;
    const clone = $createTableRowLike(lastRow.getChildren().filter($isTableCellNode).length);
    lastRow.insertAfter(clone);
  }
  map = $tableMap(ctx.table);
  grid.forEach((values, dr) => {
    values.forEach((value, dc) => {
      const entry = map[rect.top + dr]?.[rect.left + dc];
      if (!entry || entry.startRow !== rect.top + dr || entry.startColumn !== rect.left + dc) return;
      const paragraph = $createParagraphNode();
      if (value.trim()) paragraph.append($createTextNode(value.trim()));
      entry.cell.clear();
      entry.cell.append(paragraph);
    });
  });
  return true;
}

function $createTableRowLike(cells: number) {
  const table = $createTableNodeWithDimensions(1, cells, false);
  const row = table.getFirstChildOrThrow();
  row.remove();
  return row;
}

/**
 * Table Design ▸ Border Painter: draws the pen on one edge of a cell (the edge
 * nearest where it was clicked), and on the same edge of the cell next to it,
 * so the line shows whichever cell draws it. Returns false outside a table cell.
 */
export function $paintCellEdge(cell: LexicalNode, side: 'top' | 'right' | 'bottom' | 'left', pen: BorderSide): boolean {
  if (!$isTableCellNode(cell)) return false;
  const table = $findMatchingParent(cell, $isTableNode);
  if (!$isTableNode(table)) return false;
  const map = $tableMap(table);
  let at: { row: number; col: number } | null = null;
  map.forEach((row, r) => row.forEach((entry, c) => { if (!at && entry?.cell.is(cell)) at = { row: r, col: c }; }));
  $setCellBorders(cell, { ...$getCellBorders(cell), [side]: { ...pen } });
  if (!at) return true;
  const { row, col } = at as { row: number; col: number };
  const neighbour = side === 'top' ? map[row - 1]?.[col]
    : side === 'bottom' ? map[row + cell.getRowSpan()]?.[col]
      : side === 'left' ? map[row]?.[col - 1]
        : map[row]?.[col + cell.getColSpan()];
  const opposite = ({ top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const)[side];
  if (neighbour && !neighbour.cell.is(cell)) $setCellBorders(neighbour.cell, { ...$getCellBorders(neighbour.cell), [opposite]: { ...pen } });
  return true;
}

/**
 * Which of Word's Borders menu items are on for the selected cells (the ticks
 * in that menu): an edge counts when every cell along it has its own border there.
 */
export function $bordersState(): Partial<Record<BorderPreset, boolean>> {
  const ctx = $tableContext();
  if (!ctx) return {};
  const map = $tableMap(ctx.table);
  const rect = rectOf(map, ctx.cells);
  if (!rect) return {};
  const on = { top: true, bottom: true, left: true, right: true, insideH: true, insideV: true };
  let insideHSeen = false;
  let insideVSeen = false;
  let any = false;
  const has = (b: BorderSide | undefined) => Boolean(b && b.width > 0 && b.style !== 'none');
  for (let r = rect.top; r <= rect.bottom; r += 1) {
    for (let c = rect.left; c <= rect.right; c += 1) {
      const entry = map[r]?.[c];
      if (!entry) continue;
      const b = $getCellBorders(entry.cell);
      if (Object.values(b).some(has)) any = true;
      if (r === rect.top && !has(b.top)) on.top = false;
      if (r === rect.bottom && !has(b.bottom)) on.bottom = false;
      if (c === rect.left && !has(b.left)) on.left = false;
      if (c === rect.right && !has(b.right)) on.right = false;
      if (r < rect.bottom) { insideHSeen = true; if (!has(b.bottom)) on.insideH = false; }
      if (c < rect.right) { insideVSeen = true; if (!has(b.right)) on.insideV = false; }
    }
  }
  const insideH = insideHSeen && on.insideH;
  const insideV = insideVSeen && on.insideV;
  const outside = on.top && on.bottom && on.left && on.right;
  const inside = (insideH || !insideHSeen) && (insideV || !insideVSeen) && (insideHSeen || insideVSeen);
  const diagonal = (k: 'diagDown' | 'diagUp') => ctx.cells.every((cell) => has($getCellBorders(cell)[k]));
  return { top: on.top, bottom: on.bottom, left: on.left, right: on.right, insideH, insideV, outside, inside, all: outside && inside, none: !any, diagDown: diagonal('diagDown'), diagUp: diagonal('diagUp') };
}

/** Word's Select menu: the cell, its row, its column, or the whole table. */
export function $selectTablePart(part: 'cell' | 'row' | 'column' | 'table'): { table: TableNode; anchor: TableCellNode; focus: TableCellNode } | null {
  const ctx = $tableContext();
  if (!ctx) return null;
  const map = $tableMap(ctx.table);
  if (!map.length) return null;
  let r = -1;
  let c = -1;
  map.forEach((row, ri) => row.forEach((m, ci) => { if (r < 0 && m.cell.is(ctx.anchor)) { r = ri; c = ci; } }));
  if (r < 0) return null;
  const last = map.length - 1;
  const lastCol = map[0].length - 1;
  const [r1, c1, r2, c2] = part === 'cell' ? [r, c, r, c] : part === 'row' ? [r, 0, r, lastCol] : part === 'column' ? [0, c, last, c] : [0, 0, last, lastCol];
  const anchor = map[r1][c1].cell;
  const focus = map[r2][c2].cell;
  const selection = $createTableSelectionFrom(ctx.table, anchor, focus);
  $setSelection(selection);
  // Tell the table's observer, or it shades the whole table rather than just these cells
  // (it only follows selections made with the mouse or keyboard).
  const el = $getEditor().getElementByKey(ctx.table.getKey());
  const tableEl = el instanceof HTMLTableElement ? el : el?.querySelector('table');
  const observer = tableEl ? getTableObserverFromTableElement(tableEl) : null;
  if (observer) observer.$updateTableTableSelection(selection);
  return { table: ctx.table, anchor, focus };
}

/** Horizontal alignment of the text in the selected cells (Word's cell alignment grid). */
export function $setCellTextAlign(align: 'left' | 'center' | 'right'): void {
  const ctx = $tableContext();
  if (!ctx) return;
  for (const cell of ctx.cells) {
    for (const child of cell.getChildren()) {
      if ($isElementNode(child)) child.setFormat(align === 'left' ? '' : align);
    }
  }
}

export function $cellTextAlign(cell: TableCellNode): 'left' | 'center' | 'right' {
  const first = cell.getFirstChild();
  const f = first && $isElementNode(first) ? first.getFormatType() : '';
  return f === 'center' ? 'center' : f === 'right' || f === 'end' ? 'right' : 'left';
}

/**
 * Word's Eraser: remove the line between this cell and the one beyond the
 * given edge by merging the two. Only when they line up exactly (the same
 * height for a side-by-side pair, the same width for a stacked pair).
 */
export function $eraseCellEdge(cell: TableCellNode, side: 'top' | 'right' | 'bottom' | 'left'): boolean {
  const table = $findMatchingParent(cell, $isTableNode) as TableNode | null;
  if (!table) return false;
  const map = $tableMap(table);
  let pos: { r: number; c: number } | null = null;
  map.forEach((row, r) => row.forEach((m, c) => { if (!pos && m.cell.is(cell)) pos = { r, c }; }));
  if (!pos) return false;
  const { r, c } = pos as { r: number; c: number };
  const rs = cell.getRowSpan();
  const cs = cell.getColSpan();
  const at = (rr: number, cc: number) => map[rr]?.[cc] ?? null;
  const other = side === 'right' ? at(r, c + cs) : side === 'left' ? at(r, c - 1) : side === 'bottom' ? at(r + rs, c) : at(r - 1, c);
  if (!other || other.cell.is(cell)) return false;
  const o = other.cell;
  const sideways = side === 'left' || side === 'right';
  const lined = sideways
    ? other.startRow === r && o.getRowSpan() === rs
    : other.startColumn === c && o.getColSpan() === cs;
  if (!lined) return false;
  const merged = $mergeCells([cell, o]);
  return merged !== null;
}

/** Word's Text Direction button: across, then down, then up, then back across. */
export function $cycleTextDirection(): void {
  const ctx = $tableContext();
  if (!ctx) return;
  const current = $getCellTextDir(ctx.anchor);
  const next = !current ? 'tbrl' : current === 'tbrl' ? 'btlr' : undefined;
  for (const cell of ctx.cells) $setCellTextDir(cell, next);
}

/** The text of each grid position (a merged cell's text only at its top-left), and where the cursor cell is. */
export function $tableTextGrid(): { grid: string[][]; row: number; col: number } | null {
  const ctx = $tableContext();
  if (!ctx) return null;
  const map = $tableMap(ctx.table);
  let row = -1;
  let col = -1;
  const grid = map.map((cells, r) => cells.map((m, c) => {
    if (row < 0 && m.cell.is(ctx.anchor)) { row = r; col = c; }
    return m.startRow === r && m.startColumn === c ? m.cell.getTextContent() : '';
  }));
  return row < 0 ? null : { grid, row, col };
}

/** Table Layout ▸ Formula: put the result at the cursor. Returns a message when it can't. */
export function $insertFormulaResult(formula: string, format: string): string | null {
  const at = $tableTextGrid();
  if (!at) return 'Put the cursor in a table cell first.';
  const result = evaluateFormula(formula, at.grid, at.row, at.col);
  if (typeof result !== 'number') return result.error;
  const selection = $getSelection();
  const field = normalizeFormulaField({ formula, format });
  if (!$isRangeSelection(selection)) return 'Put the cursor in a table cell first.';
  // A field, as in Word: it keeps the formula and updates as the table changes (F9 updates it now).
  if (field) selection.insertNodes([$createFormulaText(formatResult(result, field.format), field)]);
  else selection.insertText(formatResult(result, format));
  return null;
}

// ── Duplicate and move ──────────────────────────────────────────────────────

/** The block (paragraph, table, list…) at the top level of the document that holds this node. */
function $topBlock(node: LexicalNode): LexicalNode {
  let n = node;
  while (n.getParent() && n.getParent() !== $getRoot()) n = n.getParent()!;
  return n;
}

/** Puts the caret at the start of a table's first cell. */
function $selectFirstCell(table: TableNode): void {
  const first = table.getFirstDescendant();
  const cell = first ? $cellFromNode(first) : null;
  if (cell) cell.selectStart();
}

/**
 * Inserts a copy of the cursor's table straight after it, with an empty
 * paragraph between (two tables touching would read as one, as in Word).
 */
export function $duplicateTable(): TableNode | null {
  const ctx = $tableContext();
  if (!ctx) return null;
  const copy = $deepCopy(ctx.table);
  const gap = $createParagraphNode();
  ctx.table.insertAfter(gap);
  gap.insertAfter(copy);
  $selectFirstCell(copy);
  return copy;
}

/**
 * Moves the cursor's table above the block before it, or below the block after
 * it. Returns false when it is already first or last. A fresh copy is placed and
 * the original removed, which the table library handles safely on Undo.
 */
export function $moveTable(direction: 'up' | 'down'): boolean {
  const ctx = $tableContext();
  if (!ctx) return false;
  const table = ctx.table;
  const block = $topBlock(table);
  if (block !== table) return false; // tables inside other tables stay where they are
  const neighbour = direction === 'up' ? table.getPreviousSibling() : table.getNextSibling();
  if (!neighbour) return false;
  const copy = $deepCopy(table);
  if (direction === 'up') neighbour.insertBefore(copy);
  else neighbour.insertAfter(copy);
  table.remove();
  $selectFirstCell(copy);
  return true;
}

/**
 * Moves the cursor's row up or down one place, like Word's Alt+Shift+↑/↓.
 * Rows joined by a merged cell can't move apart, so they are refused.
 */
export function $moveRow(direction: 'up' | 'down'): 'moved' | 'edge' | 'merged' | null {
  const ctx = $tableContext();
  if (!ctx) return null;
  const row = ctx.anchor.getParent();
  if (!$isTableRowNode(row)) return null;
  const other = direction === 'up' ? row.getPreviousSibling() : row.getNextSibling();
  if (!$isTableRowNode(other)) return 'edge';
  const spans = (r: LexicalNode) => $isElementNode(r) && r.getChildren().some((c) => $isTableCellNode(c) && c.getRowSpan() > 1);
  const map = $tableMap(ctx.table);
  const crossing = map.some((cells) => cells.some((m) => m.cell.getRowSpan() > 1 && (m.cell.getParent()?.is(row) || m.cell.getParent()?.is(other))));
  if (spans(row) || spans(other) || crossing || $rowCoveredFromAbove(map, row) || $rowCoveredFromAbove(map, other)) return 'merged';
  const column = row.getChildren().indexOf(ctx.anchor);
  const selection = $getSelection();
  const offset = $isRangeSelection(selection) ? selection.anchor.offset : 0;
  const copy = $deepCopy(row);
  if (direction === 'up') other.insertBefore(copy);
  else other.insertAfter(copy);
  row.remove();
  // Keep the caret in the same cell of the moved row.
  const cell = copy.getChildren()[Math.max(0, column)];
  if ($isTableCellNode(cell)) {
    const text = cell.getFirstDescendant();
    if ($isTextNode(text) && text.getTextContentSize() >= offset) text.select(offset, offset);
    else cell.selectStart();
  }
  return 'moved';
}

/** Whether a merged cell from a row above reaches down into this row. */
function $rowCoveredFromAbove(map: TableMapType, row: LexicalNode): boolean {
  const index = map.findIndex((cells) => cells.some((m) => m.cell.getParent()?.is(row)));
  if (index < 0) return false;
  return map[index].some((m) => m.startRow < index);
}

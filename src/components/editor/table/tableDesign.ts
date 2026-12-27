/**
 * Table design, as in Word's Table Design tab: a table style, style options
 * (header row, total row, first/last column, banded rows/columns), per-cell
 * borders, and row options. Stored in Lexical node state (saved with the
 * document), and turned into each cell's look by `cellLook`, which the
 * editor, the Word export and the PDF export all use, so they match.
 */
import { createState, type LexicalNode, $getState, $setState } from 'lexical';

export type BorderStyle = 'solid' | 'dashed' | 'dotted' | 'double' | 'none';

export interface BorderSide {
  /** CSS px. 0 = no line. */
  width: number;
  color: string;
  style: BorderStyle;
}

export interface CellBorders {
  top?: BorderSide;
  right?: BorderSide;
  bottom?: BorderSide;
  left?: BorderSide;
  /** Diagonal from the top-left corner to the bottom-right (Word's Diagonal Down Border). */
  diagDown?: BorderSide;
  /** Diagonal from the bottom-left corner to the top-right (Word's Diagonal Up Border). */
  diagUp?: BorderSide;
}

export type TableStyleId =
  | 'grid'
  | 'plain'
  | 'lines'
  | 'grid-light'
  | 'banded-blue'
  | 'banded-green'
  | 'banded-orange'
  | 'banded-gray'
  | 'list-blue'
  | 'plain-1'
  | 'grid-1-light'
  | 'grid-5-dark'
  | 'banded-gold'
  | 'banded-teal'
  | 'list-green'
  | 'list-orange'
  | 'list-gray';

export interface TableDesign {
  style: TableStyleId;
  headerRow: boolean;
  totalRow: boolean;
  firstColumn: boolean;
  lastColumn: boolean;
  bandedRows: boolean;
  bandedColumns: boolean;
  /** Repeat the header row at the top of each page (PDF/Word). */
  repeatHeader: boolean;
}

export interface RowOptions {
  /** Keep the row on one page ("Allow row to break across pages" off). */
  cantSplit: boolean;
}

/** Text direction in a cell, as Word's Text Direction button: down (tbRl) or up (btLr). */
export type CellTextDir = 'tbrl' | 'btlr';

export interface CellOptions {
  borders: CellBorders;
  textDir?: CellTextDir;
}

/** Space between a cell's edge and its text (Word's Cell Margins), in CSS px. */
export interface CellMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Word's default cell margins: 0 top and bottom, 0.19 cm left and right. */
export const DEFAULT_CELL_MARGINS: CellMargins = { top: 0, right: 7, bottom: 0, left: 7 };

export function normalizeMargins(value: unknown): CellMargins | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(200, Math.max(0, Math.round(x * 10) / 10)) : 0);
  return { top: n(v.top), right: n(v.right), bottom: n(v.bottom), left: n(v.left) };
}

const textDirOf = (v: unknown): CellTextDir | undefined => (v === 'tbrl' || v === 'btlr' ? v : undefined);

interface StylePreset {
  label: string;
  /** Line between cells and around the table. */
  grid: BorderSide | null;
  /** Only horizontal lines (no vertical inner lines). */
  horizontalOnly?: boolean;
  outer?: BorderSide | null;
  header: { fill?: string; color?: string; bold: boolean; bottom?: BorderSide };
  band?: string;
  total: { fill?: string; bold: boolean; top?: BorderSide };
  firstColumnBold: boolean;
}

const line = (width: number, color: string): BorderSide => ({ width, color, style: 'solid' });

// Grid lines are drawn in each design's main colour (not a pale tint) so they stay clear
// on screen and in print.
export const TABLE_STYLES: Record<TableStyleId, StylePreset> = {
  // As in Word: thin black lines on every cell and no other formatting (the
  // Header Row / First Column options change nothing in this style).
  grid: {
    label: 'Table Grid',
    grid: line(1, '#000000'),
    header: { bold: false },
    total: { bold: false },
    firstColumnBold: false,
  },
  plain: {
    label: 'Plain',
    grid: null,
    header: { bold: true },
    total: { bold: true },
    firstColumnBold: true,
  },
  lines: {
    label: 'Lines',
    grid: line(1, '#808080'),
    horizontalOnly: true,
    header: { bold: true, bottom: line(2, '#404040') },
    total: { bold: true, top: line(2, '#404040') },
    firstColumnBold: true,
  },
  'grid-light': {
    label: 'Grid Light',
    grid: line(1, '#8c8c8c'),
    header: { bold: true, bottom: line(2, '#7f7f7f') },
    total: { bold: true, top: line(2, '#7f7f7f') },
    firstColumnBold: true,
  },
  'banded-blue': {
    label: 'Banded Blue',
    grid: line(1, '#4472c4'),
    header: { fill: '#4472c4', color: '#ffffff', bold: true },
    band: '#d9e2f3',
    total: { bold: true, top: line(2, '#4472c4') },
    firstColumnBold: true,
  },
  'banded-green': {
    label: 'Banded Green',
    grid: line(1, '#70ad47'),
    header: { fill: '#70ad47', color: '#ffffff', bold: true },
    band: '#e2efd9',
    total: { bold: true, top: line(2, '#70ad47') },
    firstColumnBold: true,
  },
  'banded-orange': {
    label: 'Banded Orange',
    grid: line(1, '#ed7d31'),
    header: { fill: '#ed7d31', color: '#ffffff', bold: true },
    band: '#fbe4d5',
    total: { bold: true, top: line(2, '#ed7d31') },
    firstColumnBold: true,
  },
  'banded-gray': {
    label: 'Banded Grey',
    grid: line(1, '#7f7f7f'),
    header: { fill: '#595959', color: '#ffffff', bold: true },
    band: '#ededed',
    total: { bold: true, top: line(2, '#595959') },
    firstColumnBold: true,
  },
  'list-blue': {
    label: 'List Blue',
    grid: null,
    outer: line(1, '#4472c4'),
    header: { fill: '#4472c4', color: '#ffffff', bold: true },
    band: '#d9e2f3',
    total: { bold: true, top: line(2, '#4472c4') },
    firstColumnBold: true,
  },
  // More of Word's gallery: Plain Table 1, Grid Table 1 Light, Grid Table 5 Dark and accent colours.
  'plain-1': {
    label: 'Plain Table 1',
    grid: line(1, '#8c8c8c'),
    header: { bold: true },
    band: '#f2f2f2',
    total: { bold: true, top: line(2, '#8c8c8c') },
    firstColumnBold: true,
  },
  'grid-1-light': {
    label: 'Grid Table 1 Light',
    grid: line(1, '#999999'),
    header: { bold: true, bottom: line(2, '#666666') },
    total: { bold: true, top: line(3, '#666666') },
    firstColumnBold: true,
  },
  'grid-5-dark': {
    label: 'Grid Table 5 Dark',
    grid: line(1, '#ffffff'),
    header: { fill: '#000000', color: '#ffffff', bold: true },
    band: '#cccccc',
    total: { fill: '#000000', bold: true },
    firstColumnBold: true,
  },
  'banded-gold': {
    label: 'Banded Gold',
    grid: line(1, '#d4a000'),
    header: { fill: '#ffc000', color: '#ffffff', bold: true },
    band: '#fff2cc',
    total: { bold: true, top: line(2, '#ffc000') },
    firstColumnBold: true,
  },
  'banded-teal': {
    label: 'Banded Teal',
    grid: line(1, '#4bacc6'),
    header: { fill: '#4bacc6', color: '#ffffff', bold: true },
    band: '#daeef3',
    total: { bold: true, top: line(2, '#4bacc6') },
    firstColumnBold: true,
  },
  'list-green': {
    label: 'List Green',
    grid: null,
    outer: line(1, '#70ad47'),
    header: { fill: '#70ad47', color: '#ffffff', bold: true },
    band: '#e2efd9',
    total: { bold: true, top: line(2, '#70ad47') },
    firstColumnBold: true,
  },
  'list-orange': {
    label: 'List Orange',
    grid: null,
    outer: line(1, '#ed7d31'),
    header: { fill: '#ed7d31', color: '#ffffff', bold: true },
    band: '#fbe4d5',
    total: { bold: true, top: line(2, '#ed7d31') },
    firstColumnBold: true,
  },
  'list-gray': {
    label: 'List Grey',
    grid: null,
    outer: line(1, '#7f7f7f'),
    header: { fill: '#7f7f7f', color: '#ffffff', bold: true },
    band: '#f2f2f2',
    total: { bold: true, top: line(2, '#7f7f7f') },
    firstColumnBold: true,
  },
};

export const TABLE_STYLE_IDS = Object.keys(TABLE_STYLES) as TableStyleId[];

export const DEFAULT_DESIGN: TableDesign = {
  style: 'grid',
  headerRow: true,
  totalRow: false,
  firstColumn: false,
  lastColumn: false,
  bandedRows: true,
  bandedColumns: false,
  repeatHeader: true,
};

const COLOR = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;
const BORDER_STYLES: BorderStyle[] = ['solid', 'dashed', 'dotted', 'double', 'none'];

export function normalizeBorderSide(value: unknown): BorderSide | undefined {
  const v = value as Partial<BorderSide> | null | undefined;
  if (!v || typeof v !== 'object') return undefined;
  // Word's weights go down to ¼ pt (a third of a pixel), so keep two decimals.
  const width = Math.max(0, Math.min(12, Math.round((Number(v.width) || 0) * 100) / 100));
  const style = BORDER_STYLES.includes(v.style as BorderStyle) ? (v.style as BorderStyle) : 'solid';
  const color = typeof v.color === 'string' && COLOR.test(v.color) ? v.color.toLowerCase() : '#000000';
  return { width, color, style };
}

export function normalizeBorders(value: unknown): CellBorders {
  const v = (value ?? {}) as Record<string, unknown>;
  const out: CellBorders = {};
  for (const side of ['top', 'right', 'bottom', 'left', 'diagDown', 'diagUp'] as const) {
    const b = normalizeBorderSide(v[side]);
    if (b) out[side] = b;
  }
  return out;
}

export function normalizeDesign(value: unknown): TableDesign | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<TableDesign>;
  const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
  return {
    style: TABLE_STYLE_IDS.includes(v.style as TableStyleId) ? (v.style as TableStyleId) : DEFAULT_DESIGN.style,
    headerRow: bool(v.headerRow, DEFAULT_DESIGN.headerRow),
    totalRow: bool(v.totalRow, DEFAULT_DESIGN.totalRow),
    firstColumn: bool(v.firstColumn, DEFAULT_DESIGN.firstColumn),
    lastColumn: bool(v.lastColumn, DEFAULT_DESIGN.lastColumn),
    bandedRows: bool(v.bandedRows, DEFAULT_DESIGN.bandedRows),
    bandedColumns: bool(v.bandedColumns, DEFAULT_DESIGN.bandedColumns),
    repeatHeader: bool(v.repeatHeader, DEFAULT_DESIGN.repeatHeader),
  };
}

// ── Node state (saved in the document JSON under "$") ─────────────────────

/** Table design; null = a table made before designs existed (looks as before: Table Grid). */
export const tableDesignState = createState('kwTable', {
  parse: (v): TableDesign | null => normalizeDesign(v),
});

export const cellOptionsState = createState('kwCell', {
  parse: (v): CellOptions | null => {
    const borders = normalizeBorders((v as { borders?: unknown } | null)?.borders);
    const textDir = textDirOf((v as { textDir?: unknown } | null)?.textDir);
    if (!Object.keys(borders).length && !textDir) return null;
    return textDir ? { borders, textDir } : { borders };
  },
});

/** Cell margins for the whole table; null = Word's defaults. */
export const tableMarginsState = createState('kwTableMargins', {
  parse: (v): CellMargins | null => normalizeMargins(v),
});

export const rowOptionsState = createState('kwRow', {
  parse: (v): RowOptions | null => ((v as { cantSplit?: unknown } | null)?.cantSplit === true ? { cantSplit: true } : null),
});

export function $getTableDesign(table: LexicalNode): TableDesign | null {
  return $getState(table, tableDesignState);
}

export function $setTableDesign(table: LexicalNode, design: Partial<TableDesign>): void {
  const current = $getTableDesign(table) ?? DEFAULT_DESIGN;
  $setState(table, tableDesignState, normalizeDesign({ ...current, ...design }));
}

export function $getCellBorders(cell: LexicalNode): CellBorders {
  return $getState(cell, cellOptionsState)?.borders ?? {};
}

export function $setCellBorders(cell: LexicalNode, borders: CellBorders): void {
  const normalized = normalizeBorders(borders);
  const textDir = $getCellTextDir(cell);
  $setState(cell, cellOptionsState, Object.keys(normalized).length || textDir ? { borders: normalized, ...(textDir ? { textDir } : {}) } : null);
}

export function $getCellTextDir(cell: LexicalNode): CellTextDir | undefined {
  return $getState(cell, cellOptionsState)?.textDir;
}

export function $setCellTextDir(cell: LexicalNode, textDir: CellTextDir | undefined): void {
  const borders = $getCellBorders(cell);
  $setState(cell, cellOptionsState, Object.keys(borders).length || textDir ? { borders, ...(textDir ? { textDir } : {}) } : null);
}

export function $getTableMargins(table: LexicalNode): CellMargins {
  return $getState(table, tableMarginsState) ?? DEFAULT_CELL_MARGINS;
}

export function $setTableMargins(table: LexicalNode, margins: CellMargins | null): void {
  const m = normalizeMargins(margins);
  const isDefault = !m || (['top', 'right', 'bottom', 'left'] as const).every((k) => m[k] === DEFAULT_CELL_MARGINS[k]);
  $setState(table, tableMarginsState, isDefault ? null : m);
}

export function $getRowCantSplit(row: LexicalNode): boolean {
  return $getState(row, rowOptionsState)?.cantSplit === true;
}

export function $setRowCantSplit(row: LexicalNode, cantSplit: boolean): void {
  $setState(row, rowOptionsState, cantSplit ? { cantSplit: true } : null);
}

// ── The look of one cell ──────────────────────────────────────────────────

export interface CellPosition {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  rows: number;
  cols: number;
}

export interface CellLook {
  fill: string | null;
  color: string | null;
  bold: boolean;
  borders: Required<Record<'top' | 'right' | 'bottom' | 'left', BorderSide | null>>;
}

/**
 * Work out a cell's fill, text colour, boldness and borders from the table's
 * design and the cell's own settings. A cell's own shading and borders win
 * over the table style. `design` null = a table from before designs (Table
 * Grid, header row as marked by the editor).
 */
export function cellLook(
  design: TableDesign | null,
  pos: CellPosition,
  own: { backgroundColor?: string | null; borders?: CellBorders; isHeader?: boolean },
): CellLook {
  const d = design ?? { ...DEFAULT_DESIGN, headerRow: Boolean(own.isHeader), bandedRows: false };
  const preset = TABLE_STYLES[d.style];
  const lastRow = pos.row + pos.rowSpan - 1 === pos.rows - 1;
  const lastCol = pos.col + pos.colSpan - 1 === pos.cols - 1;
  const inHeader = d.headerRow && pos.row === 0;
  const inTotal = d.totalRow && lastRow && pos.rows > 1 && !inHeader;
  const inFirstCol = d.firstColumn && pos.col === 0;
  const inLastCol = d.lastColumn && lastCol && pos.cols > 1;

  let fill: string | null = null;
  let color: string | null = null;
  let bold = false;
  if (inHeader) {
    fill = preset.header.fill ?? null;
    color = preset.header.color ?? null;
    bold = preset.header.bold;
  } else if (inTotal) {
    fill = preset.total.fill ?? null;
    bold = preset.total.bold;
  } else if (preset.band) {
    // Bands count from the first row after the header.
    const bodyRow = pos.row - (d.headerRow ? 1 : 0);
    if (d.bandedRows && bodyRow % 2 === 0) fill = preset.band;
    if (d.bandedColumns && pos.col % 2 === 0 && !d.bandedRows) fill = preset.band;
  }
  if ((inFirstCol || inLastCol) && preset.firstColumnBold) bold = true;
  // Tables made before designs existed keep their bold header cells.
  if (!design && inHeader) bold = true;

  const grid = preset.grid;
  const outer = preset.outer ?? grid;
  const inner = preset.horizontalOnly ? null : grid;
  const borders: CellLook['borders'] = {
    top: pos.row === 0 ? outer : grid,
    bottom: lastRow ? outer : grid,
    left: pos.col === 0 ? (preset.horizontalOnly ? null : outer) : inner,
    right: lastCol ? (preset.horizontalOnly ? null : outer) : inner,
  };
  if (inHeader && preset.header.bottom) borders.bottom = preset.header.bottom;
  if (d.headerRow && pos.row === 1 && preset.header.bottom) borders.top = preset.header.bottom;
  if (inTotal && preset.total.top) borders.top = preset.total.top;

  // The cell's own settings win.
  if (own.backgroundColor) fill = own.backgroundColor;
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const b = own.borders?.[side];
    if (b) borders[side] = b.width > 0 && b.style !== 'none' ? b : null;
  }
  return { fill, color, bold, borders };
}

/** CSS for a border side. */
export function borderCss(b: BorderSide | null): string {
  if (!b || b.width <= 0 || b.style === 'none') return 'none';
  return `${b.style === 'double' ? Math.max(3, b.width) : b.width}px ${b.style} ${b.color}`;
}

/** Black or white, whichever reads better on a fill colour. */
export function contrastText(fill: string): string {
  let hex = fill.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(hex)) return '#000000';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4 ? '#000000' : '#ffffff';
}

// ── Reading designs from saved JSON (for the exporters) ───────────────────

type WithState = { $?: Record<string, unknown> };

export function designFromJson(node: WithState): TableDesign | null {
  return normalizeDesign(node.$?.kwTable);
}

export function cellBordersFromJson(node: WithState): CellBorders {
  return normalizeBorders((node.$?.kwCell as { borders?: unknown } | undefined)?.borders);
}

export function cellTextDirFromJson(node: WithState): CellTextDir | undefined {
  return textDirOf((node.$?.kwCell as { textDir?: unknown } | undefined)?.textDir);
}

export function marginsFromJson(node: WithState): CellMargins | null {
  return normalizeMargins(node.$?.kwTableMargins);
}

export function rowCantSplitFromJson(node: WithState): boolean {
  return (node.$?.kwRow as { cantSplit?: unknown } | undefined)?.cantSplit === true;
}

/** CSS background drawing a cell's diagonal lines ('' when it has none). */
export function diagonalCss(borders: CellBorders): string {
  const line = (dir: string, b: BorderSide | undefined) => {
    if (!b || b.width <= 0 || b.style === 'none') return null;
    const half = Math.max(0.5, b.width / 2);
    return `linear-gradient(${dir}, transparent calc(50% - ${half}px), ${b.color} calc(50% - ${half}px), ${b.color} calc(50% + ${half}px), transparent calc(50% + ${half}px))`;
  };
  return [line('to top right', borders.diagDown), line('to bottom right', borders.diagUp)].filter(Boolean).join(', ');
}

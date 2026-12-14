/**
 * tablePickerLogic.ts — pure helpers for table size validation and picker state.
 * No DOM, no React, no Lexical — fully unit-testable.
 */

// ── Constants ─────────────────────────────────────────────────────────────────

export const TABLE_PICKER_MIN      = 1;
export const TABLE_PICKER_SOFT_MAX = 100;   // validated input ceiling
export const TABLE_PICKER_HARD_MAX = 100;   // enforced upper bound
export const TABLE_GRID_DEFAULT_COLS = 10;
export const TABLE_GRID_DEFAULT_ROWS = 8;
export const TABLE_GRID_EXPAND_MAX   = 20;  // grid expands up to this

// ── Types ─────────────────────────────────────────────────────────────────────

export interface TableSize {
  rows: number;
  columns: number;
}

export interface TableSizeValidation {
  valid: boolean;
  rows: number;
  columns: number;
  error?: string;
}

// ── Pure helpers ──────────────────────────────────────────────────────────────

/** Clamp n to [min, max]. Returns min for NaN and negative infinity. */
export function clampTableDimension(n: number, min = TABLE_PICKER_MIN, max = TABLE_PICKER_HARD_MAX): number {
  if (Number.isNaN(n)) return min;
  if (n === Infinity) return max;
  if (n === -Infinity) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

/**
 * Validate a raw user-supplied table size (strings from inputs).
 * Returns clamped valid integers or an error message.
 */
export function validateTableSize(
  rawRows: string | number,
  rawColumns: string | number,
): TableSizeValidation {
  const r = Number(rawRows);
  const c = Number(rawColumns);

  if (!Number.isFinite(r) || r <= 0) {
    return { valid: false, rows: 1, columns: 1, error: 'Rows must be a positive number.' };
  }
  if (!Number.isFinite(c) || c <= 0) {
    return { valid: false, rows: 1, columns: 1, error: 'Columns must be a positive number.' };
  }

  const rows    = clampTableDimension(r);
  const columns = clampTableDimension(c);

  let error: string | undefined;
  if (r > TABLE_PICKER_SOFT_MAX || c > TABLE_PICKER_SOFT_MAX) {
    error = `Maximum supported size is ${TABLE_PICKER_SOFT_MAX}×${TABLE_PICKER_SOFT_MAX}.`;
  }

  return { valid: true, rows, columns, error };
}

/** Compute the grid size that should be visible given the hover position. */
export function computeGridSize(
  hoverCol: number,
  hoverRow: number,
  currentCols: number,
  currentRows: number,
): { cols: number; rows: number } {
  // Expand grid when pointer is near the edge, up to TABLE_GRID_EXPAND_MAX
  const cols = Math.min(
    TABLE_GRID_EXPAND_MAX,
    Math.max(
      TABLE_GRID_DEFAULT_COLS,
      hoverCol + 1,
      currentCols < TABLE_GRID_EXPAND_MAX && hoverCol >= currentCols - 1
        ? currentCols + 1
        : currentCols,
    ),
  );
  const rows = Math.min(
    TABLE_GRID_EXPAND_MAX,
    Math.max(
      TABLE_GRID_DEFAULT_ROWS,
      hoverRow + 1,
      currentRows < TABLE_GRID_EXPAND_MAX && hoverRow >= currentRows - 1
        ? currentRows + 1
        : currentRows,
    ),
  );
  return { cols, rows };
}

/** Human-readable label for a table size. */
export function tableSizeLabel(rows: number, columns: number): string {
  return `${columns} × ${rows} Table`;
}

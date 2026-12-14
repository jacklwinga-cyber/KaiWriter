import { describe, it, expect } from 'vitest';
import {
  clampTableDimension,
  validateTableSize,
  computeGridSize,
  tableSizeLabel,
  TABLE_PICKER_MIN,
  TABLE_PICKER_HARD_MAX,
  TABLE_PICKER_SOFT_MAX,
  TABLE_GRID_DEFAULT_COLS,
  TABLE_GRID_DEFAULT_ROWS,
  TABLE_GRID_EXPAND_MAX,
} from '../tablePickerLogic';

// ── clampTableDimension ───────────────────────────────────────────────────────

describe('clampTableDimension', () => {
  it('returns min for NaN', () => {
    expect(clampTableDimension(NaN)).toBe(TABLE_PICKER_MIN);
  });

  it('returns min for Infinity', () => {
    expect(clampTableDimension(Infinity)).toBe(TABLE_PICKER_HARD_MAX);
  });

  it('clamps below min to min', () => {
    expect(clampTableDimension(0)).toBe(TABLE_PICKER_MIN);
    expect(clampTableDimension(-5)).toBe(TABLE_PICKER_MIN);
  });

  it('clamps above max to max', () => {
    expect(clampTableDimension(999)).toBe(TABLE_PICKER_HARD_MAX);
  });

  it('rounds to integer', () => {
    expect(clampTableDimension(3.7)).toBe(4);
    expect(clampTableDimension(3.2)).toBe(3);
  });

  it('accepts valid values unchanged', () => {
    expect(clampTableDimension(1)).toBe(1);
    expect(clampTableDimension(10)).toBe(10);
    expect(clampTableDimension(100)).toBe(100);
  });
});

// ── validateTableSize ─────────────────────────────────────────────────────────

describe('validateTableSize', () => {
  it('accepts 1×1', () => {
    const v = validateTableSize(1, 1);
    expect(v.valid).toBe(true);
    expect(v.rows).toBe(1);
    expect(v.columns).toBe(1);
    expect(v.error).toBeUndefined();
  });

  it('accepts 3×3', () => {
    const v = validateTableSize(3, 3);
    expect(v.valid).toBe(true);
    expect(v.rows).toBe(3);
    expect(v.columns).toBe(3);
  });

  it('accepts 4×6', () => {
    const v = validateTableSize(4, 6);
    expect(v.valid).toBe(true);
    expect(v.rows).toBe(4);
    expect(v.columns).toBe(6);
  });

  it('accepts 10×8', () => {
    const v = validateTableSize(10, 8);
    expect(v.valid).toBe(true);
    expect(v.rows).toBe(10);
    expect(v.columns).toBe(8);
  });

  it('accepts string inputs (from HTML inputs)', () => {
    const v = validateTableSize('5', '7');
    expect(v.valid).toBe(true);
    expect(v.rows).toBe(5);
    expect(v.columns).toBe(7);
  });

  it('rejects zero rows', () => {
    const v = validateTableSize(0, 3);
    expect(v.valid).toBe(false);
    expect(v.error).toMatch(/row/i);
  });

  it('rejects negative rows', () => {
    const v = validateTableSize(-1, 3);
    expect(v.valid).toBe(false);
  });

  it('rejects zero columns', () => {
    const v = validateTableSize(3, 0);
    expect(v.valid).toBe(false);
    expect(v.error).toMatch(/column/i);
  });

  it('rejects negative columns', () => {
    const v = validateTableSize(3, -2);
    expect(v.valid).toBe(false);
  });

  it('rejects NaN', () => {
    expect(validateTableSize('abc', 3).valid).toBe(false);
    expect(validateTableSize(3, 'xyz').valid).toBe(false);
  });

  it('clamps to hard max', () => {
    const v = validateTableSize(200, 200);
    expect(v.valid).toBe(true);
    expect(v.rows).toBe(TABLE_PICKER_HARD_MAX);
    expect(v.columns).toBe(TABLE_PICKER_HARD_MAX);
    expect(v.error).toMatch(/maximum/i);
  });

  it('warns when exceeding soft max but still valid', () => {
    const v = validateTableSize(TABLE_PICKER_SOFT_MAX + 1, 3);
    expect(v.valid).toBe(true);
    expect(v.error).toBeDefined();
  });
});

// ── computeGridSize ───────────────────────────────────────────────────────────

describe('computeGridSize', () => {
  it('returns defaults when hover is in the middle', () => {
    const { cols, rows } = computeGridSize(4, 3, TABLE_GRID_DEFAULT_COLS, TABLE_GRID_DEFAULT_ROWS);
    expect(cols).toBe(TABLE_GRID_DEFAULT_COLS);
    expect(rows).toBe(TABLE_GRID_DEFAULT_ROWS);
  });

  it('expands columns when hovering near the right edge', () => {
    const { cols } = computeGridSize(
      TABLE_GRID_DEFAULT_COLS - 1,
      3,
      TABLE_GRID_DEFAULT_COLS,
      TABLE_GRID_DEFAULT_ROWS,
    );
    expect(cols).toBeGreaterThan(TABLE_GRID_DEFAULT_COLS);
  });

  it('does not expand beyond TABLE_GRID_EXPAND_MAX', () => {
    const { cols, rows } = computeGridSize(
      TABLE_GRID_EXPAND_MAX,
      TABLE_GRID_EXPAND_MAX,
      TABLE_GRID_EXPAND_MAX,
      TABLE_GRID_EXPAND_MAX,
    );
    expect(cols).toBe(TABLE_GRID_EXPAND_MAX);
    expect(rows).toBe(TABLE_GRID_EXPAND_MAX);
  });
});

// ── tableSizeLabel ────────────────────────────────────────────────────────────

describe('tableSizeLabel', () => {
  it('formats as "cols × rows Table"', () => {
    expect(tableSizeLabel(3, 4)).toBe('4 × 3 Table');
    expect(tableSizeLabel(1, 1)).toBe('1 × 1 Table');
    expect(tableSizeLabel(8, 10)).toBe('10 × 8 Table');
  });
});

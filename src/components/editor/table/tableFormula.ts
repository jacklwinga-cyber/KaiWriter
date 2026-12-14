/**
 * Word's Table Layout ▸ Formula: =SUM(ABOVE), =AVERAGE(LEFT) and so on, worked
 * out from the numbers in the table. The answer goes into the cell as text
 * (Word inserts a field; KaiWriter inserts its result).
 */
export type FormulaDirection = 'ABOVE' | 'BELOW' | 'LEFT' | 'RIGHT';
export const FORMULA_FUNCTIONS = ['SUM', 'AVERAGE', 'COUNT', 'MAX', 'MIN', 'PRODUCT'] as const;
export type FormulaFunction = (typeof FORMULA_FUNCTIONS)[number];

export const NUMBER_FORMATS = ['', '0', '0.00', '#,##0', '#,##0.00', '0%', '0.00%'] as const;

/** A cell's number, ignoring currency signs, spaces and thousands commas; null if it isn't one. */
export function cellNumber(text: string): number | null {
  const t = text.replace(/[\s£$€¥,]/g, '').replace(/^\((.*)\)$/, '-$1');
  if (!t) return null;
  const pct = t.endsWith('%');
  const n = Number(pct ? t.slice(0, -1) : t);
  if (!Number.isFinite(n)) return null;
  return pct ? n / 100 : n;
}

/**
 * The numbers in one direction from (row, col): blank cells are skipped, and
 * the run stops at a cell with words in it (a heading), as Word does.
 */
export function numbersFrom(grid: string[][], row: number, col: number, dir: FormulaDirection): number[] {
  const step = { ABOVE: [-1, 0], BELOW: [1, 0], LEFT: [0, -1], RIGHT: [0, 1] }[dir];
  const out: number[] = [];
  for (let r = row + step[0], c = col + step[1]; r >= 0 && r < grid.length && c >= 0 && c < (grid[r]?.length ?? 0); r += step[0], c += step[1]) {
    const text = (grid[r][c] ?? '').trim();
    if (!text) continue;
    const n = cellNumber(text);
    if (n === null) break;
    out.push(n);
  }
  return out;
}

/** The formula Word suggests: SUM(ABOVE) under a column of numbers, else SUM(LEFT). */
export function suggestedFormula(grid: string[][], row: number, col: number): string {
  return numbersFrom(grid, row, col, 'ABOVE').length ? '=SUM(ABOVE)' : numbersFrom(grid, row, col, 'LEFT').length ? '=SUM(LEFT)' : '=SUM(ABOVE)';
}

export function evaluateFormula(formula: string, grid: string[][], row: number, col: number): number | { error: string } {
  const m = /^\s*=?\s*([A-Z]+)\s*\(\s*(ABOVE|BELOW|LEFT|RIGHT)\s*\)\s*$/i.exec(formula);
  if (!m) return { error: 'Write a formula like =SUM(ABOVE) or =AVERAGE(LEFT).' };
  const fn = m[1].toUpperCase() as FormulaFunction;
  if (!FORMULA_FUNCTIONS.includes(fn)) return { error: `${m[1]} isn't one of ${FORMULA_FUNCTIONS.join(', ')}.` };
  const xs = numbersFrom(grid, row, col, m[2].toUpperCase() as FormulaDirection);
  switch (fn) {
    case 'SUM': return xs.reduce((a, b) => a + b, 0);
    case 'AVERAGE': return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
    case 'COUNT': return xs.length;
    case 'MAX': return xs.length ? Math.max(...xs) : 0;
    case 'MIN': return xs.length ? Math.min(...xs) : 0;
    case 'PRODUCT': return xs.length ? xs.reduce((a, b) => a * b, 1) : 0;
  }
}

/** Show a result in one of Word's number formats ('' = as it is, up to 10 decimals). */
export function formatResult(n: number, format: string): string {
  const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
  const pct = format.endsWith('%');
  const value = pct ? n * 100 : n;
  const decimals = (format.split('.')[1] ?? '').replace('%', '').length;
  if (!format) return String(round(n, 10));
  const fixed = round(value, decimals).toFixed(decimals);
  const [whole, frac] = fixed.split('.');
  const grouped = format.includes(',') ? whole.replace(/\B(?=(\d{3})+$)/g, ',') + (frac !== undefined ? `.${frac}` : '') : fixed;
  return pct ? `${grouped}%` : grouped;
}

// ── Formula fields (stored beside the result; Word's = field) ──

export interface FormulaField { formula: string; format: string }

const FORMULA_RE = /^\s*=?\s*[A-Z]+\s*\(\s*(ABOVE|BELOW|LEFT|RIGHT)\s*\)\s*$/i;
const FORMAT_RE = /^[#0,.%]{0,12}$/;

export function normalizeFormulaField(v: unknown): FormulaField | null {
  const o = v as { formula?: unknown; format?: unknown } | null;
  if (!o || typeof o.formula !== 'string' || !FORMULA_RE.test(o.formula)) return null;
  const format = typeof o.format === 'string' && FORMAT_RE.test(o.format) ? o.format : '';
  const formula = '=' + o.formula.replace(/^\s*=?\s*/, '').replace(/\s+/g, '').toUpperCase();
  return { formula, format };
}

/** Word field instruction for a formula, e.g. `= SUM(ABOVE) \# "#,##0.00"`. */
export function wordFormulaInstruction(field: FormulaField): string {
  return `${field.formula.replace(/^=/, '= ')}${field.format ? ` \\# "${field.format}"` : ''}`;
}

/** A Word = field instruction as a formula field KaiWriter can recalculate; null for other formulas. */
export function formulaFromWord(instruction: string): FormulaField | null {
  const m = /^=\s*(.+?)\s*(?:\\#\s*"?([^"\\]*)"?)?\s*$/.exec(instruction.trim());
  if (!m) return null;
  return normalizeFormulaField({ formula: m[1], format: (m[2] ?? '').trim() });
}

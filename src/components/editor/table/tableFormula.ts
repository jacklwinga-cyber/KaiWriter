/**
 * Word's Table Layout ▸ Formula: =SUM(ABOVE), =AVERAGE(LEFT) and so on, worked
 * out from the numbers in the table, plus cell references (=A1+B2, =SUM(B2:B5)),
 * arithmetic and Word's other formula functions. The result is a field that updates.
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

export type FormulaError = { error: string; display: string };

const LIST_FUNCTIONS = ['SUM', 'AVERAGE', 'COUNT', 'MAX', 'MIN', 'PRODUCT'];
const SCALAR_FUNCTIONS: Record<string, [number, number]> = {
  ABS: [1, 1], INT: [1, 1], SIGN: [1, 1], ROUND: [2, 2], MOD: [2, 2], IF: [3, 3], AND: [2, 2], OR: [2, 2], NOT: [1, 1],
};
/** Functions offered in the Formula dialog's Paste function list. */
export const PASTE_FUNCTIONS = [...LIST_FUNCTIONS, ...Object.keys(SCALAR_FUNCTIONS)].sort();
const MAX_FORMULA = 200;

type Tok = { t: 'num' | 'ref' | 'name' | 'op'; v: string };

function tokenize(src: string): Tok[] | null {
  const out: Tok[] = [];
  const re = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([A-Z]+[0-9]+)|([A-Z]+)|(<>|<=|>=|[-+*/^%(),:<>=]))/gy;
  let i = 0;
  while (i < src.length) {
    if (/^\s*$/.test(src.slice(i))) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) return null;
    i = re.lastIndex;
    out.push(m[1] !== undefined ? { t: 'num', v: m[1] } : m[2] ? { t: 'ref', v: m[2] } : m[3] ? { t: 'name', v: m[3] } : { t: 'op', v: m[4] });
  }
  return out;
}

/** "B3" as zero-based [row, col]; null if it isn't a cell reference. */
export function parseCellRef(ref: string): [number, number] | null {
  const m = /^([A-Z]{1,3})([0-9]{1,4})$/.exec(ref);
  if (!m) return null;
  const col = [...m[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const row = Number(m[2]) - 1;
  return row < 0 ? null : [row, col];
}

class FormulaFail extends Error {
  display: string;
  constructor(display: string, message: string) { super(message); this.display = display; }
}
const syntax = (msg: string) => new FormulaFail('!Syntax Error', msg);

/**
 * Word's table formula language: numbers, cell references (A1, B2:C4), + - * / ^ %,
 * comparisons, brackets, ABOVE/BELOW/LEFT/RIGHT and Word's functions. Parsed by hand,
 * never run as code. Returns the number, or an error with the text Word shows.
 */
export function evaluateFormula(formula: string, grid: string[][], row: number, col: number): number | FormulaError {
  const text = formula.trim().replace(/^=/, '').toUpperCase();
  const help = 'Write a formula like =SUM(ABOVE), =A1+B1 or =AVERAGE(B2:B5).';
  if (!text || text.length > MAX_FORMULA) return { error: help, display: '!Syntax Error' };
  const toks = tokenize(text);
  if (!toks) return { error: help, display: '!Syntax Error' };
  let p = 0;
  const peek = (v?: string) => (p < toks.length && (v === undefined || toks[p].v === v) ? toks[p] : null);
  const eat = (v: string) => { if (!peek(v)) throw syntax(help); p += 1; };
  const cellValue = (r: number, c: number) => cellNumber((grid[r]?.[c] ?? '').trim()) ?? 0;
  const rangeValues = (a: string, b: string): number[] => {
    const x = parseCellRef(a); const y = parseCellRef(b);
    if (!x || !y) throw syntax(help);
    const out: number[] = [];
    for (let r = Math.min(x[0], y[0]); r <= Math.max(x[0], y[0]); r += 1) {
      for (let c = Math.min(x[1], y[1]); c <= Math.max(x[1], y[1]); c += 1) {
        if (r === row && c === col) continue;
        const n = cellNumber((grid[r]?.[c] ?? '').trim());
        if (n !== null) out.push(n);
      }
    }
    return out;
  };

  // A function argument: a direction or a range gives a list of numbers, anything else one number.
  const arg = (): number[] => {
    const tk = peek();
    if (tk?.t === 'name' && ['ABOVE', 'BELOW', 'LEFT', 'RIGHT'].includes(tk.v)) { p += 1; return numbersFrom(grid, row, col, tk.v as FormulaDirection); }
    if (tk?.t === 'ref' && toks[p + 1]?.v === ':') {
      const b = toks[p + 2];
      if (b?.t !== 'ref') throw syntax(help);
      p += 3;
      return rangeValues(tk.v, b.v);
    }
    return [expr()];
  };
  const call = (name: string): number => {
    eat('(');
    const args: number[][] = [];
    if (!peek(')')) { args.push(arg()); while (peek(',')) { p += 1; args.push(arg()); } }
    eat(')');
    if (LIST_FUNCTIONS.includes(name)) {
      const xs = args.flat();
      switch (name) {
        case 'SUM': return xs.reduce((a, b) => a + b, 0);
        case 'AVERAGE': return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
        case 'COUNT': return xs.length;
        case 'MAX': return xs.length ? Math.max(...xs) : 0;
        case 'MIN': return xs.length ? Math.min(...xs) : 0;
        default: return xs.length ? xs.reduce((a, b) => a * b, 1) : 0;
      }
    }
    const arity = SCALAR_FUNCTIONS[name];
    if (!arity) throw syntax(`${name} isn't a formula function. Use one of ${PASTE_FUNCTIONS.join(', ')}.`);
    if (args.length < arity[0] || args.length > arity[1] || args.some((a) => a.length !== 1)) throw syntax(`${name} needs ${arity[0]} value${arity[0] === 1 ? '' : 's'}.`);
    const v = args.map((a) => a[0]);
    switch (name) {
      case 'ABS': return Math.abs(v[0]);
      case 'INT': return Math.trunc(v[0]);
      case 'SIGN': return Math.sign(v[0]);
      case 'ROUND': { const f = 10 ** Math.trunc(v[1]); return Math.round(v[0] * f) / f; }
      case 'MOD': if (v[1] === 0) throw new FormulaFail('!Zero Divide', 'MOD by zero.'); return v[0] % v[1];
      case 'IF': return v[0] ? v[1] : v[2];
      case 'AND': return v[0] && v[1] ? 1 : 0;
      case 'OR': return v[0] || v[1] ? 1 : 0;
      default: return v[0] ? 0 : 1;
    }
  };
  const primary = (): number => {
    const tk = peek();
    if (!tk) throw syntax(help);
    if (tk.t === 'num') { p += 1; return Number(tk.v); }
    if (tk.t === 'ref') {
      p += 1;
      const at = parseCellRef(tk.v);
      if (!at) throw syntax(help);
      return at[0] === row && at[1] === col ? 0 : cellValue(at[0], at[1]);
    }
    if (tk.t === 'name') {
      p += 1;
      if (tk.v === 'TRUE') return 1;
      if (tk.v === 'FALSE') return 0;
      if (!peek('(')) throw syntax(LIST_FUNCTIONS.includes(tk.v) || SCALAR_FUNCTIONS[tk.v] ? help : `${tk.v} isn't a formula function. Use one of ${PASTE_FUNCTIONS.join(', ')}.`);
      return call(tk.v);
    }
    if (tk.v === '(') { p += 1; const v = expr(); eat(')'); return v; }
    throw syntax(help);
  };
  const postfix = (): number => { let v = primary(); while (peek('%')) { p += 1; v /= 100; } return v; };
  const unary = (): number => {
    if (peek('-')) { p += 1; return -unary(); }
    if (peek('+')) { p += 1; return unary(); }
    return postfix();
  };
  const power = (): number => {
    const base = unary();
    if (peek('^')) { p += 1; return base ** power(); }
    return base;
  };
  const product = (): number => {
    let v = power();
    for (let op = peek(); op && (op.v === '*' || op.v === '/'); op = peek()) {
      p += 1;
      const r = power();
      if (op.v === '/' && r === 0) throw new FormulaFail('!Zero Divide', 'That divides by zero.');
      v = op.v === '*' ? v * r : v / r;
    }
    return v;
  };
  const sum = (): number => {
    let v = product();
    for (let op = peek(); op && (op.v === '+' || op.v === '-'); op = peek()) { p += 1; const r = product(); v = op.v === '+' ? v + r : v - r; }
    return v;
  };
  function expr(): number {
    const a = sum();
    const op = peek();
    if (op && ['=', '<>', '<', '<=', '>', '>='].includes(op.v)) {
      p += 1;
      const b = sum();
      return ({ '=': a === b, '<>': a !== b, '<': a < b, '<=': a <= b, '>': a > b, '>=': a >= b } as Record<string, boolean>)[op.v] ? 1 : 0;
    }
    return a;
  }
  try {
    const v = expr();
    if (p !== toks.length) throw syntax(help);
    if (!Number.isFinite(v)) return { error: 'The result is too large to show.', display: '!Syntax Error' };
    return v;
  } catch (e) {
    if (e instanceof FormulaFail) return { error: e.message, display: e.display };
    throw e;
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

// Characters a stored formula may hold (the evaluator checks the rest).
const FORMULA_RE = /^\s*=?[\sA-Za-z0-9.+\-*/^%(),:<>=]{1,200}$/;
const FORMAT_RE = /^[#0,.%]{0,12}$/;

export function normalizeFormulaField(v: unknown): FormulaField | null {
  const o = v as { formula?: unknown; format?: unknown } | null;
  if (!o || typeof o.formula !== 'string' || !FORMULA_RE.test(o.formula)) return null;
  const format = typeof o.format === 'string' && FORMAT_RE.test(o.format) ? o.format : '';
  const formula = '=' + o.formula.replace(/^\s*=?\s*/, '').replace(/\s+/g, '').toUpperCase();
  // Keep only formulas that parse (an empty grid may divide by zero; that's still a formula).
  const check = evaluateFormula(formula, [[]], 0, 0);
  if (typeof check !== 'number' && check.display === '!Syntax Error') return null;
  return { formula, format };
}

/** Word field instruction for a formula, e.g. `= SUM(ABOVE) \# "#,##0.00"`. */
export function wordFormulaInstruction(field: FormulaField): string {
  return `${field.formula.replace(/^=/, '= ')}${field.format ? ` \\# "${field.format}"` : ''}`;
}

/** A Word = field instruction as a formula field KaiWriter can recalculate; null for other formulas. */
export function formulaFromWord(instruction: string): FormulaField | null {
  // Word adds \* MERGEFORMAT-style switches; they don't change the value.
  const text = instruction.trim().replace(/\\\*\s*\w+/g, '').trim();
  const m = /^=\s*(.+?)\s*(?:\\#\s*"?([^"\\]*)"?)?\s*$/.exec(text);
  if (!m) return null;
  // Some languages' Word separates arguments with ; (=ROUND(A1;2)).
  return normalizeFormulaField({ formula: m[1].replace(/;/g, ','), format: (m[2] ?? '').trim() });
}

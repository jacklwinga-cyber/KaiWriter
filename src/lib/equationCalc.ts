/**
 * Mathematics ▸ Calculate: turns the arithmetic in an equation (LaTeX) into
 * an expression the calculator understands, e.g. \frac{3}{4}+2^{3} → (3)/(4)+2^(3).
 * Returns null for anything it cannot read as plain arithmetic.
 */
export function latexToExpression(latex: string): string | null {
  // Only the right-hand side of a trailing "=" (or the whole) is worked out: "\frac{1}{2}+1 =" → 1/2+1.
  let s = latex.replace(/=\s*$/, '').trim();
  if (!s || s.length > 500) return null;
  if (s.includes('=')) s = s.slice(s.lastIndexOf('=') + 1).trim();
  if (!s) return null;
  const fns = ['sqrt', 'sin', 'cos', 'tan', 'log', 'ln', 'exp', 'abs'];
  for (let guard = 0; guard < 50; guard++) {
    const before = s;
    s = s
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))')
      .replace(/\\sqrt\s*\[([^[\]]*)\]\s*\{([^{}]*)\}/g, '(nthRoot(($2),($1)))')
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, '(sqrt($1))')
      .replace(/\^\s*\{([^{}]*)\}/g, '^($1)')
      .replace(/\\left\s*\|([^|]*)\\right\s*\|/g, '(abs($1))')
      .replace(/\{([^{}]*)\}/g, '($1)');
    if (s === before) break;
  }
  s = s
    .replace(/\\left|\\right|\\,|\\!|\\;|\\quad/g, '')
    .replace(/\\(times|cdot)/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\pi\b/g, 'pi')
    .replace(/\\log\b/g, 'log10')
    .replace(/\\ln\b/g, 'log')
    .replace(/\\(sin|cos|tan|exp)\b/g, '$1')
    .replace(/[−–]/g, '-').replace(/×|·/g, '*').replace(/÷/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
  // A function written without brackets (\sin 30, \ln e) takes the next number or constant.
  s = s.replace(/\b(sin|cos|tan|exp|log10|log)\s+(\d+(?:\.\d+)?|pi|e)\b/g, '$1($2)');
  if (/[\\{}_&]/.test(s)) return null;
  // Allowed: numbers, operators, brackets, pi, e and the functions above.
  const words = s.match(/[A-Za-z]+/g) ?? [];
  if (words.some((w) => !['pi', 'e', 'nthRoot', ...fns].includes(w))) return null;
  if (!/\d|\bpi\b|\be\b/.test(s)) return null;
  return s;
}

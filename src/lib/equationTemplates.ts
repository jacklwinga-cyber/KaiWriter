/** Insert ▸ Equation: Word's built-in equations, and pieces for the equation editor. */
export const BUILT_IN_EQUATIONS: Array<{ name: string; latex: string }> = [
  { name: 'Area of Circle', latex: 'A = \\pi r^2' },
  { name: 'Binomial Theorem', latex: '(x + a)^n = \\sum_{k=0}^{n} \\binom{n}{k} x^k a^{n-k}' },
  { name: 'Expansion of a Sum', latex: '(1 + x)^n = 1 + \\frac{nx}{1!} + \\frac{n(n-1)x^2}{2!} + \\cdots' },
  { name: 'Fourier Series', latex: 'f(x) = a_0 + \\sum_{n=1}^{\\infty} \\left( a_n \\cos\\frac{n\\pi x}{L} + b_n \\sin\\frac{n\\pi x}{L} \\right)' },
  { name: 'Pythagorean Theorem', latex: 'a^2 + b^2 = c^2' },
  { name: 'Quadratic Formula', latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
  { name: 'Taylor Expansion', latex: 'e^x = 1 + \\frac{x}{1!} + \\frac{x^2}{2!} + \\frac{x^3}{3!} + \\cdots, \\quad -\\infty < x < \\infty' },
  { name: 'Trig Identity', latex: '\\sin^2 \\alpha + \\cos^2 \\alpha = 1' },
];

/** Structures for the equation editor; "□" marks where the caret goes. */
export const EQUATION_PIECES: Array<{ label: string; title: string; latex: string }> = [
  { label: 'a/b', title: 'Fraction', latex: '\\frac{□}{}' },
  { label: 'xⁿ', title: 'Superscript', latex: '^{□}' },
  { label: 'xₙ', title: 'Subscript', latex: '_{□}' },
  { label: '√x', title: 'Square root', latex: '\\sqrt{□}' },
  { label: 'ⁿ√x', title: 'Root', latex: '\\sqrt[□]{}' },
  { label: '∑', title: 'Summation', latex: '\\sum_{□}^{}' },
  { label: '∫', title: 'Integral', latex: '\\int_{□}^{}' },
  { label: 'lim', title: 'Limit', latex: '\\lim_{□ \\to }' },
  { label: '( )', title: 'Brackets that grow', latex: '\\left( □ \\right)' },
  { label: 'x̂', title: 'Accent (hat)', latex: '\\hat{□}' },
  { label: 'x̄', title: 'Bar', latex: '\\overline{□}' },
  { label: '[ ]', title: 'Matrix 2×2', latex: '\\begin{pmatrix} □ & \\\\ & \\end{pmatrix}' },
  { label: 'α', title: 'alpha', latex: '\\alpha' },
  { label: 'β', title: 'beta', latex: '\\beta' },
  { label: 'π', title: 'pi', latex: '\\pi' },
  { label: 'θ', title: 'theta', latex: '\\theta' },
  { label: '∞', title: 'infinity', latex: '\\infty' },
  { label: '±', title: 'plus or minus', latex: '\\pm' },
  { label: '×', title: 'times', latex: '\\times' },
  { label: '≤', title: 'less than or equal', latex: '\\le' },
  { label: '≥', title: 'greater than or equal', latex: '\\ge' },
  { label: '≠', title: 'not equal', latex: '\\ne' },
  { label: '→', title: 'arrow', latex: '\\to' },
];

/** Puts a piece into LaTeX at the caret; returns the new text and where the caret goes. */
export function insertPiece(text: string, start: number, end: number, piece: string): { text: string; caret: number } {
  const selected = text.slice(start, end);
  const marker = piece.indexOf('□');
  const filled = marker >= 0 ? piece.replace('□', selected) : piece;
  const next = text.slice(0, start) + filled + text.slice(end);
  const caret = start + (marker >= 0 ? marker + selected.length : filled.length);
  return { text: next, caret };
}

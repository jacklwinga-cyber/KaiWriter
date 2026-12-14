import { describe, expect, it } from 'vitest';
import { latexToExpression } from '../equationCalc';
import { calculateMath } from '../mathematics';
import { EQUATION_STRUCTURES, SYMBOL_GROUPS } from '../equationTemplates';
import katex from 'katex';

const work = (latex: string) => {
  const expression = latexToExpression(latex);
  return expression ? calculateMath({ mode: 'expression', expression, a: '', b: '', c: '', values: '', from: 'm', to: 'cm' }).answer : null;
};

describe('Mathematics ▸ Calculate', () => {
  it('works out the arithmetic in an equation', () => {
    expect(work('\\frac{3}{4} + 2^{3}')).toBe('8.75');
    expect(work('\\sqrt{16} \\times 3 =')).toBe('12');
    expect(work('x = \\frac{1}{2} \\cdot 10')).toBe('5');
    expect(work('\\sqrt[3]{27}')).toBe('3');
    expect(work('\\left( 2 + 3 \\right)^{2}')).toBe('25');
    expect(work('\\ln e')).toBe('1');
    expect(work('\\log 1000')).toBe('3');
  });
  it('declines equations with unknowns or structures it cannot read', () => {
    expect(latexToExpression('x^2 + 1')).toBeNull();
    expect(latexToExpression('\\int_0^1 x \\, dx')).toBeNull();
    expect(latexToExpression('')).toBeNull();
  });
});

describe('Mathematics ▸ Structures and Symbols', () => {
  it('every structure and symbol is valid LaTeX', () => {
    const all = [...EQUATION_STRUCTURES.flatMap((s) => s.items), ...SYMBOL_GROUPS.flatMap((g) => g.items)];
    expect(all.length).toBeGreaterThan(150);
    for (const item of all) {
      const latex = item.latex.replace('□', 'a').replace(/\{\}/g, '{b}');
      expect(() => katex.renderToString(latex, { throwOnError: true, strict: 'ignore' }), item.title).not.toThrow();
    }
  });
});

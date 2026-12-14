import { it, expect } from 'vitest';
import { latexToText } from '../../components/editor/equations/latexText';

it('turns equations into the plain text people type', () => {
  expect(latexToText('E=mc^2')).toBe('E = mc²');
  expect(latexToText('x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}')).toBe('x = (−b ± √(b² − 4ac))/(2a)');
  expect(latexToText('a^2+b^2=c^2')).toBe('a² + b² = c²');
  expect(latexToText('\\sum_{i=1}^{n} i^{10}')).toBe('∑_(i = 1)^n i^10');
  expect(latexToText('\\alpha \\leq \\beta')).toBe('α ≤ β');
  expect(latexToText('\\left( \\frac{1}{2} \\right)')).toBe('(1/2)');
  expect(latexToText('\\text{area}=\\pi r^2')).toBe('area = πr²');
  expect(latexToText('\\sqrt[3]{x}')).toBe('∛x');
  expect(latexToText('\\int_0^1 x^2\\,dx=\\frac13')).toBe('∫_0^1 x² dx = 1/3');
  expect(latexToText('f(x)=-x')).toBe('f(x) = −x');
  expect(latexToText('\\text{if } x \\geq 0')).toBe('if x ≥ 0');
});

it('keeps unknown commands and survives broken input', () => {
  expect(latexToText('\\foo{x}')).toBe('foox');
  expect(latexToText('\\frac{1}{')).toBe('1/');
  expect(latexToText('{{{')).toBe('');
  expect(latexToText('x'.repeat(5000)).length).toBe(2000);
});

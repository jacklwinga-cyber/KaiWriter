import { it, expect } from 'vitest';
import { cellNumber, evaluateFormula, formatResult, suggestedFormula } from '../../components/editor/table/tableFormula';

const grid = [
  ['Item', 'Q1', 'Q2', ''],
  ['Pens', '£1,200', '30', ''],
  ['Paper', '', '20', ''],
  ['Ink', '300', '10%', ''],
  ['Total', '', '', ''],
];

it('reads numbers as Word does', () => {
  expect(cellNumber('£1,200')).toBe(1200);
  expect(cellNumber('(5)')).toBe(-5);
  expect(cellNumber('10%')).toBe(0.1);
  expect(cellNumber('Pens')).toBeNull();
});

it('works out SUM, AVERAGE, COUNT, MAX, MIN and PRODUCT, skipping blanks and stopping at headings', () => {
  expect(evaluateFormula('=SUM(ABOVE)', grid, 4, 1)).toBe(1500);
  expect(evaluateFormula('=average(above)', grid, 4, 1)).toBe(750);
  expect(evaluateFormula('=COUNT(ABOVE)', grid, 4, 2)).toBe(3);
  expect(evaluateFormula('=MAX(LEFT)', grid, 1, 3)).toBe(1200);
  expect(evaluateFormula('=MIN(LEFT)', grid, 1, 3)).toBe(30);
  expect(evaluateFormula('=PRODUCT(LEFT)', grid, 1, 3)).toBe(36000);
  expect(evaluateFormula('=SUM(BELOW)', grid, 0, 1)).toBe(1500);
  expect(evaluateFormula('=TOTAL(ABOVE)', grid, 4, 1)).toHaveProperty('error');
  expect(evaluateFormula('SUM ABOVE', grid, 4, 1)).toHaveProperty('error');
});

it('suggests SUM(ABOVE) under numbers and SUM(LEFT) beside them', () => {
  expect(suggestedFormula(grid, 4, 1)).toBe('=SUM(ABOVE)');
  expect(suggestedFormula(grid, 1, 3)).toBe('=SUM(LEFT)');
});

it('formats results', () => {
  expect(formatResult(1500, '')).toBe('1500');
  expect(formatResult(1234567.891, '#,##0.00')).toBe('1,234,567.89');
  expect(formatResult(0.256, '0%')).toBe('26%');
  expect(formatResult(2 / 3, '0.00')).toBe('0.67');
  expect(formatResult(0.1 + 0.2, '')).toBe('0.3');
});

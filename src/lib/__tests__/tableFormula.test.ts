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

it('reads cell references, ranges and arithmetic as Word does', () => {
  // B2 = 1200, C2 = 30, B4 = 300, C3 = 20
  expect(evaluateFormula('=B2+C2', grid, 4, 3)).toBe(1230);
  expect(evaluateFormula('=b2 - c2 * 2', grid, 4, 3)).toBe(1140);
  expect(evaluateFormula('=(B2-C2)/2', grid, 4, 3)).toBe(585);
  expect(evaluateFormula('=2^3+50%', grid, 4, 3)).toBe(8.5);
  expect(evaluateFormula('=-C3', grid, 4, 3)).toBe(-20);
  expect(evaluateFormula('=SUM(B2:B4)', grid, 4, 3)).toBe(1500);
  expect(evaluateFormula('=AVERAGE(C2:C3)', grid, 4, 3)).toBe(25);
  expect(evaluateFormula('=SUM(B2:C3,B4)', grid, 4, 3)).toBe(1550);
  expect(evaluateFormula('=MAX(B2,C2,5)', grid, 4, 3)).toBe(1200);
  expect(evaluateFormula('=COUNT(A1:C4)', grid, 4, 3)).toBe(5);
  expect(evaluateFormula('=SUM(ABOVE)*2', grid, 4, 1)).toBe(3000);
  expect(evaluateFormula('=A1', grid, 4, 3)).toBe(0); // words count as 0
});

it("has Word's other functions and comparisons", () => {
  expect(evaluateFormula('=ROUND(B2/7,2)', grid, 4, 3)).toBe(171.43);
  expect(evaluateFormula('=ABS(C2-B2)', grid, 4, 3)).toBe(1170);
  expect(evaluateFormula('=INT(-7.8)', grid, 4, 3)).toBe(-7);
  expect(evaluateFormula('=MOD(B2,7)', grid, 4, 3)).toBe(3);
  expect(evaluateFormula('=IF(B2>1000,1,0)', grid, 4, 3)).toBe(1);
  expect(evaluateFormula('=IF(AND(C2>=30,NOT(C3=30)),B4,0)', grid, 4, 3)).toBe(300);
  expect(evaluateFormula('=SIGN(C3-C2)', grid, 4, 3)).toBe(-1);
});

it("shows Word's error text", () => {
  expect(evaluateFormula('=B2/0', grid, 4, 3)).toEqual(expect.objectContaining({ display: '!Zero Divide' }));
  expect(evaluateFormula('=B2/B3', grid, 4, 3)).toEqual(expect.objectContaining({ display: '!Zero Divide' }));
  expect(evaluateFormula('=B2+', grid, 4, 3)).toEqual(expect.objectContaining({ display: '!Syntax Error' }));
  expect(evaluateFormula('=ROUND(B2)', grid, 4, 3)).toEqual(expect.objectContaining({ display: '!Syntax Error' }));
  expect(evaluateFormula('=fetch(1)', grid, 4, 3)).toHaveProperty('error');
  expect(evaluateFormula('=1;2', grid, 4, 3)).toHaveProperty('error');
  expect(evaluateFormula('=' + '1+'.repeat(150) + '1', grid, 4, 3)).toHaveProperty('error');
  // The formula's own cell never counts towards itself.
  expect(evaluateFormula('=D5+1', grid, 4, 3)).toBe(1);
});

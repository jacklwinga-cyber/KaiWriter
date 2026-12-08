/** Print and PDF export: page ranges. */
import { describe, expect, it } from 'vitest';
import { describePages, parsePageRange } from '../pageRange';

describe('page ranges', () => {
  it('reads pages and ranges, open-ended and in any order, once each', () => {
    expect(parsePageRange('1-3, 5', 10)).toEqual({ pages: [1, 2, 3, 5] });
    expect(parsePageRange('8-', 10)).toEqual({ pages: [8, 9, 10] });
    expect(parsePageRange('-2', 10)).toEqual({ pages: [1, 2] });
    expect(parsePageRange('5, 2–3; 3', 10)).toEqual({ pages: [2, 3, 5] });
    expect(parsePageRange('4-20', 6)).toEqual({ pages: [4, 5, 6] });
  });

  it('explains what it can’t read', () => {
    expect(parsePageRange('', 5)).toHaveProperty('error');
    expect(parsePageRange('abc', 5)).toHaveProperty('error');
    expect(parsePageRange('3-1', 5)).toHaveProperty('error');
    expect(parsePageRange('0', 5)).toHaveProperty('error');
    expect(parsePageRange('7', 5)).toEqual({ error: 'The document has 5 pages.' });
  });

  it('describes a list of pages', () => {
    expect(describePages([1, 2, 3, 5, 7, 8])).toBe('1–3, 5, 7–8');
  });
});

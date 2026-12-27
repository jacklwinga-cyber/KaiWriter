import { describe, it, expect } from 'vitest';
import { computePageBreaks, flowPages } from '../pagination';

const block = (top: number, bottom: number, isPageBreak = false) => ({ top, bottom, isPageBreak });

describe('computePageBreaks', () => {
  it('has no breaks when everything fits on one page', () => {
    expect(computePageBreaks([block(0, 100), block(110, 300)], 500)).toEqual([]);
  });

  it('moves a block that does not fit to the next page', () => {
    expect(computePageBreaks([block(0, 400), block(410, 600)], 500)).toEqual([410]);
  });

  it('splits a block taller than a page at the page height', () => {
    expect(computePageBreaks([block(0, 1200)], 500)).toEqual([500, 1000]);
  });

  it('starts a new page after a manual page break', () => {
    expect(computePageBreaks([block(0, 50), block(60, 74, true), block(84, 150)], 500)).toEqual([74]);
  });
});

describe('flowPages', () => {
  // Pages 1000 tall with a 1100 stride (100 of margins and gap between text areas).
  const C = 1000;
  const S = 1100;
  const b = (top: number, bottom: number, extra: object = {}) => ({ top, bottom, ...extra });

  it('keeps a short document on one page', () => {
    const flow = flowPages([b(0, 100), b(110, 300)], C, S);
    expect(flow.pages).toBe(1);
    expect(flow.pushes.size).toBe(0);
  });

  it('moves a block that does not fit to the top of the next page', () => {
    const flow = flowPages([b(0, 900), b(910, 1050)], C, S);
    expect(flow.pushes.get(1)).toBe(S - 910);
    expect(flow.blockPages).toEqual([1, 2]);
    expect(flow.pages).toBe(2);
  });

  it('takes a heading to the next page with its paragraph', () => {
    const flow = flowPages([b(0, 850), b(860, 900, { keepWithNext: true }), b(910, 1050)], C, S);
    expect(flow.pushes.get(1)).toBe(S - 860);
    expect(flow.pushes.has(2)).toBe(false);
    expect(flow.blockPages).toEqual([1, 2, 2]);
  });

  it('splits a paragraph between lines with two lines on each page', () => {
    const lines = Array.from({ length: 6 }, (_, k) => ({ top: k * 20, bottom: k * 20 + 20 }));
    // Paragraph from 930: lines end at 950, 970, 990, 1010 … so three lines fit.
    const flow = flowPages([b(0, 920), b(930, 1050, { splittable: true })], C, S, () => lines);
    expect(flow.splits.get(1)).toEqual([{ at: 60, gap: S - (930 + 60) }]);
    expect(flow.pushes.size).toBe(0);
  });

  it('leaves room for a repeated table header at the top of the next page', () => {
    const rows = Array.from({ length: 6 }, (_, k) => ({ top: k * 20, bottom: k * 20 + 20 }));
    const flow = flowPages([b(0, 920), b(930, 1050, { splittable: true, minPerPage: 1, continuationHead: 24 })], C, S, () => rows);
    expect(flow.splits.get(1)).toEqual([{ at: 60, gap: S + 24 - (930 + 60) }]);
  });

  it('moves a paragraph when fewer than two lines would fit', () => {
    const lines = Array.from({ length: 6 }, (_, k) => ({ top: k * 20, bottom: k * 20 + 20 }));
    const flow = flowPages([b(0, 975), b(980, 1100, { splittable: true })], C, S, () => lines);
    expect(flow.splits.size).toBe(0);
    expect(flow.pushes.get(1)).toBe(S - 980);
  });

  it('starts a new page after a manual page break', () => {
    const flow = flowPages([b(0, 100), b(110, 124, { isPageBreak: true }), b(134, 200)], C, S);
    expect(flow.pushes.get(2)).toBe(S - 134);
    expect(flow.pages).toBe(2);
  });

  it('lets a block taller than a page run over and counts its pages', () => {
    const flow = flowPages([b(0, 2500)], C, S);
    expect(flow.pages).toBe(3);
  });
});

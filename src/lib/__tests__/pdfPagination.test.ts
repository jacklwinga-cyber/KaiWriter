// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { paginate } from '../documentPdf';

/** jsdom has no layout: give each block a fixed height and stack them. */
function article(heights: (number | 'break')[]) {
  const el = document.createElement('article');
  for (const h of heights) {
    const child = document.createElement('div');
    if (h === 'break') child.dataset.pageBreak = 'true';
    child.dataset.h = String(h === 'break' ? 0 : h);
    el.append(child);
  }
  const layout = () => {
    let y = 0;
    for (const c of Array.from(el.children) as HTMLElement[]) {
      const h = c.dataset.pdfGap ? parseFloat(c.style.height) : c.dataset.pageBreak ? parseFloat(c.style.height || '0') : Number(c.dataset.h);
      const top = y;
      c.getBoundingClientRect = () => ({ top, bottom: top + h, left: 0, right: 0, width: 0, height: h, x: 0, y: top, toJSON: () => ({}) });
      y += h;
    }
  };
  el.getBoundingClientRect = () => { layout(); return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }; };
  layout();
  return el;
}
const tops = (el: HTMLElement) => (Array.from(el.children) as HTMLElement[]).filter((c) => !c.dataset.pdfGap && !c.dataset.pageBreak).map((c) => c.getBoundingClientRect().top);

describe('PDF pages', () => {
  it('starts a new page after a page break, below the top margin', () => {
    const el = article([100, 'break', 100]);
    paginate(el, 1000, 96, 96);
    el.getBoundingClientRect();
    expect(tops(el)).toEqual([0, 1096]);
  });

  it('moves a paragraph that would cross the bottom margin to the next page', () => {
    const el = article([96, 700, 300]);
    paginate(el, 1000, 96, 96);
    el.getBoundingClientRect();
    expect(tops(el)).toEqual([0, 96, 1096]);
  });

  it('leaves a block taller than a page to run on', () => {
    const el = article([96, 1500]);
    paginate(el, 1000, 96, 96);
    el.getBoundingClientRect();
    expect(tops(el)).toEqual([0, 96]);
  });
});

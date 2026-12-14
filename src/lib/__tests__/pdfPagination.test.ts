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

describe('PDF pages: long tables', () => {
  /** A table of rows with fixed heights, stacked from the top of the page (jsdom has no layout). */
  function tableArticle(heights: number[], repeat: boolean) {
    const el = document.createElement('article');
    const table = document.createElement('table');
    if (repeat) table.setAttribute('data-kw-repeat-header', 'true');
    const body = document.createElement('tbody');
    heights.forEach((h, i) => { const tr = document.createElement('tr'); tr.dataset.h = String(h); const cell = document.createElement(i === 0 ? 'th' : 'td'); cell.textContent = i === 0 ? 'Head' : `Row ${i}`; tr.append(cell); body.append(tr); });
    table.append(body); el.append(table);
    const rect = (top: number, h: number) => ({ top, bottom: top + h, left: 0, right: 0, width: 0, height: h, x: 0, y: top, toJSON: () => ({}) });
    const layout = () => {
      let y = 100; // the article's top padding is the first page's top margin
      for (const tr of Array.from(table.rows)) {
        const h = tr.dataset.pdfGap ? parseFloat((tr.firstElementChild as HTMLElement).style.height) : Number(tr.dataset.h);
        const top = y; tr.getBoundingClientRect = () => rect(top, h); y += h;
      }
      const total = y; table.getBoundingClientRect = () => rect(100, total - 100);
    };
    el.getBoundingClientRect = () => { layout(); return rect(0, 0); };
    layout();
    return { el, table };
  }
  const placed = (table: HTMLTableElement) => Array.from(table.rows).filter((r) => !r.dataset.pdfGap).map((r) => [r.cells[0].textContent, r.getBoundingClientRect().top, r.getBoundingClientRect().bottom] as const);

  it('breaks between rows, inside the margins, and repeats the header row', () => {
    const { el, table } = tableArticle([50, 300, 300, 300, 300], true);
    paginate(el, 1000, 100, 100);
    el.getBoundingClientRect();
    const rows = placed(table);
    // Every row sits inside a page's margins (100–900 on each 1000-high page).
    for (const [, top, bottom] of rows) { const page = Math.floor(top / 1000); expect(top - page * 1000).toBeGreaterThanOrEqual(100); expect(bottom - page * 1000).toBeLessThanOrEqual(900); }
    expect(rows.map((r) => r[0])).toEqual(['Head', 'Row 1', 'Row 2', 'Head', 'Row 3', 'Row 4']);
    expect(rows.filter((r) => r[0] === 'Head').length).toBeGreaterThan(1);
  });

  it('does not repeat the header when the table does not ask for it', () => {
    const { el, table } = tableArticle([50, 300, 300, 300, 300], false);
    paginate(el, 1000, 100, 100);
    el.getBoundingClientRect();
    expect(placed(table).filter((r) => r[0] === 'Head').length).toBe(1);
  });
});

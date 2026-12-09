import { describe, it, expect } from 'vitest';
import type { jsPDF } from 'jspdf';
import { addHeadingBookmarks, drawTextLayerPage, type TextLayer } from '../pdfTextLayer';

function fakePdf() {
  const calls: Array<[string, ...unknown[]]> = [];
  let n = 0;
  const pdf = {
    setFont: () => pdf, setFontSize: () => pdf,
    getTextWidth: (s: string) => s.length * 5,
    text: (...a: unknown[]) => { calls.push(['text', ...a]); return pdf; },
    link: (...a: unknown[]) => { calls.push(['link', ...a]); },
    outline: { add: (parent: unknown, title: string, o: { pageNumber: number }) => { const item = { id: ++n, title }; calls.push(['outline', (parent as { id?: number } | null)?.id ?? null, title, o.pageNumber]); return item; } },
  };
  return { pdf: pdf as unknown as jsPDF, calls };
}

const layer: TextLayer = {
  lines: [
    { page: 0, x: 96, y: 120, width: 200, size: 16, text: 'Hello café' },
    { page: 0, x: 96, y: 150, width: 100, size: 16, text: 'Привет' },
    { page: 1, x: 96, y: 120, width: 100, size: 16, text: 'Second page' },
  ],
  links: [
    { page: 0, x: 96, y: 130, width: 40, height: 20, url: 'https://example.com' },
    { page: 0, x: 96, y: 160, width: 40, height: 20, target: 1 },
  ],
  headings: [
    { page: 0, level: 1, title: 'Intro', y: 0 },
    { page: 0, level: 2, title: 'Part', y: 0 },
    { page: 1, level: 1, title: 'End', y: 0 },
  ],
};

describe('PDF text layer', () => {
  it('puts invisible, width-matched text and links on the right page', () => {
    const { pdf, calls } = fakePdf();
    drawTextLayerPage(pdf, layer, 0, 0.75);
    const texts = calls.filter((c) => c[0] === 'text');
    // Text the built-in font can't carry is left to the picture.
    expect(texts.map((c) => c[1])).toEqual(['Hello café']);
    const [, , x, y, opts] = texts[0] as [string, string, number, number, { renderingMode: string; horizontalScale: number }];
    expect([x, y]).toEqual([72, 90]);
    expect(opts.renderingMode).toBe('invisible');
    expect(opts.horizontalScale).toBeCloseTo((200 * 0.75) / 50);
    const links = calls.filter((c) => c[0] === 'link');
    expect(links[0][5]).toEqual({ url: 'https://example.com' });
    expect(links[1][5]).toEqual({ pageNumber: 2 });
  });

  it('nests heading bookmarks by level', () => {
    const { pdf, calls } = fakePdf();
    addHeadingBookmarks(pdf, layer, 2);
    expect(calls).toEqual([['outline', null, 'Intro', 1], ['outline', 1, 'Part', 1], ['outline', null, 'End', 2]]);
  });
});

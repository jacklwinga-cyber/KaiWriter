import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { buildPdf, movePages, turn } from '../pdfOrganise';

async function makePdf(label: string, pages: number) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([200, 300]).drawText(`${label}${i}`, { x: 20, y: 250, font, size: 20 });
  return doc.save();
}

describe('organise PDF pages', () => {
  it('reorders, rotates, deletes and combines pages into a new PDF', async () => {
    const a = await makePdf('A', 3);
    const b = await makePdf('B', 2);
    const bytes = await buildPdf([a, b], [
      { source: 0, index: 2, rotation: 90 },
      { source: 1, index: 0, rotation: 0 },
      { source: 0, index: 0, rotation: 270 },
    ], 'Combined');
    const out = await PDFDocument.load(bytes);
    expect(out.getPageCount()).toBe(3);
    expect(out.getPages().map((p) => p.getRotation().angle)).toEqual([90, 0, 270]);
    expect(out.getTitle()).toBe('Combined');
  });
  it('can use one page twice', async () => {
    const bytes = await buildPdf([await makePdf('A', 1)], [{ source: 0, index: 0, rotation: 0 }, { source: 0, index: 0, rotation: 90 }]);
    const out = await PDFDocument.load(bytes);
    expect(out.getPages().map((p) => p.getRotation().angle)).toEqual([0, 90]);
  });
  it('refuses an empty selection', async () => {
    await expect(buildPdf([await makePdf('A', 1)], [])).rejects.toThrow('at least one page');
  });
  it('moves selected pages together and turns by quarters', () => {
    const sel = (n: number) => n === 2 || n === 3;
    expect(movePages([1, 2, 3, 4], sel, -1)).toEqual([2, 3, 1, 4]);
    expect(movePages([1, 2, 3, 4], sel, 1)).toEqual([1, 4, 2, 3]);
    expect(movePages([2, 3, 1], sel, -1)).toEqual([2, 3, 1]);
    expect(turn(0, -90)).toBe(270);
    expect(turn(270, 90)).toBe(0);
  });
});

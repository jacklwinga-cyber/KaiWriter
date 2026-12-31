import { describe, expect, it, vi, afterEach } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { LocalOcrSession } from '../../../packages/kaidocs-engine/src/ocr/session';
import { OCR_MAX_TOTAL_PIXELS } from '../../../packages/kaidocs-engine/src/ocr/policy';
import { makeSearchable } from '../searchableOcr';
const mocks = vi.hoisted(() => ({ create: vi.fn(), getPage: vi.fn(), getDocument: vi.fn(), destroy: vi.fn(async () => {}) }));
vi.mock('tesseract.js', () => ({ createWorker: mocks.create }));
vi.mock('../pdfRuntime', () => ({ loadPdfRuntime: async () => ({ getDocument: mocks.getDocument }) }));
afterEach(() => { vi.clearAllMocks(); vi.useRealTimers(); });
describe('searchable OCR safeguards', () => {
  it('leaves even short digital text untouched without a worker or rewritten PDF', async () => {
    const pdf = await PDFDocument.create(); pdf.addPage([300, 300]).drawText('Ref 42');
    const original = await pdf.save();
    mocks.getPage.mockResolvedValue({ getTextContent: async () => ({ items: [{ str: 'Ref 42' }] }), cleanup: vi.fn() });
    mocks.getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 1, getPage: mocks.getPage }), destroy: mocks.destroy });
    const result = await makeSearchable(original);
    expect(result).toMatchObject({ recognised: 0, kept: 1, blank: 0 });
    expect(result.bytes).toBe(original); expect(mocks.create).not.toHaveBeenCalled();
  });
  it('refuses an interactive form before opening a PDF.js or OCR worker', async () => {
    const pdf = await PDFDocument.create(); const page = pdf.addPage([300, 300]);
    pdf.getForm().createTextField('name').addToPage(page);
    await expect(makeSearchable(await pdf.save())).rejects.toThrow('Interactive forms');
    expect(mocks.getDocument).not.toHaveBeenCalled(); expect(mocks.create).not.toHaveBeenCalled();
  });
  it('rejects an oversized aggregate raster before allocation', () => {
    const session = new LocalOcrSession(new AbortController().signal, vi.fn());
    try {
      for (let n = 0; n < 10; n++) session.reserveRaster(1000, 10000, OCR_MAX_TOTAL_PIXELS);
      expect(() => session.reserveRaster(1, 1, OCR_MAX_TOTAL_PIXELS)).toThrow('100-megapixel');
    } finally { session.close(); }
  });
  it('times out stuck operations and rejects subsequent operations', async () => {
    vi.useFakeTimers();
    const session = new LocalOcrSession(new AbortController().signal, vi.fn());
    try {
      const promise = session.wait(() => new Promise(() => {}), 50);
      const rejected = expect(promise).rejects.toThrow('timed out');
      await vi.advanceTimersByTimeAsync(51); await rejected;
      expect(() => session.check()).toThrow('timed out');
    } finally { session.close(); }
  });
});

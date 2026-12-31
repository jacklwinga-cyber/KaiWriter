import { degrees, PDFDocument, PDFName, PDFStream } from 'pdf-lib';
import { inspectProductionSource, verifyProductionOutput } from '../../packages/kaidocs-engine/src/page-production/layout';
import { rotationOf, visualPoint, visualSize } from '../../packages/kaidocs-engine/src/page-production/geometry';
import { LocalOcrSession } from '../../packages/kaidocs-engine/src/ocr/session';
import { OCR_MAX_BYTES, OCR_MAX_SCAN_PAGES, summarizeOcr, type OcrOptions, type OcrReading, type OcrSummary } from '../../packages/kaidocs-engine/src/ocr/policy';
import { loadPdfRuntime } from './pdfRuntime';
import { readPdfPageText, withOcrPageRaster } from './ocrPdfRaster';

export type SearchableResult = OcrSummary & { bytes: Uint8Array };
export const MAX_OCR_PAGES = OCR_MAX_SCAN_PAGES;

/** Original page content is retained. Only verified, invisible text layers are added. */
export async function makeSearchable(bytes: Uint8Array, progress: (message: string) => void = () => {}, signal = new AbortController().signal, options: OcrOptions = {}): Promise<SearchableResult> {
  if (!bytes.length || bytes.length > OCR_MAX_BYTES) throw new Error('Searchable OCR accepts PDFs up to 25 MiB.');
  const session = new LocalOcrSession(signal, progress, options);
  let task: import('pdfjs-dist').PDFDocumentLoadingTask | undefined;
  let verification: import('pdfjs-dist').PDFDocumentLoadingTask | undefined;
  try {
    const out = await session.wait(() => PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: true }));
    // Conservative policy from the already-tested PDF production engine. No signed,
    // interactive, tagged, annotated, active-content or complex navigation PDFs.
    inspectProductionSource(bytes, out);
    const expected = out.getPages().map(page => ({ box: page.getCropBox(), rotation: rotationOf(page.getRotation().angle) }));
    const runtime = await session.wait(loadPdfRuntime);
    task = runtime.getDocument({ data: bytes.slice() });
    const pdf = await session.wait(() => task!.promise);
    if (pdf.numPages !== expected.length) throw new Error('PDF page count differs between readers.');
    const readings: (OcrReading & { existing?: boolean })[] = [];
    const scans: number[] = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      progress('Checking page ' + p + ' of ' + pdf.numPages + '…');
      const page = await session.wait(() => pdf.getPage(p));
      try {
        const text = await readPdfPageText(page, session);
        session.accountText(text);
        readings.push({ text, existing: Boolean(text) });
        if (!text) scans.push(p);
      } finally { page.cleanup(); }
    }
    if (scans.length > MAX_OCR_PAGES) throw new Error('Recognise up to 50 scanned pages at a time. Save a smaller selection first.');
    for (const [k, p] of scans.entries()) {
      session.check(); progress('Recognising page ' + p + ' (' + (k + 1) + ' of ' + scans.length + ')…');
      const page = await session.wait(() => pdf.getPage(p));
      try {
        const { box, rotation } = expected[p - 1];
        const view = [box.x, box.y, box.x + box.width, box.y + box.height];
        if (rotationOf(page.rotate) !== rotation || page.view.some((v, i) => Math.abs(v - view[i]) > 0.01)) throw new Error('PDF page geometry differs between readers.');
        const reading = await withOcrPageRaster(page, session, canvas => session.recognize(canvas, true));
        readings[p - 1] = { text: reading.text, confidence: reading.confidence };
        if (!reading.text) continue;
        if (!reading.pdf?.length || reading.pdf.length > OCR_MAX_BYTES) throw new Error('OCR did not generate a valid bounded text layer.');
        const layer = await session.wait(() => PDFDocument.load(new Uint8Array(reading.pdf!), { updateMetadata: false, throwOnInvalidObject: true }));
        if (layer.getPageCount() !== 1) throw new Error('OCR generated an unexpected text layer.');
        // Text-only Tesseract output must not embed a raster image.
        if (layer.context.enumerateIndirectObjects().some(([, obj]) => obj instanceof PDFStream && obj.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'))) throw new Error('OCR produced a raster layer instead of text only.');
        const [embedded] = await session.wait(() => out.embedPdf(layer, [0]));
        const anchor = visualPoint(box, rotation, 0, 0), size = visualSize(box, rotation);
        out.getPage(p - 1).drawPage(embedded, { ...anchor, ...size, rotate: degrees(rotation) });
      } finally { page.cleanup(); }
    }
    const summary = summarizeOcr(readings);
    if (!summary.recognised) return { ...summary, bytes };
    progress('Verifying searchable copy…');
    const output = await session.wait(() => out.save());
    if (output.byteLength > OCR_MAX_BYTES) throw new Error('The searchable copy exceeds 25 MiB. Try fewer pages.');
    await session.wait(() => verifyProductionOutput(output, expected));
    verification = runtime.getDocument({ data: output.slice() });
    const checked = await session.wait(() => verification!.promise);
    if (checked.numPages !== readings.length) throw new Error('Searchable copy page count verification failed.');
    for (let p = 1; p <= checked.numPages; p++) {
      const page = await session.wait(() => checked.getPage(p));
      try {
        const actual = await readPdfPageText(page, session);
        const expectedText = readings[p - 1].text;
        const normalize = (value: string) => value.replace(/\s+/g, '').normalize('NFKC');
        if (normalize(actual) !== normalize(expectedText)) throw new Error('Searchable text verification failed on page ' + p + '. The original is unchanged.');
      } finally { page.cleanup(); }
    }
    return { ...summary, bytes: output };
  } finally {
    session.close();
    if (task) void task.destroy().catch(() => {});
    if (verification) void verification.destroy().catch(() => {});
  }
}

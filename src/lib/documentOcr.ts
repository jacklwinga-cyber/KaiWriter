import { loadPdfRuntime } from './pdfRuntime';
import { LocalOcrSession } from '../../packages/kaidocs-engine/src/ocr/session';
import { OCR_MAX_BYTES, OCR_MAX_IMAGE_PIXELS, OCR_MAX_EDIT_PAGES, OCR_MAX_SCAN_PAGES, summarizeOcr, type OcrOptions, type OcrReading, type OcrSummary } from '../../packages/kaidocs-engine/src/ocr/policy';
import { readPdfPageText, withOcrPageRaster } from './ocrPdfRaster';

export type TextExtractionOptions = OcrOptions & { first: number; last: number; forceOcr: boolean; clampLast?: boolean; requireCompletePdf?: boolean };
export type TextExtractionResult = OcrSummary & { text: string };
type PageReading = OcrReading & { existing?: boolean };
function result(pages: PageReading[]): TextExtractionResult { return { ...summarizeOcr(pages), text: pages.map(p => p.text).join('\n\n') }; }
function validateFile(file: File) {
  if (file.size > OCR_MAX_BYTES) throw new Error('Choose a file smaller than 25 MiB.');
  if (!/\.(pdf|png|jpe?g|webp)$/i.test(file.name)) throw new Error('Choose a PDF, PNG, JPEG or WebP file.');
}
async function imageReading(file: File, session: LocalOcrSession) {
  validateFile(file);
  if (/\.pdf$/i.test(file.name)) throw new Error('Choose PNG, JPEG or WebP scan images.');
  // Close a bitmap even when decoding finishes after an aborted wait.
  await session.wait(async () => {
    const bitmap = await createImageBitmap(file);
    try { session.reserveRaster(bitmap.width, bitmap.height, OCR_MAX_IMAGE_PIXELS); }
    finally { bitmap.close(); }
  });
  return session.recognize(file);
}
export async function extractDocumentTextDetailed(file: File, options: TextExtractionOptions, signal: AbortSignal, progress: (text: string) => void): Promise<TextExtractionResult> {
  validateFile(file);
  if (!Number.isInteger(options.first) || !Number.isInteger(options.last) || options.first < 1 || options.last < options.first || options.last - options.first >= OCR_MAX_EDIT_PAGES)
    throw new Error('Choose a range of up to 20 pages.');
  const session = new LocalOcrSession(signal, progress, options);
  let task: import('pdfjs-dist').PDFDocumentLoadingTask | undefined;
  try {
    session.check();
    if (!/\.pdf$/i.test(file.name)) return result([await imageReading(file, session)]);
    const runtime = await session.wait(loadPdfRuntime);
    const data = new Uint8Array(await session.wait(() => file.arrayBuffer()));
    task = runtime.getDocument({ data, useSystemFonts: true });
    const pdf = await session.wait(() => task!.promise);
    if (options.requireCompletePdf && (options.first !== 1 || pdf.numPages > options.last)) throw new Error('Complete OCR conversion supports up to 20 pages. Split the PDF or select a range in Edit / OCR.');
    if (options.first > pdf.numPages || (!options.clampLast && options.last > pdf.numPages)) throw new Error('This PDF has ' + pdf.numPages + ' pages. Adjust the page range.');
    const last = Math.min(options.last, pdf.numPages), pages: PageReading[] = [];
    for (let number = options.first; number <= last; number++) {
      session.check(); progress('Reading page ' + number + ' of ' + last + '…');
      const page = await session.wait(() => pdf.getPage(number));
      try {
        const text = options.forceOcr ? '' : await readPdfPageText(page, session);
        if (text) { session.accountText(text); pages.push({ text, existing: true }); }
        else pages.push(await withOcrPageRaster(page, session, canvas => session.recognize(canvas)));
      } finally { page.cleanup(); }
    }
    return result(pages);
  } finally { session.close(); if (task) void task.destroy().catch(() => {}); }
}
export async function extractDocumentText(file: File, options: TextExtractionOptions, signal: AbortSignal, progress: (text: string) => void): Promise<string> {
  return (await extractDocumentTextDetailed(file, options, signal, progress)).text;
}
/** Lazily read scan images in order, with one worker and one aggregate budget. */
export async function extractScannedImages(count: number, getFile: (index: number) => Promise<File>, signal: AbortSignal, progress: (message: string) => void): Promise<TextExtractionResult> {
  if (!Number.isInteger(count) || count < 1 || count > OCR_MAX_SCAN_PAGES) throw new Error('Read up to 50 scan images at a time.');
  const session = new LocalOcrSession(signal, progress);
  try {
    const pages: PageReading[] = [];
    for (let i = 0; i < count; i++) {
      session.check(); progress('Reading scan ' + (i + 1) + ' of ' + count + '…');
      pages.push(await imageReading(await session.wait(() => getFile(i)), session));
    }
    return result(pages);
  } finally { session.close(); }
}

/** Local OCR policy adapted from KaiDocs Pro's OCR limits, language and asset modules. */
export const OCR_MAX_BYTES = 25 * 1024 * 1024;
export const OCR_MAX_RASTER_PIXELS = 12_000_000;
export const OCR_MAX_IMAGE_PIXELS = 20_000_000;
export const OCR_MAX_TOTAL_PIXELS = 100_000_000;
export const OCR_MAX_TEXT_BYTES = 10 * 1024 * 1024;
export const OCR_MAX_WORDS = 100_000;
export const OCR_MAX_EDIT_PAGES = 20;
export const OCR_MAX_SCAN_PAGES = 50;
export const OCR_PAGE_TIMEOUT_MS = 45_000;
export const OCR_JOB_TIMEOUT_MS = 300_000;
export type OcrQuality = 200 | 300;
export type OcrOptions = { quality?: OcrQuality; language?: string };
export function resolveOcrOptions(options: OcrOptions = {}) {
  const quality = options.quality ?? 200;
  if (quality !== 200 && quality !== 300) throw new Error('Choose 200 or 300 DPI for PDF recognition.');
  const language = options.language ?? 'eng';
  // Only English is shipped in KaiWriter. Never silently download/fall back to another language.
  if (language !== 'eng') throw new Error('Only the bundled English OCR language is installed.');
  return { quality, language };
}
export function localOcrAssets(href: string) {
  const base = new URL('/ocr/', href).href;
  return { workerPath: base + 'worker.min.js', corePath: base, langPath: base, workerBlobURL: false, cacheMethod: 'none' as const };
}
export type OcrReading = { text: string; confidence?: number; pdf?: number[] };
export type OcrSummary = { recognised: number; kept: number; blank: number; meanConfidence?: number };
export function summarizeOcr(pages: readonly { text: string; existing?: boolean; confidence?: number }[]): OcrSummary {
  const recognized = pages.filter(p => !p.existing && p.text.trim());
  const scores = recognized.flatMap(p => typeof p.confidence === 'number' && Number.isFinite(p.confidence) && p.confidence >= 0 && p.confidence <= 100 ? [p.confidence] : []);
  return { recognised: recognized.length, kept: pages.filter(p => p.existing).length, blank: pages.filter(p => !p.text.trim()).length,
    ...(scores.length ? { meanConfidence: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) } : {}) };
}
export function ocrSummaryText(summary: OcrSummary) {
  const { recognised, kept, blank, meanConfidence } = summary;
  return [recognised + ' OCR page(s)', kept + ' page(s) with existing text', blank + ' page(s) with no text',
    meanConfidence === undefined ? '' : 'Mean OCR engine confidence ' + meanConfidence + '% (not measured accuracy)'].filter(Boolean).join(' · ');
}

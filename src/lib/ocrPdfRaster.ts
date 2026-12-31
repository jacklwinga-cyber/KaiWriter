import type { PDFPageProxy } from 'pdfjs-dist';
import { OCR_MAX_RASTER_PIXELS } from '../../packages/kaidocs-engine/src/ocr/policy';
import type { LocalOcrSession } from '../../packages/kaidocs-engine/src/ocr/session';

/** Render the visible, intrinsically rotated page, never silently lower requested quality. */
export async function withOcrPageRaster<T>(page: PDFPageProxy, session: LocalOcrSession, processRaster: (canvas: HTMLCanvasElement) => Promise<T>): Promise<T> {
  const viewport = page.getViewport({ scale: session.options.quality / 72 });
  const width = Math.ceil(viewport.width), height = Math.ceil(viewport.height);
  session.reserveRaster(width, height, OCR_MAX_RASTER_PIXELS);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  let task: ReturnType<PDFPageProxy['render']> | undefined;
  try {
    await session.wait(() => { task = page.render({ canvas, viewport }); return task.promise; });
    return await processRaster(canvas);
  } finally { task?.cancel(); canvas.width = canvas.height = 0; }
}
export async function readPdfPageText(page: PDFPageProxy, session: LocalOcrSession) {
  const content = await session.wait(() => page.getTextContent());
  return content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim();
}

/**
 * The PDF as pictures (Print Preview and printing) and as a subset of its
 * pages (printing or exporting a page range). Loaded on demand: pdf.js draws
 * the very PDF that Export as PDF makes, so the preview matches it; pdf-lib
 * copies pages out of it, so page numbers stay those of the whole document.
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import { loadPdfRuntime } from './pdfRuntime';

/** An open PDF; destroy() closes it and frees its worker resources. */
export type OpenPdf = PDFDocumentProxy & { destroy(): Promise<void> };

export async function openPdf(blob: Blob): Promise<OpenPdf> {
  const pdf = await loadPdfRuntime();
  const task = pdf.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
  const doc = await task.promise;
  return Object.assign(doc, { destroy: () => task.destroy() });
}

export interface RenderedPage {
  page: number;
  url: string;
  /** Page size, pt. */
  width: number;
  height: number;
}

/** One page drawn at `scale` (1 = 72 dpi), as a PNG object URL (revoke it when done). */
export async function renderPage(pdf: PDFDocumentProxy, page: number, scale: number): Promise<RenderedPage> {
  const p = await pdf.getPage(page);
  const base = p.getViewport({ scale: 1 });
  const viewport = p.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  await p.render({ canvas, canvasContext: ctx, viewport }).promise;
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Page could not be drawn'))), 'image/png'));
  canvas.width = 0;
  canvas.height = 0;
  p.cleanup();
  return { page, url: URL.createObjectURL(blob), width: base.width, height: base.height };
}

/** A PDF of only the given pages (1-based), in order. */
export async function selectPdfPages(blob: Blob, pages: number[]): Promise<Blob> {
  const source = await PDFDocument.load(await blob.arrayBuffer());
  const total = source.getPageCount();
  const wanted = pages.filter((p) => p >= 1 && p <= total);
  if (wanted.length === total && wanted.every((p, i) => p === i + 1)) return blob;
  const out = await PDFDocument.create();
  out.setTitle(source.getTitle() ?? '');
  const copied = await out.copyPages(source, wanted.map((p) => p - 1));
  copied.forEach((p) => out.addPage(p));
  const bytes = await out.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

/** Pictures of the pages in an off-screen frame, ready to print at once. */
export interface PrintFrame {
  /** Opens the browser's print dialog for the frame; false when the browser refused. */
  print(): boolean;
  dispose(): void;
}

/**
 * Draws the pages into an off-screen frame. Printing it is then immediate,
 * so it stays tied to the click on Print (Safari and Firefox ignore print()
 * called long after a click).
 */
export async function preparePrintFrame(pdf: PDFDocumentProxy, pages: number[], onProgress?: (done: number) => void, scale = 3): Promise<PrintFrame> {
  const rendered: RenderedPage[] = [];
  const free = () => rendered.forEach((r) => URL.revokeObjectURL(r.url));
  let frame: HTMLIFrameElement | null = null;
  try {
    for (const page of pages) {
      rendered.push(await renderPage(pdf, page, scale));
      onProgress?.(rendered.length);
    }
    frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    // Off screen but laid out (some browsers print a hidden or zero-size frame blank).
    frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:900px;height:900px;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(frame);
    const doc = frame.contentDocument!;
    // A named page per paper size, so mixed portrait and landscape pages print as they are.
    const sizes = [...new Set(rendered.map((r) => `${r.width.toFixed(1)}x${r.height.toFixed(1)}`))];
    const css = sizes.map((s, k) => {
      const [w, h] = s.split('x');
      return `@page s${k}{size:${w}pt ${h}pt;margin:0}.s${k}{page:s${k};width:${w}pt;height:${h}pt}`;
    }).join('');
    doc.open();
    doc.write(`<!doctype html><html><head><title>Print</title><style>@page{margin:0}html,body{margin:0;padding:0}img{display:block;break-after:page}img:last-child{break-after:auto}${css}</style></head><body>${
      rendered.map((r) => `<img class="s${sizes.indexOf(`${r.width.toFixed(1)}x${r.height.toFixed(1)}`)}" src="${r.url}" alt="">`).join('')
    }</body></html>`);
    doc.close();
    await Promise.all(Array.from(doc.images).map((img) => (img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; }))));
  } catch (err) {
    frame?.remove();
    free();
    throw err;
  }
  const f = frame;
  let disposed = false;
  return {
    print: () => {
      if (disposed) return false;
      try {
        const win = f.contentWindow;
        if (!win) return false;
        win.focus();
        win.print();
        return true;
      } catch {
        return false;
      }
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      f.remove();
      free();
    },
  };
}

/** Print pictures of the pages through an off-screen frame (the same in every browser). */
export async function printPdfPages(pdf: PDFDocumentProxy, pages: number[], onProgress?: (done: number) => void): Promise<boolean> {
  const frame = await preparePrintFrame(pdf, pages, onProgress);
  const ok = frame.print();
  // Kept until printing is done (the frame shows the pages).
  setTimeout(() => frame.dispose(), 60_000);
  return ok;
}

/** Safari on iPhone and iPad prints the whole web page instead of a frame: open the PDF there. */
export function printsFramesBadly(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

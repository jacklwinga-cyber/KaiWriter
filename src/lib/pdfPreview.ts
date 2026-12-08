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

/** Print 300-dpi-ish pictures of the pages through a hidden frame (the same in every browser). */
export async function printPdfPages(pdf: PDFDocumentProxy, pages: number[], onProgress?: (done: number) => void): Promise<void> {
  const rendered: RenderedPage[] = [];
  try {
    for (const page of pages) {
      rendered.push(await renderPage(pdf, page, 3));
      onProgress?.(rendered.length);
    }
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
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
    const win = frame.contentWindow!;
    let removed = false;
    const remove = () => { if (!removed) { removed = true; frame.remove(); } };
    win.addEventListener('afterprint', () => setTimeout(remove, 500), { once: true });
    setTimeout(remove, 60_000);
    win.focus();
    win.print();
  } finally {
    // Kept until printing is done (the frame shows them).
    setTimeout(() => rendered.forEach((r) => URL.revokeObjectURL(r.url)), 60_000);
  }
}

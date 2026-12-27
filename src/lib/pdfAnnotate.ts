/**
 * Highlights and notes saved into a PDF as standard PDF annotations, so they show in
 * Adobe Acrobat, Apple Preview, Edge and Chrome as well as in KaiWriter, and can be
 * moved or deleted there. The original file is never changed: a new copy is made.
 */
import { PDFDocument, PDFName, PDFString, PDFHexString, type PDFRef } from 'pdf-lib';

/** A rectangle in the page's own PDF coordinates (points, origin bottom-left). */
export interface MarkBox { x1: number; y1: number; x2: number; y2: number }
export type PdfMark =
  | { kind: 'highlight'; page: number; boxes: MarkBox[]; color: [number, number, number] }
  | { kind: 'note'; page: number; x: number; y: number; text: string; color: [number, number, number] };

export const HIGHLIGHT_COLOURS: Record<string, [number, number, number]> = {
  Yellow: [1, 0.92, 0.23], Green: [0.55, 0.9, 0.45], Blue: [0.5, 0.78, 1], Pink: [1, 0.6, 0.8],
};

const norm = (b: MarkBox) => ({ x1: Math.min(b.x1, b.x2), y1: Math.min(b.y1, b.y2), x2: Math.max(b.x1, b.x2), y2: Math.max(b.y1, b.y2) });
/** PDF text strings: hex UTF-16 so names like Zoë and £ survive in every viewer. */
const text = (s: string) => PDFHexString.fromText(s);

/** Returns a new PDF with the marks added. Throws a plain-English error for password-protected files. */
export async function addMarks(bytes: Uint8Array, marks: PdfMark[], author = 'KaiWriter'): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  if (doc.isEncrypted) throw new Error('This PDF is password-protected, so notes cannot be added to it. Remove the password in its own app first.');
  const ctx = doc.context;
  const now = PDFString.fromDate(new Date());
  const pages = doc.getPages();
  for (const m of marks) {
    const page = pages[m.page - 1];
    if (!page) continue;
    let ref: PDFRef;
    if (m.kind === 'highlight') {
      const boxes = m.boxes.map(norm).filter((b) => b.x2 - b.x1 > 0.5 && b.y2 - b.y1 > 0.5);
      if (!boxes.length) continue;
      const rect = [Math.min(...boxes.map((b) => b.x1)), Math.min(...boxes.map((b) => b.y1)), Math.max(...boxes.map((b) => b.x2)), Math.max(...boxes.map((b) => b.y2))];
      // Quad points run top-left, top-right, bottom-left, bottom-right for each line.
      const quads = boxes.flatMap((b) => [b.x1, b.y2, b.x2, b.y2, b.x1, b.y1, b.x2, b.y1]);
      // An appearance, so every viewer draws the same see-through colour.
      const [r, g, bl] = m.color;
      const ops = `/GS0 gs ${r} ${g} ${bl} rg ` + boxes.map((b) => `${(b.x1 - rect[0]).toFixed(2)} ${(b.y1 - rect[1]).toFixed(2)} ${(b.x2 - b.x1).toFixed(2)} ${(b.y2 - b.y1).toFixed(2)} re f`).join(' ');
      const gs = ctx.obj({ Type: 'ExtGState', BM: 'Multiply', CA: 1, ca: 1 });
      const ap = ctx.stream(ops, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, rect[2] - rect[0], rect[3] - rect[1]], Matrix: [1, 0, 0, 1, rect[0], rect[1]], Resources: { ExtGState: { GS0: gs } } });
      const dict = ctx.obj({ Type: 'Annot', Subtype: 'Highlight', Rect: rect, QuadPoints: quads, C: m.color, F: 4, T: text(author), M: now, CreationDate: now, AP: { N: ctx.register(ap) } });
      ref = ctx.register(dict);
    } else {
      if (!m.text.trim()) continue;
      const dict = ctx.obj({ Type: 'Annot', Subtype: 'Text', Rect: [m.x, m.y - 24, m.x + 24, m.y], Name: 'Comment', C: m.color, F: 4, Open: false, T: text(author), M: now, CreationDate: now });
      dict.set(PDFName.of('Contents'), text(m.text.trim()));
      ref = ctx.register(dict);
    }
    const annots = page.node.Annots();
    if (annots) annots.push(ref);
    else page.node.set(PDFName.of('Annots'), ctx.obj([ref]));
  }
  return doc.save({ useObjectStreams: false });
}

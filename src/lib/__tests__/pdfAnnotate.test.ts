import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFArray, PDFDict, PDFHexString, StandardFonts } from 'pdf-lib';
import { addMarks, HIGHLIGHT_COLOURS } from '../pdfAnnotate';

async function twoPages() {
  const d = await PDFDocument.create();
  const f = await d.embedFont(StandardFonts.Helvetica);
  d.addPage([595, 842]).drawText('Page one', { x: 50, y: 700, font: f });
  d.addPage([842, 595]).drawText('Page two', { x: 50, y: 500, font: f });
  return d.save({ useObjectStreams: false });
}
const annots = (d: PDFDocument, i: number) => {
  const a = d.getPages()[i].node.lookup(PDFName.of('Annots'), PDFArray);
  return a ? a.asArray().map((r) => d.context.lookup(r, PDFDict)) : [];
};
const sub = (x: PDFDict) => x.get(PDFName.of('Subtype'))?.toString();

describe('PDF highlights and notes', () => {
  it('adds a highlight with quad points and an appearance, and a note with its text, on the right pages', async () => {
    const original = await twoPages();
    const copy = new Uint8Array(original);
    const out = await addMarks(copy, [
      { kind: 'highlight', page: 1, boxes: [{ x1: 50, y1: 715, x2: 120, y2: 698 }], color: HIGHLIGHT_COLOURS.Yellow },
      { kind: 'note', page: 2, x: 400, y: 300, text: '  Ask Zoë about the £120 deposit  ', color: HIGHLIGHT_COLOURS.Blue },
    ]);
    expect(Buffer.from(copy).equals(Buffer.from(original))).toBe(true);
    const d = await PDFDocument.load(out);
    const [hl] = annots(d, 0);
    expect(sub(hl)).toBe('/Highlight');
    expect(hl.lookup(PDFName.of('QuadPoints'), PDFArray).asArray().map(String)).toEqual(['50', '715', '120', '715', '50', '698', '120', '698']);
    expect(hl.get(PDFName.of('AP'))).toBeDefined();
    const [note] = annots(d, 1);
    expect(sub(note)).toBe('/Text');
    expect((note.lookup(PDFName.of('Contents')) as PDFHexString).decodeText()).toBe('Ask Zoë about the £120 deposit');
  });

  it('keeps annotations the PDF already had, and skips empty notes and tiny highlights', async () => {
    const once = await addMarks(await twoPages(), [{ kind: 'note', page: 1, x: 10, y: 10, text: 'first', color: [1, 1, 0] }]);
    const twice = await addMarks(once, [
      { kind: 'note', page: 1, x: 20, y: 20, text: 'second', color: [1, 1, 0] },
      { kind: 'note', page: 1, x: 30, y: 30, text: '   ', color: [1, 1, 0] },
      { kind: 'highlight', page: 1, boxes: [{ x1: 5, y1: 5, x2: 5.2, y2: 5.1 }], color: [1, 1, 0] },
      { kind: 'note', page: 9, x: 1, y: 1, text: 'no such page', color: [1, 1, 0] },
    ]);
    const d = await PDFDocument.load(twice);
    expect(annots(d, 0).map((a) => (a.lookup(PDFName.of('Contents')) as PDFHexString).decodeText())).toEqual(['first', 'second']);
  });

  it('refuses a password-protected PDF with a plain-English reason', async () => {
    const bytes = new Uint8Array(Buffer.from(Buffer.from(await twoPages()).toString('latin1').replace('trailer\n<<', 'trailer\n<<\n/Encrypt << /Filter /Standard /V 1 /R 2 /O <00> /U <00> /P -4 >>'), 'latin1'));
    await expect(addMarks(bytes, [])).rejects.toThrow(/password-protected/);
  });
});

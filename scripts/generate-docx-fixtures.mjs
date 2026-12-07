/**
 * Writes the Word fidelity corpus to src/lib/__tests__/fixtures/docx/.
 * Run: node scripts/generate-docx-fixtures.mjs
 *
 * Each file is small and covers one area of Word; the round-trip test
 * (docxFidelity.test.ts) imports, exports and re-imports every one.
 * All content is written here, so it is free to use.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import JSZip from 'jszip';
import {
  AlignmentType, Bookmark, BorderStyle, Comment, CommentRangeEnd, CommentRangeStart, CommentReference, DeletedTextRun, Document,
  ExternalHyperlink, Footer, FootnoteReferenceRun, Header, HeadingLevel, HighlightColor, HorizontalPositionAlign, ImageRun,
  InsertedTextRun, InternalHyperlink, LevelFormat, Packer, PageBreak, PageNumber, PageOrientation, Paragraph, SectionType,
  ShadingType, Table, TableCell, TableOfContents, TableRow, TextRun, TextWrappingSide, TextWrappingType, VerticalPositionAlign,
  WidthType,
} from 'docx';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/lib/__tests__/fixtures/docx');
mkdirSync(OUT, { recursive: true });

// ── A small PNG, drawn here: left half red, right half blue ─────────────────
function crc32(buf) {
  let c;
  const table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(width, height) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const o = y * (width * 3 + 1) + 1 + x * 3;
      const red = x < width / 2;
      raw[o] = red ? 220 : 40;
      raw[o + 1] = red ? 40 : 90;
      raw[o + 2] = red ? 40 : 220;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const PICTURE = png(40, 20);

const p = (text, options = {}) => new Paragraph({ ...options, children: [new TextRun(text)] });
const h = (text, heading) => new Paragraph({ heading, children: [new TextRun(text)] });

async function save(name, doc, patch) {
  let buffer = await Packer.toBuffer(doc);
  if (patch) {
    const zip = await JSZip.loadAsync(buffer);
    const xml = await zip.file('word/document.xml').async('string');
    zip.file('word/document.xml', patch(xml));
    buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  }
  writeFileSync(path.join(OUT, name), buffer);
  console.log('wrote', name, buffer.length, 'bytes');
}

const fixtures = {
  '01-styles.docx': () => new Document({
    styles: {
      paragraphStyles: [{ id: 'Quote', name: 'Quote', basedOn: 'Normal', run: { italics: true } }, { id: 'Note', name: 'Note', basedOn: 'Normal', run: { italics: true, color: '555555' }, paragraph: { indent: { left: 720 } } }],
    },
    sections: [{ children: [
      new Paragraph({ style: 'Title', children: [new TextRun('Fidelity: styles')] }),
      h('Heading one', HeadingLevel.HEADING_1),
      p('Body text under heading one.'),
      h('Heading two', HeadingLevel.HEADING_2),
      h('Heading three', HeadingLevel.HEADING_3),
      new Paragraph({ style: 'Quote', children: [new TextRun('A quoted line.')] }),
      new Paragraph({ style: 'Note', children: [new TextRun('A paragraph in the custom Note style.')] }),
      p('Centred paragraph.', { alignment: AlignmentType.CENTER }),
    ] }],
  }),

  '02-fonts-colours.docx': () => new Document({ sections: [{ children: [
    new Paragraph({ children: [
      new TextRun({ text: 'Bold', bold: true }), new TextRun(' '),
      new TextRun({ text: 'Italic', italics: true }), new TextRun(' '),
      new TextRun({ text: 'Underline', underline: {} }), new TextRun(' '),
      new TextRun({ text: 'Strike', strike: true }), new TextRun(' '),
      new TextRun({ text: 'Sub', subScript: true }), new TextRun(' '),
      new TextRun({ text: 'Super', superScript: true }),
    ] }),
    new Paragraph({ children: [
      new TextRun({ text: 'Red Arial 14pt', color: 'C00000', font: 'Arial', size: 28 }), new TextRun(' '),
      new TextRun({ text: 'Highlighted', highlight: HighlightColor.YELLOW }), new TextRun(' '),
      new TextRun({ text: 'Small caps', smallCaps: true }),
    ] }),
  ] }] }),

  '03-lists.docx': () => new Document({
    numbering: { config: [{ reference: 'multi', levels: [
      { level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 720, hanging: 360 } } } },
      { level: 1, format: LevelFormat.LOWER_LETTER, text: '%2)', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 1440, hanging: 360 } } } },
      { level: 2, format: LevelFormat.LOWER_ROMAN, text: '%3.', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 2160, hanging: 360 } } } },
    ] }] },
    sections: [{ children: [
      new Paragraph({ numbering: { reference: 'multi', level: 0 }, children: [new TextRun('First item')] }),
      new Paragraph({ numbering: { reference: 'multi', level: 1 }, children: [new TextRun('Nested item')] }),
      new Paragraph({ numbering: { reference: 'multi', level: 2 }, children: [new TextRun('Deeply nested')] }),
      new Paragraph({ numbering: { reference: 'multi', level: 0 }, children: [new TextRun('Second item')] }),
      p('Between the lists.'),
      new Paragraph({ bullet: { level: 0 }, children: [new TextRun('Bullet one')] }),
      new Paragraph({ bullet: { level: 1 }, children: [new TextRun('Bullet nested')] }),
    ] }],
  }),

  '04-tables.docx': () => {
    const cell = (text, extra = {}) => new TableCell({ ...extra, children: [p(text)] });
    return new Document({ sections: [{ children: [
      p('A table with merged and shaded cells:'),
      new Table({
        columnWidths: [3000, 2000, 4000],
        width: { size: 9000, type: WidthType.DXA },
        rows: [
          new TableRow({ tableHeader: true, children: [cell('Name', { shading: { type: ShadingType.CLEAR, fill: 'D9E2F3', color: 'auto' } }), cell('Qty'), cell('Notes')] }),
          new TableRow({ children: [cell('Merged across two', { columnSpan: 2 }), cell('Spans two rows', { rowSpan: 2 })] }),
          new TableRow({ children: [cell('Apples'), cell('3')] }),
        ],
      }),
      p('After the table.'),
    ] }] });
  },

  '05-images-inline.docx': () => new Document({ sections: [{ children: [
    new Paragraph({ children: [new TextRun('Inline picture: '), new ImageRun({ type: 'png', data: PICTURE, transformation: { width: 120, height: 60 }, altText: { name: 'Picture 1', title: 'Red and blue', description: 'Red and blue' } }), new TextRun(' after.')] }),
  ] }] }),

  '06-images-floating.docx': () => new Document({ sections: [{ children: [
    new Paragraph({ children: [
      new ImageRun({
        type: 'png', data: PICTURE, transformation: { width: 120, height: 60 },
        altText: { name: 'Picture 1', title: 'Floating', description: 'Floating picture' },
        floating: {
          horizontalPosition: { align: HorizontalPositionAlign.RIGHT }, verticalPosition: { align: VerticalPositionAlign.TOP },
          wrap: { type: TextWrappingType.SQUARE, side: TextWrappingSide.BOTH_SIDES },
        },
      }),
      new TextRun('Text that wraps around a picture floated on the right. '.repeat(4)),
    ] }),
  ] }] }),

  '07-images-cropped.docx': () => new Document({ sections: [{ children: [
    new Paragraph({ children: [new TextRun('Cropped picture: '), new ImageRun({ type: 'png', data: PICTURE, transformation: { width: 60, height: 60 }, altText: { name: 'Picture 1', title: 'Cropped', description: 'Cropped to the red half' } })] }),
  ] }] }),

  '08-hyperlinks.docx': () => new Document({ sections: [{ children: [
    new Paragraph({ children: [new Bookmark({ id: 'target', children: [new TextRun('Link target heading')] })], heading: HeadingLevel.HEADING_1 }),
    new Paragraph({ children: [new TextRun('Visit '), new ExternalHyperlink({ link: 'https://example.com/page', children: [new TextRun({ text: 'the example site', style: 'Hyperlink' })] }), new TextRun('.')] }),
    new Paragraph({ children: [new TextRun('Jump to '), new InternalHyperlink({ anchor: 'target', children: [new TextRun({ text: 'the heading', style: 'Hyperlink' })] }), new TextRun('.')] }),
  ] }] }),

  '09-headers-footers-sections.docx': () => new Document({ sections: [
    {
      headers: { default: new Header({ children: [p('Header of section one')] }) },
      footers: { default: new Footer({ children: [p('Footer of section one')] }) },
      children: [p('Section one body.')],
    },
    {
      properties: { type: SectionType.NEXT_PAGE },
      headers: { default: new Header({ children: [p('Header of section two')] }) },
      footers: { default: new Footer({ children: [p('Footer of section two')] }) },
      children: [p('Section two body.')],
    },
  ] }),

  '10-page-numbers.docx': () => new Document({ sections: [{
    properties: { page: { pageNumbers: { start: 5 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun('Page '), new TextRun({ children: [PageNumber.CURRENT] }), new TextRun(' of '), new TextRun({ children: [PageNumber.TOTAL_PAGES] })] })] }) },
    children: [p('A document whose pages start at 5.')],
  }] }),

  '11-footnotes.docx': () => new Document({
    footnotes: { 1: { children: [p('The first footnote.')] }, 2: { children: [p('The second footnote.')] } },
    sections: [{ children: [
      new Paragraph({ children: [new TextRun('A claim'), new FootnoteReferenceRun(1), new TextRun(' and another'), new FootnoteReferenceRun(2), new TextRun('.')] }),
    ] }],
  }),

  '12-toc.docx': () => new Document({ features: { updateFields: true }, sections: [{ children: [
    new TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-3' }),
    h('Introduction', HeadingLevel.HEADING_1),
    p('Intro text.'),
    h('Background', HeadingLevel.HEADING_2),
    p('Background text.'),
  ] }] }),

  '13-comments.docx': () => new Document({
    comments: { children: [
      { id: 0, author: 'Ana Reviewer', initials: 'AR', date: new Date('2026-01-02T10:00:00Z'), children: [p('Is this figure right?')] },
      { id: 1, author: 'Ben Author', initials: 'BA', date: new Date('2026-01-02T11:00:00Z'), children: [p('Yes, checked.')], parentId: 0 },
    ] },
    sections: [{ children: [
      new Paragraph({ children: [new TextRun('Sales rose by '), new CommentRangeStart(0), new TextRun('40 percent'), new CommentRangeEnd(0), new TextRun({ children: [new CommentReference(0)] }), new TextRun(' last year.')] }),
    ] }],
  }),

  '14-tracked-changes.docx': () => new Document({ sections: [{ children: [
    new Paragraph({ children: [
      new TextRun('The '),
      new DeletedTextRun({ text: 'quick', id: 1, author: 'Ana Reviewer', date: '2026-01-02T10:00:00Z' }),
      new InsertedTextRun({ text: 'slow', id: 2, author: 'Ana Reviewer', date: '2026-01-02T10:00:00Z' }),
      new TextRun(' brown fox.'),
    ] }),
    new Paragraph({
      run: { insertion: { id: 3, author: 'Ben Author', date: '2026-01-03T09:00:00Z' } },
      children: [new TextRun('Made '), new TextRun({ text: 'bold', bold: true, revision: { id: 4, author: 'Ben Author', date: '2026-01-03T09:00:00Z', bold: false } }), new TextRun(' later.')],
    }),
    p('Next paragraph.'),
  ] }] }),

  '15-columns.docx': () => new Document({ sections: [
    { children: [p('Single-column introduction.')] },
    { properties: { type: SectionType.CONTINUOUS, column: { count: 2, space: 720, equalWidth: true } }, children: [p('Two-column text. '.repeat(20))] },
  ] }),

  '16-section-breaks.docx': () => new Document({ sections: [
    { children: [p('Portrait section.')] },
    { properties: { type: SectionType.NEXT_PAGE, page: { size: { orientation: PageOrientation.LANDSCAPE, width: 12240, height: 15840 } } }, children: [p('Landscape section.')] },
    { properties: { type: SectionType.CONTINUOUS }, children: [p('Continuous section after it.')] },
  ] }),

  '17-page-breaks.docx': () => new Document({ sections: [{ children: [
    p('Page one.'),
    new Paragraph({ children: [new PageBreak()] }),
    p('Page two.'),
    new Paragraph({ pageBreakBefore: true, children: [new TextRun('Page three, by page break before.')] }),
  ] }] }),

  '18-borders-spacing.docx': () => new Document({ sections: [{ children: [
    new Paragraph({ spacing: { before: 240, after: 240, line: 360 }, indent: { left: 720, firstLine: 360 }, children: [new TextRun('Spaced and indented paragraph with 1.5 line spacing.')] }),
    new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '000000', space: 1 } }, children: [new TextRun('Paragraph with a bottom border.')] }),
  ] }] }),
};

// Crop: show only the left (red) half of the picture.
const crop = (xml) => xml.replace('<a:srcRect/>', '<a:srcRect r="50000"/>');

for (const [name, make] of Object.entries(fixtures)) {
  await save(name, make(), name === '07-images-cropped.docx' ? crop : undefined);
}

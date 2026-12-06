// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  formatPageNumber,
  headerFooterForPage,
  legacyHeaderFooterFields,
  normalizePageSetup,
  pageInches,
  resolveHeaderFooters,
} from '../pageSetup';
import { lexicalToDocxBlob } from '../exportDocx';
import { lexicalToPdfDefinition } from '../pdfDocument';

const doc = { root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Body', format: 0 }] }] } };

async function docxPart(setup: object, part: RegExp) {
  const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Plan', null, normalizePageSetup(setup)));
  const names = Object.keys(zip.files).filter((n) => part.test(n)).sort();
  return Promise.all(names.map((n) => zip.file(n)!.async('string')));
}

describe('Page numbers', () => {
  it('formats numbers as Word does', () => {
    expect([1, 4, 9, 14, 40].map((n) => formatPageNumber(n, 'lowerRoman'))).toEqual(['i', 'iv', 'ix', 'xiv', 'xl']);
    expect(formatPageNumber(12, 'upperRoman')).toBe('XII');
    expect([1, 26, 27, 28].map((n) => formatPageNumber(n, 'lowerLetter'))).toEqual(['a', 'z', 'aa', 'bb']);
    expect(formatPageNumber(3, 'upperLetter')).toBe('C');
  });

  it('starts at the chosen number and uses the format in headers', () => {
    const setup = normalizePageSetup({
      headerFooters: { default: { footer: { center: '{page} / {pages}' } } },
      pageNumberStart: 3,
      pageNumberFormat: 'lowerRoman',
    });
    expect(headerFooterForPage(setup, 1, 5, 'T').footer?.center).toBe('iii / 5');
  });
});

describe('Headers and footers', () => {
  it('reads older documents’ single header, footer and page number position', () => {
    const all = resolveHeaderFooters(normalizePageSetup({ headerText: '{title}', footerText: 'Draft', pageNumbers: 'footer-center' }));
    expect(all.default).toEqual({ header: { left: '{title}' }, footer: { left: 'Draft', center: 'Page {page} of {pages}' } });
  });

  it('keeps the old fields close for older app versions', () => {
    expect(legacyHeaderFooterFields({ default: { header: { left: 'A', right: '{page}' }, footer: {} } }))
      .toEqual({ headerText: 'A   {page}', footerText: undefined, pageNumbers: 'none' });
  });

  it('uses the first-page and even-page headers', () => {
    const setup = normalizePageSetup({
      differentFirstPage: true,
      differentOddEven: true,
      headerFooters: {
        default: { header: { right: 'Odd {page}' } },
        first: { header: { center: 'Cover' } },
        even: { header: { left: 'Even {page}' } },
      },
    });
    expect(headerFooterForPage(setup, 1, 4, 'T').header?.center).toBe('Cover');
    expect(headerFooterForPage(setup, 2, 4, 'T').header?.left).toBe('Even 2');
    expect(headerFooterForPage(setup, 3, 4, 'T').header?.right).toBe('Odd 3');
  });

  it('exports first, even and default headers to Word with page number settings', async () => {
    const setup = {
      differentFirstPage: true,
      differentOddEven: true,
      pageNumberStart: 5,
      pageNumberFormat: 'upperRoman',
      headerFooters: {
        default: { header: { left: '{title}', right: 'Page {page}' } },
        first: {},
        even: { header: { left: 'Even side' } },
      },
    };
    const [documentXml] = await docxPart(setup, /^word\/document\.xml$/);
    expect(documentXml).toMatch(/<w:titlePg\/>/);
    expect(documentXml).toMatch(/<w:pgNumType w:start="5" w:fmt="upperRoman"\/>/);
    expect(documentXml).toMatch(/w:headerReference w:type="even"/);
    expect(documentXml).toMatch(/w:headerReference w:type="first"/);
    const [settings] = await docxPart(setup, /^word\/settings\.xml$/);
    expect(settings).toMatch(/<w:evenAndOddHeaders\/>/);
    const headers = (await docxPart(setup, /^word\/header\d+\.xml$/)).join('\n');
    expect(headers).toMatch(/Plan/);
    expect(headers).toMatch(/Even side/);
    expect(headers).toMatch(/<w:tab w:val="right"/);
    expect(headers).toMatch(/PAGE/);
  });

  it('exports custom margins to Word and PDF', async () => {
    const setup = { margins: 'Custom', customMargins: { top: 0.5, right: 1.25, bottom: 0.75, left: 2 } };
    expect(pageInches(normalizePageSetup(setup as never))).toMatchObject({ top: 0.5, right: 1.25, bottom: 0.75, left: 2 });
    const [documentXml] = await docxPart(setup, /^word\/document\.xml$/);
    expect(documentXml).toMatch(/<w:pgMar w:top="720" w:right="1800" w:bottom="1080" w:left="2880"/);
    const pdf = lexicalToPdfDefinition(doc, { title: 'T', pageSetup: normalizePageSetup(setup as never) });
    expect(pdf.pageMargins).toEqual([144, 36, 90, 54]);
  });

  it('puts the header parts and page numbers in the PDF', () => {
    const pdf = lexicalToPdfDefinition(doc, {
      title: 'Plan',
      pageSetup: normalizePageSetup({ headerFooters: { default: { footer: { left: '{title}', right: '{page} of {pages}' } } }, pageNumberFormat: 'lowerLetter' }),
    });
    const footer = (pdf.footer as (c: number, t: number) => { stack: Array<{ columns: Array<{ text: string }> }> })(2, 3);
    expect(footer.stack[0].columns.map((c) => c.text)).toEqual(['Plan', '', 'b of 3']);
  });
});

describe('Opening Word files: page setup', () => {
  it('reads back paper, margins, headers, footers and page numbers', async () => {
    const { readDocxPageSetup } = await import('../docxPageImport');
    const setup = normalizePageSetup({
      pageSize: 'A4',
      orientation: 'Landscape',
      margins: 'Custom',
      customMargins: { top: 0.5, right: 1.25, bottom: 0.75, left: 2 },
      differentFirstPage: true,
      differentOddEven: true,
      pageNumberStart: 4,
      pageNumberFormat: 'lowerRoman',
      headerFooters: {
        default: { header: { left: 'Annual plan', center: 'Draft', right: 'Page {page} of {pages}' }, footer: { center: '{page}' } },
        first: { header: { center: 'Cover' } },
        even: { footer: { left: 'Even {page}' } },
      },
    });
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Plan', null, setup));
    const read = await readDocxPageSetup(zip);
    expect(read).toMatchObject({
      pageSize: 'A4',
      orientation: 'Landscape',
      margins: 'Custom',
      customMargins: { top: 0.5, right: 1.25, bottom: 0.75, left: 2 },
      differentFirstPage: true,
      differentOddEven: true,
      pageNumberStart: 4,
      pageNumberFormat: 'lowerRoman',
    });
    expect(read?.headerFooters?.default).toEqual({
      header: { left: 'Annual plan', center: 'Draft', right: 'Page {page} of {pages}' },
      footer: { center: '{page}' },
    });
    expect(read?.headerFooters?.first?.header).toEqual({ center: 'Cover' });
    expect(read?.headerFooters?.even?.footer).toEqual({ left: 'Even {page}' });
  });
});

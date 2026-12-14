// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { fillFields, formatPageNumber, joinParts, pageHeaderFooter, splitParts } from '../headerFooter';
import { normalizePageLayout } from '../pageLayout';
import { normalizeSectionSettings, sectionLayouts } from '../sections';
import { evenAndOddHeaders, headerFooterText, readWordSections, sectionBreaks } from '../docxSectionImport';
import { lexicalToDocxBlob } from '../exportDocx';
import { addPageHeadersFooters } from '../documentPdf';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const para = (text: string) => ({ type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text, format: 0, detail: 0, mode: 'normal', style: '' }] });

describe('header and footer', () => {
  it('formats page numbers as Word does', () => {
    expect([1, 4, 9, 14, 49].map((n) => formatPageNumber(n, 'lowerRoman'))).toEqual(['i', 'iv', 'ix', 'xiv', 'xlix']);
    expect(formatPageNumber(1994, 'upperRoman')).toBe('MCMXCIV');
    expect([1, 26, 27, 53].map((n) => formatPageNumber(n, 'lowerLetter'))).toEqual(['a', 'z', 'aa', 'aaa']);
    expect(formatPageNumber(3, 'upperLetter')).toBe('C');
    expect(formatPageNumber(12)).toBe('12');
  });

  it('splits and joins left, centre and right parts, and fills fields', () => {
    expect(splitParts('Left')).toEqual(['Left', '', '']);
    expect(splitParts('\tMiddle\tRight')).toEqual(['', 'Middle', 'Right']);
    expect(joinParts(['', '', 'R'])).toBe('\t\tR');
    expect(joinParts(['L', '', ''])).toBe('L');
    expect(fillFields('{title} · {page}/{pages} · {date}', { page: 'iii', pages: 7, title: 'Report', date: '09/12/2026' })).toBe('Report · iii/7 · 09/12/2026');
  });

  it('gives the first page its own header and adds legacy page numbers on the right', () => {
    const l = { headerText: 'H', footerText: 'F', showPageNumbers: true, differentFirstPage: true, firstHeaderText: '', firstFooterText: '\tCover' };
    expect(pageHeaderFooter(l, true)).toEqual({ header: '', footer: '\tCover' });
    expect(pageHeaderFooter(l, false)).toEqual({ header: 'H', footer: 'F\t\t{page}' });
    expect(pageHeaderFooter({ footerText: 'Page {page}', showPageNumbers: true }, false).footer).toBe('Page {page}');
  });

  it('keeps the new settings through the page layout and sections', () => {
    const layout = normalizePageLayout({ pageNumberFormat: 'upperRoman', differentFirstPage: true, firstHeaderText: 'x', pageSize: 'A4' });
    expect(layout).toMatchObject({ pageNumberFormat: 'upperRoman', differentFirstPage: true, firstHeaderText: 'x' });
    expect(normalizePageLayout({ pageNumberFormat: 'klingon' }).pageNumberFormat).toBeUndefined();
    const s = normalizeSectionSettings({ pageNumberFormat: 'lowerLetter', differentFirstPage: false });
    expect(sectionLayouts({ ...layout }, [{ start: 'nextPage', settings: s }])[1]).toMatchObject({ pageNumberFormat: 'lowerLetter', differentFirstPage: false });
  });

  it('reads centred and right-aligned Word header text, and title and date fields', () => {
    const xml = `<w:hdr ${W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:fldSimple w:instr=" TITLE "><w:r><w:t>Old</w:t></w:r></w:fldSimple></w:p><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:t xml:space="preserve">On </w:t></w:r><w:fldSimple w:instr=" DATE \\@ &quot;d MMM&quot; "><w:r><w:t>1 Jan</w:t></w:r></w:fldSimple></w:p></w:hdr>`;
    expect(headerFooterText(xml)).toBe('\t{title}\n\t\tOn {date}');
  });

  it('exports and re-imports three-part headers, a different first page and roman numbers', async () => {
    const layout = normalizePageLayout({
      pageSize: 'A4', orientation: 'Portrait', margins: 'Normal',
      headerText: 'Left\t{title}\tPage {page} of {pages}', footerText: '\t{date}',
      differentFirstPage: true, firstHeaderText: '', firstFooterText: '\tCover page',
      pageNumberFormat: 'lowerRoman', pageNumberStart: 3,
    });
    const doc = { root: { type: 'root', version: 1, children: [para('One'), { type: 'sectionbreak', version: 1, start: 'nextPage', settings: { pageNumberFormat: 'decimal', pageNumberStart: 1 } }, para('Two')] } };
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Report', null, layout));
    const documentXml = await zip.file('word/document.xml')!.async('string');
    expect(documentXml).toContain('<w:titlePg');
    expect(documentXml).toMatch(/w:fmt="lowerRoman"/);
    const parts = new Map<string, string>();
    for (const name of Object.keys(zip.files)) if (/^word\/(header|footer)\d+\.xml$/.test(name)) parts.set(name, await zip.file(name)!.async('string'));
    const all = [...parts.values()].join('');
    expect(all).toMatch(/w:tab w:val="center"/);
    expect(all).toMatch(/w:tab w:val="right"/);
    expect(all).toContain('TITLE');
    expect(all).toContain('DATE');
    const rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
    const { sections } = readWordSections(documentXml, rels, parts);
    expect(sections).toHaveLength(2);
    expect(sections[0].settings).toMatchObject({
      headerText: 'Left\t{title}\tPage {page} of {pages}', footerText: '\t{date}',
      differentFirstPage: true, firstHeaderText: '', firstFooterText: '\tCover page',
      pageNumberFormat: 'lowerRoman', pageNumberStart: 3,
    });
    const [br] = sectionBreaks(sections);
    expect(br.settings).toMatchObject({ pageNumberStart: 1, pageNumberFormat: 'decimal' });
  });

  it('draws headers and footers on each PDF page', () => {
    const article = document.createElement('article');
    article.innerHTML = '<p>a</p><div data-section-break="nextPage" data-section="{&quot;footerText&quot;:&quot;Annex {page}&quot;,&quot;pageNumberStart&quot;:1}"></div><p>b</p>';
    document.body.append(article);
    // jsdom has no layout: give the blocks page positions by hand.
    const tops = [96, 400, 1123 + 96];
    Array.from(article.children).forEach((el, i) => { (el as HTMLElement).getBoundingClientRect = () => ({ top: tops[i], bottom: tops[i] + 20 } as DOMRect); });
    article.getBoundingClientRect = () => ({ top: 0, bottom: 2246 } as DOMRect);
    const pages = addPageHeadersFooters(article, normalizePageLayout({ headerText: '{title}', footerText: '\t{page} of {pages}', pageNumberFormat: 'upperRoman' }), 'Plan', 1123, { top: 96, right: 96, bottom: 96, left: 96 });
    expect(pages).toBe(2);
    const rows = Array.from(article.querySelectorAll('[data-pdf-header-footer]')).map((r) => r.textContent);
    expect(rows).toEqual(['Plan', 'I of 2', 'Plan', 'Annex I']);
    article.remove();
  });

  it('uses the even header and footer on even-numbered pages', () => {
    const l = { headerText: 'Odd', footerText: '\t\t{page}', differentOddEven: true, evenHeaderText: 'Even', evenFooterText: '{page}', differentFirstPage: true, firstHeaderText: '' };
    expect(pageHeaderFooter(l, true, 1).header).toBe('');
    expect(pageHeaderFooter(l, false, 2)).toEqual({ header: 'Even', footer: '{page}' });
    expect(pageHeaderFooter(l, false, 3)).toEqual({ header: 'Odd', footer: '\t\t{page}' });
    expect(pageHeaderFooter({ headerText: 'Same' }, false, 2).header).toBe('Same');
  });

  it('exports and re-imports odd and even pages', async () => {
    const layout = normalizePageLayout({ pageSize: 'A4', headerText: 'Odd page', differentOddEven: true, evenHeaderText: 'Even page', evenFooterText: '{page}\t\t' });
    const doc = { root: { type: 'root', version: 1, children: [para('One')] } };
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Book', null, layout));
    const settings = await zip.file('word/settings.xml')!.async('string');
    expect(settings).toContain('evenAndOddHeaders');
    expect(evenAndOddHeaders(settings)).toBe(true);
    const documentXml = await zip.file('word/document.xml')!.async('string');
    expect(documentXml).toMatch(/headerReference w:type="even"/);
    const parts = new Map<string, string>();
    for (const name of Object.keys(zip.files)) if (/^word\/(header|footer)\d+\.xml$/.test(name)) parts.set(name, await zip.file(name)!.async('string'));
    const { sections } = readWordSections(documentXml, await zip.file('word/_rels/document.xml.rels')!.async('string'), parts);
    expect(sections[0].settings).toMatchObject({ headerText: 'Odd page', evenHeaderText: 'Even page', evenFooterText: '{page}' });
  });

  it('draws even headers on even PDF pages', () => {
    const article = document.createElement('article');
    article.innerHTML = '<p>a</p><p>b</p><p>c</p>';
    document.body.append(article);
    const tops = [96, 1123 + 96, 2246 + 96];
    Array.from(article.children).forEach((el, i) => { (el as HTMLElement).getBoundingClientRect = () => ({ top: tops[i], bottom: tops[i] + 20 } as DOMRect); });
    article.getBoundingClientRect = () => ({ top: 0, bottom: 3369 } as DOMRect);
    addPageHeadersFooters(article, normalizePageLayout({ headerText: 'Odd {page}', differentOddEven: true, evenHeaderText: 'Even {page}' }), 'T', 1123, { top: 96, right: 96, bottom: 96, left: 96 });
    expect(Array.from(article.querySelectorAll('[data-pdf-header-footer]')).map((r) => r.textContent)).toEqual(['Odd 1', 'Even 2', 'Odd 3']);
    article.remove();
  });
});

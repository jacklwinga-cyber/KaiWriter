/** Section breaks and columns: the model, Word round trip and PDF layout. */
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { columnWidths, headerFooterForPage, normalizePageSetup } from '../pageSetup';
import { pagePlaces, sectionSetups, splitSections, normalizeSectionSettings } from '../sections';
import { lexicalToDocxBlob } from '../exportDocx';
import { lexicalToPdfDefinition } from '../pdfDocument';
import { importDocumentFile } from '../importDocument';
import { readDocxSections } from '../docxPageImport';

const p = (text: string) => ({ type: 'paragraph', children: [{ type: 'text', text, format: 0 }] });
const doc = {
  root: {
    type: 'root',
    children: [
      p('Intro'),
      { type: 'section-break', start: 'nextPage', settings: { orientation: 'Landscape', columns: { count: 2, separator: true }, headerFooters: { default: { header: { center: 'Wide part {page}' } } }, pageNumberStart: 1, pageNumberFormat: 'lowerRoman' } },
      p('Column one'),
      { type: 'column-break' },
      p('Column two'),
      { type: 'section-break', start: 'continuous', settings: { columns: { count: 1 } } },
      p('After'),
    ],
  },
};
const base = normalizePageSetup({ headerFooters: { default: { header: { left: 'Report' }, footer: { center: '{page}' } } } });

describe('section model', () => {
  it('carries settings on from section to section, with headers linked unless set', () => {
    const parts = splitSections(doc.root.children, base);
    expect(parts.map((s) => s.blocks.length)).toEqual([1, 3, 1]);
    expect(parts[1].setup).toMatchObject({ orientation: 'Landscape', columns: { count: 2, separator: true }, pageNumberStart: 1 });
    expect(parts[2].setup.orientation).toBe('Landscape');
    expect(parts[2].setup.columns).toBeUndefined();
    expect(parts[2].setup.pageNumberStart).toBeUndefined();
    // Section 3 has no headers of its own: section 2's.
    expect(parts[2].ownHeaders).toBe(false);
    expect(parts[2].setup.headerFooters?.default.header?.center).toBe('Wide part {page}');
  });

  it('numbers pages within sections, restarting where a section says so', () => {
    const setups = sectionSetups(base, [{ start: 'nextPage', settings: { pageNumberStart: 1 } }, { start: 'nextPage', settings: {} }]);
    expect(pagePlaces([0, 0, 1, 1, 2], setups)).toEqual([
      { pageInSection: 1, number: 1 }, { pageInSection: 2, number: 2 },
      { pageInSection: 1, number: 1 }, { pageInSection: 2, number: 2 },
      { pageInSection: 1, number: 3 },
    ]);
    const first = normalizePageSetup({ differentFirstPage: true, headerFooters: { default: { header: { left: 'P{page}' } }, first: { header: { left: 'Cover' } } } });
    expect(headerFooterForPage(first, 5, 9, 'T', { pageInSection: 1, number: 3 }).header?.left).toBe('Cover');
    expect(headerFooterForPage(first, 6, 9, 'T', { pageInSection: 2, number: 4 }).header?.left).toBe('P4');
  });

  it('sizes Left/Right and equal columns', () => {
    const left = columnWidths({ count: 2, preset: 'left' }, 6.5, 1);
    expect(left.widths[0]).toBeLessThan(left.widths[1]);
    expect(left.widths[0] + left.widths[1] + left.spacing).toBeCloseTo(6.5);
    expect(columnWidths({ count: 3 }, 6.5, 1).widths.map((w) => Math.round(w * 1000) / 1000)).toEqual([1.833, 1.833, 1.833]);
  });

  it('ignores bad section settings', () => {
    expect(normalizeSectionSettings({ orientation: 'Sideways', columns: { count: 9 }, pageNumberStart: -4, evil: '<x>' })).toEqual({ columns: { count: 1 } });
  });
});

describe('sections in Word', () => {
  it('writes one Word section per section, with type, orientation, columns, headers and numbering, and reads them back', async () => {
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Plan', null, base));
    const xml = await zip.file('word/document.xml')!.async('string');
    const sectPrs = xml.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/g) ?? [];
    expect(sectPrs).toHaveLength(3);
    expect(sectPrs[1]).toContain('w:orient="landscape"');
    expect(sectPrs[1]).toMatch(/<w:cols[^>]*w:num="2"[^>]*w:sep="true"|<w:cols[^>]*w:sep="true"[^>]*w:num="2"/);
    expect(sectPrs[1]).toMatch(/<w:pgNumType[^>]*w:start="1"/);
    expect(sectPrs[1]).toContain('w:headerReference');
    expect(sectPrs[2]).toMatch(/<w:type w:val="continuous"\/>/);
    expect(sectPrs[2]).not.toContain('w:headerReference');
    expect(xml).toContain('w:type="column"');

    const read = await readDocxSections(zip);
    expect(read?.pageSetup.headerFooters?.default.header?.left).toBe('Report');
    expect(read?.breaks).toHaveLength(2);
    expect(read?.breaks[0]).toMatchObject({ start: 'nextPage', settings: { orientation: 'Landscape', columns: { count: 2, separator: true }, pageNumberStart: 1, pageNumberFormat: 'lowerRoman' } });
    expect(read?.breaks[0].settings.headerFooters?.default.header?.center).toBe('Wide part {page}');
    expect(read?.breaks[1]).toMatchObject({ start: 'continuous', settings: { columns: { count: 1 } } });
    expect(read?.breaks[1].settings.headerFooters).toBeUndefined();
  });

  it('keeps section and column breaks in place when a Word file is opened', async () => {
    const blob = await lexicalToDocxBlob(doc, 'Plan', null, base);
    const bytes = await (await JSZip.loadAsync(blob)).generateAsync({ type: 'uint8array' });
    const result = await importDocumentFile(new File([bytes as BlobPart], 'plan.docx'));
    const children = (JSON.parse(result.content) as { root: { children: Array<{ type: string; start?: string; settings?: { orientation?: string } }> } }).root.children;
    const kinds = children.map((c) => c.type).filter((t) => t !== 'paragraph' || true);
    expect(kinds).toEqual(['paragraph', 'section-break', 'paragraph', 'column-break', 'paragraph', 'section-break', 'paragraph']);
    expect(children[1]).toMatchObject({ start: 'nextPage', settings: { orientation: 'Landscape' } });
    expect(children[5].start).toBe('continuous');
    expect(JSON.stringify(children)).not.toContain('KW-');
  });

  it('writes Left columns with their widths', async () => {
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob({ root: { type: 'root', children: [p('x')] } }, 'Plan', null, normalizePageSetup({ columns: { count: 2, preset: 'left' } })));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toMatch(/w:equalWidth="false"/);
    const widths = [...xml.matchAll(/<w:col w:w="(\d+)"/g)].map((m) => Number(m[1]));
    expect(widths).toHaveLength(2);
    expect(widths[0]).toBeLessThan(widths[1]);
    const read = await readDocxSections(zip);
    expect(read?.pageSetup.columns).toEqual({ count: 2, preset: 'left' });
  });
});

describe('sections in PDF', () => {
  it('makes a pdfmake section per new-page section, with newspaper columns and column breaks', () => {
    const def = lexicalToPdfDefinition(doc, { title: 'Plan', pageSetup: base });
    const content = def.content as unknown as Array<{ section: { stack: unknown[] }; pageOrientation: string; pageSize: { width: number; height: number } }>;
    expect(content).toHaveLength(2);
    expect(content[0].pageOrientation).toBe('portrait');
    expect(content[1].pageOrientation).toBe('landscape');
    expect(content[1].pageSize.width).toBeGreaterThan(content[1].pageSize.height);
    const cols = content[1].section.stack[0] as { snakingColumns: boolean; columns: Array<{ stack?: Array<{ margin?: number[] }> }> };
    expect(cols.snakingColumns).toBe(true);
    expect(cols.columns).toHaveLength(2);
    expect(cols.columns[0].stack?.some((n) => n.margin?.[1] === 100000)).toBe(true);
    // The continuous section after it is on the same pdfmake section.
    expect(content[1].section.stack).toHaveLength(2);
  });

  it('numbers the restarted section from its first page', () => {
    const def = lexicalToPdfDefinition(doc, { title: 'Plan', pageSetup: base });
    const content = def.content as unknown as Array<{ header: (p: number, t: number) => unknown; footer: (p: number, t: number) => unknown }>;
    const firstFooter = JSON.stringify(content[0].footer(1, 3));
    const wideHeader = JSON.stringify(content[1].header(2, 3));
    expect(firstFooter).toContain('"1"');
    expect(wideHeader).toContain('Wide part i');
  });
});

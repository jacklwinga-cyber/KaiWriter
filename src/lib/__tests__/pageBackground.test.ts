/** Page colour, page borders, watermarks, line numbers and hyphenation in Word and PDF. */
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { normalizePageSetup, type PageSetup } from '../pageSetup';
import { lexicalToDocxBlob } from '../exportDocx';
import { lexicalToPdfDefinition, pageBackground } from '../pdfDocument';
import { readDocxPageSetup } from '../docxPageImport';

const doc = { root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Hello', format: 0 }] }] } };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function exportZip(setup: Partial<PageSetup>) {
  return JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Plan', null, normalizePageSetup(setup)));
}

describe('page background in Word', () => {
  it('writes page colour, borders, line numbers and hyphenation, and reads them back', async () => {
    const zip = await exportZip({
      pageColor: '#FFF2CC', pageBorder: { style: 'double', width: 1.5, color: '#1F4E79' }, lineNumbers: 'page', hyphenation: true,
    });
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('w:background w:color="FFF2CC"');
    expect(xml).toMatch(/<w:pgBorders[^>]*w:offsetFrom="page"/);
    expect(xml).toMatch(/<w:top w:val="double"[^>]*w:sz="12"/);
    expect(xml).toMatch(/<w:lnNumType[^>]*w:restart="newPage"/);
    const settings = await zip.file('word/settings.xml')!.async('string');
    expect(settings).toContain('w:autoHyphenation');
    expect(settings).toContain('w:displayBackgroundShape');

    const back = await readDocxPageSetup(zip);
    expect(back?.pageColor).toBe('#FFF2CC');
    expect(back?.pageBorder).toEqual({ style: 'double', width: 1.5, color: '#1F4E79' });
    expect(back?.lineNumbers).toBe('page');
    expect(back?.hyphenation).toBe(true);
  });

  it('puts a text watermark in every header as Word VML, and reads it back', async () => {
    const zip = await exportZip({ watermark: { text: 'DRAFT & <X>', layout: 'diagonal', color: '#C00000' }, differentFirstPage: true });
    const headers = Object.keys(zip.files).filter((n) => /^word\/header\d+\.xml$/.test(n));
    expect(headers.length).toBeGreaterThanOrEqual(2);
    for (const name of headers) {
      const xml = await zip.file(name)!.async('string');
      expect(xml).toContain('string="DRAFT &amp; &lt;X&gt;"');
      expect(xml).toContain('rotation:315');
      expect(xml).toMatch(/<w:hdr[^>]*xmlns:v="urn:schemas-microsoft-com:vml"/);
      expect(xml).toMatch(/<w:hdr[^>]*xmlns:o="urn:schemas-microsoft-com:office:office"/);
      // Still well-formed XML.
      expect(new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('parsererror').length).toBe(0);
    }
    const back = await readDocxPageSetup(zip);
    expect(back?.watermark).toEqual({ text: 'DRAFT & <X>', layout: 'diagonal', color: '#C00000' });
    // The watermark isn't mistaken for header text.
    expect(back?.headerFooters?.default.header).toBeUndefined();
  });

  it('puts a picture watermark behind the text in the header', async () => {
    const zip = await exportZip({ watermark: { image: PNG } });
    const xml = await zip.file('word/header1.xml')!.async('string');
    expect(xml).toMatch(/<wp:anchor[^>]*behindDoc="1"/);
    expect(Object.keys(zip.files).some((n) => n.startsWith('word/media/'))).toBe(true);
  });
});

describe('page background in PDF', () => {
  it('draws page colour and border on every page, and a text watermark', () => {
    const def = lexicalToPdfDefinition(doc, { title: 'Plan', pageSetup: normalizePageSetup({ pageColor: '#FFF2CC', pageBorder: { style: 'dashed', width: 2, color: '#000000' }, watermark: { text: 'SAMPLE', layout: 'horizontal' } }) });
    const bg = (def.background as unknown as (page: number, size: unknown) => Array<{ canvas: Array<Record<string, unknown>> }>)(1, {});
    const shapes = bg[0].canvas;
    expect(shapes[0]).toMatchObject({ type: 'rect', x: 0, y: 0, color: '#FFF2CC' });
    expect(shapes[1]).toMatchObject({ type: 'rect', x: 24, y: 24, lineWidth: 2, dash: { length: 9 } });
    expect(def.watermark).toMatchObject({ text: 'SAMPLE', angle: 0, opacity: 0.5 });
  });

  it('centres a picture watermark instead of the text one', () => {
    const out = pageBackground(normalizePageSetup({ watermark: { image: PNG } }), 612, 792, 468);
    expect(out.watermark).toBeUndefined();
    const items = (out.background as unknown as () => Array<{ image: string; width: number; absolutePosition: { x: number } }>)();
    expect(items[0].image).toBe(PNG);
    expect(items[0].absolutePosition.x).toBeCloseTo((612 - items[0].width) / 2);
  });

  it('drops unsafe values', () => {
    const s = normalizePageSetup({ pageColor: 'red;background:url(x)', watermark: { image: 'javascript:alert(1)' }, pageBorder: { style: 'wavy' as never, width: 1, color: '#000' } });
    expect(s.pageColor).toBeUndefined();
    expect(s.watermark).toBeUndefined();
    expect(s.pageBorder).toBeUndefined();
  });
});

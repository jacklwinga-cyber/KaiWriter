import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { lexicalToDocxBlob } from '../exportDocx';
import { wordPageBackground } from '../importDocument';
import { DEFAULT_PAGE_LAYOUT, normalizePageLayout, pageBorderOf, type PageLayout } from '../pageLayout';

const state = { root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Hello', format: 0, style: '', detail: 0, mode: 'normal', version: 1 }], format: '', indent: 0, direction: null, version: 1 }] } };

async function parts(blob: Blob) {
  const zip = await JSZip.loadAsync(blob);
  const document = (await zip.file('word/document.xml')?.async('string')) ?? '';
  const headers = await Promise.all(Object.keys(zip.files).filter((n) => /^word\/header\d+\.xml$/.test(n)).map((n) => zip.file(n)!.async('string')));
  return { document, headers };
}

describe('Design tab', () => {
  it('keeps page border and watermark options, and drops bad values', () => {
    const saved = normalizePageLayout({ ...DEFAULT_PAGE_LAYOUT, pageBorder: true, pageBorderStyle: 'double', pageBorderWidth: 3, pageBorderColor: '#aa0000', watermark: 'DRAFT', watermarkLayout: 'horizontal', watermarkColor: '#ff0000', designFont: 'Calibri' });
    expect(saved).toMatchObject({ pageBorderStyle: 'double', pageBorderWidth: 3, pageBorderColor: '#aa0000', watermarkLayout: 'horizontal', watermarkColor: '#ff0000', designFont: 'Calibri' });
    const bad = normalizePageLayout({ ...DEFAULT_PAGE_LAYOUT, pageBorderStyle: 'wavy', pageBorderWidth: 99, watermarkLayout: 'upside', pageBorderColor: 'red', designFont: 'Comic Nonsense' });
    expect(bad.pageBorderStyle).toBeUndefined();
    expect(bad.pageBorderWidth).toBeUndefined();
    expect(bad.watermarkLayout).toBeUndefined();
    expect(bad.pageBorderColor).toBeUndefined();
    expect(bad.designFont).toBeUndefined();
  });

  it('reads older documents that only saved the border as on/off', () => {
    expect(pageBorderOf({ pageBorder: true, accentColor: '#123456' })).toEqual({ style: 'single', width: 1.5, color: '#123456' });
    expect(pageBorderOf({ pageBorder: false })).toBeUndefined();
  });

  it('writes page colour, styled page borders and a real Word watermark, and reads them back', async () => {
    const layout: PageLayout = { ...DEFAULT_PAGE_LAYOUT, pageColor: '#fff2cc', pageBorder: true, pageBorderStyle: 'double', pageBorderWidth: 3, pageBorderColor: '#aa0000', watermark: 'CONFIDENTIAL', watermarkLayout: 'diagonal', watermarkColor: '#808080' };
    const { document, headers } = await parts(await lexicalToDocxBlob(state, 'T', null, layout));
    expect(document).toMatch(/<w:background [^>]*w:color="FFF2CC"/i);
    expect(document).toMatch(/<w:pgBorders[\s\S]*<w:top [^>]*w:val="double"[^>]*w:sz="24"/);
    expect(headers.join('')).toContain('PowerPlusWaterMarkObject');
    expect(headers.join('')).toContain('string="CONFIDENTIAL"');
    expect(headers.join('')).toContain('rotation:315');
    expect(wordPageBackground(document, headers)).toEqual({ pageColor: '#fff2cc', pageBorder: true, pageBorderStyle: 'double', pageBorderWidth: 3, pageBorderColor: '#aa0000', watermark: 'CONFIDENTIAL', watermarkLayout: 'diagonal', watermarkColor: '#808080' });
  });

  it('keeps a header line alongside the watermark', async () => {
    const { headers } = await parts(await lexicalToDocxBlob(state, 'T', null, { ...DEFAULT_PAGE_LAYOUT, headerText: 'Acme Ltd', watermark: 'DRAFT', watermarkLayout: 'horizontal' }));
    const all = headers.join('');
    expect(all).toContain('Acme Ltd');
    expect(all).toContain('string="DRAFT"');
    expect(all).not.toContain('rotation:315');
  });
});

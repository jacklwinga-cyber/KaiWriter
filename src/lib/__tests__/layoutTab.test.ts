import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { lexicalToDocxBlob } from '../exportDocx';
import { normalizePageLayout, pageDimensions, type PageLayout } from '../pageLayout';
import { buildParagraphStyle, parseParagraphStyle } from '../paragraphFormat';

const read = (blob: Blob) => new Promise<ArrayBuffer>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.onerror = () => reject(r.error); r.readAsArrayBuffer(blob); });
const para = (text: string, style = '') => ({ type: 'paragraph', $: style ? { paragraphStyle: style } : undefined, children: [{ type: 'text', text, format: 0, style: '', detail: 0, mode: 'normal', version: 1 }], direction: null, format: '', indent: 0, version: 1 });
async function wordFiles(layout: PageLayout, children: unknown[] = [para('Hello')]) {
  const state = { root: { type: 'root', children, direction: null, format: '', indent: 0, version: 1 } };
  const zip = await JSZip.loadAsync(await read(await lexicalToDocxBlob(state, 'Test', null, layout)));
  return { doc: await zip.file('word/document.xml')!.async('string'), settings: await zip.file('word/settings.xml')!.async('string') };
}

describe('Layout tab page settings', () => {
  it('knows Word paper sizes and margin presets', () => {
    expect(pageDimensions({ pageSize: 'A5', orientation: 'Portrait', margins: 'Moderate' })).toMatchObject({ width: 8391, height: 11906, margins: { top: 1440, right: 1080, bottom: 1440, left: 1080 } });
    expect(pageDimensions({ pageSize: 'Legal', orientation: 'Landscape', margins: 'Normal' })).toMatchObject({ width: 20160, height: 12240 });
    // Older documents keep exactly what they had.
    expect(pageDimensions({ pageSize: 'A4', orientation: 'Portrait', margins: 'Wide' }).margins.left).toBe(2160);
  });

  it('keeps custom margins, line numbers and hyphenation when saved, and rejects bad values', () => {
    const saved = normalizePageLayout({ pageSize: 'Executive', orientation: 'Portrait', margins: 'Custom', customMargins: { top: 1000, right: 900, bottom: 800, left: 700 }, lineNumbers: 'page', hyphenation: true });
    expect(saved).toMatchObject({ pageSize: 'Executive', margins: 'Custom', customMargins: { top: 1000, right: 900, bottom: 800, left: 700 }, lineNumbers: 'page', hyphenation: true });
    expect(pageDimensions(saved).margins.left).toBe(700);
    expect(normalizePageLayout({ pageSize: 'toString', margins: 'Custom', customMargins: { top: -1, right: 0, bottom: 0, left: 0 }, lineNumbers: 'x' })).toEqual({ pageSize: 'A4', orientation: 'Portrait', margins: 'Normal' });
  });

  it('stores a column break on the paragraph', () => {
    expect(parseParagraphStyle(buildParagraphStyle({ columnBreak: true })).columnBreak).toBe(true);
    expect(parseParagraphStyle(buildParagraphStyle({ columnBreak: false }, buildParagraphStyle({ columnBreak: true }))).columnBreak).toBeUndefined();
  });

  it('exports margins, size, line numbers, hyphenation and column breaks to Word', async () => {
    const { doc, settings } = await wordFiles({ pageSize: 'A5', orientation: 'Portrait', margins: 'Custom', customMargins: { top: 1000, right: 900, bottom: 800, left: 700 }, lineNumbers: 'continuous', hyphenation: true, columns: 2 }, [para('One'), para('Two', buildParagraphStyle({ columnBreak: true }))]);
    expect(doc).toMatch(/<w:pgSz w:w="8391" w:h="11906"/);
    expect(doc).toMatch(/<w:pgMar w:top="1000" w:right="900" w:bottom="800" w:left="700"/);
    expect(doc).toMatch(/<w:lnNumType w:countBy="1" w:restart="continuous"/);
    expect(doc).toContain('<w:br w:type="column"/>');
    expect(settings).toContain('<w:autoHyphenation');
  });
});

describe('Opening a Word file', () => {
  it('keeps its paper size and custom margins, and matches presets', async () => {
    const { wordPageLayout } = await import('../importDocument');
    const mar = (xml: string) => new DOMParser().parseFromString(`<w:pgMar xmlns:w="urn:w" ${xml}/>`, 'application/xml').documentElement;
    expect(wordPageLayout(20160, 12240, mar('w:top="1000" w:right="900" w:bottom="800" w:left="700"'))).toEqual({ pageSize: 'Legal', orientation: 'Landscape', margins: 'Custom', customMargins: { top: 1000, right: 900, bottom: 800, left: 700 } });
    expect(wordPageLayout(11906, 16838, mar('w:top="1440" w:right="1080" w:bottom="1440" w:left="1080"'))).toEqual({ pageSize: 'A4', orientation: 'Portrait', margins: 'Moderate' });
  });
});

/** Tab stops and paragraph indents: the model, Word export and Word import. */
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { buildParagraphStyle, nextTabStop, parseParagraphStyle, parseTabs, serializeTabs, type TabStop } from '../paragraphFormat';
import { lexicalToDocxBlob } from '../exportDocx';
import { importDocumentFile } from '../importDocument';
import { applyParagraphMarkers, markParagraphFormats } from '../docxParagraphImport';
import { layoutTabRegions } from '../pdfTabs';
import { lexicalToPdfDefinition } from '../pdfDocument';

const stops: TabStop[] = [
  { position: 288, align: 'center' },
  { position: 480, align: 'right', leader: 'dot' },
];

describe('tab stops', () => {
  it('serializes and parses tab stops, sorted and checked', () => {
    expect(serializeTabs(stops)).toBe('288c 480r.');
    expect(parseTabs('480r. 288c junk 72d_')).toEqual([
      { position: 72, align: 'decimal', leader: 'underscore' },
      { position: 288, align: 'center' },
      { position: 480, align: 'right', leader: 'dot' },
    ]);
    const css = buildParagraphStyle({ tabs: stops, indentLeft: 24 }, 'color: red');
    expect(parseParagraphStyle(css)).toMatchObject({ indentLeft: 24, tabs: stops });
    expect(css).toContain('color: red');
    expect(parseParagraphStyle(buildParagraphStyle({ tabs: [] }, css)).tabs).toBeUndefined();
  });

  it('finds the next stop: the paragraph’s own, then every half inch after the last', () => {
    expect(nextTabStop(10, stops)).toEqual(stops[0]);
    expect(nextTabStop(288, stops)).toEqual(stops[1]);
    expect(nextTabStop(500, stops)).toEqual({ position: 528, align: 'left' });
    expect(nextTabStop(0, [])).toEqual({ position: 48, align: 'left' });
    expect(nextTabStop(48, [])).toEqual({ position: 96, align: 'left' });
  });
});

const doc = {
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        $: { kwPara: buildParagraphStyle({ tabs: stops, indentLeft: 48, firstLine: -24 }) },
        children: [
          { type: 'text', text: 'Name', format: 0 },
          { type: 'tab', text: '\t', format: 0, detail: 2 },
          { type: 'text', text: 'Middle', format: 0 },
          { type: 'tab', text: '\t', format: 0, detail: 2 },
          { type: 'text', text: '12.50', format: 1 },
        ],
      },
      { type: 'paragraph', children: [{ type: 'text', text: 'Plain', format: 0 }] },
    ],
  },
};

describe('Word round trip', () => {
  it('writes tab stops, indents and tab characters', async () => {
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Tabs'));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toMatch(/<w:tab w:val="center" w:pos="4320"\/>/);
    expect(xml).toMatch(/<w:tab w:val="right"[^>]*w:pos="7200"|<w:tab[^>]*w:leader="dot"[^>]*w:pos="7200"/);
    expect(xml).toContain('w:leader="dot"');
    expect(xml).toMatch(/<w:ind w:left="720" w:hanging="360"\/>/);
    expect((xml.match(/<w:r>(?:<w:rPr>[\s\S]*?<\/w:rPr>)?<w:tab\/><\/w:r>/g) ?? []).length).toBe(2);
  });

  it('reads them back when the Word file is opened', async () => {
    const bytes = await (await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Tabs'))).generateAsync({ type: 'uint8array' });
    const result = await importDocumentFile(new File([bytes as BlobPart], 'tabs.docx'));
    const children = (JSON.parse(result.content) as { root: { children: Array<{ $?: { kwPara?: string }; children: Array<{ type: string; text: string }> }> } }).root.children;
    const first = children[0];
    expect(parseParagraphStyle(first.$!.kwPara!)).toMatchObject({ indentLeft: 48, firstLine: -24, tabs: stops });
    expect(first.children.map((c) => c.type)).toEqual(['text', 'tab', 'text', 'tab', 'text']);
    expect(first.children.map((c) => c.text).join('')).toBe('Name\tMiddle\t12.50');
    expect(children[1].$?.kwPara).toBeUndefined();
    expect(result.content).not.toContain('KW-');
  });

  it('leaves list indents to the list and ignores clear tabs', () => {
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const xml = `<w:document ${W}><w:body>`
      + '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr><w:ind w:left="720"/></w:pPr><w:r><w:t>Item</w:t></w:r></w:p>'
      + '<w:p><w:pPr><w:tabs><w:tab w:val="clear" w:pos="720"/></w:tabs></w:pPr><w:r><w:t>Text</w:t></w:r></w:p>'
      + '</w:body></w:document>';
    expect(markParagraphFormats(xml)).toBeNull();
    expect(applyParagraphMarkers('{"root":{"type":"root","children":[]}}')).toBe('{"root":{"type":"root","children":[]}}');
  });
});

describe('PDF tab layout', () => {
  const o = { offset: 0, firstLine: 0, width: 468, fontSize: 12 };

  it('puts each piece at its stop: centred, right-aligned with a dot leader', () => {
    const r = layoutTabRegions([4, 6, 5], stops, o)!;
    const centre = r.find((x) => x.piece === 1)!;
    expect(centre.align).toBe('center');
    expect((centre.start + centre.end) / 2).toBeCloseTo(216, 0);
    const right = r.find((x) => x.piece === 2)!;
    expect(right).toMatchObject({ align: 'right', end: 360 });
    const leader = r.find((x) => x.leader)!;
    expect(leader.leader).toMatch(/^\.+$/);
    expect(leader.end).toBe(right.start);
    expect(r[0]).toMatchObject({ piece: 0, start: 0, align: 'left' });
    expect(r[0].end).toBeLessThanOrEqual(centre.start);
  });

  it('uses the default half-inch stops, the first-line indent, and gives up past the margin', () => {
    const r = layoutTabRegions([2, 3], [], { ...o, firstLine: 36 })!;
    expect(r[0].start).toBe(36);
    expect(r[1]).toMatchObject({ align: 'left', start: 72 });
    expect(layoutTabRegions([1, 1], [{ position: 900, align: 'left' }], o)).toBeNull();
  });

  it('draws a tabbed paragraph as columns in the PDF', () => {
    const def = lexicalToPdfDefinition(doc, { title: 'Tabs' });
    const body = JSON.stringify(def.content);
    expect(body).toContain('"columns"');
    expect(body).toContain('"alignment":"right"');
    expect(body).toMatch(/"text":"\.{5,}"/);
  });
});

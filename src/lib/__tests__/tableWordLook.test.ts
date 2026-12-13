import { it, expect, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import JSZip from 'jszip';
import { importDocumentFile } from '../importDocument';
import { lexicalToDocxBlob } from '../exportDocx';

vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));

const readBlob = (blob: Blob) => new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); });
const cell = (text: string, extra: Record<string, unknown> = {}) => ({ type: 'tablecell', version: 1, headerState: 0, colSpan: 1, rowSpan: 1, ...extra, children: [{ type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text, format: 0, style: '', mode: 'normal', detail: 0 }] }] });
const doc = {
  root: { type: 'root', version: 1, children: [{
    type: 'table', version: 1, colWidths: [100, 140],
    $: { kwTable: { style: 'grid-5-dark', headerRow: true, totalRow: false, firstColumn: false, lastColumn: false, bandedRows: true, bandedColumns: false, repeatHeader: true }, kwTableMargins: { top: 4, right: 10, bottom: 4, left: 10 } },
    children: [
      { type: 'tablerow', version: 1, children: [cell('Head A'), cell('Head B')] },
      { type: 'tablerow', version: 1, $: { kwRow: { cantSplit: true } }, children: [
        cell('Down', { verticalAlign: 'middle', $: { kwCell: { borders: { bottom: { width: 3, color: '#ff0000', style: 'dashed' }, diagDown: { width: 1, color: '#0000ff', style: 'solid' } }, textDir: 'tbrl' } } }),
        cell('Plain'),
      ] },
    ],
  }] },
};

it('exports a table with its style, borders, alignment, text direction and margins, and reads them back', async () => {
  const bytes = new Uint8Array(await readBlob(await lexicalToDocxBlob(doc)));
  const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml')!.async('string');
  // Header row of the dark grid style: filled, repeated on each page, bold white text.
  expect(xml).toMatch(/<w:tblHeader\/>|<w:tblHeader w:val="true"\/>/);
  expect(xml).toMatch(/<w:shd [^>]*w:fill="[0-9A-F]{6}"/i);
  expect(xml.toLowerCase()).toContain('<w:b/><w:bcs/><w:color w:val="ffffff"/>');
  expect(xml).toMatch(/<w:cantSplit\/>|<w:cantSplit w:val="true"\/>/);
  expect(xml).toContain('<w:bottom w:val="dashed" w:color="FF0000" w:sz="18"/>');
  expect(xml).toContain('<w:vAlign w:val="center"/>');
  expect(xml).toContain('<w:tl2br w:val="single" w:color="0000FF" w:sz="6"/></w:tcBorders>');
  expect(xml).toContain('<w:textDirection w:val="tbRl"/>');
  expect(xml).toMatch(/<w:tblCellMar>.*<w:left w:type="dxa" w:w="150"\/>/);

  const opened = await importDocumentFile(new NodeFile([bytes], 't.docx') as unknown as File);
  type J = { type: string; $?: Record<string, unknown>; verticalAlign?: string; children?: J[] };
  const table = (JSON.parse(opened.content) as { root: { children: J[] } }).root.children.find((n) => n.type === 'table')!;
  expect(table.$?.kwTableMargins).toEqual({ top: 4, right: 10, bottom: 4, left: 10 });
  const down = table.children![1].children![0];
  expect(down.verticalAlign).toBe('middle');
  const kwCell = down.$?.kwCell as { textDir?: string; borders?: Record<string, { style: string; color: string; width: number }> };
  expect(kwCell.textDir).toBe('tbrl');
  expect(kwCell.borders?.bottom).toEqual({ width: 3, color: '#ff0000', style: 'dashed' });
  expect(kwCell.borders?.diagDown).toEqual({ width: 1, color: '#0000ff', style: 'solid' });
});

it('keeps diagonal borders in a table with merged cells', async () => {
  const diag = (style: 'diagDown' | 'diagUp') => ({ $: { kwCell: { borders: { [style]: { width: 1, color: '#0000ff', style: 'solid' } } } } });
  const merged = { root: { type: 'root', version: 1, children: [{ type: 'table', version: 1, colWidths: [100, 100, 100], children: [
    { type: 'tablerow', version: 1, children: [cell('A', { rowSpan: 2 }), cell('B', { colSpan: 2 })] },
    { type: 'tablerow', version: 1, children: [cell('C'), cell('D', diag('diagDown'))] },
    { type: 'tablerow', version: 1, children: [cell('E', diag('diagUp')), cell('F'), cell('G')] },
  ] }] } };
  const bytes = new Uint8Array(await readBlob(await lexicalToDocxBlob(merged)));
  const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml')!.async('string');
  // D (row 2, after the merged A's continue cell) and E (row 3) carry their diagonals.
  const cells = xml.split('<w:tc>').slice(1);
  const withText = (t: string) => cells.find((c) => c.includes(`<w:t xml:space="preserve">${t}</w:t>`) || c.includes(`>${t}</w:t>`))!;
  expect(withText('D')).toContain('<w:tl2br w:val="single" w:color="0000FF" w:sz="6"/>');
  expect(withText('E')).toContain('<w:tr2bl w:val="single" w:color="0000FF" w:sz="6"/>');
  expect(withText('C')).not.toMatch(/tl2br|tr2bl/);

  const opened = await importDocumentFile(new NodeFile([bytes], 'm.docx') as unknown as File);
  type J = { type: string; text?: string; $?: Record<string, unknown>; children?: J[] };
  const all: J[] = [];
  const walk = (n: J) => { if (n.type === 'tablecell') all.push(n); n.children?.forEach(walk); };
  walk((JSON.parse(opened.content) as { root: J }).root);
  const textOf = (n: J): string => n.text ?? (n.children ?? []).map(textOf).join('');
  const bordersOf = (t: string) => (all.find((c) => textOf(c) === t)?.$?.kwCell as { borders?: Record<string, unknown> } | undefined)?.borders ?? {};
  expect(bordersOf('D').diagDown).toEqual({ width: 1, color: '#0000ff', style: 'solid' });
  expect(bordersOf('E').diagUp).toEqual({ width: 1, color: '#0000ff', style: 'solid' });
  expect(bordersOf('C').diagDown).toBeUndefined();
});

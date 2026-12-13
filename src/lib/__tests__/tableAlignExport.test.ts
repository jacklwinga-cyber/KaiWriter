import { it, expect, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import { importDocumentFile } from '../importDocument';

vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));
import JSZip from 'jszip';
import { lexicalToDocxBlob } from '../exportDocx';

const readBlob = (blob: Blob) => new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); });
const cell = (text: string) => ({ type: 'tablecell', version: 1, headerState: 0, colSpan: 1, rowSpan: 1, children: [{ type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text, format: 0, style: '', mode: 'normal', detail: 0 }] }] });
const state = (format: string) => ({ root: { type: 'root', version: 1, children: [{ type: 'table', version: 1, format, colWidths: [100, 140], children: [{ type: 'tablerow', version: 1, children: [cell('A'), cell('B')] }] }] } });
const tablePr = async (format: string) => {
  const zip = await JSZip.loadAsync(await readBlob(await lexicalToDocxBlob(state(format))));
  return (await zip.file('word/document.xml')!.async('string')).match(/<w:tblPr>.*?<\/w:tblPr>/)![0];
};

it('exports a table moved to the centre or right with that alignment and its own width', async () => {
  const centre = await tablePr('center');
  expect(centre).toContain('<w:jc w:val="center"/>');
  expect(centre).toContain('<w:tblW w:type="dxa" w:w="3600"/>');
  expect(await tablePr('right')).toContain('<w:jc w:val="right"/>');
  const left = await tablePr('');
  expect(left).not.toContain('<w:jc ');
  expect(left).toContain('w:type="pct"');
});

it('reads the table position back when the Word file is opened', async () => {
  for (const format of ['center', 'right', '']) {
    const bytes = new Uint8Array(await readBlob(await lexicalToDocxBlob(state(format))));
    const opened = await importDocumentFile(new NodeFile([bytes], 'table.docx') as unknown as File);
    const table = (JSON.parse(opened.content) as { root: { children: Array<{ type: string; format?: string }> } }).root.children.find((n) => n.type === 'table');
    expect(table?.format ?? '').toBe(format);
  }
});

it('keeps a table indent (from dragging its left edge) through Word export and import', async () => {
  const indented = { root: { ...state('').root, children: [{ ...state('').root.children[0], $: { kwTableIndent: 48 } }] } };
  const bytes = new Uint8Array(await readBlob(await lexicalToDocxBlob(indented)));
  const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml')!.async('string');
  expect(xml).toContain('<w:tblInd w:type="dxa" w:w="720"/>');
  const opened = await importDocumentFile(new NodeFile([bytes], 'indent.docx') as unknown as File);
  const table = (JSON.parse(opened.content) as { root: { children: Array<{ type: string; $?: { kwTableIndent?: number } }> } }).root.children.find((n) => n.type === 'table');
  expect(table?.$?.kwTableIndent).toBe(48);
});

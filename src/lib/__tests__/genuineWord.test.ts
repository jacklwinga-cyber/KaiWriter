import { describe, expect, it, vi } from 'vitest';
import { File as NodeFile } from 'node:buffer';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { importDocumentFile } from '../importDocument';
import { lexicalToDocxBlob } from '../exportDocx';
import { lexicalToPlainText } from '../exportPlainText';
vi.mock('../convertWordFile', async () => ({ convertWordFile: (await import('./helpers/inlineWordConverter')).convertWordFileInline, prewarmWordConverter: () => {} }));

const DIR = path.resolve(__dirname, 'fixtures/docx/genuine-word');
const readBlob = (blob: Blob) => new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); });
const words = (s: string) => new Set(s.replace(/[\s\u00a0]+/g, ' ').toLowerCase().split(' ').filter(Boolean));
/** Word's own text: every w:t of the body, tabs and breaks as spaces, deleted text left out. */
function wordText(xml: string) {
  const body = xml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, '').replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '').replace(/<w:(?:tab|br|cr)\b[^>]*\/>|<\/w:p>/g, '<w:t> </w:t>');
  return [...body.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}
const open = (bytes: Uint8Array, name: string) => importDocumentFile(new NodeFile([bytes], name) as unknown as File);

describe('documents saved by Microsoft Word', () => {
  for (const name of ['Headers.docx', 'IllustrativeCases.docx', 'checkboxes.docx', 'footnotes.docx', 'TestTableCellAlign.docx']) {
    it(`opens and saves ${name} without losing text`, async () => {
      const bytes = readFileSync(path.join(DIR, name));
      const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml')!.async('string');
      const imported = await open(bytes, name);
      const text = lexicalToPlainText(JSON.parse(imported.content));
      const have = words(text);
      const lost = [...words(wordText(xml))].filter((w) => !have.has(w) && ![...have].some((h) => h.includes(w)));
      expect(lost).toEqual([]);
      // No converter jargon in the report a person reads.
      expect(imported.warnings.some((w) => /unrecognised|Style ID|\bw:[a-zA-Z]/i.test(w))).toBe(false);
      const blob = await lexicalToDocxBlob(JSON.parse(imported.content), name, null, imported.pageLayout);
      const again = await open(new Uint8Array(await readBlob(blob)), `again-${name}`);
      const back = words(lexicalToPlainText(JSON.parse(again.content)));
      expect([...have].filter((w) => !back.has(w))).toEqual([]);
    }, 60000);
  }
  it('keeps the three sections and their headers of Headers.docx', async () => {
    const imported = await open(readFileSync(path.join(DIR, 'Headers.docx')), 'Headers.docx');
    expect(imported.warnings.join(' ')).toMatch(/3 sections/);
  }, 60000);
});

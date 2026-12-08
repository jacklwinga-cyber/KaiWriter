import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { mergeRecipient, unresolvedMergeFields } from '../documentTools';
import { addressBlockFields, addressColumns, addressLines, greetingLine, mergeIntoOneDocument, mmToTwips } from '../mailMerge';
import { envelopesDocx, labelsDocx } from '../mailMergeDocx';
import { lexicalToDocxBlob } from '../exportDocx';

const t = (text: string, format = 0) => ({ type: 'text', text, format, style: '', detail: 0, mode: 'normal', version: 1 });
const p = (...children: unknown[]) => ({ type: 'paragraph', children, format: '', indent: 0, direction: null, version: 1 });
const doc = (...children: unknown[]) => JSON.stringify({ root: { type: 'root', children, format: '', indent: 0, direction: null, version: 1 } });
const people = [
  { 'First name': 'Alex', 'Last name': 'Morgan', Email: 'alex@example.com', Address: '12 Example Street\nFlat 2', City: 'London', Postcode: 'SW1A 1AA' },
  { 'First name': 'Sam', 'Last name': 'Lee', Email: 'sam@example.com', Address: '3 High Road', City: 'Leeds', Postcode: 'LS1 1AA' },
];
const columns = Object.keys(people[0]);
const documentXml = async (blob: Blob) => (await (await JSZip.loadAsync(blob)).file('word/document.xml')!.async('string'));

describe('Mailings tab', () => {
  it('fills a field even when formatting split it across text runs', () => {
    const merged = JSON.parse(mergeRecipient(doc(p(t('Dear {{First '), t('name}}', 1), t(', welcome.'))), people[0]));
    const texts = merged.root.children[0].children.map((c: { text: string }) => c.text);
    expect(texts.join('')).toBe('Dear Alex, welcome.');
    expect(unresolvedMergeFields(JSON.stringify(merged))).toEqual([]);
  });

  it('leaves an unclosed {{ alone', () => {
    const merged = JSON.parse(mergeRecipient(doc(p(t('Price {{ about'), t(' 10'))), people[0]));
    expect(merged.root.children[0].children.map((c: { text: string }) => c.text)).toEqual(['Price {{ about', ' 10']);
  });

  it('picks name and address columns, and skips the rest', () => {
    expect(addressColumns(columns)).toEqual({ name: ['First name', 'Last name'], lines: ['Address', 'City', 'Postcode'] });
    expect(addressLines(people[0], columns)).toEqual(['Alex Morgan', '12 Example Street', 'Flat 2', 'London', 'SW1A 1AA']);
    expect(addressColumns(['Code', 'Notes'])).toEqual({ name: [], lines: ['Code', 'Notes'] });
    expect(addressBlockFields(columns)).toEqual(['{{First name}} {{Last name}}', '{{Address}}', '{{City}}', '{{Postcode}}']);
    expect(greetingLine(columns)).toBe('Dear {{First name}},');
    expect(greetingLine(['Name', 'City'], 'Hello')).toBe('Hello {{Name}},');
    expect(greetingLine(['Code'])).toBe('Dear Sir or Madam,');
  });

  it('merges every letter into one Word document with a page break between letters', async () => {
    const json = mergeIntoOneDocument(doc(p(t('Dear {{First name}},')), p(t('Thank you.'))), people);
    const root = JSON.parse(json).root;
    expect(root.children.map((c: { type: string }) => c.type)).toEqual(['paragraph', 'paragraph', 'pagebreak', 'paragraph', 'paragraph']);
    const xml = await documentXml(await lexicalToDocxBlob(JSON.parse(json), 'Letters'));
    expect(xml).toContain('Dear Alex,');
    expect(xml).toContain('Dear Sam,');
    expect(xml).toContain('w:type="page"');
  });

  it('lays labels out on the exact sheet grid with one paragraph per address line', async () => {
    const xml = await documentXml(await labelsDocx(people, columns, 'L7160'));
    expect(xml).toContain(`w:val="${mmToTwips(38.1)}" w:hRule="exact"`);
    expect(xml).toContain('<w:t xml:space="preserve">Flat 2</w:t>');
    expect(xml).not.toContain('alex@example.com');
    expect((xml.match(/<w:gridCol /g) ?? []).length).toBe(5);
  });

  it('makes DL envelopes with a return address and no email addresses', async () => {
    const xml = await documentXml(await envelopesDocx(people, columns, 'DL', 'Kai Ltd\n1 Main Street'));
    expect(xml).toMatch(new RegExp(`<w:pgSz w:w="${mmToTwips(220)}" w:h="${mmToTwips(110)}"`));
    expect(xml).toContain('Kai Ltd');
    expect(xml).toContain('Alex Morgan');
    expect(xml).not.toContain('sam@example.com');
    expect((xml.match(/<w:pageBreakBefore\/>/g) ?? []).length).toBe(1);
  });
});

describe('Word export page size', () => {
  it('keeps a landscape page wide in Word (docx swaps landscape sizes)', async () => {
    const xml = await documentXml(await lexicalToDocxBlob(JSON.parse(doc(p(t('x')))), 'T', null, { pageSize: 'A4', orientation: 'Landscape', margins: 'Normal' }));
    expect(xml).toContain('<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>');
    const portrait = await documentXml(await lexicalToDocxBlob(JSON.parse(doc(p(t('x')))), 'T', null, { pageSize: 'A4', orientation: 'Portrait', margins: 'Normal' }));
    expect(portrait).toMatch(/<w:pgSz w:w="11906" w:h="16838"/);
  });
});

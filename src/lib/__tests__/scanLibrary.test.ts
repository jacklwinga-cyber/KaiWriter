import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createEditor, $getRoot } from 'lexical';
import qrcode from 'qrcode-generator';
import { setStorageOwner } from '../idb';
import { getDocument, listDocuments, trashDocument } from '../documentStore';
import { validateDocumentContent } from '../validateDocument';
import { IMPORT_NODES } from '../importDocument';
import { listScans, phoneScanLink, saveScan, saveScanText, scanName, scanPictures, scanTextPreview, SCAN_TEMPLATE, SCAN_TEXT_TEMPLATE } from '../scanLibrary';

// A real 1×1 JPEG, so the saved document holds a picture a browser can show.
const PAGE = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

beforeEach(() => { localStorage.clear(); setStorageOwner(`cloud:scan-${crypto.randomUUID()}`); });
afterEach(() => setStorageOwner('guest'));

describe('saved scans', () => {
  it('names scans with the UK date and time', () => {
    const at = new Date(2026, 11, 29, 9, 5);
    expect(scanName(at)).toBe('Scan 29/12/2026 09:05');
    expect(scanName(at, 'text')).toBe('Scanned text 29/12/2026 09:05');
  });

  it('saves scanned pages as a document that opens in the editor, one page per paragraph', async () => {
    const id = await saveScan([{ src: PAGE, width: 1240, height: 1754 }, { src: PAGE, width: 300, height: 400 }], new Date(2026, 11, 29, 14, 53));
    const doc = (await getDocument(id))!;
    expect(doc.templateId).toBe(SCAN_TEMPLATE);
    expect(doc.name).toBe('Scan 29/12/2026 14:53');
    expect(() => validateDocumentContent(doc.content)).not.toThrow();
    expect(scanPictures(doc)).toEqual([PAGE, PAGE]);
    // A large page is fitted to the text width, keeping its shape; a small one keeps its size.
    const images = (JSON.parse(doc.content).root.children as Array<{ children: Array<{ width: number; height: number; altText: string }> }>).map((p) => p.children[0]);
    expect(images.map((i) => [i.width, i.height])).toEqual([[600, 849], [300, 400]]);
    expect(images[1].altText).toBe('Scanned page 2');
    const editor = createEditor({ nodes: IMPORT_NODES, onError: (e) => { throw e; } });
    editor.setEditorState(editor.parseEditorState(doc.content));
    editor.getEditorState().read(() => expect($getRoot().getChildrenSize()).toBe(2));
  });

  it('saves scanned text as an editable document and shows its first words', async () => {
    const id = await saveScanText('Delivery note 4471\nSix lengths of 2.5mm twin and earth', undefined, new Date(2026, 11, 29, 10, 0));
    const doc = (await getDocument(id))!;
    expect(doc.templateId).toBe(SCAN_TEXT_TEMPLATE);
    expect(doc.name).toBe('Scanned text 29/12/2026 10:00');
    expect(() => validateDocumentContent(doc.content)).not.toThrow();
    expect(scanTextPreview(doc)).toBe('Delivery note 4471 Six lengths of 2.5mm twin and earth');
    expect(scanTextPreview(doc, 12)).toBe('Delivery no…');
  });

  it('lists scans and scanned text separately, newest first, leaving out the Bin and other documents', async () => {
    const older = await saveScan([{ src: PAGE, width: 10, height: 10 }], new Date(2026, 0, 1));
    const newer = await saveScan([{ src: PAGE, width: 10, height: 10 }], new Date(2026, 5, 1));
    const binned = await saveScan([{ src: PAGE, width: 10, height: 10 }], new Date(2026, 6, 1));
    const text = await saveScanText('Receipt', 'Receipt from the wholesaler');
    await trashDocument(binned);
    const { scans, texts } = await listScans();
    expect(scans.map((d) => d.id)).toEqual([newer, older]);
    expect(texts.map((d) => [d.id, d.name])).toEqual([[text, 'Receipt from the wholesaler']]);
    // Scans are ordinary documents, so they are also in the main list, backups and the Bin.
    expect((await listDocuments()).map((d) => d.id)).toEqual(expect.arrayContaining([older, newer, text]));
  });

  it('refuses to save an empty scan or empty text', async () => {
    await expect(saveScan([])).rejects.toThrow('no scanned pages');
    await expect(saveScanText('   ')).rejects.toThrow('No text');
  });
});

describe('scanning with a phone', () => {
  it('links the phone straight to the scanner, as a QR code a phone camera can read', () => {
    const link = phoneScanLink('https://kaiwriter.kainoter.com/');
    expect(link).toBe('https://kaiwriter.kainoter.com/app?view=scans&scan=1');
    const q = qrcode(0, 'M'); q.addData(link); q.make();
    expect(q.getModuleCount()).toBeGreaterThanOrEqual(21);
    expect(q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })).toMatch(/^<svg[\s\S]*<\/svg>$/);
  });
});

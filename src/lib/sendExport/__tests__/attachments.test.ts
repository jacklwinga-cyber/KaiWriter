import { describe, expect, it } from 'vitest';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
// The test browser's Blob cannot read its bytes back; the real one can.
Object.assign(globalThis, { Blob: NodeBlob, File: NodeFile });
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { checkFile, collectDocumentPictures, emailDraftLink, formatSize, pictureBlob, picturesToPdf, safeFileName, uniqueNames, zipFiles } from '../attachments';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAFElEQVR4nGM8ISfHAANMDEgAhQMAJtoBCkAAOw8AAAAASUVORK5CYII=';
const JPG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAADAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDkKKKK8U/TD//Z';
const bytes = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const file = (data: BlobPart, name: string, type = '') => new File([data], name, { type });

describe('Send & Export: finding pictures', () => {
  it('lists every picture once, in order, from nested tables and groups', () => {
    const state = { root: { children: [
      { type: 'paragraph', children: [{ type: 'image', src: 'data:a', altText: 'Kitchen', caption: 'Before' }] },
      { type: 'table', children: [{ type: 'tablerow', children: [{ type: 'tablecell', children: [{ type: 'paragraph', children: [{ type: 'image', src: 'data:b', altText: '' }, { type: 'image', src: 'data:a' }] }] }] }] },
    ] } };
    expect(collectDocumentPictures(state)).toEqual([
      { index: 1, src: 'data:a', altText: 'Kitchen', caption: 'Before' },
      { index: 2, src: 'data:b', altText: '', caption: '' },
    ]);
  });
});

describe('Send & Export: file names', () => {
  it('removes characters mail programs and Windows refuse, and keeps the extension', () => {
    expect(safeFileName('Invoice: INV/2026*0418?', 'pdf')).toBe('Invoice - INV-2026-0418-.pdf');
    expect(safeFileName('  report.docx ', 'docx')).toBe('report.docx');
    expect(safeFileName('CON', 'pdf')).toBe('Document.pdf');
    expect(safeFileName('', 'zip')).toBe('Document.zip');
    expect(safeFileName('a\u0000b', 'jpg')).toBe('a-b.jpg');
  });
  it('numbers repeated names the way file managers do', () => {
    expect(uniqueNames(['Photo.jpg', 'photo.jpg', 'Photo.jpg', 'Plan.pdf'])).toEqual(['Photo.jpg', 'photo (2).jpg', 'Photo (3).jpg', 'Plan.pdf']);
  });
});

describe('Send & Export: pictures in one PDF', () => {
  it('makes one page per picture, landscape for wide pictures, and the PDF passes its check', async () => {
    const pdfBlob = await picturesToPdf([
      { bytes: bytes(PNG), type: 'image/png', caption: 'Kitchen — before (floor 2) 😀' },
      { bytes: bytes(JPG), type: 'image/jpeg' },
    ], 'Site photos');
    const pdf = await PDFDocument.load(new Uint8Array(await pdfBlob.arrayBuffer()));
    expect(pdf.getPageCount()).toBe(2);
    const { width, height } = pdf.getPage(0).getSize();
    expect(width).toBeGreaterThan(height);
    expect(pdf.getTitle()).toBe('Site photos');
    expect(await checkFile(file(pdfBlob, 'photos.pdf', 'application/pdf'))).toEqual({ ok: true, pages: 2 });
  });
  it('refuses an empty selection', async () => {
    await expect(picturesToPdf([], 'x')).rejects.toThrow('Choose at least one picture');
  });
});

describe('Send & Export: ZIP and checks', () => {
  it('packs files that unpack byte for byte', async () => {
    const zip = await zipFiles([file(bytes(PNG), 'a.png', 'image/png'), file('hello', 'notes.txt')]);
    const back = await JSZip.loadAsync(await zip.arrayBuffer());
    expect(Object.keys(back.files).sort()).toEqual(['a.png', 'notes.txt']);
    expect(await back.file('a.png')!.async('uint8array')).toEqual(bytes(PNG));
    expect(await checkFile(file(zip, 'all.zip'))).toEqual({ ok: true, entries: 2 });
  });
  it('accepts a real Word file and rejects damaged ones', async () => {
    const docx = new JSZip();
    docx.file('[Content_Types].xml', '<Types/>');
    docx.file('word/document.xml', '<w:document><w:body/></w:document>');
    expect(await checkFile(file(await docx.generateAsync({ type: 'blob' }), 'a.docx'))).toEqual({ ok: true });
    const missing = new JSZip(); missing.file('x.txt', 'x');
    expect((await checkFile(file(await missing.generateAsync({ type: 'blob' }), 'a.docx'))).ok).toBe(false);
    expect((await checkFile(file('not a pdf', 'a.pdf'))).error).toBe('This is not a valid PDF.');
    expect((await checkFile(file('', 'a.pdf'))).error).toBe('The file is empty.');
    expect((await checkFile(file('%PDF-1.7 broken', 'a.pdf'))).ok).toBe(false);
  });
  it('recognises picture files by their contents', async () => {
    expect(await checkFile(file(bytes(JPG), 'p.jpg', 'image/jpeg'))).toEqual({ ok: true });
    expect((await checkFile(file('GIF? no', 'p.png', 'image/png'))).ok).toBe(false);
  });
});

describe('Send & Export: helpers', () => {
  it('reads data URLs into blobs with their type', async () => {
    const blob = await pictureBlob(`data:image/png;base64,${PNG}`);
    expect(blob.type).toBe('image/png');
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes(PNG));
  });
  it('writes sizes people read', () => {
    expect(formatSize(900)).toBe('900 bytes');
    expect(formatSize(150_000)).toBe('146 KB');
    expect(formatSize(3_500_000)).toBe('3.3 MB');
    expect(formatSize(30_000_000)).toBe('29 MB');
  });
  it('starts an email that names the files but claims nothing is attached', () => {
    const link = emailDraftLink('Kitchen quote', ['Quote.pdf', 'Photos.zip']);
    expect(link.startsWith('mailto:?subject=Kitchen%20quote&body=')).toBe(true);
    expect(decodeURIComponent(link.split('body=')[1])).toContain('• Quote.pdf\n• Photos.zip');
    expect(link).not.toMatch(/attach=|attachment=/i);
  });
});

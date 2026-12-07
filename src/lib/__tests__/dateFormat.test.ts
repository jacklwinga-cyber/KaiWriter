import { describe, expect, it } from 'vitest';
import { formatWordDate, normalizeDatePicture, showsTime } from '../dateFormat';

const when = new Date(2026, 11, 6, 7, 5, 9); // Sunday 6 December 2026, 07:05:09

describe('Word date-time pictures', () => {
  it('formats dates as Word does', () => {
    expect(formatWordDate(when, 'M/d/yyyy')).toBe('12/6/2026');
    expect(formatWordDate(when, 'dddd, MMMM d, yyyy')).toBe('Sunday, December 6, 2026');
    expect(formatWordDate(when, 'd-MMM-yy')).toBe('6-Dec-26');
    expect(formatWordDate(when, 'yyyy-MM-dd')).toBe('2026-12-06');
    expect(formatWordDate(when, 'MMM. d, yy')).toBe('Dec. 6, 26');
    expect(formatWordDate(when, 'h:mm:ss AM/PM')).toBe('7:05:09 AM');
    expect(formatWordDate(new Date(2026, 0, 1, 15, 0), 'HH:mm hh:mm am/pm')).toBe('15:00 03:00 pm');
    expect(formatWordDate(when, "'Day' d")).toBe('Day 6');
  });

  it('checks pictures and tells times apart', () => {
    expect(normalizeDatePicture('dddd, MMMM d')).toBe('dddd, MMMM d');
    expect(normalizeDatePicture('<script>')).toBe('dd/MM/yyyy');
    expect(normalizeDatePicture(3)).toBe('dd/MM/yyyy');
    expect(showsTime('MMMM d, yyyy')).toBe(false);
    expect(showsTime('h:mm AM/PM')).toBe(true);
  });
});

describe('date fields in Word files', () => {
  it('exports a DATE field and reads it back', async () => {
    const JSZip = (await import('jszip')).default;
    const { lexicalToDocxBlob } = await import('../exportDocx');
    const { importDocumentFile } = await import('../importDocument');
    const { markReferenceFields } = await import('../docxReferenceImport');
    const doc = { root: { type: 'root', version: 1, format: '', indent: 0, direction: null, children: [
      { type: 'paragraph', version: 1, format: '', indent: 0, direction: null, children: [{ type: 'text', text: 'Today: ', format: 0, version: 1 }, { type: 'date-field', version: 1, format: 'MMMM d, yyyy' }] },
    ] } };
    const zip = await JSZip.loadAsync(await lexicalToDocxBlob(doc, 'Date'));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('w:instr="DATE \\@ &quot;MMMM d, yyyy&quot;"');
    const { content } = await importDocumentFile(new File([await zip.generateAsync({ type: 'arraybuffer' })], 'd.docx'));
    expect(content).toContain('"type":"date-field"');
    expect(content).toContain('"format":"MMMM d, yyyy"');
    // Word's own TIME field, as a complex field.
    const r = (inner: string) => `<w:r>${inner}</w:r>`;
    const marked = markReferenceFields(`<w:body><w:p>${r('<w:fldChar w:fldCharType="begin"/>')}${r('<w:instrText> TIME \\@ "HH:mm" </w:instrText>')}${r('<w:fldChar w:fldCharType="separate"/>')}${r('<w:t>09:30</w:t>')}${r('<w:fldChar w:fldCharType="end"/>')}</w:p></w:body>`);
    expect(marked).toContain('KWR|date|HH%3Amm|09%3A30');
  });
});

describe('UK dates by default', async () => {
  const { DATE_FORMATS, formatDate, formatDateTime } = await import('../dateFormat');
  it('uses day/month/year and a 24-hour clock', () => {
    const when = new Date(2026, 11, 6, 14, 5, 9);
    expect(DATE_FORMATS[0]).toBe('dd/MM/yyyy');
    expect(formatDate(when)).toBe('06/12/2026');
    expect(formatDateTime(when)).toBe('06/12/2026 14:05');
    expect(formatDate(new Date(2026, 0, 31))).toBe('31/01/2026');
  });
});

/**
 * A KaiWriter Word export opened by a separate program (Phase 13.2): LibreOffice Writer opens the
 * .docx and prints it to PDF, and the PDF is read back. This checks that another office program
 * can open the file and shows its text, table and photos, not only that a file was written.
 * Microsoft Word, Pages and Preview are not available here; see docs/KAIWRITER_RELIABILITY.md.
 * Skipped where LibreOffice or poppler (pdftotext, pdfimages) is not installed.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { lexicalToDocxBlob } from '../exportDocx';

const has = (cmd: string, args: string[]) => { try { execFileSync(cmd, args, { stdio: 'ignore', timeout: 60_000 }); return true; } catch { return false; } };
const READY = has('soffice', ['--version']) && has('pdftotext', ['-v']) && has('pdfimages', ['-v']);

/** A real, solid-colour PNG photo stand-in, so LibreOffice has an actual picture to decode. */
function png(width: number, height: number, [r, g, b]: [number, number, number]): string {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf: Buffer) => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.alloc(1 + width * 3); for (let x = 0; x < width; x++) { row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b; }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const file = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${file.toString('base64')}`;
}

const text = (t: string) => ({ type: 'text', text: t, format: 0 });
const para = (t: string) => ({ type: 'paragraph', children: [text(t)] });
const cell = (t: string) => ({ type: 'tablecell', children: [para(t)] });
const photo = (alt: string, colour: [number, number, number]) => ({ type: 'paragraph', children: [{ type: 'image', src: png(160, 120, colour), altText: alt, width: 240, height: 180 }] });

describe.skipIf(!READY)('a KaiWriter Word file opened in LibreOffice Writer', () => {
  it('shows the text, the table, the photos and the branded header, with the name printed once', async () => {
    const root = { type: 'root', children: [
      { type: 'heading', tag: 'h1', children: [text('Rewire quotation 2026-118')] },
      para('Dear Mrs Patel, thank you for letting us survey the kitchen on 12/01/2027.'),
      { type: 'table', children: [
        { type: 'tablerow', children: [cell('Item'), cell('Qty'), cell('Price')] },
        { type: 'tablerow', children: [cell('Consumer unit'), cell('1'), cell('£480.00')] },
        { type: 'tablerow', children: [cell('Double socket'), cell('6'), cell('£210.00')] },
      ] },
      para('Photos from the survey:'),
      photo('Old fuse board', [200, 60, 40]), photo('Kitchen wall', [40, 120, 200]), photo('Meter position', [60, 160, 80]),
      para('Total £690.00. Yours sincerely, Harbour Electrical'),
    ] };
    const branding = { companyName: 'Harbour Electrical', headerText: '4 Quay Street, Bristol', logoDataUrl: png(300, 80, [20, 40, 90]), logoIncludesName: true };
    const dir = mkdtempSync(join(tmpdir(), 'kw-lo-'));
    const file = join(dir, 'quote.docx');
    const blob = await lexicalToDocxBlob({ root }, 'Quote', branding);
    const bytes = await new Promise<ArrayBuffer>((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result as ArrayBuffer); r.readAsArrayBuffer(blob); });
    writeFileSync(file, Buffer.from(bytes));
    execFileSync('soffice', ['--headless', `-env:UserInstallation=file://${dir}/profile`, '--convert-to', 'pdf', '--outdir', dir, file], { timeout: 180_000, stdio: 'pipe' });
    const pdf = join(dir, 'quote.pdf');
    const words = execFileSync('pdftotext', ['-layout', pdf, '-']).toString();
    for (const w of ['Rewire quotation 2026-118', 'Mrs Patel', '12/01/2027', 'Consumer unit', '£480.00', 'Double socket', '£690.00', 'Photos from the survey', '4 Quay Street, Bristol']) expect(words).toContain(w);
    // The logo spells the name, so the header does not print it again; the closing line still has it once.
    expect(words.match(/Harbour Electrical/g)?.length).toBe(1);
    const images = execFileSync('pdfimages', ['-list', pdf]).toString().trim().split('\n').slice(2);
    expect(images.length).toBe(4); // three photos and the header logo
    expect(readFileSync(pdf).length).toBeGreaterThan(1000);
  }, 240_000);
});

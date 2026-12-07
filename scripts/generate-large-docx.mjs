/**
 * A large Word document for performance checks: about 200 pages of text with
 * headings, lists and 100 pictures (each a different 480×320 PNG, about 55 KB).
 *
 *   node scripts/generate-large-docx.mjs [out.docx]
 *
 * The file is not committed (it is several MB); docs/KAIWRITER_WORD_PARITY_PROGRESS.md
 * records the timings measured with it.
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Document, HeadingLevel, ImageRun, Packer, Paragraph, TextRun } from 'docx';

function crc32(buf) {
  const table = crc32.table ??= Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
/** A gradient with some deterministic grain, so each picture is different and compresses like a real one. */
function png(width, height, seed) {
  let s = seed * 2654435761 >>> 0;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 1; // "Sub" filter: gradients then compress like a photo would
    for (let x = 0; x < width; x++) {
      const o = y * (width * 3 + 1) + 1 + x * 3;
      const grain = rand() < 0.1 ? Math.floor(rand() * 32) : 0;
      raw[o] = (x * 255 / width + seed * 37 + grain) & 255;
      raw[o + 1] = (y * 255 / height + seed * 11 + grain) & 255;
      raw[o + 2] = ((x + y) * 128 / width + seed * 53) & 255;
    }
    const row = y * (width * 3 + 1) + 1;
    for (let i = width * 3 - 1; i >= 3; i--) raw[row + i] = (raw[row + i] - raw[row + i - 3]) & 255;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const WORDS = 'the quick brown fox jumps over a lazy dog while writers draft reports letters essays and notes across many long pages of careful prose about history science travel and design'.split(' ');
let w = 0;
const sentence = (n) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(WORDS[(w = (w * 7 + 3) % WORDS.length)]);
  const text = out.join(' ');
  return text[0].toUpperCase() + text.slice(1) + '.';
};
const paragraph = () => Array.from({ length: 6 }, (_, i) => sentence(10 + ((w + i) % 9))).join(' ');

const children = [];
let pictures = 0;
for (let section = 1; section <= 120; section++) {
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(`Chapter ${section}`)] }));
  for (let i = 0; i < 4; i++) children.push(new Paragraph({ children: [new TextRun(paragraph())] }));
  if (section <= 100) children.push(new Paragraph({
    children: [new ImageRun({ type: 'png', data: png(480, 320, section), transformation: { width: 360, height: 240 }, altText: { name: `Figure ${section}`, description: `Figure ${section}`, title: `Figure ${section}` } })],
  }));
  if (section <= 100) pictures += 1;
  children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(`Details of chapter ${section}`)] }));
  for (let i = 0; i < 3; i++) children.push(new Paragraph({ children: [new TextRun(paragraph())] }));
  for (let i = 0; i < 4; i++) children.push(new Paragraph({ bullet: { level: 0 }, children: [new TextRun(sentence(12))] }));
  for (let i = 0; i < 3; i++) children.push(new Paragraph({ children: [new TextRun(paragraph())] }));
}

const out = process.argv[2] ?? 'large-200-pages.docx';
const buffer = await Packer.toBuffer(new Document({ sections: [{ children }] }));
writeFileSync(out, buffer);
console.log(`${out}: ${(buffer.length / 1024 / 1024).toFixed(1)} MB, ${pictures} pictures`);

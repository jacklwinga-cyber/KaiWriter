import { describe, expect, it } from 'vitest';
import { fitOnPage, looksLikePicture, readTiffPictures } from '../imageImport';

type Entry = [tag: number, type: number, values: number[]];

/** Builds a little-endian TIFF with the given IFDs (IFD 0 first, the rest reachable through SubIFDs). */
function tiff(ifds: Entry[][], payloads: Uint8Array[], littleEndian = true): ArrayBuffer {
  const size = (e: Entry) => (e[1] === 3 ? 2 : 4) * e[2].length;
  const ifdBytes = (entries: Entry[]) => 2 + entries.length * 12 + 4 + entries.reduce((n, e) => n + (size(e) > 4 ? size(e) : 0), 0);
  const ifdAt: number[] = [];
  let at = 8;
  for (const ifd of ifds) { ifdAt.push(at); at += ifdBytes(ifd); }
  const payloadAt: number[] = [];
  for (const p of payloads) { payloadAt.push(at); at += p.length; }
  const buf = new ArrayBuffer(at);
  const v = new DataView(buf);
  v.setUint16(0, littleEndian ? 0x4949 : 0x4d4d);
  v.setUint16(2, 42, littleEndian);
  v.setUint32(4, ifdAt[0], littleEndian);
  // Placeholders: -1 = offset of IFD n, -100-n = offset of payload n.
  const resolve = (x: number) => (x <= -100 ? payloadAt[-100 - x] : x < 0 ? ifdAt[-1 - x] : x);
  ifds.forEach((entries, n) => {
    let p = ifdAt[n];
    let extra = p + 2 + entries.length * 12 + 4;
    v.setUint16(p, entries.length, littleEndian); p += 2;
    for (const [tag, type, values] of entries) {
      v.setUint16(p, tag, littleEndian); v.setUint16(p + 2, type, littleEndian); v.setUint32(p + 4, values.length, littleEndian);
      const write = (o: number, x: number) => (type === 3 ? v.setUint16(o, resolve(x), littleEndian) : v.setUint32(o, resolve(x), littleEndian));
      if (size([tag, type, values]) <= 4) values.forEach((x, i) => write(p + 8 + i * (type === 3 ? 2 : 4), x));
      else { v.setUint32(p + 8, extra, littleEndian); values.forEach((x, i) => write(extra + i * (type === 3 ? 2 : 4), x)); extra += size([tag, type, values]); }
      p += 12;
    }
    v.setUint32(p, 0, littleEndian);
  });
  payloads.forEach((pl, i) => new Uint8Array(buf, payloadAt[i], pl.length).set(pl));
  return buf;
}

const SHORT = 3, LONG = 4;

describe('readTiffPictures (DNG previews)', () => {
  it('finds the full-size JPEG preview, the thumbnail and the orientation, and skips raw sensor data', () => {
    const thumb = new Uint8Array(4 * 3 * 3).fill(200);
    const raw = new Uint8Array(64).fill(7);
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const buf = tiff([
      // IFD0: thumbnail (uncompressed RGB), orientation 6, two SubIFDs
      [[256, SHORT, [4]], [257, SHORT, [3]], [258, SHORT, [8, 8, 8]], [259, SHORT, [1]], [262, SHORT, [2]], [273, LONG, [-100]],
        [274, SHORT, [6]], [277, SHORT, [3]], [279, LONG, [thumb.length]], [330, LONG, [-2, -3]]],
      // Raw CFA sensor data (lossless JPEG) — not a picture a browser can show
      [[256, LONG, [4000]], [257, LONG, [3000]], [259, SHORT, [7]], [262, SHORT, [32803]], [273, LONG, [-101]], [279, LONG, [raw.length]]],
      // Full-size JPEG preview
      [[256, LONG, [4000]], [257, LONG, [3000]], [259, SHORT, [7]], [262, SHORT, [6]], [273, LONG, [-102]], [279, LONG, [jpeg.length]]],
    ], [thumb, raw, jpeg]);
    const info = readTiffPictures(buf)!;
    expect(info.orientation).toBe(6);
    expect(info.pictures.map((p) => [p.kind, p.width, p.height])).toEqual([['jpeg', 4000, 3000], ['rgb', 4, 3]]);
    const preview = info.pictures[0];
    expect([...new Uint8Array(buf, preview.offset, preview.length)]).toEqual([...jpeg]);
  });

  it('reads big-endian files and the old JPEG pointer, and offers JPEG XL previews', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 0xff, 0xd9]);
    const jxl = new Uint8Array([0xff, 0x0a, 9]);
    const buf = tiff([
      [[256, SHORT, [160]], [257, SHORT, [120]], [513, LONG, [-100]], [514, LONG, [jpeg.length]], [330, LONG, [-2]]],
      [[256, LONG, [5712]], [257, LONG, [4284]], [259, SHORT, [52546]], [262, SHORT, [2]], [273, LONG, [-101]], [279, LONG, [jxl.length]]],
    ], [jpeg, jxl], false);
    const info = readTiffPictures(buf)!;
    expect(info.orientation).toBe(1);
    expect(info.pictures.map((p) => p.kind)).toEqual(['jxl', 'jpeg']);
  });

  it('is not fooled by files that are not TIFF or that point outside themselves', () => {
    expect(readTiffPictures(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]).buffer)).toBeNull();
    const broken = tiff([[[256, SHORT, [10]], [257, SHORT, [10]], [513, LONG, [999999]], [514, LONG, [50]]]], []);
    expect(readTiffPictures(broken)!.pictures).toEqual([]);
    // An IFD that links to itself must not loop forever.
    const loop = new DataView(new ArrayBuffer(26));
    loop.setUint16(0, 0x4949); loop.setUint16(2, 42, true); loop.setUint32(4, 8, true); loop.setUint16(8, 1, true);
    loop.setUint32(22, 8, true);
    expect(readTiffPictures(loop.buffer)!.pictures).toEqual([]);
  });
});

describe('picture helpers', () => {
  it('recognises camera files the browser gives no type for', () => {
    expect(looksLikePicture({ name: 'IMG_4127.DNG', type: '' })).toBe(true);
    expect(looksLikePicture({ name: 'photo.HEIC', type: '' })).toBe(true);
    expect(looksLikePicture({ name: 'notes.docx', type: '' })).toBe(false);
  });
  it('fits a large photo to the page width', () => {
    expect(fitOnPage(4000, 3000)).toEqual({ width: 600, height: 450 });
    expect(fitOnPage(300, 200)).toEqual({ width: 300, height: 200 });
    expect(fitOnPage(3024, 4032)).toEqual({ width: 465, height: 620 });
  });
});

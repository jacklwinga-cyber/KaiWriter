/**
 * A tiny TrueType font for the invisible text layer of exported PDFs.
 *
 * The visible page is a picture, so the text layer never draws anything; it only has to
 * tell PDF readers which characters sit where, so text can be selected, searched and
 * copied. For scripts the bundled fonts don't cover (Chinese, Japanese, Korean, Arabic,
 * Hebrew, Thai, Indic scripts and so on), this builds a font in memory with one empty,
 * square glyph for each character the document uses. It is a few kilobytes instead of the
 * many megabytes a real CJK font would cost, and needs no download.
 */

/** Format 4 cmap subtables are limited to 64 KB, about 8,000 separate ranges; stay well below. */
export const MAX_TEXT_FONT_CHARACTERS = 6000;

class Writer {
  private bytes: number[] = [];
  u8(v: number) { this.bytes.push(v & 0xff); return this; }
  u16(v: number) { return this.u8(v >> 8).u8(v); }
  i16(v: number) { return this.u16(v < 0 ? v + 0x10000 : v); }
  u32(v: number) { return this.u16(Math.floor(v / 0x10000) & 0xffff).u16(v & 0xffff); }
  raw(list: ArrayLike<number>) { for (let i = 0; i < list.length; i++) this.u8(list[i]); return this; }
  zeros(n: number) { for (let i = 0; i < n; i++) this.u8(0); return this; }
  get length() { return this.bytes.length; }
  done() { return Uint8Array.from(this.bytes); }
}

function checksum(data: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum = (sum + ((data[i] << 24) >>> 0) + ((data[i + 1] ?? 0) << 16) + ((data[i + 2] ?? 0) << 8) + (data[i + 3] ?? 0)) >>> 0;
  }
  return sum;
}

function cmapTable(codes: number[]): Uint8Array {
  // One segment per run of consecutive code points; glyph ids follow code order, so a run
  // maps with a single delta. The required final segment maps 0xFFFF to glyph 0.
  const segments: Array<[start: number, end: number, glyph: number]> = [];
  codes.forEach((code, index) => {
    const last = segments[segments.length - 1];
    if (last && last[1] === code - 1) last[1] = code;
    else segments.push([code, code, index + 1]);
  });
  segments.push([0xffff, 0xffff, 0]);
  const count = segments.length;
  const searchRange = 2 ** Math.floor(Math.log2(count)) * 2;
  const sub = new Writer().u16(4).u16(16 + count * 8).u16(0).u16(count * 2).u16(searchRange).u16(Math.log2(searchRange / 2)).u16(count * 2 - searchRange);
  for (const [, end] of segments) sub.u16(end);
  sub.u16(0);
  for (const [start] of segments) sub.u16(start);
  for (const [start, , glyph] of segments) sub.u16(start === 0xffff ? 1 : (glyph - start + 0x10000) & 0xffff);
  for (let i = 0; i < count; i++) sub.u16(0);
  return new Writer().u16(0).u16(1).u16(3).u16(1).u32(12).raw(sub.done()).done();
}

function nameTable(family: string): Uint8Array {
  const records: Array<[id: number, text: string]> = [[1, family], [2, 'Regular'], [4, family], [6, family]];
  const strings = records.map(([, text]) => { const w = new Writer(); for (const ch of text) w.u16(ch.charCodeAt(0)); return w.done(); });
  const w = new Writer().u16(0).u16(records.length).u16(6 + records.length * 12);
  let offset = 0;
  records.forEach(([id], i) => { w.u16(3).u16(1).u16(0x409).u16(id).u16(strings[i].length).u16(offset); offset += strings[i].length; });
  strings.forEach((s) => w.raw(s));
  return w.done();
}

/** The characters (Basic Multilingual Plane only) a font must map, sorted and de-duplicated. */
export function textFontCharacters(texts: Iterable<string>): number[] {
  const codes = new Set<number>();
  for (const text of texts) for (const ch of text) { const c = ch.codePointAt(0)!; if (c >= 0x20 && c < 0xfffe && !(c >= 0xd800 && c < 0xe000)) codes.add(c); }
  return [...codes].sort((a, b) => a - b).slice(0, MAX_TEXT_FONT_CHARACTERS);
}

/** Builds the font. Every character is 1 em wide, so a line's width is scaled to fit afterwards. */
export function buildTextLayerFont(codes: number[], family = 'KaiWriterText'): Uint8Array {
  const glyphs = codes.length + 1;
  const em = 1000;
  const head = new Writer().u32(0x10000).u32(0x10000).u32(0).u32(0x5f0f3cf5).u16(0x000b).u16(em).zeros(16)
    .i16(0).i16(-200).i16(em).i16(800).u16(0).u16(8).i16(2).i16(1).i16(0).done();
  const hhea = new Writer().u32(0x10000).i16(800).i16(-200).i16(0).u16(em).i16(0).i16(0).i16(em).i16(1).i16(0).i16(0).zeros(8).i16(0).u16(glyphs).done();
  const maxp = new Writer().u32(0x10000).u16(glyphs).u16(0).u16(0).u16(0).u16(0).u16(2).zeros(16).done();
  const hmtx = new Writer(); for (let i = 0; i < glyphs; i++) hmtx.u16(em).i16(0);
  // Glyph 0 (.notdef) is an outline with no contours; every other glyph is empty.
  const glyf = new Writer().i16(0).i16(0).i16(0).i16(0).i16(0).u16(0).done();
  const loca = new Writer().u32(0); for (let i = 0; i < glyphs; i++) loca.u32(glyf.length);
  const post = new Writer().u32(0x30000).u32(0).i16(-100).i16(50).u32(0).zeros(16).done();
  const os2 = new Writer().u16(4).i16(em).u16(400).u16(5).u16(0).zeros(20).i16(0).zeros(10).zeros(16).raw([75, 65, 73, 87])
    .u16(0x40).u16(codes[0] ?? 0x20).u16(codes[codes.length - 1] ?? 0x20).i16(800).i16(-200).i16(0).u16(800).u16(200)
    .u32(0).u32(0).i16(500).i16(700).u16(0).u16(0x20).u16(1).done();
  const tables: Array<[string, Uint8Array]> = [
    ['OS/2', os2], ['cmap', cmapTable(codes)], ['glyf', glyf], ['head', head], ['hhea', hhea],
    ['hmtx', hmtx.done()], ['loca', loca.done()], ['maxp', maxp], ['name', nameTable(family)], ['post', post],
  ];
  const n = tables.length;
  const searchRange = 2 ** Math.floor(Math.log2(n)) * 16;
  const out = new Writer().u32(0x10000).u16(n).u16(searchRange).u16(Math.log2(searchRange / 16)).u16(n * 16 - searchRange);
  let offset = 12 + n * 16;
  for (const [tag, data] of tables) {
    out.raw(Array.from(tag, (c) => c.charCodeAt(0))).u32(checksum(data)).u32(offset).u32(data.length);
    offset += (data.length + 3) & ~3;
  }
  for (const [, data] of tables) { out.raw(data); out.zeros(((data.length + 3) & ~3) - data.length); }
  const font = out.done();
  // head.checkSumAdjustment makes the whole file sum to the magic number.
  const headOffset = 12 + n * 16 + tables.slice(0, 3).reduce((sum, [, d]) => sum + ((d.length + 3) & ~3), 0);
  const adjust = (0xb1b0afba - checksum(font)) >>> 0;
  new DataView(font.buffer).setUint32(headOffset + 8, adjust);
  return font;
}

import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFArray, PDFDict, PDFRawStream } from 'pdf-lib';
import { deltaE, iccConverter, imageTable, parseIcc, srgbToLab } from '../design/icc';
import { newDesign, makeShape } from '../design/model';

const microProfile = async () => new Uint8Array(await readFile('node_modules/pdfjs-dist/iccs/CGATS001Compat-v2-micro.icc'));
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

/** A minimal v4 CMYK printer profile whose only table is an mBA B2A1: CMYK = (1 − L, a, b, 0). */
function syntheticV4(): Uint8Array {
  const tag = new Uint8Array(32 + 36 + 84 + 48);
  const dv = new DataView(tag.buffer);
  tag.set([0x6d, 0x42, 0x41, 0x20], 0); tag[8] = 3; tag[9] = 4;
  dv.setUint32(12, 32); dv.setUint32(24, 68); dv.setUint32(28, 152);
  for (let i = 0; i < 3; i++) tag.set([0x63, 0x75, 0x72, 0x76], 32 + i * 12);
  tag.fill(2, 68, 71); tag[68 + 16] = 2;
  let p = 68 + 20;
  for (let L = 0; L < 2; L++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (const v of [1 - L, a, b, 0]) { dv.setUint16(p, v * 65535); p += 2; }
  for (let i = 0; i < 4; i++) tag.set([0x63, 0x75, 0x72, 0x76], 152 + i * 12);
  const out = new Uint8Array(128 + 4 + 12 + tag.length);
  const h = new DataView(out.buffer);
  h.setUint32(0, out.length); out[8] = 4; out.set([0x70, 0x72, 0x74, 0x72], 12); out.set([0x43, 0x4d, 0x59, 0x4b], 16); out.set([0x4c, 0x61, 0x62, 0x20], 20); out.set([0x61, 0x63, 0x73, 0x70], 36);
  h.setUint32(128, 1); out.set([0x42, 0x32, 0x41, 0x31], 132); h.setUint32(136, 144); h.setUint32(140, tag.length);
  out.set(tag, 144);
  return out;
}

describe('ICC colour engine', () => {
  it('reads a v2 CMYK profile and matches its measurements', async () => {
    const p = parseIcc(await microProfile());
    expect(p.colourSpace).toBe('CMYK');
    const c = iccConverter(p, 'relative');
    expect(c.method).toBe('search');
    expect(c.lab([0, 0, 0, 0])[0]).toBeCloseTo(100, 0);
    expect(c.lab([0, 0, 0, 100])[0]).toBeLessThan(20);
    for (const hex of ['#162C43', '#B68C40', '#E63946', '#2A9D8F', '#808080']) {
      const rgb = hexRgb(hex); const cmyk = c.rgb(rgb);
      expect(deltaE(c.lab(cmyk), srgbToLab(rgb)), hex).toBeLessThan(1.5);
      expect(cmyk.reduce((s, v) => s + v, 0)).toBeLessThanOrEqual(320.5);
    }
    expect(c.rgb([255, 255, 255])).toEqual([0, 0, 0, 0]);
    const black = c.rgb([0, 0, 0]);
    expect(black[3]).toBeGreaterThan(80);
    expect(black.reduce((s, v) => s + v, 0)).toBeLessThanOrEqual(320.5);
    const img = imageTable(c, 9);
    expect(deltaE(c.lab(img(22, 44, 67)), srgbToLab([22, 44, 67]))).toBeLessThan(3);
  });

  it('uses a v4 lutBtoA table when the profile has one', () => {
    const p = parseIcc(syntheticV4());
    const c = iccConverter(p, 'relative');
    expect(c.method).toBe('table');
    const grey = c.rgb([119, 119, 119]); // Lab ≈ 50, 0, 0
    expect(grey[0]).toBeCloseTo(100 - srgbToLab([119, 119, 119])[0], 0);
    expect(grey[3]).toBe(0);
  });

  it('refuses files that are not CMYK printer profiles', () => {
    expect(() => parseIcc(new Uint8Array(200))).toThrow(/not an ICC/);
    const rgb = syntheticV4(); rgb.set([0x52, 0x47, 0x42, 0x20], 16);
    expect(() => parseIcc(rgb)).toThrow(/CMYK output profile/);
  });

  it('embeds the profile in a PDF/X-1a file that still validates', async () => {
    const { exportDesignPdf } = await import('../design/pdfExport');
    const { validatePdfX } = await import('../design/printProduction');
    const d = newDesign('ICC test');
    d.artboards[0].children = [makeShape('rect', { x: -9, y: -9, w: d.artboards[0].w + 18, h: 100 }, '#162C43')];
    const bytes = await microProfile();
    const conv0 = iccConverter(parseIcc(bytes), 'relative');
    const out = await exportDesignPdf(d, [d.artboards[0].id], { colour: 'cmyk', text: 'embed', includeBleed: true, flattenTransparency: true, cmykFor: (hex) => conv0.rgb(hexRgb(hex)), pdfx: { identifier: 'FOGRA39', condition: 'Test press', profile: bytes } }, (t) => t.length * 6);
    const r = { bytes: out };
    expect((await validatePdfX(r.bytes)).ok).toBe(true);
    const doc = await PDFDocument.load(r.bytes);
    const intent = doc.context.lookup((doc.catalog.lookup(PDFName.of('OutputIntents'), PDFArray)).get(0), PDFDict);
    const stream = doc.context.lookup(intent.get(PDFName.of('DestOutputProfile'))) as PDFRawStream;
    expect(stream.dict.get(PDFName.of('N'))?.toString()).toBe('4');
    // The navy fill uses the profile's conversion, not the simple formula.
    const conv = iccConverter(parseIcc(bytes), 'relative').rgb(hexRgb('#162C43'));
    const pako = await import('pako');
    const texts = doc.context.enumerateIndirectObjects().map(([, o]) => o).filter((o): o is PDFRawStream => o instanceof PDFRawStream && !o.dict.get(PDFName.of('N')) && !o.dict.get(PDFName.of('Subtype')))
      .map((o) => { try { return new TextDecoder('latin1').decode(pako.inflate(o.contents)); } catch { return new TextDecoder('latin1').decode(o.contents); } });
    const fills = [...texts.join('\n').matchAll(/([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) k/g)].map((m) => m.slice(1, 5).map(Number));
    expect(fills.some((f) => f.every((v, i) => Math.abs(v - conv[i] / 100) < 0.006))).toBe(true);
  });
});

describe('printing condition from a profile', () => {
  it('recognises the standard conditions by name or target', async () => {
    const { conditionForProfile, resolveOutputIntent } = await import('../design/printProduction');
    expect(conditionForProfile('Coated FOGRA39 (ISO 12647-2:2004)')?.identifier).toBe('FOGRA39');
    expect(conditionForProfile('ISO Coated v2 (ECI)')?.identifier).toBe('FOGRA39');
    expect(conditionForProfile('PSO Coated v3')?.identifier).toBe('FOGRA51');
    expect(conditionForProfile('PSO Uncoated ISO12647 (ECI)')?.identifier).toBe('FOGRA47');
    expect(conditionForProfile('GRACoL2013_CRPC6')?.identifier).toBe('CGATS21-2-CRPC6');
    expect(conditionForProfile('U.S. Web Coated (SWOP) v2')?.identifier).toBe('CGATS TR 001');
    expect(conditionForProfile('Japan Color 2001 Coated')?.identifier).toBe('JC200103');
    expect(conditionForProfile('House press 2026', 'CGATS.17 measurement of FOGRA39 target')?.identifier).toBe('FOGRA39');
    expect(conditionForProfile('uCMY')).toBeNull();
    expect(resolveOutputIntent('custom', { identifier: 'Acme Press 5', condition: '' }, 'acme.icc')).toEqual({ identifier: 'Acme Press 5', condition: 'Printing condition of the profile "acme.icc"', registry: '' });
    expect(resolveOutputIntent('custom', undefined, 'uCMY').identifier).toBe('uCMY');
    expect(resolveOutputIntent('fogra51', undefined, undefined).identifier).toBe('FOGRA51');
  });
  it('reads the profile target tag and names a custom condition in the PDF/X file', async () => {
    const bytes = await microProfile();
    expect(parseIcc(bytes).target).toBeTypeOf('string');
    const { exportDesignPdf } = await import('../design/pdfExport');
    const { resolveOutputIntent, validatePdfX } = await import('../design/printProduction');
    const d = newDesign('Custom condition');
    const out = await exportDesignPdf(d, [d.artboards[0].id], { colour: 'cmyk', text: 'embed', includeBleed: true, flattenTransparency: true, pdfx: { ...resolveOutputIntent('custom', { identifier: 'Acme Press 5', condition: 'Sheet-fed, gloss 150 gsm' }, 'micro'), profile: bytes } }, (t) => t.length * 6);
    const doc = await PDFDocument.load(out);
    const intent = doc.context.lookup((doc.catalog.lookup(PDFName.of('OutputIntents'), PDFArray)).get(0), PDFDict);
    expect(intent.get(PDFName.of('OutputConditionIdentifier'))?.toString()).toBe('(Acme Press 5)');
    expect(intent.get(PDFName.of('RegistryName'))).toBeUndefined();
    expect((await validatePdfX(out)).ok).toBe(true);
    // A name with accents is kept intact.
    const out2 = await exportDesignPdf(d, [d.artboards[0].id], { colour: 'cmyk', text: 'embed', includeBleed: true, flattenTransparency: true, pdfx: { ...resolveOutputIntent('custom', { identifier: 'Druckerei Müller 70', condition: '' }, 'micro'), profile: bytes } }, (t) => t.length * 6);
    const doc2 = await PDFDocument.load(out2);
    const intent2 = doc2.context.lookup((doc2.catalog.lookup(PDFName.of('OutputIntents'), PDFArray)).get(0), PDFDict);
    expect((intent2.lookup(PDFName.of('OutputConditionIdentifier')) as unknown as { decodeText(): string }).decodeText()).toBe('Druckerei Müller 70');
    expect((await validatePdfX(out2)).ok).toBe(true);
  });
});

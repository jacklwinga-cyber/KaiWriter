import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { addNodes, makeImage, makeShape, makeText, newDesign, ARTBOARD_PRESETS, type Design } from '../design/model';
import { exportDesignPdf } from '../design/pdfExport';
import { setFontByteReader, setLocalFontReader } from '../design/fonts';
import { MARKS_SLUG, OUTPUT_CONDITIONS, cmykImageEmbedder, effectivePpi, preflightDesign, printerMarks, rgbaToCmyk, validatePdfX } from '../design/printProduction';
import type { Measure } from '../design/render';

setFontByteReader(async (url) => new Uint8Array(await readFile(resolve(url.split('?')[0].replace(/^\/@fs/, '').replace(/^\/node_modules/, 'node_modules')))));
setLocalFontReader(async () => null);
const measure: Measure = (t, font) => t.length * parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '16') * 0.5;
const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

function card(): Design {
  let d = newDesign('Card', null, ARTBOARD_PRESETS.find((p) => p.id === 'card-uk') ?? ARTBOARD_PRESETS[0]);
  const a = { ...d.artboards[0], bleed: 3 * 72 / 25.4, safe: 5 * 72 / 25.4 };
  d = { ...d, artboards: [a] };
  return addNodes(d, a.id, [
    { ...makeShape('rect', { x: -a.bleed, y: -a.bleed, w: a.w + 2 * a.bleed, h: 30 }, '#162C43'), name: 'Band' },
    { ...makeShape('rect', { x: 0, y: a.h - 20, w: a.w, h: 20 }, '#B68C40'), name: 'Footer bar' },
    { ...makeText('Prowire', { x: 1, y: 40, w: 120, h: 20 }, { fontFamily: 'Arial', fontSize: 14 }), name: 'Name' },
    { ...makeText('tiny', { x: 30, y: 80, w: 60, h: 10 }, { fontSize: 5, colour: '#0A0A14' }), name: 'Tiny' },
    { ...makeImage(PNG_1PX, { x: 60, y: 60, w: 72, h: 72 }, 100, 100, 'Photo'), opacity: 0.5 },
  ]);
}

describe('print production', () => {
  it('measures effective resolution', () => {
    const img = makeImage(PNG_1PX, { x: 0, y: 0, w: 72, h: 36 }, 600, 600, 'x');
    expect(effectivePpi(img)).toBe(1200); // contain: drawn 36 × 36 pt
    expect(effectivePpi({ ...img, fit: 'fill' })).toBe(600);
    expect(effectivePpi({ ...img, fit: 'cover', w: 144, h: 36 })).toBe(300);
  });

  it('flags print problems', () => {
    const d = card();
    const items = preflightDesign(d, [d.artboards[0].id], { colour: 'cmyk', pdfx: true, text: 'embed', includeBleed: true });
    const codes = items.map((i) => i.code);
    expect(codes).toContain('low-res');
    expect(codes).toContain('short-of-bleed');
    expect(codes).toContain('safe-area');
    expect(codes).toContain('small-text');
    expect(codes).toContain('transparency');
    expect(codes).toContain('rich-black-text');
    expect(items.find((i) => i.code === 'short-of-bleed')!.message).toContain('Footer bar');
    expect(items.filter((i) => i.code === 'short-of-bleed').some((i) => i.message.includes('Band'))).toBe(false);
  });

  it('converts RGBA to CMYK over white', () => {
    expect([...rgbaToCmyk(new Uint8Array([0, 0, 0, 255, 255, 255, 255, 0]))]).toEqual([0, 0, 0, 255, 0, 0, 0, 0]);
  });

  it('writes a PDF/X-1a file with marks, CMYK images and no transparency, and checks it', async () => {
    const d = card();
    const a = d.artboards[0];
    const flattened: string[] = [];
    const cond = OUTPUT_CONDITIONS[0];
    const bytes = await exportDesignPdf(d, [a.id], {
      colour: 'cmyk', text: 'embed', includeBleed: true, slug: MARKS_SLUG, title: 'Card',
      flattenTransparency: true, onFlatten: (n) => flattened.push(n.name),
      pdfx: { identifier: cond.identifier, condition: cond.condition },
      embedImage: cmykImageEmbedder(async () => ({ width: 2, height: 1, data: new Uint8Array([255, 0, 0, 255, 0, 0, 255, 128]) })),
      decorate: printerMarks({ crop: true, bleed: true, registration: true, colourBars: true, pageInfo: true, fileName: 'card.pdf', date: new Date(2026, 11, 14) }),
    }, measure);
    expect(new TextDecoder().decode(bytes.subarray(0, 8))).toBe('%PDF-1.3');
    expect(flattened).toContain('Photo');
    const check = await validatePdfX(bytes);
    expect(check.failures).toEqual([]);
    expect(check.ok).toBe(true);
    expect(check.checks).toBeGreaterThan(15);
    const page = (await PDFDocument.load(bytes)).getPage(0);
    expect(page.getMediaBox().width).toBeCloseTo(a.w + 2 * (a.bleed + MARKS_SLUG), 1);

    // An ordinary RGB PDF with transparency fails the same checks.
    const plain = await exportDesignPdf(d, [a.id], { colour: 'rgb', text: 'embed', includeBleed: true }, measure);
    const bad = await validatePdfX(plain);
    expect(bad.ok).toBe(false);
    expect(bad.failures.join(' ')).toMatch(/PDF 1\.3|RGB|transparency|output intent/);
  }, 30_000);
});

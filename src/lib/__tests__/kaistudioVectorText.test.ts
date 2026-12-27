import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PDFDocument, PDFRawStream, decodePDFRawStream, PDFArray, PDFRef } from 'pdf-lib';
import { addNodes, makeText, newDesign, type DesignNode, type TextNode } from '../design/model';
import type { Measure } from '../design/render';
import { exportDesignPdf } from '../design/pdfExport';

// A 1×1 PNG for the picture fallback.
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
import { loadFontStack, setFontByteReader, setLocalFontReader, stackMeasure } from '../design/fonts';

const measure: Measure = (text, font) => text.length * (parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '16') * 0.5);
setFontByteReader(async (url) => {
  const clean = url.split('?')[0].replace(/^\/@fs/, '');
  const path = clean.startsWith('/node_modules/') ? resolve(clean.slice(1)) : clean.startsWith('/') && clean.includes('node_modules') ? clean : resolve(clean.replace(/^\//, ''));
  return new Uint8Array(await readFile(path));
});
setLocalFontReader(async () => null);

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const linear = { kind: 'linear' as const, angle: 0, cx: 0.5, cy: 0.5, scale: 1, stops: [{ offset: 0, colour: '#FF0055', opacity: 1 }, { offset: 1, colour: '#2200FF', opacity: 1 }] };

async function exportOne(node: TextNode) {
  let d = newDesign('Vector text');
  d = addNodes(d, d.artboards[0].id, [node as DesignNode]);
  const stack = await loadFontStack('Arial', node.fontWeight, false);
  const m = stackMeasure(new Map([[`${node.fontWeight} ${node.fontSize}px "Arial", sans-serif`, stack]]), measure);
  const rastered: string[] = [], appearance: string[] = [];
  const bytes = await exportDesignPdf(d, [d.artboards[0].id], {
    colour: 'rgb', text: 'embed', includeBleed: false,
    rasteriseNode: async (n) => { rastered.push(n.id); return { png: PNG, box: box(0, 0, 1, 1) }; },
    onAppearance: (_n, how) => appearance.push(how),
  }, m);
  const pdf = await PDFDocument.load(bytes);
  const contents = pdf.getPages()[0].node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map((r) => pdf.context.lookup(r as PDFRef)) : [contents];
  const ops = streams.map((s) => Buffer.from(decodePDFRawStream(s as PDFRawStream).decode()).toString('latin1')).join('\n');
  return { rastered, appearance, ops };
}

describe('KaiStudio PDF: curved, vertical and gradient text are vectors', () => {
  it('draws text along a curve as glyph outlines, not a picture', async () => {
    const t = { ...makeText('Around the world', box(20, 20, 300, 300), { fontFamily: 'Arial', fontSize: 24, colour: '#123456' }), textPath: { kind: 'circle' as const, bend: 0 } } as TextNode;
    const r = await exportOne(t);
    expect(r.rastered).toEqual([]);
    expect(r.appearance).toEqual([]);
    expect(r.ops).not.toMatch(/\bDo\b/);
    expect((r.ops.match(/ c\n/g) ?? []).length).toBeGreaterThan(20);
    expect(r.ops).toMatch(/0\.0706 0\.2039 0\.3373 rg|0\.07\d* 0\.20\d* 0\.33\d* rg/);
  }, 30_000);

  it('draws vertical text as outlines', async () => {
    const t = { ...makeText('KAI', box(20, 20, 40, 200), { fontFamily: 'Arial', fontSize: 28 }), vertical: true } as TextNode;
    const r = await exportOne(t);
    expect(r.rastered).toEqual([]);
    expect(r.ops).not.toMatch(/\bDo\b/);
    expect((r.ops.match(/\nf\n/g) ?? []).length).toBeGreaterThan(1);
    expect((r.ops.match(/ m\n/g) ?? []).length).toBeGreaterThan(3);
  }, 30_000);

  it('clips gradient text to its outlines and paints a vector shading', async () => {
    const t = { ...makeText('Gradient', box(20, 20, 300, 60), { fontFamily: 'Arial', fontSize: 40, fontWeight: 700 }), fillPaint: linear } as TextNode;
    const r = await exportOne(t);
    expect(r.rastered).toEqual([]);
    expect(r.ops).toMatch(/W\s+n/);
    expect(r.ops).toMatch(/\/\S+ sh/);
  }, 30_000);

  it('still uses a picture for see-through or conic gradient text', async () => {
    const seeThrough = { ...linear, stops: [linear.stops[0], { ...linear.stops[1], opacity: 0.4 }] };
    const t = { ...makeText('Fade', box(20, 20, 300, 60), { fontFamily: 'Arial', fontSize: 40 }), fillPaint: seeThrough } as TextNode;
    const r = await exportOne(t);
    expect(r.rastered).toEqual([t.id]);
  }, 30_000);
});

describe('list text in PDFs and outlines', () => {
  it('places each bullet and number in its column and the text after it', async () => {
    const { placeText } = await import('../design/fonts');
    const { listStep } = await import('../design/render');
    const t = makeText('Kitchen\n\tUnits\nBathroom', box(100, 50, 400, 100), { fontFamily: 'Arial', fontSize: 20, list: 'number' });
    const stack = await loadFontStack('Arial', 400, false);
    const runs = placeText(t, stack, measure);
    const text = runs.map((r) => r.text).join('|');
    expect(text).toBe('1.|Kitchen|a.|Units|2.|Bathroom');
    const step = listStep(t);
    const x = Object.fromEntries(runs.map((r) => [r.text, r.x]));
    expect(x['1.']).toBe(100);
    expect(x.Kitchen).toBe(100 + step);
    expect(x['a.']).toBe(100 + step);
    expect(x.Units).toBe(100 + step * 2);
    const { ops } = await exportOne(t);
    expect(ops.length).toBeGreaterThan(0);
  });
});

import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { makeText, newDesign, makeShape, type Design, type TextNode } from '../design/model';
import { nodeSvg, type Measure } from '../design/render';
import { normalizeDesign } from '../design/designStore';
import { contrastRating, defaultPaint, documentColours, harmony, hexToHsv, hsvToHex, paintCss } from '../design/colour';
import { dragGradient, gradientHandles } from '../design/gradientHandles';
import { ringsFromSvgD, pathFromRings } from '../design/geometry';
import { fontLicence, loadFontStack, outlineTextNode, setFontByteReader, setLocalFontReader, textPathPolyline } from '../design/fonts';
import { fitText } from '../../components/design/fitText';
import type { Gradient } from '../design/style';

const measure: Measure = (text, font) => text.length * (parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '16') * 0.5);
setFontByteReader(async (url) => {
  const clean = url.split('?')[0].replace(/^\/@fs/, '');
  const path = clean.startsWith('/node_modules/') ? resolve(clean.slice(1)) : clean.startsWith('/') && clean.includes('node_modules') ? clean : resolve(clean.replace(/^\//, ''));
  return new Uint8Array(await readFile(path));
});
setLocalFontReader(async () => null);

describe('KaiStudio colour tools', () => {
  it('converts HSV both ways and suggests harmonies', () => {
    for (const c of ['#FF0000', '#123456', '#4472C4', '#FFFFFF', '#000000']) expect(hsvToHex(...hexToHsv(c))).toBe(c);
    expect(harmony('#FF0000', 'complementary')).toEqual(['#FF0000', '#00FFFF']);
    expect(harmony('#FF0000', 'triadic')).toEqual(['#FF0000', '#00FF00', '#0000FF']);
    expect(harmony('#4472C4', 'tetradic')).toHaveLength(4);
    expect(contrastRating(21)).toBe('AAA');
    expect(contrastRating(4.6)).toBe('AA');
    expect(contrastRating(3.2)).toBe('AA large');
    expect(contrastRating(1.5)).toBe('Fail');
  });

  it('lists the colours a design uses, most used first', () => {
    const d = newDesign('Colours');
    const a = d.artboards[0];
    const s1 = makeShape('rect', { x: 0, y: 0, w: 10, h: 10 }, '#112233');
    const s2 = makeShape('rect', { x: 0, y: 0, w: 10, h: 10 }, '#112233');
    const s3 = { ...makeShape('ellipse', { x: 0, y: 0, w: 10, h: 10 }, '#445566'), fillPaint: defaultPaint('linear', '#AABBCC') };
    const design: Design = { ...d, artboards: [{ ...a, background: '#FFFFFF', children: [s1, s2, s3] }] };
    const cols = documentColours(design);
    expect(cols[0]).toBe('#112233');
    expect(cols).toEqual(expect.arrayContaining(['#445566', '#AABBCC', '#FFFFFF']));
    expect(paintCss(defaultPaint('radial', '#AABBCC'))).toMatch(/^radial-gradient/);
  });
});

describe('on-canvas gradient handles', () => {
  const lin = defaultPaint('linear', '#FF0000') as Gradient;
  it('puts handles where the gradient starts and ends, and dragging them changes angle and scale', () => {
    const h = gradientHandles({ ...lin, angle: 0, scale: 1 });
    expect(h.map((x) => [x.part, x.u, x.v])).toEqual([['a', 0, 0.5], ['b', 1, 0.5]]);
    const down = dragGradient({ ...lin, angle: 0, scale: 1 }, 'b', 0.5, 1);
    expect(down.angle).toBe(90);
    expect(down.scale).toBe(1);
    const shorter = dragGradient({ ...lin, angle: 0, scale: 1 }, 'b', 0.75, 0.5);
    expect(shorter.scale).toBe(2);
    expect(dragGradient(lin, 'b', 0.9, 0.62, true).angle % 15).toBe(0);
  });
  it('moves the centre and size of radial and conic gradients', () => {
    const rad = defaultPaint('radial', '#00FF00') as Gradient;
    expect(dragGradient(rad, 'c', 0.2, 0.3)).toMatchObject({ cx: 0.2, cy: 0.3 });
    expect(dragGradient(rad, 'r', 0.5 + 0.71 * 2, 0.5).scale).toBe(2);
    const con = defaultPaint('conic', '#0000FF') as Gradient;
    expect(dragGradient(con, 'r', 1, 0.5).angle).toBe(90);
  });
});

describe('KaiStudio typography', () => {
  const base = (p: Partial<TextNode> = {}) => ({ ...makeText('Beyond the horizon', { x: 10, y: 20, w: 200, h: 30 }, { fontSize: 20 }), ...p }) as TextNode;

  it('draws gradient text, text on a curve, round a circle and vertical text, and saves them', () => {
    const grad = nodeSvg(base({ fillPaint: defaultPaint('linear', '#FF0000') }), { measure });
    expect(grad).toMatch(/<linearGradient id="ks-[^"]+-f"/);
    expect(grad).toMatch(/fill="url\(#ks-[^"]+-f\)"/);
    const arc = nodeSvg(base({ textPath: { kind: 'arc', bend: 50 }, align: 'center' }), { measure });
    expect(arc).toMatch(/<path id="ks-[^"]+-tp" d="M10 [\d.]+Q110 -?[\d.]+ 210 [\d.]+"\/>/);
    expect(arc).toContain('startOffset="50%" text-anchor="middle">Beyond the horizon</textPath>');
    const circ = nodeSvg(base({ textPath: { kind: 'circle', bend: 0 }, h: 200 }), { measure });
    expect(circ).toMatch(/d="M[\d.]+ [\d.]+A/);
    const vert = nodeSvg(base({ text: 'AB\nC', vertical: true }), { measure });
    expect((vert.match(/<tspan/g) ?? []).length).toBe(3);
    expect(vert).toContain('text-anchor="middle"');

    const d = newDesign('Type');
    const n = base({ fillPaint: defaultPaint('radial', '#123456'), textPath: { kind: 'custom', bend: 0, points: [{ x: 0, y: 1 }, { x: 1, y: 0, in: { x: 0.5, y: 1 } }] }, vertical: false, autoFit: true });
    const back = normalizeDesign(JSON.parse(JSON.stringify({ ...d, artboards: [{ ...d.artboards[0], children: [n, base({ vertical: true })] }] })))!;
    const [t1, t2] = back.artboards[0].children as TextNode[];
    expect(t1.fillPaint?.kind).toBe('radial');
    expect(t1.textPath).toEqual({ kind: 'custom', bend: 0, points: [{ x: 0, y: 1 }, { x: 1, y: 0, in: { x: 0.5, y: 1 } }], closed: false });
    expect(t1.autoFit).toBe(true);
    expect(t2.vertical).toBe(true);
  });

  it('fits text: auto-fit picks the font size, curved and vertical text size their box', () => {
    const fitted = fitText(base({ autoFit: true, text: 'Hello', w: 100, h: 100 }), measure);
    expect(fitted.h).toBe(100);
    // 'Hello' is 5 × 0.5 em wide, so 40 pt fills the 100 pt width.
    expect(fitted.fontSize).toBeCloseTo(40, 0);
    const arc = fitText(base({ textPath: { kind: 'arc', bend: 100 } }), measure);
    expect(arc.h).toBeCloseTo(20 * 1.25 + 100, 5);
    const vert = fitText(base({ text: 'ABC\nDE', vertical: true, lineHeight: 1.5 }), measure);
    expect(vert.w).toBeCloseTo(2 * 30, 5);
    expect(vert.h).toBeCloseTo(3 * 20, 5);
  });

  it('turns text (straight, curved and vertical) into editable outlines with real glyphs', async () => {
    const stack = await loadFontStack('Inter', 400, false);
    for (const t of [base(), base({ textPath: { kind: 'arc', bend: 60 } }), base({ textPath: { kind: 'circle', bend: 0 }, h: 200 }), base({ text: 'KAI', vertical: true })]) {
      const d = outlineTextNode(t, stack, measure);
      const rings = ringsFromSvgD(d);
      expect(rings.length).toBeGreaterThan(2);
      expect(rings.every((r) => r.closed)).toBe(true);
      const path = pathFromRings(rings, { fill: '#000000', stroke: null, strokeWidth: 0 });
      expect(path?.type).toBe('path');
    }
    // Glyphs follow the curve: the middle of an arched line sits higher than its ends.
    const pts = textPathPolyline(base({ textPath: { kind: 'arc', bend: 60 }, h: 100 }));
    expect(pts[60].y).toBeLessThan(pts[0].y);
  });

  it('parses outline path data, and reads a font licence from its fsType bits', () => {
    const rings = ringsFromSvgD('M0 0L10 0Q10 10 0 10ZM2 2H4V4Z');
    expect(rings).toHaveLength(2);
    expect(rings[0].points[1].out).toBeDefined();
    expect(rings[1].points.map((p) => [p.x, p.y])).toEqual([[2, 2], [4, 2], [4, 4]]);
    expect(fontLicence({ 'OS/2': { fsType: 0 } })).toBe('installable');
    expect(fontLicence({ 'OS/2': { fsType: 2 } })).toBe('restricted');
    expect(fontLicence({ 'OS/2': { fsType: 4 } })).toBe('preview');
    expect(fontLicence({ 'OS/2': { fsType: 8 } })).toBe('editable');
  });
});

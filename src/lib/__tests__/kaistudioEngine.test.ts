import { describe, expect, it } from 'vitest';
import { makePath, makeShape, newDesign, addNodes, groupNodes, type PathNode, type DesignNode } from '../design/model';
import { booleanArea, booleanNodes, flattenPoints, insertAnchor, joinPaths, nodeArea, outlineStroke, reversePath, setAnchorKind, simplifyPath, splitPathAt, freehandPoints } from '../design/geometry';
import { artboardSvg, nodeSvg } from '../design/render';
import { normalizeDesign } from '../design/designStore';
import { newEffect, filterDefs, paintDefs } from '../design/style';

const measure = (t: string) => t.length * 10;
const area = (mp: ReturnType<typeof booleanArea>) => mp.reduce((s, poly) => s + poly.reduce((t, r, i) => {
  let a = 0;
  for (let k = 1; k < r.length; k++) a += r[k - 1][0] * r[k][1] - r[k][0] * r[k - 1][1];
  return t + (i === 0 ? Math.abs(a / 2) : -Math.abs(a / 2));
}, 0), 0);

const sq = (x: number, y: number, s: number) => makeShape('rect', { x, y, w: s, h: s }, '#FF0000');

describe('KaiStudio boolean operations', () => {
  const a = sq(0, 0, 100), b = sq(50, 0, 100);
  it('unite, subtract, intersect and exclude give the right areas', () => {
    expect(area(booleanArea([a, b], 'union'))).toBeCloseTo(15000, 0);
    expect(area(booleanArea([a, b], 'subtract'))).toBeCloseTo(5000, 0);
    expect(area(booleanArea([a, b], 'intersect'))).toBeCloseTo(5000, 0);
    expect(area(booleanArea([a, b], 'exclude'))).toBeCloseTo(10000, 0);
  });
  it('makes an editable compound path with a hole, keeping the bottom object’s paint', () => {
    const outer = sq(0, 0, 100), inner = sq(25, 25, 50);
    const ring = booleanNodes([outer, inner], 'subtract')!;
    expect(ring.type).toBe('path');
    expect(ring.fill).toBe('#FF0000');
    expect(ring.subpaths?.length).toBe(1);
    expect(ring.fillRule).toBe('evenodd');
    expect(area(nodeArea(ring))).toBeCloseTo(7500, 0);
    expect(nodeSvg(ring, { measure })).toContain('fill-rule="evenodd"');
  });
  it('handles curves (ellipse) and rotation', () => {
    const e = makeShape('ellipse', { x: 0, y: 0, w: 100, h: 100 });
    expect(area(nodeArea(e))).toBeCloseTo(Math.PI * 2500, -2);
    const r = { ...sq(0, 0, 100), rotation: 45 };
    expect(area(nodeArea(r))).toBeCloseTo(10000, 0);
  });
});

describe('KaiStudio path editing', () => {
  const line = makePath([{ x: 0, y: 0 }, { x: 0.5, y: 1 }, { x: 1, y: 0 }], false, { x: 0, y: 0, w: 100, h: 100 }, null, '#000000', 4);
  it('splits an open path into two and joins them back', () => {
    const parts = splitPathAt(line, 1);
    expect(parts).toHaveLength(2);
    expect(parts[0].points).toHaveLength(2);
    const joined = joinPaths(parts[0], parts[1])!;
    expect(joined.points).toHaveLength(3);
    expect(joined.x).toBeCloseTo(0); expect(joined.w).toBeCloseTo(100);
  });
  it('opens a closed path at an anchor', () => {
    const tri = { ...line, closed: true };
    const [open] = splitPathAt(tri, 1);
    expect(open.closed).toBe(false);
    expect(open.points).toHaveLength(4);
  });
  it('reverses, inserts (keeping the curve), smooths and corners anchors', () => {
    expect(reversePath(line).points[0]).toEqual({ x: 1, y: 0 });
    const curved = setAnchorKind(line, 1, 'smooth');
    expect(curved.points[1].in && curved.points[1].out).toBeTruthy();
    const before = flattenPoints(curved.points.map((p) => p), false, 0.001);
    const more = insertAnchor(curved, 0);
    expect(more.points).toHaveLength(4);
    const after = flattenPoints(more.points, false, 0.001);
    expect(after[after.length - 1]).toEqual(before[before.length - 1]);
    expect(setAnchorKind(curved, 1, 'corner').points[1]).toEqual({ x: 0.5, y: 1 });
  });
  it('simplifies a dense path and smooths freehand strokes', () => {
    const pts = Array.from({ length: 200 }, (_, i) => ({ x: i / 199, y: 0.5 + 0.0001 * Math.sin(i) }));
    const dense = makePath(pts, false, { x: 0, y: 0, w: 200, h: 10 }, null, '#000000');
    expect(simplifyPath(dense, 1).points.length).toBeLessThan(5);
    const wobbly = Array.from({ length: 100 }, (_, i) => ({ x: i * 2, y: Math.sin(i / 10) * 30 + (i % 2) * 0.3 }));
    const smooth = freehandPoints(wobbly, 1.5);
    expect(smooth.length).toBeLessThan(40);
    expect(smooth[3].in && smooth[3].out).toBeTruthy();
  });
  it('outlines a stroke into a filled shape of the stroke’s width', () => {
    const bar = makePath([{ x: 0, y: 0 }, { x: 1, y: 0 }], false, { x: 0, y: 50, w: 100, h: 1 }, null, '#123456', 10);
    const out = outlineStroke({ ...bar, strokeCap: 'butt' }) as PathNode;
    expect(out.fill).toBe('#123456');
    expect(out.stroke).toBeNull();
    expect(area(nodeArea(out))).toBeCloseTo(1000, -1);
  });
});

describe('KaiStudio rendering', () => {
  it('draws gradients, effects, blend modes, stroke styles and masks as editable SVG', () => {
    const r = { ...sq(0, 0, 100), fillPaint: { kind: 'linear' as const, stops: [{ offset: 0, colour: '#FF0000', opacity: 1 }, { offset: 1, colour: '#0000FF', opacity: 0.5 }], angle: 90, cx: 0.5, cy: 0.5, scale: 1 },
      effects: [newEffect('dropShadow'), newEffect('outerGlow'), newEffect('extrude'), newEffect('reflection')], blend: 'screen' as const,
      stroke: '#000000', strokeWidth: 4, strokeAlign: 'inside' as const, dash: [6, 3], strokeCap: 'butt' as const };
    const svg = nodeSvg(r, { measure });
    expect(svg).toContain('<linearGradient id="ks-');
    expect(svg).toContain('stop-opacity="0.5"');
    expect(svg).toContain('<filter id="ks-');
    expect(svg).toContain('mix-blend-mode:screen');
    expect(svg).toContain('stroke-dasharray="6 3"');
    expect(svg).toContain('clip-path="url(#ks-');
    expect(svg).toContain('scale(1 -1)'); // reflection
    // Ids follow the prefix so thumbnails don't clash with the canvas.
    expect(nodeSvg(r, { measure, idPrefix: 'thumb' })).toContain('id="thumb-');
  });
  it('draws conic gradients and colour fields as patterns, and every effect kind', () => {
    const conic = paintDefs('p', { kind: 'conic', stops: [{ offset: 0, colour: '#FF0000', opacity: 1 }, { offset: 1, colour: '#00FF00', opacity: 1 }], angle: 0, cx: 0.5, cy: 0.5, scale: 1 }, { x: 0, y: 0, w: 10, h: 10 });
    expect(conic.defs).toContain('<pattern');
    const field = paintDefs('f', { kind: 'field', base: '#000000', points: [{ x: 0.2, y: 0.2, colour: '#FF00FF', radius: 0.5 }] }, { x: 0, y: 0, w: 10, h: 10 });
    expect(field.defs).toContain('radialGradient');
    const all = filterDefs('x', (['dropShadow', 'innerShadow', 'outerGlow', 'innerGlow', 'blur', 'bloom', 'bevel', 'metallic', 'glass', 'ambient'] as const).map(newEffect))!;
    expect(all).toContain('feSpecularLighting');
    expect(all).toContain('feComponentTransfer');
    expect(filterDefs('x', [newEffect('blur')], true)).toContain('stdDeviation="2"');
  });
  it('clips a group to its bottom child', () => {
    const d = addNodes(newDesign(), newDesign().artboards[0].id, []);
    const a = d.artboards[0];
    const circle = makeShape('ellipse', { x: 0, y: 0, w: 50, h: 50 });
    const art = sq(0, 0, 100);
    let next = addNodes(d, a.id, [art, circle]);
    const g = groupNodes(next, [circle.id, art.id]);
    next = g.design;
    const group = next.artboards[0].children[0] as DesignNode & { type: 'group' };
    const svg = artboardSvg({ ...next.artboards[0], children: [{ ...group, clip: 'clip' }] }, { measure });
    expect(svg).toContain('<clipPath');
    expect(svg).toContain('<ellipse');
  });
});

describe('KaiStudio project schema', () => {
  it('opens a Design canvas (schema 1) file as schema 2 without losing anything', () => {
    const v1 = { ...newDesign('Old logo'), version: 1 };
    v1.artboards[0].children = [sq(10, 10, 20)];
    const v2 = normalizeDesign(JSON.parse(JSON.stringify(v1)))!;
    expect(v2.version).toBe(2);
    expect(v2.name).toBe('Old logo');
    expect(v2.artboards[0].children[0]).toMatchObject({ type: 'rect', x: 10, fill: '#FF0000' });
  });
  it('keeps gradients, effects, masks, compound paths and labels through save and reopen', () => {
    const d = newDesign();
    const ring = booleanNodes([sq(0, 0, 100), sq(25, 25, 50)], 'subtract')!;
    const styled: DesignNode = { ...ring, fillPaint: { kind: 'radial', stops: [{ offset: 0, colour: '#FFFFFF', opacity: 1 }, { offset: 1, colour: '#000000', opacity: 1 }], angle: 0, cx: 0.3, cy: 0.3, scale: 1.2 },
      effects: [newEffect('bloom')], blend: 'overlay', label: 'violet', strokeJoin: 'bevel', dash: [4, 2] };
    d.artboards[0].children = [{ id: 'g1', name: 'Sky', type: 'group', clip: 'mask', layer: true, collapsed: true, x: 0, y: 0, w: 100, h: 100, rotation: 0, opacity: 1, children: [sq(0, 0, 100), styled] }];
    const back = normalizeDesign(JSON.parse(JSON.stringify(d)))!;
    expect(back.artboards[0].children[0]).toEqual(d.artboards[0].children[0]);
  });
  it('drops unsafe or invalid style values', () => {
    const d = newDesign();
    d.artboards[0].children = [{ ...sq(0, 0, 10), blend: 'evil' as never, fillPaint: { kind: 'linear', stops: [] } as never, effects: [{ kind: 'script' }] as never }];
    const back = normalizeDesign(JSON.parse(JSON.stringify(d)))!;
    const n = back.artboards[0].children[0];
    expect(n.blend).toBeUndefined();
    expect((n as { fillPaint?: unknown }).fillPaint).toBeUndefined();
    expect(n.effects).toBeUndefined();
  });
});

describe('KaiStudio PDF output', () => {
  it('keeps gradients, compound paths, blend modes and clips as vectors, and reports effects it cannot hold', async () => {
    const { exportDesignPdf } = await import('../design/pdfExport');
    const { PDFDocument, PDFName, PDFDict } = await import('pdf-lib');
    const d = newDesign();
    const grad = { kind: 'linear' as const, stops: [{ offset: 0, colour: '#FF0000', opacity: 1 }, { offset: 0.5, colour: '#00FF00', opacity: 1 }, { offset: 1, colour: '#0000FF', opacity: 1 }], angle: 0, cx: 0.5, cy: 0.5, scale: 1 };
    const ring = booleanNodes([sq(0, 0, 100), sq(25, 25, 50)], 'subtract')!;
    const glow = { ...sq(200, 0, 50), effects: [newEffect('outerGlow')] };
    d.artboards[0].children = [{ ...sq(0, 0, 100), fillPaint: grad, blend: 'multiply' }, ring, glow,
      { id: 'cg', name: 'Clip', type: 'group', clip: 'clip', x: 0, y: 0, w: 100, h: 100, rotation: 0, opacity: 1, children: [sq(0, 0, 100), makeShape('ellipse', { x: 0, y: 0, w: 50, h: 50 })] }];
    const seen: string[] = [];
    const bytes = await exportDesignPdf(d, [d.artboards[0].id], { colour: 'rgb', text: 'embed', includeBleed: false, onAppearance: (n, how) => seen.push(`${n.name}:${how}`) }, measure);
    const pdf = await PDFDocument.load(bytes);
    const page = pdf.getPage(0);
    const res = page.node.Resources()!;
    expect(res.lookup(PDFName.of('Shading'), PDFDict).keys().length).toBe(1);
    const content = new TextDecoder().decode(await (async () => { const { decodePDFRawStream } = await import('pdf-lib'); const c = page.node.Contents()!; const arr = 'asArray' in c ? (c as unknown as { asArray(): unknown[] }).asArray() : [c]; return arr.map((r) => decodePDFRawStream(pdf.context.lookup(r as never) as never).decode()).reduce((a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; }, new Uint8Array()); })());
    expect(content).toContain(' sh');
    expect(content).toContain('f*');
    expect(content).toMatch(/\nW\nn\n|W n/);
    expect(seen).toEqual(['Rectangle:simplified']);
    const gs = res.lookup(PDFName.of('ExtGState'), PDFDict);
    expect(gs.keys().some((k) => String(gs.lookup(k, PDFDict).get(PDFName.of('BM'))) === '/Multiply')).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import {
  addNodes, alignNodes, distributeNodes, findNode, groupNodes, makeShape, makeText, makePath, moveNode, newDesign, nodeBounds, reorder,
  resizeNode, rotateNode, snapBox, ungroup, pathData, shapeToPathPoints, cloneNode, ARTBOARD_PRESETS, type Design,
} from '../design/model';
import { artboardSvg, layoutText, type Measure } from '../design/render';
import { normalizeDesign, saveDesign, listSavedDesigns } from '../design/designStore';
import { exportDesignPdf } from '../design/pdfExport';
import { setFontByteReader, setLocalFontReader, loadFontStack, outlineArtboardText, stackMeasure } from '../design/fonts';

const measure: Measure = (text, font) => text.length * (parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '16') * 0.5);
const box = (x: number, y: number, w = 100, h = 50) => ({ x, y, w, h });
function design3(): { d: Design; ids: string[] } {
  let d = newDesign('Test');
  const a = d.artboards[0];
  const ns = [makeShape('rect', box(10, 10)), makeShape('ellipse', box(200, 40)), makeShape('rect', box(400, 100))];
  d = addNodes(d, a.id, ns);
  return { d, ids: ns.map((n) => n.id) };
}

setFontByteReader(async (url) => {
  const clean = url.split('?')[0].replace(/^\/@fs/, '');
  const path = clean.startsWith('/node_modules/') ? resolve(clean.slice(1)) : clean.startsWith('/') && clean.includes('node_modules') ? clean : resolve(clean.replace(/^\//, ''));
  return new Uint8Array(await readFile(path));
});
setLocalFontReader(async () => null);

describe('design model', () => {
  it('aligns, distributes, orders, groups and ungroups', () => {
    const { d, ids } = design3();
    const left = alignNodes(d, ids, 'left');
    expect(ids.map((id) => findNode(left, id)!.node.x)).toEqual([10, 10, 10]);
    const spread = distributeNodes(d, ids, 'h');
    const xs = ids.map((id) => findNode(spread, id)!.node.x);
    expect(xs[1] - (xs[0] + 100)).toBeCloseTo(xs[2] - (xs[1] + 100), 6);
    const front = reorder(d, ids[0], 'front');
    expect(front.artboards[0].children.at(-1)!.id).toBe(ids[0]);
    const g = groupNodes(d, ids.slice(0, 2));
    expect(g.id).toBeTruthy();
    const grp = findNode(g.design, g.id!)!.node;
    expect(nodeBounds(grp)).toEqual({ x: 10, y: 10, w: 290, h: 80 });
    const moved = { ...g.design, artboards: g.design.artboards.map((a) => ({ ...a, children: a.children.map((n) => (n.id === g.id ? moveNode(n, 5, 5) : n)) })) };
    expect(findNode(moved, ids[1])!.node.x).toBe(205);
    const u = ungroup(moved, g.id!);
    expect(u.ids).toEqual(ids.slice(0, 2));
    expect(u.design.artboards[0].children.map((n) => n.id).sort()).toEqual([...ids].sort());
  });

  it('resizes groups proportionally and rotates about the centre', () => {
    const { d, ids } = design3();
    const g = groupNodes(d, ids.slice(0, 2));
    const grp = findNode(g.design, g.id!)!.node;
    const big = resizeNode(grp, { x: 10, y: 10, w: 580, h: 160 }, true);
    expect(big.type === 'group' && big.children[1].x).toBe(10 + 190 * 2);
    const r = rotateNode(makeShape('rect', box(0, 0, 100, 100)), 90);
    expect(r.rotation).toBe(90);
    expect(nodeBounds(r)).toEqual(expect.objectContaining({ w: expect.closeTo(100, 6), h: expect.closeTo(100, 6) }));
    const t = makeText('Hello', box(0, 0, 100, 20), { fontSize: 10 });
    const scaled = resizeNode(t, { x: 0, y: 0, w: 200, h: 40 }, true);
    expect(scaled.type === 'text' && scaled.fontSize).toBe(20);
  });

  it('snaps to the artboard centre and other objects, with guides', () => {
    const s = snapBox({ x: 246, y: 0, w: 100, h: 20 }, [], { w: 595, h: 842, safe: 0 }, 6);
    expect(s.dx).toBeCloseTo(297.5 - 296, 6);
    expect(s.guides.some((g) => g.axis === 'x' && Math.abs(g.at - 297.5) < 0.01)).toBe(true);
    const t = snapBox({ x: 103, y: 300, w: 50, h: 50 }, [{ x: 0, y: 0, w: 100, h: 100 }], { w: 595, h: 842, safe: 0 }, 5);
    expect(t.dx).toBe(-3);
  });

  it('turns shapes into editable vector paths', () => {
    const star = makeShape('star', box(0, 0, 100, 100));
    const p = shapeToPathPoints(star);
    expect(p.closed).toBe(true);
    expect(p.points).toHaveLength(10);
    const path = makePath(p.points, true, box(0, 0, 100, 100), '#FF0000', null);
    expect(pathData(path.points, true, 0, 0, 100, 100)).toMatch(/^M[\d.]+ [\d.]+L.*Z$/);
    const curve = makePath([{ x: 0, y: 1, out: { x: 0.3, y: 0 } }, { x: 1, y: 1, in: { x: 0.7, y: 0 } }], false, box(0, 0, 100, 100), null, '#000');
    expect(pathData(curve.points, false, 0, 0, 100, 100)).toContain('C30 0 70 0 100 100');
  });

  it('wraps text, renders SVG with bleed, and clones with new ids', () => {
    const t = makeText('one two three four five six', box(0, 0, 60, 20), { fontSize: 10 });
    const lay = layoutText(t, measure);
    expect(lay.lines.length).toBeGreaterThan(1);
    const { d } = design3();
    const a = { ...d.artboards[0], bleed: 9 };
    const svg = artboardSvg(a, { measure, includeBleed: true });
    expect(svg).toContain('viewBox="-9 -9');
    const c = cloneNode(a.children[0]);
    expect(c.id).not.toBe(a.children[0].id);
  });
});

describe('design storage', () => {
  it('rejects unsafe content and keeps valid designs', async () => {
    const { d } = design3();
    const bad = JSON.parse(JSON.stringify(d));
    bad.artboards[0].children.push({ type: 'image', id: 'x', name: 'x', x: 0, y: 0, w: 10, h: 10, rotation: 0, opacity: 1, src: 'javascript:alert(1)', naturalWidth: 1, naturalHeight: 1, fit: 'contain' });
    const n = normalizeDesign(bad)!;
    expect(n.artboards[0].children).toHaveLength(3);
    expect(normalizeDesign({ format: 'other' })).toBeNull();
    await saveDesign(n);
    expect((await listSavedDesigns()).some((x) => x.id === n.id)).toBe(true);
  });
});

describe('design PDF and outlines', () => {
  it('exports a vector PDF with trim and bleed boxes, embedded subset fonts, and outlined text', async () => {
    let d = newDesign('Card', null, ARTBOARD_PRESETS.find((p) => p.id === 'card-uk') ?? ARTBOARD_PRESETS[0]);
    const a = d.artboards[0];
    d = addNodes(d, a.id, [makeShape('rect', box(0, 0, a.w, 40), '#162C43'), makeText('Prowire Ltd', box(20, 60, 200, 30), { fontFamily: 'Arial', fontSize: 18, fontWeight: 700 })]);
    d = { ...d, artboards: [{ ...d.artboards[0], bleed: 8.5 }] };
    const stack = await loadFontStack('Arial', 700, false);
    expect(stack.fonts.length).toBeGreaterThan(0);
    const m = stackMeasure(new Map([['700 18px', stack]]), measure);
    const subs: string[] = [];
    const bytes = await exportDesignPdf(d, [a.id], { colour: 'rgb', text: 'embed', includeBleed: true, onSubstitute: (f, u) => subs.push(`${f}>${u}`) }, m);
    const pdf = await PDFDocument.load(bytes);
    const page = pdf.getPage(0);
    expect(page.getTrimBox().width).toBeCloseTo(a.w, 1);
    expect(page.getBleedBox().width).toBeCloseTo(a.w + 17, 1);
    const raw = Buffer.from(bytes).toString('latin1');
    expect(raw).toMatch(/FontFile2|FontFile3|FontFile/);
    expect(raw).toMatch(/\+Arimo|Arimo/);
    const outlined = await exportDesignPdf(d, [a.id], { colour: 'cmyk', text: 'outline', includeBleed: false }, m);
    expect(Buffer.from(outlined).toString('latin1')).not.toMatch(/\/FontFile/);
    const outlines = await outlineArtboardText(d.artboards[0].children, m);
    expect([...outlines.values()][0]).toMatch(/^M[\d.]+ [\d.]+/);
  }, 30_000);
});

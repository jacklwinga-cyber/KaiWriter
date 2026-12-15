import { describe, expect, it } from 'vitest';
import { makeShape, newDesign, nodeBounds, newArtboard, ARTBOARD_PRESETS, type GroupNode } from '../design/model';
import { exportTargets, objectArtboard, pixelSize, resizeArtboards, uniqueNames } from '../design/exportPlan';
import { artboardSvg } from '../design/render';
import { newEffect } from '../design/style';
import { demoCrimsonHorizon } from '../design/demoCrimsonHorizon';

const measure = (t: string) => t.length * 10;

describe('export targets', () => {
  const d = newDesign('Poster');
  const a = d.artboards[0];
  const r1 = { ...makeShape('rect', { x: 100, y: 50, w: 40, h: 20 }, '#FF0000'), name: 'Red' };
  const r2 = { ...makeShape('ellipse', { x: 300, y: 200, w: 10, h: 10 }, '#00FF00'), name: 'Green', effects: [{ ...newEffect('dropShadow'), dx: 5, dy: 5, blur: 4 }] };
  a.children = [r1, r2];
  it('crops selected objects to their edges, including effects, on a transparent page', () => {
    const t = exportTargets(d, a, 'selection', [r1])[0];
    expect(t.isObject).toBe(true);
    expect(t.artboard.background).toBeNull();
    expect(t.artboard.w).toBeCloseTo(44);
    expect(t.artboard.children[0]).toMatchObject({ x: 2, y: 2 });
    const shadowed = objectArtboard(a, [r2], 'g')!;
    expect(shadowed.w).toBeGreaterThan(14); // the shadow reaches beyond the ellipse
    expect(nodeBounds(a.children[0])).toMatchObject({ x: 100 }); // the original is untouched
  });
  it('makes one file per object or per layer, and every artboard for "all"', () => {
    expect(exportTargets(d, a, 'each', [r1, r2]).map((t) => t.name)).toEqual(['Poster - Red', 'Poster - Green']);
    expect(exportTargets(d, a, 'current', []).map((t) => t.artboard.id)).toEqual([a.id]);
    const demo = demoCrimsonHorizon();
    const layers = exportTargets(demo, demo.artboards[0], 'layers', []);
    expect(layers).toHaveLength(9);
    expect(layers.every((t) => t.artboard.children.length === 1 && (t.artboard.children[0] as GroupNode).layer)).toBe(true);
    const two = { ...d, artboards: [a, { ...newArtboard(), name: 'Back' }] };
    expect(exportTargets(two, a, 'all', []).map((t) => t.name)).toEqual([`Poster - ${a.name}`, 'Poster - Back']);
  });
  it('sizes pictures by scale or by a set width, and names batch files uniquely', () => {
    const px = { ...a, unit: 'px' as const, w: 750, h: 375 };
    expect(pixelSize(px, 1)).toEqual({ w: 1000, h: 500 });
    expect(pixelSize(px, 2, 640)).toEqual({ w: 640, h: 320 });
    expect(uniqueNames(['a.png', 'A.png', 'b.svg', 'a.png'])).toEqual(['a.png', 'A (2).png', 'b.svg', 'a (3).png']);
  });
});

describe('animated SVG', () => {
  it('fades each top-level layer in with SVG animation and no scripts', () => {
    const demo = demoCrimsonHorizon();
    const svg = artboardSvg(demo.artboards[0], { measure, animate: { step: 0.35, duration: 0.9 } });
    expect(svg.match(/<animate attributeName="opacity"/g)).toHaveLength(9);
    expect(svg).toContain('begin="2.8s"');
    expect(svg).not.toMatch(/<script|\son[a-z]+=/i);
    expect(artboardSvg(demo.artboards[0], { measure })).not.toContain('<animate');
  });
});

describe('batch resize', () => {
  it('scales artwork to fit and centres it, or changes only the page', () => {
    const d = newDesign('Social', null, ARTBOARD_PRESETS.find((p) => p.id === 'ig')!);
    const a = d.artboards[0];
    a.children = [makeShape('rect', { x: 0, y: 0, w: a.w, h: a.h }, '#123456')];
    const story = ARTBOARD_PRESETS.find((p) => p.id === 'story')!;
    const scaled = resizeArtboards(d, [a.id], story.w, story.h, 'scale').artboards[0];
    expect(scaled.w).toBe(story.w);
    expect(scaled.children[0].w).toBeCloseTo(story.w);
    expect(scaled.children[0].y).toBeCloseTo((story.h - story.w) / 2);
    const canvas = resizeArtboards(d, [a.id], story.w, story.h, 'canvas').artboards[0];
    expect(canvas.children[0]).toMatchObject({ x: 0, y: 0, w: a.w });
    expect(resizeArtboards(d, [], 10, 10, 'scale')).toEqual(d);
  });
});

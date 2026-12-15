import { describe, expect, it } from 'vitest';
import { CULL_MIN_OBJECTS, countObjects, cullBox, nodeVisible } from '../design/cull';
import { demoCrimsonHorizon } from '../design/demoCrimsonHorizon';
import { normalizeDesign } from '../design/designStore';
import { generate } from '../design/procedural';
import { makeShape } from '../design/model';
import { artboardSvg } from '../design/render';

const measure = (t: string) => t.length * 10;

describe('viewport culling', () => {
  it('keeps the same box for small pans so nothing is redrawn', () => {
    const size = { w: 1000, h: 600 };
    const a = cullBox({ x: -2000, y: -1000, zoom: 4 }, size);
    const b = cullBox({ x: -2010, y: -1004, zoom: 4 }, size);
    expect(b).toEqual(a);
    // and the box always covers the visible area
    const vis = { x: 2000 / 4, y: 1000 / 4, w: 1000 / 4, h: 600 / 4 };
    expect(a.x).toBeLessThanOrEqual(vis.x);
    expect(a.y).toBeLessThanOrEqual(vis.y);
    expect(a.x + a.w).toBeGreaterThanOrEqual(vis.x + vis.w);
    expect(a.y + a.h).toBeGreaterThanOrEqual(vis.y + vis.h);
  });
  it('drops only objects wholly outside the box, counting artboard offsets', () => {
    const near = makeShape('rect', { x: 10, y: 10, w: 5, h: 5 });
    const far = makeShape('rect', { x: 5000, y: 10, w: 5, h: 5 });
    const box = { x: 0, y: 0, w: 1000, h: 1000 };
    expect(nodeVisible(near, box, 0, 0)).toBe(true);
    expect(nodeVisible(far, box, 0, 0)).toBe(false);
    expect(nodeVisible(near, box, 2000, 0)).toBe(false);
  });
});

describe('large designs (thousands of objects)', () => {
  it('builds, saves, reopens and exports a 6,000-object design within time budgets', () => {
    const d = demoCrimsonHorizon();
    const a = d.artboards[0];
    for (let i = 0; i < 3; i++) a.children.push(generate('stars', { x: 0, y: 0, w: a.w, h: a.h * 0.6 }, i + 7, ['#FFFFFF', '#FDE68A'], 2000));
    const count = countObjects(a.children);
    expect(count).toBeGreaterThan(6000);
    expect(count).toBeGreaterThan(CULL_MIN_OBJECTS);
    let t = performance.now();
    const json = JSON.stringify(d);
    const back = normalizeDesign(JSON.parse(json))!;
    const reopenMs = performance.now() - t;
    expect(countObjects(back.artboards[0].children)).toBe(count);
    t = performance.now();
    const svg = artboardSvg(back.artboards[0], { measure });
    const svgMs = performance.now() - t;
    expect(svg.length).toBeGreaterThan(100_000);
    // Generous limits for slow CI machines; typical figures are reported in the KaiStudio notes.
    expect(reopenMs).toBeLessThan(3000);
    expect(svgMs).toBeLessThan(5000);
  });
});

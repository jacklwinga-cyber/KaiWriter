import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { DEMO_LAYERS, DEMO_TITLE, countNodes, demoCrimsonHorizon } from '../design/demoCrimsonHorizon';
import { GENERATOR_LABELS, generate, pattern, rng, starField, type GeneratorKind } from '../design/procedural';
import { normalizeDesign } from '../design/designStore';
import { artboardSvg } from '../design/render';
import type { DesignNode, GroupNode } from '../design/model';

const measure = (t: string) => t.length * 10;
const box = { x: 10, y: 20, w: 400, h: 300 };
const flat = (nodes: DesignNode[]): DesignNode[] => nodes.flatMap((n) => [n, ...(n.type === 'group' ? flat(n.children) : [])]);

describe('procedural drawing tools', () => {
  it('draws the same result for the same seed and a different one for another seed', () => {
    const a = rng(5), b = rng(5), c = rng(6);
    const sa = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(sa);
    expect([c(), c(), c()]).not.toEqual(sa);
    expect(JSON.stringify(starField(box, { seed: 3, count: 40 }).children.map((n) => [n.x, n.y]))).toBe(JSON.stringify(starField(box, { seed: 3, count: 40 }).children.map((n) => [n.x, n.y])));
  });

  it('makes editable vector groups, never pictures, for every generator', () => {
    for (const kind of Object.keys(GENERATOR_LABELS) as GeneratorKind[]) {
      const g = generate(kind, box, 9, ['#7C3AED', '#FDE68A'], kind === 'stars' ? 50 : undefined, 'hexagons');
      expect(g.type, kind).toBe('group');
      expect(g.children.length, kind).toBeGreaterThan(0);
      expect(flat(g.children).some((n) => n.type === 'image'), kind).toBe(false);
      for (const n of flat(g.children)) for (const v of [n.x, n.y, n.w, n.h]) expect(Number.isFinite(v), `${kind} ${n.name}`).toBe(true);
      expect(normalizeDesign({ format: 'kaiwriter-design', version: 2, id: 'x', name: 'x', brandId: null, createdAt: 1, updatedAt: 1, artboards: [{ id: 'a', name: 'a', x: 0, y: 0, w: 500, h: 500, background: null, unit: 'pt', bleed: 0, safe: 0, children: [g] }] }), kind).not.toBeNull();
    }
  });

  it('clips a pattern to its box and refuses one with too many tiles', () => {
    const p = pattern(box, { kind: 'dots', size: 20 });
    expect(p.clip).toBe('clip');
    expect(p.children[p.children.length - 1]).toMatchObject({ x: box.x, y: box.y, w: box.w, h: box.h });
    expect(() => pattern({ x: 0, y: 0, w: 5000, h: 5000 }, { size: 4 })).toThrow(/too many tiles/);
  });
});

describe('Beyond the Crimson Horizon', () => {
  const d = demoCrimsonHorizon();
  const ab = d.artboards[0];

  it('is organised into the nine named layers', () => {
    expect(d.name).toBe(DEMO_TITLE);
    const layers = ab.children as GroupNode[];
    expect(new Set(layers.map((l) => l.name))).toEqual(new Set(DEMO_LAYERS));
    expect(layers.every((l) => l.type === 'group' && l.layer)).toBe(true);
    for (const l of layers) expect(l.children.length, l.name).toBeGreaterThan(0);
  });

  it('is built from editable vectors with gradients and effects, not a picture', () => {
    const all = flat(ab.children);
    expect(all.some((n) => n.type === 'image')).toBe(false);
    expect(countNodes(ab.children)).toBeGreaterThan(300);
    expect(all.filter((n) => 'fillPaint' in n && n.fillPaint).length).toBeGreaterThan(30);
    expect(all.filter((n) => n.effects?.length).length).toBeGreaterThan(20);
    expect(all.some((n) => n.type === 'path')).toBe(true);
    const craft = (ab.children as GroupNode[]).find((l) => l.name === 'Spacecraft')!;
    const names = flat(craft.children).map((n) => n.name);
    for (const part of ['Hull', 'Glass dome', 'Engine core', 'Running lights']) expect(names).toContain(part);
    expect(flat(craft.children).find((n) => n.name === 'Hull')!.effects!.map((e) => e.kind)).toContain('metallic');
  });

  it('survives saving, reopening, editing and exporting with its structure intact', () => {
    const reopened = normalizeDesign(JSON.parse(JSON.stringify(d)))!;
    expect(reopened).not.toBeNull();
    expect(countNodes(reopened.artboards[0].children)).toBe(countNodes(ab.children));
    expect(reopened).toEqual(JSON.parse(JSON.stringify(d)));
    // Edit: recolour one mountain range and hide the lighting layer.
    const mountains = reopened.artboards[0].children.find((l) => l.name === 'Mountains') as GroupNode;
    const range = flat(mountains.children).find((n) => n.type === 'path')!;
    (range as { fill: string }).fill = '#123456';
    reopened.artboards[0].children.find((l) => l.name === 'Lighting')!.hidden = true;
    const again = normalizeDesign(JSON.parse(JSON.stringify(reopened)))!;
    expect(flat(again.artboards[0].children).find((n) => n.id === range.id)).toMatchObject({ fill: '#123456' });
    const svg = artboardSvg(again.artboards[0], { measure });
    expect(svg).toContain('<linearGradient');
    expect(svg).toContain('<radialGradient');
    expect(svg).toContain('<filter');
    expect(svg).toContain('mix-blend-mode:screen');
    if (process.env.KW_DEMO_SVG) writeFileSync(process.env.KW_DEMO_SVG, artboardSvg(ab, { measure }));
  });

  it('exports to PDF as vectors', async () => {
    const { exportDesignPdf } = await import('../design/pdfExport');
    const { PDFDocument } = await import('pdf-lib');
    // The test runner has no fonts; text in PDFs is covered by the print tests and the browser check.
    const noText = (ns: DesignNode[]): DesignNode[] => ns.filter((n) => n.type !== 'text').map((n) => (n.type === 'group' ? { ...n, children: noText(n.children) } : n));
    const seen: string[] = [];
    const bytes = await exportDesignPdf({ ...d, artboards: [{ ...ab, children: noText(ab.children) }] }, [ab.id], { colour: 'rgb', text: 'embed', includeBleed: false, onAppearance: (_n, how) => seen.push(how) }, measure);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    if (process.env.KW_DEMO_PDF) writeFileSync(process.env.KW_DEMO_PDF, bytes);
  }, 60000);
});

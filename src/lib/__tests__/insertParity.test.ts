import { describe, expect, it } from 'vitest';
import {
  SHAPE_CATEGORIES, SHAPE_KINDS, SMART_ART_LAYOUTS, defaultShape, defaultShapeSize, defaultSmartArt, drawingAltText,
  drawingSvg, isLineShape, normalizeDrawing,
} from '../drawings';
import { groupItems, itemTree, parseItems, tint } from '../smartArt';
import { shapeGeometry } from '../shapeGeometry';
import { buildParagraphStyle, isParagraphFormatEmpty, parseParagraphStyle } from '../paragraphFormat';
import { ICONS, ICON_GROUPS, iconLabel, iconSvgDataUrl } from '../../components/editor/insert/iconSet';

const measure = (t: string, size: number) => t.length * size * 0.5;
const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');
const wellFormed = (svg: string) => expect(parse(svg).getElementsByTagName('parsererror').length).toBe(0);

describe('Insert ▸ Shapes', () => {
  it('draws every shape kind as well-formed SVG with its text', () => {
    for (const { shape } of SHAPE_KINDS) {
      const d = { ...defaultShape(shape), text: isLineShape(shape) ? '' : 'Hi & bye' };
      const size = defaultShapeSize(shape);
      const svg = drawingSvg(d, size.width, size.height, measure);
      wellFormed(svg);
      if (!isLineShape(shape) && shape !== 'lightning') expect(svg, shape).toContain('&amp;');
    }
  });

  it('keeps each outline inside its box', () => {
    for (const { shape } of SHAPE_KINDS) {
      const g = shapeGeometry(shape, 200, 100, 2);
      if (!g) continue;
      const nums = [...g.d.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);
      for (const [x, y] of nums) {
        expect(x, shape).toBeGreaterThanOrEqual(-0.01);
        expect(x, shape).toBeLessThanOrEqual(200.01);
        expect(y, shape).toBeGreaterThanOrEqual(-0.01);
        expect(y, shape).toBeLessThanOrEqual(100.01);
      }
    }
  });

  it('lists only known shapes in the gallery groups', () => {
    const known = new Set(SHAPE_KINDS.map((k) => k.shape));
    for (const g of SHAPE_CATEGORIES) for (const s of g.shapes) expect(known.has(s), s).toBe(true);
    expect(SHAPE_CATEGORIES.map((g) => g.name)).toEqual(['Lines', 'Rectangles', 'Basic Shapes', 'Block Arrows', 'Flowchart', 'Stars', 'Callouts']);
  });

  it('keeps a saved new shape, and its shadow, when reloaded', () => {
    const d = normalizeDrawing({ ...defaultShape('star5'), shadow: true });
    expect(d).toMatchObject({ kind: 'shape', shape: 'star5', shadow: true });
    expect(normalizeDrawing({ kind: 'shape', shape: 'nonsense' })).toMatchObject({ shape: 'rect' });
    expect(drawingSvg(d!, 100, 100, measure)).toContain('filter="url(#kw-shadow)"');
  });

  it('draws WordArt as outlined text with no box, shrunk to fit', () => {
    const d = { ...defaultShape('wordart'), text: 'A very long WordArt heading', stroke: '#000000', fontSize: 72 };
    const svg = drawingSvg(d, 200, 60, measure);
    wellFormed(svg);
    expect(svg).not.toContain('<rect');
    expect(svg).toContain('paint-order="stroke"');
    const size = Number(/font-size="(\d+)"/.exec(svg)![1]);
    expect(size).toBeLessThan(72);
    expect(normalizeDrawing({ ...d, fontSize: 120 })).toMatchObject({ fontSize: 120 });
  });
});

describe('Insert ▸ SmartArt', () => {
  it('reads indented lines as sub-items', () => {
    expect(parseItems(['A', '  B', '\tC', '', '    D'])).toEqual([
      { text: 'A', level: 0 }, { text: 'B', level: 1 }, { text: 'C', level: 1 }, { text: 'D', level: 2 },
    ]);
    expect(groupItems(['A', '  a1', '  a2', 'B'])).toEqual([{ text: 'A', children: ['a1', 'a2'] }, { text: 'B', children: [] }]);
    const tree = itemTree(['CEO', '  CFO', '    Team', '  CTO']);
    expect(tree).toHaveLength(1);
    expect(tree[0].children.map((c) => c.text)).toEqual(['CFO', 'CTO']);
    expect(tree[0].children[0].children[0].text).toBe('Team');
  });

  it('draws every layout as well-formed SVG with the item text', () => {
    for (const { layout } of SMART_ART_LAYOUTS) {
      const d = { ...defaultSmartArt(layout), items: ['Alpha', '  Detail', 'Beta <b>', 'Gamma'] };
      const svg = drawingSvg(d, 480, 260, measure);
      wellFormed(svg);
      expect(svg, layout).toContain('Alpha');
      expect(svg, layout).toContain('&lt;b&gt;');
    }
  });

  it('draws one box per person in a hierarchy, with connectors', () => {
    const svg = drawingSvg({ ...defaultSmartArt('hierarchy'), items: ['Boss', '  A', '  B', '    B1'] }, 480, 300, measure);
    expect((svg.match(/<rect /g) ?? []).length).toBe(4);
    expect(svg).toMatch(/<path d="M[^"]+V[^"]+H[^"]+V/);
  });

  it('checks a saved diagram and describes it for screen readers', () => {
    const d = normalizeDrawing({ kind: 'smartart', layout: 'bogus', items: ['One', 42, '  Two'], color: 'red' });
    expect(d).toEqual({ kind: 'smartart', layout: 'list', items: ['One', '  Two'], color: '#4472C4' });
    expect(drawingAltText(d!)).toBe('List diagram: One (Two)');
    expect(normalizeDrawing({ kind: 'smartart', layout: 'cycle', items: [] })).toMatchObject({ items: defaultSmartArt('cycle').items });
    expect(tint('#000000', 0.5)).toBe('#808080');
  });
});

describe('Insert ▸ Drop Cap', () => {
  it('stores the drop cap with the paragraph format', () => {
    const css = buildParagraphStyle({ dropCap: 'dropped' }, 'margin-left: 10px');
    expect(css).toContain('--kw-drop-cap: dropped');
    expect(parseParagraphStyle(css)).toMatchObject({ dropCap: 'dropped', indentLeft: 10 });
    expect(isParagraphFormatEmpty(parseParagraphStyle('--kw-drop-cap: margin'))).toBe(false);
    expect(buildParagraphStyle({ dropCap: undefined }, css)).toBe('margin-left: 10px');
  });
});

describe('Insert ▸ Icons', () => {
  it('offers only icons that exist, with readable names', () => {
    for (const g of ICON_GROUPS) for (const name of g.icons) expect(ICONS[name], name).toBeTruthy();
    expect(iconLabel('ShieldCheck')).toBe('Shield check');
  });

  it('turns a rendered icon into a coloured picture', () => {
    const url = iconSvgDataUrl('<svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" class="lucide"><path d="M1 1"/></svg>', '#ff0000');
    const svg = new TextDecoder().decode(Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0)));
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('stroke="#ff0000"');
    expect(svg).toContain('width="192"');
    expect(svg).not.toContain('class=');
  });
});

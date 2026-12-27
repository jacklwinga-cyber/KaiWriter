import { describe, expect, it } from 'vitest';
import { layoutText, listMarker, listStep, richPieces, nodeSvg } from '../design/render';
import { makeText } from '../design/model';
import { normalizeDesign } from '../design/designStore';

// Every character is 10 units wide, so line breaks are easy to predict.
const measure = (text: string) => text.length * 10;

describe('list text', () => {
  const base = { ...makeText('Alpha\nBeta\n\tNested one\n\tNested two\nGamma', { x: 0, y: 0, w: 400, h: 100 }), fontSize: 20 };

  it('numbers each level on its own and restarts nested counting', () => {
    const lay = layoutText({ ...base, list: 'number' }, measure);
    expect(lay.lines.map((l) => l.marker?.text)).toEqual(['1.', '2.', 'a.', 'b.', '3.']);
    expect(lay.lines.map((l) => l.text)).toEqual(['Alpha', 'Beta', 'Nested one', 'Nested two', 'Gamma']);
    const step = listStep(base);
    expect(lay.lines[0].x).toBe(step);
    expect(lay.lines[2].x).toBe(step * 2);
    expect(lay.lines[2].marker!.x).toBe(step);
  });

  it('bullets change by level; wrapped lines hang under the text, not the bullet', () => {
    const lay = layoutText({ ...base, text: 'one two three four five six', w: 200, list: 'bullet' }, measure);
    expect(lay.lines.length).toBeGreaterThan(1);
    expect(lay.lines[0].marker?.text).toBe('•');
    expect(lay.lines[1].marker).toBeUndefined();
    expect(lay.lines[1].x).toBe(lay.lines[0].x);
    for (const l of lay.lines) expect(l.width).toBeLessThanOrEqual(200 - listStep(base) + 0.01);
    expect(listMarker('bullet', 1, 1)).toBe('–');
    expect(listMarker('number', 2, 4)).toBe('iv.');
  });

  it('plain text is unchanged', () => {
    const lay = layoutText(base, measure);
    expect(lay.lines.every((l) => l.marker === undefined && l.indent === undefined)).toBe(true);
    expect(lay.lines[2].text).toBe('\tNested one');
  });

  it('draws markers in SVG and as pieces for PDF, and survives saving', () => {
    const t = { ...base, list: 'bullet' as const };
    expect(nodeSvg(t, { measure } as never)).toContain('>•</tspan>');
    const styled = { ...t, runs: [{ a: 0, b: 5, bold: true }] };
    const pieces = richPieces(styled as never, measure);
    expect(pieces.some((p) => p.text === '•')).toBe(true);
    expect(pieces.every((p) => p.list === undefined)).toBe(true);
    const d = normalizeDesign({ format: 'kaiwriter-design', version: 2, id: 'd', name: 'x', brandId: null, createdAt: 0, updatedAt: 0,
      artboards: [{ id: 'a', name: 'A', x: 0, y: 0, w: 500, h: 500, background: '#ffffff', children: [t, { type: 'image', id: 'i', name: 'p', x: 0, y: 0, w: 10, h: 10, src: 'data:image/png;base64,AAAA', naturalWidth: 1, naturalHeight: 1, fit: 'contain', alt: 'A red door' }] }] });
    const [txt, img] = d!.artboards[0].children as unknown as Array<Record<string, unknown>>;
    expect(txt.list).toBe('bullet');
    expect(img.alt).toBe('A red door');
  });
});

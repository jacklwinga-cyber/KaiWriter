import { describe, expect, it } from 'vitest';
import {
  defaultChart, defaultShape, drawingAltText, drawingDataUrl, drawingSvg, niceScale, normalizeDrawing, wrapLines,
} from '../drawings';

const measure = (t: string, size: number) => t.length * size * 0.5;

describe('drawings', () => {
  it('draws each shape as SVG at twice the size, with escaped text', () => {
    for (const shape of ['rect', 'roundRect', 'ellipse', 'triangle', 'line', 'arrow', 'textbox'] as const) {
      const svg = drawingSvg({ ...defaultShape(shape), text: 'A < B & "C"' }, 160, 100, measure);
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="320" height="200" viewBox="0 0 160 100">/);
      if (shape !== 'line' && shape !== 'arrow') expect(svg).toContain('A &lt; B &amp; &quot;C&quot;');
      expect(() => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement.tagName).not.toThrow();
    }
    expect(drawingSvg(defaultShape('arrow'), 200, 24, measure)).toContain('<polygon');
  });

  it('wraps text to the width', () => {
    expect(wrapLines('one two three four', 40, 10, false, measure)).toEqual(['one two', 'three', 'four']);
    expect(wrapLines('a\nb', 100, 10, false, measure)).toEqual(['a', 'b']);
  });

  it('draws charts with bars, lines, slices and a legend', () => {
    const c = defaultChart('column');
    const col = drawingSvg(c, 480, 290, measure);
    expect((col.match(/<rect x=/g) ?? []).length).toBeGreaterThanOrEqual(12 + 3);
    expect(col).toContain('Chart Title');
    expect(col).toContain('Series 2');
    expect(drawingSvg({ ...c, chart: 'line' }, 480, 290, measure)).toContain('<polyline');
    const pie = drawingSvg({ ...c, chart: 'pie' }, 480, 290, measure);
    expect((pie.match(/<path /g) ?? []).length).toBe(4);
    expect(pie).toContain('%</text>');
    expect(drawingSvg({ ...c, chart: 'bar', series: [{ name: 'Loss', values: [-3, 2, 5, -1] }] }, 400, 250, measure)).toContain('>-4<');
    expect(niceScale(0, 4.5)).toEqual({ min: 0, max: 5, step: 1 });
    expect(niceScale(-3, 5)).toEqual({ min: -4, max: 6, step: 2 });
  });

  it('checks saved drawings and describes them', () => {
    expect(normalizeDrawing({ kind: 'shape', shape: 'nope', fill: 'red', strokeWidth: 99, text: 5 })).toMatchObject({ shape: 'rect', fill: '#4472C4', strokeWidth: 20, text: '' });
    expect(normalizeDrawing({ kind: 'chart', categories: ['a', 'b'], series: [{ name: 's', values: [1] }] })).toMatchObject({ series: [{ values: [1, 0] }] });
    expect(normalizeDrawing({ kind: 'chart', categories: [] })).toEqual(defaultChart('column'));
    expect(normalizeDrawing('x')).toBeNull();
    expect(drawingAltText({ ...defaultShape('ellipse'), text: 'Start' })).toBe('Oval: Start');
    expect(drawingAltText(defaultChart('pie'))).toMatch(/^Pie chart: Chart Title\. Series 1: Category 1 4\.3/);
    expect(drawingDataUrl(defaultShape('rect'), 10, 10, measure)).toMatch(/^data:image\/svg\+xml;base64,/);
  });
});

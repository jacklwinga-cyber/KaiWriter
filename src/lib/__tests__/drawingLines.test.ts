import { describe, expect, it } from 'vitest';
import { defaultShape, drawingSvg, normalizeDrawing } from '../drawings';

describe('line and arrow directions', () => {
  it('keeps a known direction on lines only', () => {
    expect(normalizeDrawing({ ...defaultShape('arrow'), dir: 'bl-tr' })).toMatchObject({ dir: 'bl-tr' });
    expect(normalizeDrawing({ ...defaultShape('arrow'), dir: 'sideways' })).not.toHaveProperty('dir');
    expect(normalizeDrawing({ ...defaultShape('line'), dir: 'ltr' })).not.toHaveProperty('dir');
    expect(normalizeDrawing({ ...defaultShape('rect'), dir: 'tl-br' })).not.toHaveProperty('dir');
  });

  it('draws a line corner to corner with the arrowhead at its end', () => {
    const d = { ...defaultShape('arrow'), stroke: '#FF0000', strokeWidth: 2, dir: 'bl-tr' as const };
    const svg = drawingSvg(d, 100, 50);
    const line = svg.match(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/)!.slice(1).map(Number);
    // From the bottom left up to the top right, stopping short of the arrowhead's tip.
    expect(line[0]).toBeCloseTo(1); expect(line[1]).toBeCloseTo(49);
    expect(line[2]).toBeLessThan(99); expect(line[3]).toBeGreaterThan(1);
    expect(svg).toMatch(/<polygon points="99,1 /);
  });

  it('draws a left-to-right line as before when no direction is set', () => {
    const svg = drawingSvg({ ...defaultShape('line'), stroke: '#000000', strokeWidth: 2 }, 100, 20);
    expect(svg).toContain('<line x1="1" y1="10" x2="99" y2="10"');
  });
});

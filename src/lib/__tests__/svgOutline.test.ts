import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setFontByteReader, setLocalFontReader } from '../design/fonts';
import { outlineSvgText } from '../design/svgOutline';
import { conceptSvgs } from '../brand/creative';

setFontByteReader(async (url) => new Uint8Array(await readFile(resolve(url.split('?')[0].replace(/^\/@fs/, '').replace(/^\/node_modules/, 'node_modules')))));
setLocalFontReader(async () => null);

describe('outlining SVG text', () => {
  it('turns every text element into a filled path, keeping anchors and colours', async () => {
    const svgs = conceptSvgs('monogram-circle', 'Oak & Ledger', 'Numbers made simple', 'OL', { main: '#162C43', second: '#B68C40', ink: '#14202E' }, 'Tinos');
    const r = await outlineSvgText(svgs.stacked);
    expect(r.outlined).toBe(3);
    expect(r.svg).not.toMatch(/<text[\s>]/);
    const doc = new DOMParser().parseFromString(r.svg, 'image/svg+xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    const paths = [...doc.querySelectorAll('path')].filter((p) => p.querySelector('title'));
    expect(paths.map((p) => p.querySelector('title')!.textContent)).toEqual(['OL', 'Oak & Ledger', 'NUMBERS MADE SIMPLE']);
    expect(paths[1].getAttribute('fill')).toBe('#14202E');
    // Centred text: the name's outline sits either side of the middle.
    const xs = [...paths[1].getAttribute('d')!.matchAll(/[MLQC]([\d.-]+) /g)].map((m) => Number(m[1]));
    const mid = Number(doc.documentElement.getAttribute('width')) / 2;
    expect(Math.min(...xs)).toBeLessThan(mid);
    expect(Math.max(...xs)).toBeGreaterThan(mid);
    expect(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - mid)).toBeLessThan(6);
    expect(r.substitutions).toEqual([]);
  });
  it('leaves SVGs without text alone and reports font substitutes', async () => {
    const plain = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="5"/></svg>';
    expect((await outlineSvgText(plain)).outlined).toBe(0);
    const r = await outlineSvgText('<svg xmlns="http://www.w3.org/2000/svg"><g font-family="Futura" fill="red"><text x="0" y="20" font-size="20">Hi</text></g></svg>');
    expect(r.outlined).toBe(1);
    expect(r.substitutions[0]).toMatch(/^Futura → /);
  });
});
